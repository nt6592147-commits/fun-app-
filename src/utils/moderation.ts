export const MESSAGE_MIN_LENGTH = 1;
export const MESSAGE_MAX_LENGTH = 500;
export const USERNAME_MIN_LENGTH = 3;
export const USERNAME_MAX_LENGTH = 24;
export const USERNAME_REGEX = /^[a-z0-9_]+$/;

export const RESERVED_USERNAMES = new Set([
  'admin',
  'administrator',
  'api',
  'app',
  'auth',
  'circle',
  'circles',
  'dashboard',
  'daily_drop',
  'dailydrop',
  'discover',
  'explore',
  'faq',
  'games',
  'help',
  'home',
  'hot_seat',
  'hotseat',
  'inbox',
  'join',
  'login',
  'messages',
  'moderation',
  'notifications',
  'onboarding',
  'play',
  'poll',
  'privacy',
  'profile',
  'quiz',
  'rate',
  'register',
  'responses',
  'safety',
  'sentence',
  'sentences',
  'settings',
  'signup',
  'support',
  'terms',
  'truth_or_dare',
  'username',
]);

const SEVERE_BLOCK_TERMS = [
  'kill yourself',
  'kys',
  'go die',
  'doxx',
  'swat you',
  'i know where you live',
];

const PROFANITY_TERMS = [
  'fuck',
  'shit',
  'bitch',
  'asshole',
  'bastard',
  'slut',
  'whore',
  'idiot',
  'stupid loser',
];

export interface ModerationResult {
  allowed: boolean;
  sanitized: string;
  flagged: boolean;
  reason?: string;
}

export function sanitizeText(raw: string): string {
  return raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/[<>]/g, '')
    .replace(/\r\n/g, '\n')
    .trim();
}

export function normalizeForModeration(text: string): string {
  return text
    .toLowerCase()
    .replace(/[@4]/g, 'a')
    .replace(/3/g, 'e')
    .replace(/[1!]/g, 'i')
    .replace(/0/g, 'o')
    .replace(/[$5]/g, 's')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function countUrls(text: string): number {
  const matches = text.match(/https?:\/\/\S+|www\.\S+/gi);
  return matches ? matches.length : 0;
}

export function hasRepeatedCharSpam(text: string): boolean {
  return /(.)\1{9,}/.test(text);
}

export function hasRepeatedWordSpam(text: string): boolean {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length < 8) return false;
  const counts = new Map<string, number>();
  for (const word of words) {
    counts.set(word, (counts.get(word) || 0) + 1);
  }
  const highest = Math.max(...counts.values());
  return highest / words.length >= 0.7;
}

export function containsBlockedKeyword(text: string, blockedTags: string[]): string | null {
  const lower = text.toLowerCase();
  for (const tag of blockedTags) {
    const clean = tag.trim().toLowerCase();
    if (clean.length >= 2 && lower.includes(clean)) {
      return tag;
    }
  }
  return null;
}

export function moderateMessageInput(raw: string, blockedTags: string[] = []): ModerationResult {
  const sanitized = sanitizeText(raw);

  if (sanitized.length < MESSAGE_MIN_LENGTH) {
    return {
      allowed: false,
      sanitized,
      flagged: false,
      reason: 'Please write a message before sending.',
    };
  }

  if (sanitized.length > MESSAGE_MAX_LENGTH) {
    return {
      allowed: false,
      sanitized: sanitized.slice(0, MESSAGE_MAX_LENGTH),
      flagged: false,
      reason: `Messages must be ${MESSAGE_MAX_LENGTH} characters or fewer.`,
    };
  }

  if (countUrls(sanitized) > 2) {
    return {
      allowed: false,
      sanitized,
      flagged: true,
      reason: 'Messages with too many links are blocked as spam.',
    };
  }

  if (hasRepeatedCharSpam(sanitized) || hasRepeatedWordSpam(sanitized)) {
    return {
      allowed: false,
      sanitized,
      flagged: true,
      reason: 'This message looks like spam. Try rephrasing.',
    };
  }

  const normalized = normalizeForModeration(sanitized);

  for (const severe of SEVERE_BLOCK_TERMS) {
    if (normalized.includes(severe)) {
      return {
        allowed: false,
        sanitized,
        flagged: true,
        reason: 'This message violates our safety guidelines and cannot be sent.',
      };
    }
  }

  const matchedTag = containsBlockedKeyword(sanitized, blockedTags);
  if (matchedTag) {
    return {
      allowed: false,
      sanitized,
      flagged: true,
      reason: 'This message includes a word filtered by the recipient.',
    };
  }

  const hasMildProfanity = PROFANITY_TERMS.some((term) => {
    const pattern = new RegExp(`\\b${term.replace(/\s+/g, '\\s+')}\\b`, 'i');
    return pattern.test(normalized);
  });

  if (hasMildProfanity) {
    return {
      allowed: false,
      sanitized,
      flagged: true,
      reason: 'Please keep anonymous messages respectful and free of harassment or profanity.',
    };
  }

  return {
    allowed: true,
    sanitized,
    flagged: false,
  };
}

export function validateUsername(raw: string): { valid: boolean; normalized: string; error?: string } {
  const trimmed = raw.trim();
  if (trimmed && !trimmed.startsWith('@') && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    return {
      valid: false,
      normalized: trimmed.toLowerCase().slice(0, USERNAME_MAX_LENGTH),
      error: 'Use a username, not an email address.',
    };
  }
  const normalized = trimmed.toLowerCase().replace(/^@+/, '');
  if (normalized.length < USERNAME_MIN_LENGTH) {
    return {
      valid: false,
      normalized,
      error: `Username must be at least ${USERNAME_MIN_LENGTH} characters.`,
    };
  }
  if (normalized.length > USERNAME_MAX_LENGTH) {
    return {
      valid: false,
      normalized,
      error: `Username must be ${USERNAME_MAX_LENGTH} characters or fewer.`,
    };
  }
  if (!USERNAME_REGEX.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: 'Use only letters, numbers, and underscores.',
    };
  }
  if (RESERVED_USERNAMES.has(normalized)) {
    return {
      valid: false,
      normalized,
      error: 'That username is reserved. Please pick another.',
    };
  }
  return { valid: true, normalized };
}

export function isValidHttpUrl(url: string): boolean {
  if (!url) return false;
  if (url.startsWith('/')) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
