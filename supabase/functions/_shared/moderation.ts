export const MESSAGE_MAX_LENGTH = 500;

const RESERVED_USERNAMES = new Set([
  'admin',
  'administrator',
  'api',
  'app',
  'auth',
  'dashboard',
  'help',
  'hushdrop',
  'inbox',
  'login',
  'logout',
  'messages',
  'moderation',
  'notifications',
  'onboarding',
  'privacy',
  'profile',
  'register',
  'safety',
  'settings',
  'signup',
  'support',
  'terms',
]);

const BLOCKED_PHRASES = [
  'kill yourself',
  'kys',
  'i will kill you',
  'i will hurt you',
  'doxx you',
  'send nudes',
];

const PROFANITY_TERMS = ['fuck', 'shit', 'bitch', 'asshole', 'bastard', 'slut', 'whore', 'cunt'];

export function sanitizeText(raw: string): string {
  return raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/[<>]/g, '')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

export function validateUsername(raw: string): { valid: boolean; normalized: string; error?: string } {
  const normalized = raw.trim().replace(/^@+/, '').toLowerCase().replace(/[^a-z0-9_]/g, '');
  if (normalized.length < 3) {
    return { valid: false, normalized, error: 'Username must be at least 3 characters.' };
  }
  if (normalized.length > 24) {
    return { valid: false, normalized, error: 'Username must be 24 characters or fewer.' };
  }
  if (!/^[a-z0-9_]+$/.test(normalized)) {
    return { valid: false, normalized, error: 'Use only letters, numbers, and underscores.' };
  }
  if (RESERVED_USERNAMES.has(normalized)) {
    return { valid: false, normalized, error: 'That username is reserved. Try another one.' };
  }
  return { valid: true, normalized };
}

export function moderateMessageInput(
  raw: string,
  extraBlockedTerms: string[] = []
): { allowed: boolean; sanitized: string; flagged: boolean; reason?: string } {
  const sanitized = sanitizeText(raw);
  if (sanitized.length === 0) {
    return { allowed: false, sanitized, flagged: false, reason: 'Please write a message first.' };
  }
  if (sanitized.length > MESSAGE_MAX_LENGTH) {
    return {
      allowed: false,
      sanitized,
      flagged: false,
      reason: `Messages must be ${MESSAGE_MAX_LENGTH} characters or fewer.`,
    };
  }

  const lower = sanitized.toLowerCase();
  if (BLOCKED_PHRASES.some((phrase) => lower.includes(phrase))) {
    return {
      allowed: false,
      sanitized,
      flagged: true,
      reason: 'This message violates our safety guidelines.',
    };
  }

  if (PROFANITY_TERMS.some((term) => new RegExp(`\\b${term}\\b`, 'i').test(lower))) {
    return {
      allowed: false,
      sanitized,
      flagged: true,
      reason: 'Please keep your message respectful.',
    };
  }

  if (extraBlockedTerms.some((term) => term.trim().length >= 2 && lower.includes(term.trim().toLowerCase()))) {
    return {
      allowed: false,
      sanitized,
      flagged: true,
      reason: 'This message contains a word blocked by the recipient.',
    };
  }

  const urlCount = (sanitized.match(/https?:\/\/|www\./gi) || []).length;
  if (urlCount >= 3 || /(.)\1{9,}/.test(sanitized)) {
    return {
      allowed: false,
      sanitized,
      flagged: true,
      reason: 'This message looks like spam and was not sent.',
    };
  }

  return { allowed: true, sanitized, flagged: false };
}

export function formatBaseDisplay(raw: string): string {
  const clean = raw.trim().replace(/^@+/, '').replace(/[^a-zA-Z0-9_]/g, '');
  if (!clean) return 'User';
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

export function generateSuggestions(raw: string, taken: Set<string> = new Set()): { display: string; handle: string }[] {
  const base = formatBaseDisplay(raw);
  const cleanLower = base.toLowerCase().replace(/[^a-z0-9_]/g, '');
  if (cleanLower.length < 2) return [];

  const candidates = [
    `${base}01`,
    `${base}_21`,
    `Its${base}`,
    `${base}X`,
    `Real${base}`,
    `${base}Vibes`,
    `Hey${base}`,
    `${base}247`,
    `${base}Official`,
    `${base}_2026`,
  ];

  const seen = new Set<string>();
  const results: { display: string; handle: string }[] = [];

  for (const display of candidates) {
    const handle = display.toLowerCase().replace(/[^a-z0-9_]/g, '');
    if (handle.length < 3 || handle.length > 24) continue;
    if (handle === cleanLower || taken.has(handle) || seen.has(handle)) continue;
    if (RESERVED_USERNAMES.has(handle)) continue;
    seen.add(handle);
    results.push({ display, handle });
  }

  return results;
}
