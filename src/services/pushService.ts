import { callTrustedBackend, isSupabaseConfigured } from '../lib/supabase';
import type { NotificationPreferences, PushSubscriptionRecord } from '../types';
import {
  detectDeviceLabel,
  isIosSafariWithoutStandalone,
  urlBase64ToUint8Array,
  type PushEventKind,
} from '../utils/pushHelpers';

const PROMPT_DISMISSED_KEY = 'hushdrop_push_prompt_dismissed';

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  pushEnabled: true,
  notifyNewMessage: true,
  notifyReaction: true,
  notifyResponse: true,
  notifyAccount: true,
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
      reason: 'On iPhone and iPad, add Hushdrop to your Home Screen first to enable notifications.',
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
        ? 'This browser does not support Web Push notifications.'
        : 'Push notifications require HTTPS.',
    };
  }

  return {
    supported: true,
    permission: Notification.permission,
    requiresIosInstall: false,
  };
}

export function wasPushPromptDismissed(): boolean {
  try {
    return localStorage.getItem(PROMPT_DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

export function dismissPushPrompt(): void {
  try {
    localStorage.setItem(PROMPT_DISMISSED_KEY, '1');
  } catch {
    // Ignore storage issues
  }
}

async function getActiveVapidPublicKey(): Promise<string> {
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
  throw new Error('App service worker is not active yet. Build and open Hushdrop over HTTPS to enable push notifications.');
}

export async function subscribeCurrentDevice(): Promise<PushSubscriptionRecord> {
  const support = getPushSupportInfo();
  if (!support.supported) {
    throw new Error(support.reason || 'Push notifications are not supported on this device.');
  }
  if (!isSupabaseConfigured) {
    throw new Error('Supabase must be configured before enabling push notifications.');
  }

  if (Notification.permission === 'denied') {
    throw new Error('Notifications are blocked in your browser settings. Allow notifications for this site to turn them on.');
  }

  const publicKey = await getActiveVapidPublicKey();
  if (!publicKey) {
    throw new Error('Push notifications are not configured on the server yet (missing VAPID public key).');
  }

  const permission =
    Notification.permission === 'granted'
      ? 'granted'
      : await Notification.requestPermission();

  if (permission !== 'granted') {
    dismissPushPrompt();
    throw new Error('Notification permission was not granted.');
  }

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
