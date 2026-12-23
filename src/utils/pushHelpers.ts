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
  | 'circle_invite_accepted'
  | 'circle_turn'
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
const ROOM_CODE_RE = /^[A-Z0-9]{4,12}$/;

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
 * Builds privacy-safe, branded Web Push payloads with zero sensitive message content
 * and zero anonymous sender identifiers on the lock screen.
 */
export function buildPushPayload(event: PushEventKind, targetId?: string): SafePushPayload {
  const rawTarget = typeof targetId === 'string' ? targetId.trim() : '';
  const safeUuid = UUID_RE.test(rawTarget) ? rawTarget : '';
  const normalizedCode = rawTarget.toUpperCase();
  const safeRoomCode = ROOM_CODE_RE.test(normalizedCode) ? normalizedCode : '';

  switch (event) {
    case 'new_message':
      return {
        event,
        title: 'New Whisper! \u{1F440}',
        body: 'Someone just sent you an anonymous message.',
        url: '/inbox',
        tag: safeUuid ? `hushdrop-new-message-${safeUuid}` : 'hushdrop-new-message',
      };
    case 'reaction':
      return {
        event,
        title: 'New Reaction \u2728',
        body: 'Someone reacted to your message.',
        url: safeUuid ? `/messages/${safeUuid}` : '/inbox',
        tag: safeUuid ? `hushdrop-reaction-${safeUuid}` : 'hushdrop-reaction',
      };
    case 'response':
      return {
        event,
        title: 'New Reply \u{1F4AC}',
        body: 'You have received a new reply.',
        url: safeUuid ? `/messages/${safeUuid}` : '/inbox',
        tag: safeUuid ? `hushdrop-response-${safeUuid}` : 'hushdrop-response',
      };
    case 'account':
      return {
        event,
        title: 'Account Alert \u{1F512}',
        body: 'There is an important security update on your account.',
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
        body: 'Someone just participated in your Whisper challenge.',
        url: '/games',
        tag: 'hushdrop-challenge',
      };
    case 'daily_drop':
      return {
        event,
        title: 'Daily Whisper is live',
        body: 'A new daily Whisper challenge is waiting for you.',
        url: '/daily-drop',
        tag: 'hushdrop-daily-drop',
      };
    case 'achievement':
      return {
        event,
        title: 'Achievement unlocked',
        body: 'You just earned a new Whisper badge.',
        url: '/profile',
        tag: 'hushdrop-achievement',
      };
    case 'circle_invite':
      return {
        event,
        title: 'Game Invitation \u{1F3AE}',
        body: 'Someone invited you to play Truth or Dare.',
        url: safeRoomCode ? `/circles/${safeRoomCode}` : '/notifications',
        tag: safeRoomCode ? `hushdrop-circle-invite-${safeRoomCode}` : 'hushdrop-circle-invite',
      };
    case 'circle_invite_accepted':
      return {
        event,
        title: 'Invite Accepted! \u{1F389}',
        body: 'A friend accepted your Truth or Dare invitation.',
        url: safeRoomCode ? `/circles/${safeRoomCode}` : '/circles',
        tag: safeRoomCode ? `hushdrop-circle-accepted-${safeRoomCode}` : 'hushdrop-circle-accepted',
      };
    case 'circle_turn':
      return {
        event,
        title: 'Your Turn! \u{1F525}',
        body: "It's your turn in Truth or Dare.",
        url: safeRoomCode ? `/circles/${safeRoomCode}` : '/circles',
        tag: safeRoomCode ? `hushdrop-circle-turn-${safeRoomCode}` : 'hushdrop-circle-turn',
      };
    case 'circle_update':
      return {
        event,
        title: 'Truth or Dare Update \u{1F3AE}',
        body: 'Your game room has new activity.',
        url: safeRoomCode ? `/circles/${safeRoomCode}` : '/circles',
        tag: safeRoomCode ? `hushdrop-circle-update-${safeRoomCode}` : 'hushdrop-circle-update',
      };
    case 'test':
    default:
      return {
        event: 'test',
        title: 'Whisper alerts are on! \u{1F514}',
        body: 'This device will get notified even when Whisper is closed.',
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
 * Detects whether a browser is iOS Safari/WebKit (where Web Push requires Home Screen install, iOS 16.4+).
 */
export function isIosSafariWithoutStandalone(userAgent: string, isStandalone: boolean): boolean {
  const isIos = /iphone|ipad|ipod/i.test(userAgent);
  return isIos && !isStandalone;
}

/**
 * Checks and records a dedupe key so duplicate retries within windowMs do not fire repeat alerts.
 */
export function shouldSuppressDuplicatePush(
  cache: Map<string, number>,
  key: string,
  nowMs: number = Date.now(),
  windowMs: number = 10_000
): boolean {
  for (const [k, ts] of cache.entries()) {
    if (nowMs - ts >= windowMs) {
      cache.delete(k);
    }
  }
  const previous = cache.get(key);
  if (typeof previous === 'number' && nowMs - previous < windowMs) {
    return true;
  }
  cache.set(key, nowMs);
  return false;
}

/**
 * Returns honest, platform-specific instructions when notifications are blocked in browser settings.
 */
export function getNotificationSettingsInstructions(userAgent = ''): {
  platform: string;
  steps: string[];
} {
  const ua = userAgent.toLowerCase();
  if (/iphone|ipad|ipod/.test(ua)) {
    return {
      platform: 'iPhone & iPad',
      steps: [
        'Open the iOS Settings app.',
        'Tap Notifications, then select Whisper.',
        'Turn on Allow Notifications.',
      ],
    };
  }
  if (/android/.test(ua)) {
    return {
      platform: 'Android',
      steps: [
        'Tap the lock or settings icon next to the Whisper address bar (or open Android App Info for Whisper).',
        'Select Permissions or Site settings → Notifications.',
        'Switch notifications to Allow, then return here.',
      ],
    };
  }
  if (ua.includes('safari/') && !ua.includes('chrome/') && !ua.includes('edg/')) {
    return {
      platform: 'Safari',
      steps: [
        'Open Safari Settings → Websites → Notifications.',
        'Find Whisper in the list.',
        'Change its permission from Deny to Allow.',
      ],
    };
  }
  return {
    platform: 'Browser settings',
    steps: [
      'Click the lock or tune icon on the left side of the address bar.',
      'Find Notifications and switch it from Block to Allow.',
      'Reload Whisper to finish connecting this device.',
    ],
  };
}

/**
 * Determines whether to display the full "Never Miss a Whisper!" onboarding screen
 * after sign-in without repeating once the user has responded.
 */
export function shouldShowNotificationOnboarding(params: {
  isAuthenticated: boolean;
  hasUsername: boolean;
  onboardingSeen: boolean;
  permission: NotificationPermission | 'unsupported';
  isThisDeviceSubscribed: boolean;
  requiresIosInstall: boolean;
  supported: boolean;
}): boolean {
  if (!params.isAuthenticated || !params.hasUsername) return false;
  if (params.onboardingSeen) return false;
  if (params.isThisDeviceSubscribed) return false;
  if (params.permission === 'granted' || params.permission === 'denied') return false;
  // Show for default permission on supported browsers, OR iOS non-standalone / unsupported devices once so users understand clearly
  return params.permission === 'default' || params.requiresIosInstall || !params.supported;
}

/**
 * Determines whether to display the compact setup banner on Home for existing users
 * who have not yet enabled notifications on this device.
 */
export function shouldShowNotificationBanner(params: {
  isAuthenticated: boolean;
  onboardingOpen: boolean;
  bannerDismissedThisSession: boolean;
  isThisDeviceSubscribed: boolean;
  permission: NotificationPermission | 'unsupported';
  supported: boolean;
  requiresIosInstall: boolean;
}): boolean {
  if (!params.isAuthenticated) return false;
  if (params.onboardingOpen) return false;
  if (params.bannerDismissedThisSession) return false;
  if (params.isThisDeviceSubscribed) return false;
  if (params.permission === 'denied') return false;
  return params.supported || params.requiresIosInstall;
}
