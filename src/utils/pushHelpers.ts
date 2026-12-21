export type PushEventKind =
  | 'new_message'
  | 'reaction'
  | 'response'
  | 'account'
  | 'quiz_attempt'
  | 'hot_seat_answer'
  | 'challenge_response'
  | 'daily_drop'
  | 'achievement'
  | 'circle_invite'
  | 'circle_update'
  | 'test';

export interface SafePushPayload {
  event: PushEventKind;
  title: string;
  body: string;
  url: string;
  tag: string;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Converts a URL-safe base64 VAPID public key into the Uint8Array required by
 * PushManager.subscribe({ applicationServerKey }).
 */
export function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const clean = base64String.trim().replace(/\s+/g, '');
  const padding = '='.repeat((4 - (clean.length % 4)) % 4);
  const base64 = (clean + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw =
    typeof atob === 'function'
      ? atob(base64)
      : Buffer.from(base64, 'base64').toString('binary');
  const buffer = new ArrayBuffer(raw.length);
  const output = new Uint8Array(buffer);
  for (let i = 0; i < raw.length; i += 1) {
    output[i] = raw.charCodeAt(i);
  }
  return output;
}

/**
 * Validates that a notification click destination is strictly a safe same-origin
 * relative path (blocks open redirects, javascript:, data:, and protocol-relative URLs).
 */
export function resolveSafeDestination(rawUrl: unknown, fallback = '/inbox'): string {
  if (typeof rawUrl !== 'string') return fallback;
  const trimmed = rawUrl.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
    return fallback;
  }
  if (/[\r\n\0]/.test(trimmed)) return fallback;
  return trimmed.slice(0, 160);
}

/**
 * Validates a push subscription endpoint URL (must be HTTPS and bounded).
 */
export function isValidPushEndpoint(endpoint: unknown): endpoint is string {
  if (typeof endpoint !== 'string') return false;
  const trimmed = endpoint.trim();
  if (trimmed.length < 16 || trimmed.length > 2048) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' && parsed.hostname.length > 0;
  } catch {
    return false;
  }
}

/**
 * Validates the client-submitted push subscription object before storing in PostgreSQL.
 */
export function validatePushSubscriptionInput(raw: unknown):
  | { ok: true; endpoint: string; p256dh: string; auth: string; deviceLabel: string; userAgent: string }
  | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Invalid push subscription.' };
  }
  const obj = raw as Record<string, unknown>;
  const endpoint = typeof obj.endpoint === 'string' ? obj.endpoint.trim() : '';
  const keys = obj.keys && typeof obj.keys === 'object' ? (obj.keys as Record<string, unknown>) : {};
  const p256dh = typeof keys.p256dh === 'string' ? keys.p256dh.trim() : '';
  const auth = typeof keys.auth === 'string' ? keys.auth.trim() : '';
  const rawLabel = typeof obj.deviceLabel === 'string' ? obj.deviceLabel.trim() : '';
  const rawAgent = typeof obj.userAgent === 'string' ? obj.userAgent.trim() : '';

  if (!isValidPushEndpoint(endpoint)) {
    return { ok: false, error: 'Push endpoint must be a valid HTTPS URL.' };
  }
  if (!/^[A-Za-z0-9\-_+/=]{16,256}$/.test(p256dh)) {
    return { ok: false, error: 'Invalid push encryption key.' };
  }
  if (!/^[A-Za-z0-9\-_+/=]{8,128}$/.test(auth)) {
    return { ok: false, error: 'Invalid push auth secret.' };
  }

  return {
    ok: true,
    endpoint,
    p256dh,
    auth,
    deviceLabel: (rawLabel || 'Browser device').slice(0, 80),
    userAgent: rawAgent.slice(0, 280),
  };
}

/**
 * Builds privacy-safe, generic Web Push payloads with zero sensitive message content
 * and zero anonymous sender identifiers.
 */
