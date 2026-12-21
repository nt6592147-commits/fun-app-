import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import {
  corsHeaders,
  isUuid,
  jsonResponse,
  readJsonBody,
  sha256Hex,
  timingSafeEqualStr,
} from '../_shared/cors.ts';
import {
  dispatchPushNotification,
  getPublicVapidKeyFromEnv,
  isWebPushConfigured,
  type PushEventKind,
} from '../_shared/push.ts';

const ALLOWED_SELF_EVENTS = new Set<PushEventKind>(['reaction', 'response', 'account', 'test']);
const ALLOWED_INTERNAL_EVENTS = new Set<PushEventKind>([
  'new_message',
  'reaction',
  'response',
  'account',
]);

function isValidEndpoint(endpoint: string): boolean {
  if (endpoint.length < 16 || endpoint.length > 2048) return false;
  try {
    const parsed = new URL(endpoint);
    return parsed.protocol === 'https:' && parsed.hostname.length > 0;
  } catch {
    return false;
  }
}

function formatPushDbError(err: unknown, fallback: string): string {
  const code =
    err && typeof err === 'object' && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  const msg =
    err && typeof err === 'object' && 'message' in err && typeof (err as { message?: unknown }).message === 'string'
      ? String((err as { message: string }).message)
      : '';

  if (
    code === 'PGRST205' ||
    code === '42P01' ||
    /could not find the table 'public\.(push_subscriptions|notification_preferences)'|relation "public\.(push_subscriptions|notification_preferences)" does not exist/i.test(
      msg
    )
  ) {
    return 'Push notification tables are not set up yet. Apply supabase/migrations/0006_push_notifications.sql in your Supabase SQL Editor and try again.';
  }
  if (code === '42501') {
    return 'Database setup is missing table permissions for push notifications. Re-apply supabase/migrations/0006_push_notifications.sql in your Supabase SQL Editor.';
  }
  if (code === '23503') {
    return 'Your account profile is missing in the database. Sign out, log back in, and try again.';
  }
  return fallback;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed.' }, 405);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ error: 'Service is not configured yet.' }, 503);
  }

  const parsedBody = await readJsonBody(req);
  if (!parsedBody.ok) {
    return jsonResponse({ error: parsedBody.error }, parsedBody.status);
  }
  const body = parsedBody.data;
  const action = typeof body.action === 'string' ? body.action : '';

  // Public VAPID key config (never returns private key or secrets)
  if (action === 'config') {
    return jsonResponse({
      configured: isWebPushConfigured(),
      publicKey: getPublicVapidKeyFromEnv(),
    });
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  try {
    // Trusted server-to-server dispatch (for DB webhooks / internal Edge Functions)
    if (action === 'dispatch') {
      const dispatchSecret = (Deno.env.get('PUSH_DISPATCH_SECRET') || '').trim();
      const providedSecret = (req.headers.get('x-hushdrop-push-secret') || '').trim();
      const authHeader = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '').trim();
      const secretValid = Boolean(dispatchSecret && providedSecret && timingSafeEqualStr(dispatchSecret, providedSecret));
      const serviceValid = Boolean(serviceRoleKey && authHeader && timingSafeEqualStr(serviceRoleKey, authHeader));

      if (!secretValid && !serviceValid) {
        return jsonResponse({ error: 'Unauthorized dispatch request.' }, 401);
      }

      const targetUserId = typeof body.userId === 'string' ? body.userId.trim() : '';
      const event = typeof body.event === 'string' ? (body.event as PushEventKind) : 'new_message';
      const targetId = typeof body.targetId === 'string' ? body.targetId.trim() : undefined;

      if (!isUuid(targetUserId) || !ALLOWED_INTERNAL_EVENTS.has(event)) {
        return jsonResponse({ error: 'Invalid push dispatch request.' }, 400);
      }

      const result = await dispatchPushNotification(adminClient, {
        userId: targetUserId,
        event,
        targetId,
      });
      return jsonResponse({ ok: true, ...result });
    }

    // All remaining actions strictly require an authenticated user JWT
    const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '').trim();
    if (!token) {
      return jsonResponse({ error: 'Authentication required.' }, 401);
    }

    const { data: authData, error: userErr } = await adminClient.auth.getUser(token);
    if (userErr || !authData.user) {
      return jsonResponse({ error: 'Invalid or expired session.' }, 401);
    }
    const userId = authData.user.id;

    // Rate-limit authenticated push management per user
    const rlBucket = await sha256Hex(`push-api:${userId}`);
    const { data: rl } = await adminClient.rpc('consume_rate_limit', {
      p_bucket_key: rlBucket,
      p_max_hits: 30,
      p_window_seconds: 60,
    });
    if (rl?.[0] && !rl[0].allowed) {
      const retrySec = Math.max(1, Number(rl[0].retry_after_sec || 60));
      return jsonResponse(
        { error: 'Too many requests. Please wait a moment and try again.' },
        429,
        { 'Retry-After': String(retrySec) }
      );
    }

    if (action === 'subscribe') {
      const sub = body.subscription && typeof body.subscription === 'object'
        ? (body.subscription as Record<string, unknown>)
        : {};
      const endpoint = typeof sub.endpoint === 'string' ? sub.endpoint.trim() : '';
      const keys = sub.keys && typeof sub.keys === 'object'
        ? (sub.keys as Record<string, unknown>)
        : {};
      const p256dh = typeof keys.p256dh === 'string' ? keys.p256dh.trim() : '';
      const auth = typeof keys.auth === 'string' ? keys.auth.trim() : '';
      const deviceLabel = typeof body.deviceLabel === 'string' && body.deviceLabel.trim()
        ? body.deviceLabel.trim().slice(0, 80)
        : 'Browser device';
      const userAgent = typeof body.userAgent === 'string' ? body.userAgent.trim().slice(0, 280) : '';

      if (
        !isValidEndpoint(endpoint) ||
        !/^[A-Za-z0-9\-_+/=]{16,256}$/.test(p256dh) ||
        !/^[A-Za-z0-9\-_+/=]{8,128}$/.test(auth)
      ) {
        return jsonResponse({ error: 'Invalid push subscription details.' }, 400);
      }

      // Remove any previous association for this exact browser endpoint (e.g. account switch)
      const { error: deleteErr } = await adminClient
        .from('push_subscriptions')
        .delete()
        .eq('endpoint', endpoint)
        .neq('user_id', userId);
      if (deleteErr) {
        console.error('[send-push/subscribe-cleanup]', deleteErr.code, deleteErr.message);
        return jsonResponse(
          { error: formatPushDbError(deleteErr, 'Could not save notification subscription.') },
          500
        );
      }

      const { data, error } = await adminClient
        .from('push_subscriptions')
        .upsert(
          {
            user_id: userId,
            endpoint,
            p256dh,
            auth,
            device_label: deviceLabel,
            user_agent: userAgent,
          },
          { onConflict: 'endpoint' }
        )
        .select('id, user_id, endpoint, device_label, created_at, updated_at')
        .single();

      if (error || !data) {
        if (error) console.error('[send-push/subscribe]', error.code, error.message);
        return jsonResponse(
          { error: formatPushDbError(error, 'Could not save notification subscription.') },
          500
        );
      }
      return jsonResponse({ ok: true, subscription: data });
    }

    if (action === 'unsubscribe') {
      const subscriptionId = typeof body.subscriptionId === 'string' ? body.subscriptionId.trim() : '';
      const endpoint = typeof body.endpoint === 'string' ? body.endpoint.trim() : '';

      if (subscriptionId && isUuid(subscriptionId)) {
        await adminClient
          .from('push_subscriptions')
          .delete()
          .eq('id', subscriptionId)
          .eq('user_id', userId);
        return jsonResponse({ ok: true });
      }
      if (endpoint && isValidEndpoint(endpoint)) {
        await adminClient
          .from('push_subscriptions')
          .delete()
          .eq('endpoint', endpoint)
          .eq('user_id', userId);
        return jsonResponse({ ok: true });
      }
      return jsonResponse({ error: 'Provide a valid subscription ID or endpoint.' }, 400);
    }

    if (action === 'list-devices') {
      // Never return encryption keys (p256dh / auth) to the frontend
      const { data, error } = await adminClient
        .from('push_subscriptions')
        .select('id, user_id, endpoint, device_label, created_at, updated_at')
        .eq('user_id', userId)
        .order('updated_at', { ascending: false })
        .limit(20);
      if (error) {
        console.error('[send-push/list-devices]', error.code, error.message);
        return jsonResponse(
          { error: formatPushDbError(error, 'Could not load registered devices.') },
          500
        );
      }
      return jsonResponse({ devices: data || [] });
    }

    if (action === 'get-preferences') {
      const { data } = await adminClient
        .from('notification_preferences')
        .select('push_enabled, notify_new_message, notify_reaction, notify_response, notify_account')
        .eq('user_id', userId)
        .maybeSingle();
      return jsonResponse({
        preferences: data || {
          push_enabled: true,
          notify_new_message: true,
          notify_reaction: true,
          notify_response: true,
          notify_account: true,
        },
      });
    }

    if (action === 'update-preferences') {
      const next = {
        user_id: userId,
        push_enabled: typeof body.pushEnabled === 'boolean' ? body.pushEnabled : true,
        notify_new_message: typeof body.notifyNewMessage === 'boolean' ? body.notifyNewMessage : true,
        notify_reaction: typeof body.notifyReaction === 'boolean' ? body.notifyReaction : true,
        notify_response: typeof body.notifyResponse === 'boolean' ? body.notifyResponse : true,
        notify_account: typeof body.notifyAccount === 'boolean' ? body.notifyAccount : true,
      };
      const { data, error } = await adminClient
        .from('notification_preferences')
        .upsert(next, { onConflict: 'user_id' })
        .select('push_enabled, notify_new_message, notify_reaction, notify_response, notify_account')
        .single();
      if (error || !data) {
        if (error) console.error('[send-push/update-preferences]', error.code, error.message);
        return jsonResponse(
          { error: formatPushDbError(error, 'Could not save notification preferences.') },
          500
        );
      }
      return jsonResponse({ ok: true, preferences: data });
    }

    // Authenticated self-event trigger: NEVER accepts an arbitrary recipientUserId, title, or body
    if (action === 'notify') {
      const event = typeof body.event === 'string' ? (body.event as PushEventKind) : 'test';
      const targetId = typeof body.targetId === 'string' ? body.targetId.trim() : undefined;
      if (!ALLOWED_SELF_EVENTS.has(event)) {
        return jsonResponse({ error: 'Unsupported notification event.' }, 400);
      }

      if (targetId && (event === 'reaction' || event === 'response')) {
        if (!isUuid(targetId)) {
          return jsonResponse({ error: 'Invalid target message ID.' }, 400);
        }
        const { data: msg } = await adminClient
          .from('messages')
          .select('id, recipient_id')
          .eq('id', targetId)
          .maybeSingle();
        if (!msg || msg.recipient_id !== userId) {
          return jsonResponse({ error: 'Forbidden.' }, 403);
        }
      }

      // Dedicated stricter rate limit for test sends
      if (event === 'test') {
        const testBucket = await sha256Hex(`push-test:${userId}`);
        const { data: testRl } = await adminClient.rpc('consume_rate_limit', {
          p_bucket_key: testBucket,
          p_max_hits: 5,
          p_window_seconds: 300,
        });
        if (testRl?.[0] && !testRl[0].allowed) {
          const retrySec = Math.max(1, Number(testRl[0].retry_after_sec || 60));
          return jsonResponse(
            { error: 'Please wait a moment before sending another test notification.' },
            429,
            { 'Retry-After': String(retrySec) }
          );
        }
      }

      const result = await dispatchPushNotification(adminClient, {
        userId,
        event,
        targetId,
      });
      return jsonResponse({ ok: true, ...result });
    }

    return jsonResponse({ error: 'Unsupported push action.' }, 400);
  } catch {
    return jsonResponse({ error: 'Internal notification error.' }, 500);
  }
});
