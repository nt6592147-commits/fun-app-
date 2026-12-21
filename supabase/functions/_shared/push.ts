import {
  ApplicationServer,
  importVapidKeys,
  PushMessageError,
  Urgency,
  type ExportedVapidKeys,
  type PushSubscription as WebPushSubscription,
} from 'jsr:@negrel/webpush@0.5.0';
import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { isUuid, sha256Hex } from './cors.ts';

export type PushEventKind = 'new_message' | 'reaction' | 'response' | 'account' | 'test';

export interface SafePushPayload {
  event: PushEventKind;
  title: string;
  body: string;
  url: string;
  tag: string;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(input: string): Uint8Array {
  const clean = input.trim().replace(/\s+/g, '');
  const padding = '='.repeat((4 - (clean.length % 4)) % 4);
  const base64 = (clean + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) {
    out[i] = raw.charCodeAt(i);
  }
  return out;
}

/**
 * Converts standard base64url VAPID public/private keys (e.g. from `npx web-push generate-vapid-keys`)
 * into the JWK format expected by `@negrel/webpush`.
 */
function rawVapidToJwk(publicKeyB64: string, privateKeyB64: string): ExportedVapidKeys | null {
  try {
    const pub = base64UrlToBytes(publicKeyB64);
    const priv = base64UrlToBytes(privateKeyB64);
    if (pub.length !== 65 || pub[0] !== 0x04 || priv.length !== 32) {
      return null;
    }
    const x = bytesToBase64Url(pub.slice(1, 33));
    const y = bytesToBase64Url(pub.slice(33, 65));
    const d = bytesToBase64Url(priv);
    return {
      publicKey: { kty: 'EC', crv: 'P-256', x, y, key_ops: ['verify'], ext: true },
      privateKey: { kty: 'EC', crv: 'P-256', x, y, d, key_ops: ['sign'], ext: true },
    };
  } catch {
    return null;
  }
}

export function getPublicVapidKeyFromEnv(): string {
  const direct = (Deno.env.get('VAPID_PUBLIC_KEY') || '').trim();
  if (direct) return direct;
  const jsonRaw = (Deno.env.get('VAPID_KEYS_JSON') || '').trim();
  if (jsonRaw) {
    try {
      const parsed = JSON.parse(jsonRaw) as ExportedVapidKeys;
      if (parsed?.publicKey?.x && parsed?.publicKey?.y) {
        const x = base64UrlToBytes(parsed.publicKey.x);
        const y = base64UrlToBytes(parsed.publicKey.y);
        if (x.length === 32 && y.length === 32) {
          const raw = new Uint8Array(65);
          raw[0] = 0x04;
          raw.set(x, 1);
          raw.set(y, 33);
          return bytesToBase64Url(raw);
        }
      }
    } catch {
      return '';
    }
  }
  return '';
}

function loadExportedVapidKeys(): ExportedVapidKeys | null {
  const jsonRaw = (Deno.env.get('VAPID_KEYS_JSON') || '').trim();
  if (jsonRaw) {
    try {
      const parsed = JSON.parse(jsonRaw) as ExportedVapidKeys;
      if (parsed?.publicKey && parsed?.privateKey) {
        return parsed;
      }
    } catch {
      return null;
    }
  }
  const pub = (Deno.env.get('VAPID_PUBLIC_KEY') || '').trim();
  const priv = (Deno.env.get('VAPID_PRIVATE_KEY') || '').trim();
  if (pub && priv) {
    return rawVapidToJwk(pub, priv);
  }
  return null;
}

export function isWebPushConfigured(): boolean {
  return Boolean(loadExportedVapidKeys());
}

export function buildPushPayload(event: PushEventKind, targetId?: string): SafePushPayload {
  const safeId = typeof targetId === 'string' && isUuid(targetId) ? targetId.trim() : '';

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

function preferenceAllowsEvent(
  prefs: Record<string, unknown> | null,
  event: PushEventKind
): boolean {
  if (!prefs) return true; // Default enabled if user hasn't customized preferences
  if (prefs.push_enabled === false) return false;
  switch (event) {
    case 'new_message':
      return prefs.notify_new_message !== false;
    case 'reaction':
      return prefs.notify_reaction !== false;
    case 'response':
      return prefs.notify_response !== false;
    case 'account':
      return prefs.notify_account !== false;
    case 'test':
    default:
      return true;
  }
}

export async function dispatchPushNotification(
  adminClient: SupabaseClient,
  input: {
    userId: string;
    event: PushEventKind;
    targetId?: string;
  }
): Promise<{ sent: number; removed: number; skipped?: string }> {
  const exported = loadExportedVapidKeys();
  if (!exported) {
    return { sent: 0, removed: 0, skipped: 'not_configured' };
  }
  if (!isUuid(input.userId)) {
    return { sent: 0, removed: 0, skipped: 'invalid_user' };
  }

  // Per-recipient anti-spam rate limit (max 20 push deliveries/min per user)
  const bucket = await sha256Hex(`push-deliver:${input.userId}`);
  const { data: rl, error: rlErr } = await adminClient.rpc('consume_rate_limit', {
    p_bucket_key: bucket,
    p_max_hits: 20,
    p_window_seconds: 60,
  });
  if (rlErr || (rl?.[0] && !rl[0].allowed)) {
    return { sent: 0, removed: 0, skipped: 'rate_limited' };
  }

  // Respect user's notification preferences
  const { data: prefs } = await adminClient
    .from('notification_preferences')
    .select('push_enabled, notify_new_message, notify_reaction, notify_response, notify_account')
    .eq('user_id', input.userId)
    .maybeSingle();

  if (!preferenceAllowsEvent(prefs as Record<string, unknown> | null, input.event)) {
    return { sent: 0, removed: 0, skipped: 'disabled_by_user' };
  }

  const { data: subs, error: subsErr } = await adminClient
    .from('push_subscriptions')
    .select('id, endpoint, p256dh, auth')
    .eq('user_id', input.userId)
    .limit(20);

  if (subsErr || !subs || subs.length === 0) {
    return { sent: 0, removed: 0, skipped: 'no_subscriptions' };
  }

  const contact = (Deno.env.get('VAPID_SUBJECT') || 'mailto:support@hushdrop.app').trim();
  const vapidKeys = await importVapidKeys(exported);
  const appServer = await ApplicationServer.new({
    contactInformation: contact,
    vapidKeys,
  });

  const payload = JSON.stringify(buildPushPayload(input.event, input.targetId));
  let sent = 0;
  const expiredIds: string[] = [];

  await Promise.all(
    subs.map(async (row) => {
      try {
        const sub: WebPushSubscription = {
          endpoint: String(row.endpoint),
          keys: {
            p256dh: String(row.p256dh),
            auth: String(row.auth),
          },
        };
        const subscriber = appServer.subscribe(sub);
        await subscriber.pushTextMessage(payload, {
          urgency: input.event === 'new_message' ? Urgency.High : Urgency.Normal,
          ttl: 86_400,
        });
        sent += 1;
      } catch (err) {
        if (err instanceof PushMessageError && (err.isGone() || err.response.status === 404)) {
          expiredIds.push(String(row.id));
        }
      }
    })
  );

  if (expiredIds.length > 0) {
    await adminClient.from('push_subscriptions').delete().in('id', expiredIds);
  }

  return { sent, removed: expiredIds.length };
}