export function buildPushPayload(event: PushEventKind, targetId?: string): SafePushPayload {
  const safeId = typeof targetId === 'string' && UUID_RE.test(targetId.trim()) ? targetId.trim() : '';

  switch (event) {
    case 'new_message':
      return {
        event,
        title: 'New anonymous message',
        body: 'Someone just sent you an anonymous message.',
        url: '/inbox',
        tag: 'hushdrop-new-message',
      };
    case 'reaction':
      return {
        event,
        title: 'New reaction',
        body: 'Someone reacted to your message.',
        url: safeId ? `/messages/${safeId}` : '/inbox',
        tag: safeId ? `hushdrop-reaction-${safeId}` : 'hushdrop-reaction',
      };
    case 'response':
      return {
        event,
        title: 'New response',
        body: 'You have received a new response.',
        url: safeId ? `/messages/${safeId}` : '/inbox',
        tag: safeId ? `hushdrop-response-${safeId}` : 'hushdrop-response',
      };
    case 'account':
      return {
        event,
        title: 'Hushdrop account update',
        body: 'There is an important update to your account.',
        url: '/settings',
        tag: 'hushdrop-account-update',
      };
    case 'quiz_attempt':
      return {
        event,
        title: 'New quiz score',
        body: 'Someone just completed your Who Knows Me Better? quiz.',
        url: '/games/quiz',
        tag: 'hushdrop-quiz-attempt',
      };
    case 'hot_seat_answer':
      return {
        event,
        title: 'New Hot Seat answer',
        body: 'Someone just answered your Hot Seat question anonymously.',
        url: '/games/hot-seat',
        tag: 'hushdrop-hot-seat',
      };
    case 'challenge_response':
      return {
        event,
        title: 'New challenge activity',
        body: 'Someone just participated in your HushDrop challenge.',
        url: '/games',
        tag: 'hushdrop-challenge',
      };
    case 'daily_drop':
      return {
        event,
        title: 'Daily Drop is live',
        body: 'A new daily HushDrop challenge is waiting for you.',
        url: '/daily-drop',
        tag: 'hushdrop-daily-drop',
      };
    case 'achievement':
      return {
        event,
        title: 'Achievement unlocked',
        body: 'You just earned a new HushDrop badge.',
        url: '/profile',
        tag: 'hushdrop-achievement',
      };
    case 'circle_invite':
      return {
        event,
        title: 'Circle invite',
        body: 'A friend invited you to join their HushDrop Circle.',
        url: '/circles',
        tag: 'hushdrop-circle-invite',
      };
    case 'circle_update':
      return {
        event,
        title: 'Circle update',
        body: 'Something chaotic just happened in your HushDrop Circle.',
        url: '/circles',
        tag: 'hushdrop-circle-update',
      };
    case 'test':
    default:
      return {
        event: 'test',
        title: 'Hushdrop notifications are active',
        body: 'This device will receive alerts when new activity arrives.',
        url: '/settings#notifications',
        tag: 'hushdrop-test',
      };
  }
}

/**
 * Generates a short human-readable device label from the browser user agent.
 */
export function detectDeviceLabel(userAgent = ''): string {
  const ua = userAgent.toLowerCase();
  let browser = 'Browser';
  if (ua.includes('edg/')) browser = 'Edge';
  else if (ua.includes('opr/') || ua.includes('opera')) browser = 'Opera';
  else if (ua.includes('firefox/')) browser = 'Firefox';
  else if (ua.includes('chrome/') || ua.includes('crios/')) browser = 'Chrome';
  else if (ua.includes('safari/')) browser = 'Safari';

  let os = 'device';
  if (ua.includes('iphone')) os = 'iPhone';
  else if (ua.includes('ipad')) os = 'iPad';
  else if (ua.includes('android')) os = 'Android';
  else if (ua.includes('mac os x') || ua.includes('macintosh')) os = 'Mac';
  else if (ua.includes('windows')) os = 'Windows';
  else if (ua.includes('linux')) os = 'Linux';

  return `${browser} on ${os}`.slice(0, 80);
}

/**
 * Detects whether a browser is iOS Safari (where Web Push requires Home Screen install, iOS 16.4+).
 */
export function isIosSafariWithoutStandalone(userAgent: string, isStandalone: boolean): boolean {
  const isIos = /iphone|ipad|ipod/i.test(userAgent);
  return isIos && !isStandalone;
}
