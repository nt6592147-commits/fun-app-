import { FEATURED_DEMO_PROFILES } from '../data/seed';
import { callTrustedBackend } from '../lib/supabase';
import { validateUsername } from '../utils/moderation';
import {
  generateUsernameSuggestions,
  normalizeHandle,
  type UsernameSuggestion,
} from '../utils/usernameSuggestions';

const DEMO_TAKEN_HANDLES = new Set(FEATURED_DEMO_PROFILES.map((p) => p.username));
const AVAILABILITY_CACHE_TTL_MS = 60 * 1000;
const AVAILABILITY_CACHE_MAX = 250;

export interface UsernameSuggestionStatus extends UsernameSuggestion {
  status: 'checking' | 'available' | 'taken';
}

export interface UsernameCheckResult {
  available: boolean;
  normalized: string;
  error?: string;
  checkStatus?: 'available' | 'taken' | 'invalid' | 'rate_limited' | 'error';
  suggestions: UsernameSuggestion[];
  suggestionStatuses: UsernameSuggestionStatus[];
}

interface CachedHandleEntry {
  available: boolean;
  expiresAt: number;
}

const handleCache = new Map<string, CachedHandleEntry>();

function pruneCache() {
  if (handleCache.size <= AVAILABILITY_CACHE_MAX) return;
  const now = Date.now();
  for (const [key, entry] of handleCache.entries()) {
    if (entry.expiresAt <= now) {
      handleCache.delete(key);
    }
  }
  if (handleCache.size > AVAILABILITY_CACHE_MAX) {
    const oldestKey = handleCache.keys().next().value;
    if (oldestKey) handleCache.delete(oldestKey);
  }
}

export function setCachedHandleAvailability(handle: string, available: boolean): void {
  const clean = normalizeHandle(handle);
  if (!clean) return;
  handleCache.set(clean, {
    available,
    expiresAt: Date.now() + AVAILABILITY_CACHE_TTL_MS,
  });
  pruneCache();
}

export function getCachedHandleAvailability(handle: string): boolean | null {
  const clean = normalizeHandle(handle);
  if (!clean) return null;
  const entry = handleCache.get(clean);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    handleCache.delete(clean);
    return null;
  }
  return entry.available;
}

export function buildLocalSuggestionStatuses(rawInput: string): UsernameSuggestionStatus[] {
  const locals = generateUsernameSuggestions(rawInput);
  return locals.map((item) => {
    if (DEMO_TAKEN_HANDLES.has(item.handle)) {
      return { ...item, status: 'taken' };
    }
    const cached = getCachedHandleAvailability(item.handle);
    if (cached === true) return { ...item, status: 'available' };
    if (cached === false) return { ...item, status: 'taken' };
    return { ...item, status: 'checking' };
  });
}

function buildResultFromStatuses(
  rawUsername: string,
  normalized: string,
  available: boolean,
  error: string | undefined,
  suggestionStatuses: UsernameSuggestionStatus[]
): UsernameCheckResult {
  const availableSuggestions = suggestionStatuses
    .filter((s) => s.status === 'available')
    .map(({ display, handle }) => ({ display, handle }));

  return {
    available,
    normalized,
    error: available
      ? undefined
      : error || `"${rawUsername.trim()}" is already taken. Try one of these:`,
    checkStatus: available ? 'available' : 'taken',
    suggestions: availableSuggestions,
    suggestionStatuses,
  };
}

/**
 * Checks username availability against PostgreSQL via Edge Function / server API
 * with in-memory TTL caching so re-typed handles and pre-checked suggestions resolve
 * instantaneously without redundant database requests.
 */
