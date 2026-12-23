import { callTrustedBackend, isSupabaseConfigured } from '../lib/supabase';
import type { NotificationPreferences, PushSubscriptionRecord } from '../types';
import {
  detectDeviceLabel,
  isIosSafariWithoutStandalone,
  urlBase64ToUint8Array,
  type PushEventKind,
} from '../utils/pushHelpers';

const PROMPT_DISMISSED_KEY = 'hushdrop_push_prompt_dismissed';
const ONBOARDING_SEEN_PREFIX = 'hushdrop_push_onboarding_seen_';
const OPTED_OUT_PREFIX = 'hushdrop_push_opted_out_';
const BANNER_DISMISSED_SESSION_KEY = 'hushdrop_push_banner_dismissed_session';

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  pushEnabled: true,
  notifyNewMessage: true,
  notifyReaction: true,
  notifyResponse: true,
  notifyAccount: true,
  notifyGameActivity: true,
};

export interface PushSupportInfo {
  supported: boolean;
  permission: NotificationPermission | 'unsupported';
  requiresIosInstall: boolean;
  reason?: string;
}

function mapDeviceRow(row: Record<string, unknown>): PushSubscriptionRecord {
  return {
    id: String(row.id || ''),
    userId: String(row.user_id || ''),
    endpoint: String(row.endpoint || ''),
    deviceLabel: String(row.device_label || 'Browser device'),
    createdAt: row.created_at ? new Date(String(row.created_at)) : new Date(),
    updatedAt: row.updated_at ? new Date(String(row.updated_at)) : new Date(),
  };
}

function mapPreferencesRow(row: Record<string, unknown> | undefined): NotificationPreferences {
  if (!row) return { ...DEFAULT_NOTIFICATION_PREFERENCES };
  return {
    pushEnabled: row.push_enabled !== false,
    notifyNewMessage: row.notify_new_message !== false,
    notifyReaction: row.notify_reaction !== false,
    notifyResponse: row.notify_response !== false,
    notifyAccount: row.notify_account !== false,
    notifyGameActivity: row.notify_game_activity !== false,
  };
}

export function getPushSupportInfo(): PushSupportInfo {
  if (typeof window === 'undefined') {
    return { supported: false, permission: 'unsupported', requiresIosInstall: false };
  }
  const isStandalone =
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true;
  const requiresIosInstall = isIosSafariWithoutStandalone(window.navigator.userAgent || '', isStandalone);

  if (requiresIosInstall) {
    return {
      supported: false,
      permission: 'Notification' in window ? Notification.permission : 'unsupported',
      requiresIosInstall: true,
      reason: 'On iPhone and iPad, install Whisper on your Home Screen first so Web Push alerts can work.',
    };
  }

  const supported =
    'Notification' in window &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    window.isSecureContext;

  if (!supported) {
    return {
      supported: false,
      permission: 'unsupported',
      requiresIosInstall: false,
      reason: window.isSecureContext
        ? 'This browser does not support Web Push notifications. Try Chrome, Edge, Firefox, or Safari 16.4+.'
        : 'Push notifications require a secure HTTPS connection.',
    };
  }

  return {
    supported: true,
    permission: Notification.permission,
    requiresIosInstall: false,
  };
}

export function hasSeenNotificationOnboarding(userId: string): boolean {
  try {
    return localStorage.getItem(`${ONBOARDING_SEEN_PREFIX}${userId}`) === '1';
  } catch {
    return false;
  }
}

export function markNotificationOnboardingSeen(userId: string): void {
  try {
    localStorage.setItem(`${ONBOARDING_SEEN_PREFIX}${userId}`, '1');
  } catch {
    // Ignore storage issues
  }
}

export function isDeviceOptedOutByUser(userId: string): boolean {
  try {
    return localStorage.getItem(`${OPTED_OUT_PREFIX}${userId}`) === '1';
  } catch {
    return false;
  }
}

export function setDeviceOptedOutByUser(userId: string, optedOut: boolean): void {
  try {
    if (optedOut) {
      localStorage.setItem(`${OPTED_OUT_PREFIX}${userId}`, '1');
    } else {
      localStorage.removeItem(`${OPTED_OUT_PREFIX}${userId}`);
    }
  } catch {
    // Ignore storage issues
  }
}

