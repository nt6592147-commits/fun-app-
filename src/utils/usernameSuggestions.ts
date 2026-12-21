import { RESERVED_USERNAMES, USERNAME_MAX_LENGTH, USERNAME_MIN_LENGTH } from './moderation';

const CLEAN_RE = /[^a-zA-Z0-9_]/g;

/**
 * Formats a clean base string keeping user-friendly capitalization for display
 * (e.g. "nathan" -> "Nathan", "Maya Lin" -> "MayaLin").
 */
export function formatBaseDisplay(raw: string): string {
  const trimmed = raw.trim().replace(/^@+/, '').replace(/\s+/g, '');
  const stripped = trimmed.replace(CLEAN_RE, '');
  if (!stripped) return '';
  return stripped.charAt(0).toUpperCase() + stripped.slice(1).slice(0, 14);
}

/**
 * Normalizes a username to the unique lowercase storage format.
 */
export function normalizeHandle(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^@+/, '')
    .replace(/[^a-z0-9_]/g, '')
    .slice(0, USERNAME_MAX_LENGTH);
}

/**
 * Returns true when an input looks like an email address rather than a @username.
 */
export function looksLikeEmail(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.startsWith('@')) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
}

export interface UsernameSuggestion {
  display: string;
  handle: string;
}

/**
 * Generates up to 10 friendly, memorable username suggestions from any input.
 * Excludes reserved names, duplicates, and any handles already known to be taken.
 */
export function generateUsernameSuggestions(
  rawInput: string,
  takenHandles: Iterable<string> = [],
  year: number = 2026
): UsernameSuggestion[] {
  const displayBase = formatBaseDisplay(rawInput);
  if (displayBase.length < 2) return [];

  const lowerTaken = new Set<string>();
  for (const h of takenHandles) {
    lowerTaken.add(h.toLowerCase());
  }

  const baseLower = displayBase.toLowerCase();
  const candidates: string[] = [
    `${displayBase}01`,
    `${displayBase}_21`,
    `Its${displayBase}`,
    `${displayBase}X`,
    `Real${displayBase}`,
    `${displayBase}Vibes`,
    `${displayBase}Official`,
    `Hey${displayBase}`,
    `${displayBase}247`,
    `${displayBase}_${year}`,
    `${displayBase}Now`,
    `The${displayBase}`,
  ];

  const seen = new Set<string>([baseLower]);
  const results: UsernameSuggestion[] = [];

  for (const candidate of candidates) {
    const clippedDisplay = candidate.slice(0, USERNAME_MAX_LENGTH);
    const handle = clippedDisplay.toLowerCase();
    if (handle.length < USERNAME_MIN_LENGTH || handle.length > USERNAME_MAX_LENGTH) continue;
    if (!/^[a-z0-9_]+$/.test(handle)) continue;
    if (RESERVED_USERNAMES.has(handle)) continue;
    if (seen.has(handle) || lowerTaken.has(handle)) continue;

    seen.add(handle);
    results.push({ display: clippedDisplay, handle });
    if (results.length >= 10) break;
  }

  return results;
}

const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/**
 * Generates a readable one-time recovery code (e.g. HD-84K2-9MP7-X3Q9).
 */
export function generateRecoveryCode(): string {
  const bytes = new Uint8Array(12);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const chars = Array.from(bytes, (b) => RECOVERY_ALPHABET[b % RECOVERY_ALPHABET.length]);
  return `HD-${chars.slice(0, 4).join('')}-${chars.slice(4, 8).join('')}-${chars.slice(8, 12).join('')}`;
}

export function normalizeRecoveryCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/**
 * Derives the internal non-public Firebase auth identifier for a username.
 * Never exposed on public profiles or shown in the UI.
 */
export function toInternalAuthIdentifier(username: string): string {
  const clean = normalizeHandle(username);
  return `u.${clean}@hushdrop.app`;
}