export async function checkUsernameWithSuggestions(
  rawUsername: string
): Promise<UsernameCheckResult> {
  const trimmed = rawUsername.trim();
  const check = validateUsername(trimmed);
  const localCandidates = generateUsernameSuggestions(trimmed);

  // Return fast when local validation fails and we don't need a DB query for the primary handle
  if (!check.valid && localCandidates.length === 0) {
    return {
      available: false,
      normalized: check.normalized,
      error: check.error,
      checkStatus: 'invalid',
      suggestions: [],
      suggestionStatuses: [],
    };
  }

  // Serve directly from client TTL cache when we already checked this handle
  // and every generated suggestion for it.
  if (check.valid) {
    const cachedMain = DEMO_TAKEN_HANDLES.has(check.normalized)
      ? false
      : getCachedHandleAvailability(check.normalized);
    if (cachedMain !== null) {
      const cachedStatuses = buildLocalSuggestionStatuses(trimmed);
      const allResolved = cachedStatuses.every((s) => s.status !== 'checking');
      if (allResolved || cachedMain === true) {
        return buildResultFromStatuses(
          trimmed,
          check.normalized,
          cachedMain,
          cachedMain ? undefined : `"${trimmed}" is already taken. Try one of these:`,
          cachedStatuses
        );
      }
    }
  }

  type ApiPayload = {
    available?: boolean;
    normalized?: string;
    error?: string | null;
    suggestions?: UsernameSuggestion[];
    suggestionStatuses?: Array<UsernameSuggestion & { available?: boolean }>;
  };

  const mapServerResponse = (data: ApiPayload): UsernameCheckResult => {
    const isDemoHandle = DEMO_TAKEN_HANDLES.has(check.normalized);
    const serverStatuses = Array.isArray(data.suggestionStatuses)
      ? data.suggestionStatuses.map((s): UsernameSuggestionStatus => {
          const isAvailable = Boolean(s.available) && !DEMO_TAKEN_HANDLES.has(s.handle);
          setCachedHandleAvailability(s.handle, isAvailable);
          return {
            display: s.display,
            handle: s.handle,
            status: isAvailable ? 'available' : 'taken',
          };
        })
      : (() => {
          const availableSet = new Set(
            (data.suggestions || [])
              .filter((s) => !DEMO_TAKEN_HANDLES.has(s.handle))
              .map((s) => s.handle)
          );
          const merged: UsernameSuggestionStatus[] = localCandidates.map((c) => {
            const isAvail =
              !DEMO_TAKEN_HANDLES.has(c.handle) &&
              (availableSet.size > 0 ? availableSet.has(c.handle) : true);
            if (availableSet.size > 0) {
              setCachedHandleAvailability(c.handle, isAvail);
            }
            return { ...c, status: isAvail ? 'available' : 'taken' };
          });
          return merged;
        })();

    const finalAvailable = Boolean(data.available) && !isDemoHandle;
    if (check.valid) {
      setCachedHandleAvailability(check.normalized, finalAvailable);
    }

    return buildResultFromStatuses(
      trimmed,
      data.normalized || check.normalized,
      finalAvailable,
      data.error || undefined,
      serverStatuses
    );
  };

  try {
    const res = await callTrustedBackend<ApiPayload>({
      functionName: 'auth-username',
      apiPath: '/api/auth/check-username',
      body: { action: 'check', username: trimmed },
      method: 'POST',
    });

    if (res.status === 429) {
      return {
        available: false,
        normalized: check.normalized,
        error: res.data.error || 'Too many checks. Please wait a moment.',
        checkStatus: 'rate_limited',
        suggestions: [],
        suggestionStatuses: buildLocalSuggestionStatuses(trimmed),
      };
    }

    if (res.ok && typeof res.data.available === 'boolean') {
      const mapped = mapServerResponse(res.data);
      return {
        ...mapped,
        checkStatus: mapped.available ? 'available' : check.valid ? 'taken' : 'invalid',
      };
    }

    if (res.status >= 500) {
      return {
        available: false,
        normalized: check.normalized,
        error: res.data.error || 'Could not check username right now. Please try again.',
        checkStatus: 'error',
        suggestions: [],
        suggestionStatuses: buildLocalSuggestionStatuses(trimmed),
      };
    }
  } catch {
    // Offline fallback validation below
  }

  const isTaken = DEMO_TAKEN_HANDLES.has(check.normalized);
  const offlineStatuses: UsernameSuggestionStatus[] = localCandidates.map((item) => ({
    ...item,
    status: DEMO_TAKEN_HANDLES.has(item.handle) ? 'taken' : 'available',
  }));
  if (!check.valid) {
    return buildResultFromStatuses(trimmed, check.normalized, false, check.error, offlineStatuses);
  }

  return buildResultFromStatuses(
    trimmed,
    check.normalized,
    !isTaken,
    isTaken ? `"${trimmed}" is already taken. Try one of these:` : undefined,
    offlineStatuses
  );
}

/**
 * Clears the client username availability cache (used when a user signs up or updates handle).
 */
export function invalidateUsernameCache(handle?: string): void {
  if (handle) {
    handleCache.delete(normalizeHandle(handle));
    return;
  }
  handleCache.clear();
}
