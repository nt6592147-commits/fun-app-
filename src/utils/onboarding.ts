const STORAGE_PREFIX = 'hushdrop_intro_seen_';

export type IntroKey =
  | 'platform_tour'
  | 'circles'
  | 'truth_or_dare'
  | 'hot_seat'
  | 'this_or_that'
  | 'guess_who'
  | 'complete_sentence'
  | 'quiz'
  | 'rate_me';

export interface IntroStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

export function getIntroStorageKey(key: IntroKey): string {
  return `${STORAGE_PREFIX}${key}`;
}

export function hasSeenIntro(key: IntroKey, storage?: IntroStorageLike | null): boolean {
  const target = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!target) return false;
  try {
    return target.getItem(getIntroStorageKey(key)) === '1';
  } catch {
    return false;
  }
}

export function markIntroSeen(key: IntroKey, storage?: IntroStorageLike | null): void {
  const target = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!target) return;
  try {
    target.setItem(getIntroStorageKey(key), '1');
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
}

export function resetIntroSeen(key: IntroKey, storage?: IntroStorageLike | null): void {
  const target = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!target || typeof target.removeItem !== 'function') return;
  try {
    target.removeItem(getIntroStorageKey(key));
  } catch {
    // Ignore storage errors
  }
}

export function shouldAutoStartSkipIntro(search = ''): boolean {
  if (!search) return false;
  try {
    const params = new URLSearchParams(search);
    return params.get('autostart') === '1';
  } catch {
    return false;
  }
}
