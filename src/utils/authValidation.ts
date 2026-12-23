export const EMAIL_MAX_LENGTH = 254;
export const PASSWORD_MIN_LENGTH = 6;
export const PASSWORD_MAX_LENGTH = 128;

const SIMPLE_EMAIL_RE = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"']+\.[^\s@<>()[\]\\,;:"']{2,}$/;

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase().slice(0, EMAIL_MAX_LENGTH);
}

export function validateEmailAddress(
  raw: string
): { ok: true; email: string } | { ok: false; error: string } {
  const email = normalizeEmail(raw);
  if (!email) {
    return { ok: false, error: 'Enter your email address.' };
  }
  if (email.length > EMAIL_MAX_LENGTH || !SIMPLE_EMAIL_RE.test(email)) {
    return { ok: false, error: 'Enter a valid email address.' };
  }
  return { ok: true, email };
}

export function validatePasswordPair(
  password: string,
  confirmPassword?: string
): { ok: true } | { ok: false; error: string } {
  if (password.length < PASSWORD_MIN_LENGTH) {
    return { ok: false, error: `Choose a password with at least ${PASSWORD_MIN_LENGTH} characters.` };
  }
  if (password.length > PASSWORD_MAX_LENGTH) {
    return { ok: false, error: `Password must be ${PASSWORD_MAX_LENGTH} characters or fewer.` };
  }
  if (confirmPassword !== undefined && password !== confirmPassword) {
    return { ok: false, error: 'Passwords do not match.' };
  }
  return { ok: true };
}

export function looksLikeEmail(identifier: string): boolean {
  return identifier.includes('@') && identifier.trim().length >= 5 && !identifier.trim().startsWith('@');
}

export function maskEmailAddress(email: string): string {
  const clean = normalizeEmail(email);
  const at = clean.indexOf('@');
  if (at <= 0) return '';
  const local = clean.slice(0, at);
  const domain = clean.slice(at + 1);
  if (local.length <= 2) {
    return `${local[0]}***@${domain}`;
  }
  return `${local.slice(0, 2)}${'*'.repeat(Math.min(4, local.length - 2))}@${domain}`;
}

export interface EmailPreferences {
  accountAlerts: boolean;
  gameInvites: boolean;
  productUpdates: boolean;
  releaseAnnouncements: boolean;
  marketingOptInAt: string | null;
}

export const DEFAULT_EMAIL_PREFERENCES: EmailPreferences = {
  accountAlerts: true,
  gameInvites: true,
  productUpdates: false,
  releaseAnnouncements: false,
  marketingOptInAt: null,
};