export function wasPushPromptDismissed(): boolean {
  try {
    return sessionStorage.getItem(BANNER_DISMISSED_SESSION_KEY) === '1';
  } catch {
    return false;
  }
}

export function dismissPushPrompt(): void {
  try {
    sessionStorage.setItem(BANNER_DISMISSED_SESSION_KEY, '1');
    localStorage.setItem(PROMPT_DISMISSED_KEY, '1');
  } catch {
    // Ignore storage issues
  }
}

export async function getActiveVapidPublicKey(): Promise<string> {
  const fromEnv = String(import.meta.env.VITE_VAPID_PUBLIC_KEY || '').trim();
  if (fromEnv && !/^(YOUR_|MY_|<)/i.test(fromEnv)) {
    return fromEnv;
  }
  if (!isSupabaseConfigured) return '';
  try {
    const res = await callTrustedBackend<{ configured?: boolean; publicKey?: string }>({
      functionName: 'send-push',
      apiPath: '/api/push',
      body: { action: 'config' },
    });
    if (res.ok && res.data.configured && res.data.publicKey) {
      return res.data.publicKey;
    }
  } catch {
    // Leave blank when unconfigured
  }
  return '';
}

export async function getCurrentBrowserEndpoint(): Promise<string | null> {
  const support = getPushSupportInfo();
  if (!support.supported) return null;
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg) return null;
    const sub = await reg.pushManager.getSubscription();
    return sub?.endpoint || null;
  } catch {
    return null;
  }
}

async function getReadyServiceWorker(): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration();
  if (existing) {
    return navigator.serviceWorker.ready;
  }
  throw new Error('Whisper background service is still starting up. Refresh the page and try again.');
}

async function registerExistingOrNewSubscription(publicKey: string): Promise<PushSubscriptionRecord> {
  const registration = await getReadyServiceWorker();
  let subscription = await registration.pushManager.getSubscription();

  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey),
    });
  }

  const json = subscription.toJSON();
  if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
    throw new Error('Browser returned an incomplete push subscription. Try disabling and re-enabling notifications.');
  }
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const deviceLabel = detectDeviceLabel(ua);

  const res = await callTrustedBackend<{ ok: boolean; subscription?: Record<string, unknown> }>({
    functionName: 'send-push',
    apiPath: '/api/push',
    body: {
      action: 'subscribe',
      subscription: {
        endpoint: json.endpoint,
        keys: {
          p256dh: json.keys.p256dh,
          auth: json.keys.auth,
        },
      },
      deviceLabel,
      userAgent: ua.slice(0, 280),
    },
  });

  if (!res.ok || !res.data.subscription) {
    throw new Error(res.data.error || 'Could not save this device for notifications.');
  }

  return mapDeviceRow(res.data.subscription);
}

/**
 * Explicitly enables push notifications after a user taps "Enable Notifications".
 * Requests browser permission ONLY when permission is 'default'.
 */
export async function subscribeCurrentDevice(userId?: string): Promise<PushSubscriptionRecord> {
  const support = getPushSupportInfo();
  if (!support.supported) {
    throw new Error(support.reason || 'Push notifications are not supported on this device.');
  }
  if (!isSupabaseConfigured) {
    throw new Error('Supabase must be configured before enabling push notifications.');
  }

  if (Notification.permission === 'denied') {
    throw new Error('Notifications are blocked in your browser settings. Follow the steps below to allow them.');
  }

  const publicKey = await getActiveVapidPublicKey();
  if (!publicKey) {
    throw new Error('Push notifications are not configured on the server yet (missing VAPID public key).');
  }

  const permission =
    Notification.permission === 'granted'
      ? 'granted'
      : await Notification.requestPermission();

  if (userId) {
    markNotificationOnboardingSeen(userId);
  }

  if (permission !== 'granted') {
    dismissPushPrompt();
    throw new Error('Notification permission was not granted.');
  }

  if (userId) {
    setDeviceOptedOutByUser(userId, false);
  }

  return registerExistingOrNewSubscription(publicKey);
}

/**
 * Silently registers/syncs this device when browser permission is ALREADY granted,
 * without showing any permission popup or disturbing the active user session.
 */
