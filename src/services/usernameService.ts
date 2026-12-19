import { FEATURED_DEMO_PROFILES } from '../data/seed';
import { callTrustedBackend, isSupabaseConfigured } from '../lib/supabase';
import { validateUsername } from '../utils/moderation';
import {
  generateUsernameSuggestions,
  type UsernameSuggestion,
} from '../utils/usernameSuggestions';

const DEMO_TAKEN_HANDLES = new Set(FEATURED_DEMO_PROFILES.map((p) => p.username));

export interface UsernameCheckResult {
  available: boolean;
  normalized: string;
  error?: string;
  suggestions: UsernameSuggestion[];
}

/**
 * Checks username availability against PostgreSQL via Edge Function / server API
 * and returns smart available suggestions (prevents enumeration with rate limiting).
 */
export async function checkUsernameWithSuggestions(
  rawUsername: string
): Promise<UsernameCheckResult> {
  const trimmed = rawUsername.trim();
  const check = validateUsername(trimmed);
  const fallbackTaken = new Set<string>(DEMO_TAKEN_HANDLES);

  if (isSupabaseConfigured) {
    try {
      const res = await callTrustedBackend<{
        available?: boolean;
        normalized?: string;
        error?: string | null;
        suggestions?: UsernameSuggestion[];
      }>({
        functionName: 'auth-username',
        apiPath: `/api/auth/check-username?username=${encodeURIComponent(trimmed)}`,
        body: { action: 'check', username: trimmed },
        method: 'POST',
      });

      if (res.status === 429) {
        return {
          available: false,
          normalized: check.normalized,
          error: res.data.error || 'Too many checks. Please wait a moment.',
          suggestions: [],
        };
      }

      if (res.ok && typeof res.data.available === 'boolean') {
        const isDemoHandle = DEMO_TAKEN_HANDLES.has(check.normalized);
        const filteredSuggestions = (res.data.suggestions || []).filter(
          (s) => !DEMO_TAKEN_HANDLES.has(s.handle)
        );
        return {
          available: res.data.available && !isDemoHandle,
          normalized: res.data.normalized || check.normalized,
          error:
            res.data.error ||
            (isDemoHandle ? `"${trimmed}" is already taken. Try one of these:` : undefined),
          suggestions:
            filteredSuggestions.length > 0
              ? filteredSuggestions
              : isDemoHandle
                ? generateUsernameSuggestions(trimmed, fallbackTaken)
                : [],
        };
      }
    } catch {
      // Fall through to local/API check below
    }
  }

  // Fallback to Express rate-limited check (checks PostgreSQL when server key is set)
  try {
    const res = await fetch(`/api/auth/check-username?username=${encodeURIComponent(trimmed)}`);
    if (res.ok) {
      const data = (await res.json().catch(() => null)) as {
        available?: boolean;
        normalized?: string;
        error?: string | null;
        suggestions?: UsernameSuggestion[];
      } | null;
      if (data && typeof data.available === 'boolean') {
        return {
          available: data.available,
          normalized: data.normalized || check.normalized,
          error: data.error || undefined,
          suggestions: data.suggestions || [],
        };
      }
    }
  } catch {
    // Offline fallback validation
  }

  const isTaken = DEMO_TAKEN_HANDLES.has(check.normalized);
  const suggestions = generateUsernameSuggestions(trimmed, fallbackTaken);
  if (!check.valid) {
    return {
      available: false,
      normalized: check.normalized,
      error: check.error,
      suggestions,
    };
  }

  return {
    available: !isTaken,
    normalized: check.normalized,
    error: isTaken ? `"${trimmed}" is already taken. Try one of these:` : undefined,
    suggestions: isTaken ? suggestions : [],
  };
}