export async function syncPushSubscriptionIfGranted(userId: string): Promise<PushSubscriptionRecord | null> {
  if (!userId || !isSupabaseConfigured) return null;
  if (isDeviceOptedOutByUser(userId)) return null;
  const support = getPushSupportInfo();
  if (!support.supported || support.permission !== 'granted') return null;

  try {
    const publicKey = await getActiveVapidPublicKey();
    if (!publicKey) return null;
    const saved = await registerExistingOrNewSubscription(publicKey);
    markNotificationOnboardingSeen(userId);
    return saved;
  } catch {
    return null;
  }
}

export async function unsubscribeCurrentDevice(): Promise<void> {
  const support = getPushSupportInfo();
  if (!support.supported) return;

  try {
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = reg ? await reg.pushManager.getSubscription() : null;
    const endpoint = sub?.endpoint || '';

    if (endpoint && isSupabaseConfigured) {
      await callTrustedBackend<{ ok: boolean }>({
        functionName: 'send-push',
        apiPath: '/api/push',
        body: { action: 'unsubscribe', endpoint },
      }).catch(() => {});
    }

    if (sub) {
      await sub.unsubscribe().catch(() => {});
    }
  } catch {
    // Non-blocking cleanup
  }
}

export async function removeRegisteredDevice(subscriptionId: string, endpoint?: string): Promise<void> {
  if (!isSupabaseConfigured) return;
  const res = await callTrustedBackend<{ ok: boolean }>({
    functionName: 'send-push',
    apiPath: '/api/push',
    body: { action: 'unsubscribe', subscriptionId },
  });
  if (!res.ok) {
    throw new Error(res.data.error || 'Could not remove device.');
  }
  const currentEndpoint = await getCurrentBrowserEndpoint();
  if (endpoint && currentEndpoint === endpoint) {
    const reg = await navigator.serviceWorker.getRegistration().catch(() => undefined);
    const sub = await reg?.pushManager.getSubscription().catch(() => null);
    await sub?.unsubscribe().catch(() => {});
  }
}

export async function listRegisteredDevices(): Promise<PushSubscriptionRecord[]> {
  if (!isSupabaseConfigured) return [];
  const res = await callTrustedBackend<{ devices?: Record<string, unknown>[] }>({
    functionName: 'send-push',
    apiPath: '/api/push',
    body: { action: 'list-devices' },
  });
  if (!res.ok) {
    return [];
  }
  return (res.data.devices || []).map(mapDeviceRow);
}

export async function fetchNotificationPreferences(): Promise<NotificationPreferences> {
  if (!isSupabaseConfigured) return { ...DEFAULT_NOTIFICATION_PREFERENCES };
  const res = await callTrustedBackend<{ preferences?: Record<string, unknown> }>({
    functionName: 'send-push',
    apiPath: '/api/push',
    body: { action: 'get-preferences' },
  });
  if (!res.ok) {
    return { ...DEFAULT_NOTIFICATION_PREFERENCES };
  }
  return mapPreferencesRow(res.data.preferences);
}

export async function saveNotificationPreferences(
  prefs: NotificationPreferences
): Promise<NotificationPreferences> {
  const res = await callTrustedBackend<{ ok: boolean; preferences?: Record<string, unknown> }>({
    functionName: 'send-push',
    apiPath: '/api/push',
    body: {
      action: 'update-preferences',
      ...prefs,
    },
  });
  if (!res.ok) {
    throw new Error(res.data.error || 'Could not save notification preferences.');
  }
  return mapPreferencesRow(res.data.preferences);
}

export async function triggerSelfPushEvent(
  event: Exclude<PushEventKind, 'new_message'>,
  targetId?: string
): Promise<{ sent: number; removed: number; skipped?: string }> {
  if (!isSupabaseConfigured) return { sent: 0, removed: 0, skipped: 'not_configured' };
  const res = await callTrustedBackend<{
    ok: boolean;
    sent?: number;
    removed?: number;
    skipped?: string;
  }>({
    functionName: 'send-push',
    apiPath: '/api/push',
    body: { action: 'notify', event, targetId },
  });
  if (!res.ok) {
    throw new Error(res.data.error || 'Could not send notification.');
  }
  return {
    sent: Number(res.data.sent || 0),
    removed: Number(res.data.removed || 0),
    skipped: res.data.skipped,
  };
}
