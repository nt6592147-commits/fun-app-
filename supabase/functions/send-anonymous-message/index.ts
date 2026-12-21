import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import {
  corsHeaders,
  getClientIp,
  jsonResponse,
  readJsonBody,
  sha256Hex,
} from '../_shared/cors.ts';
import { moderateMessageInput, validateUsername } from '../_shared/moderation.ts';
import { dispatchPushNotification } from '../_shared/push.ts';

const ALLOWED_CATEGORIES = new Set(['question', 'compliment', 'confession', 'general']);
const MAX_RAW_CONTENT_LENGTH = 2000;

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

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  try {
    const recipientUsername = typeof body.recipientUsername === 'string' ? body.recipientUsername : '';
    const content = typeof body.content === 'string' ? body.content : '';
    const categoryRaw = typeof body.category === 'string' ? body.category : 'general';
    const category = ALLOWED_CATEGORIES.has(categoryRaw) ? categoryRaw : 'general';
    const honeypot = typeof body.website === 'string' ? body.website.trim() : '';

    if (honeypot.length > 0) {
      return jsonResponse({ error: 'Submission blocked by spam filter.' }, 400);
    }
    if (content.length > MAX_RAW_CONTENT_LENGTH) {
      return jsonResponse({ error: 'Message is too long.' }, 400);
    }

    const handleCheck = validateUsername(recipientUsername);
    if (!handleCheck.valid) {
      return jsonResponse({ error: 'Invalid recipient handle.' }, 400);
    }

    const ip = getClientIp(req);

    // 1. Persistent hashed rate limit per visitor + recipient (no raw IP stored)
    const visitorBucket = await sha256Hex(`send:${ip}:${handleCheck.normalized}`);
    const { data: rl, error: rlErr } = await adminClient.rpc('consume_rate_limit', {
      p_bucket_key: visitorBucket,
      p_max_hits: 6,
      p_window_seconds: 60,
    });
    if (rlErr) {
      return jsonResponse({ error: 'Service is temporarily unavailable. Please try again shortly.' }, 503);
    }
    if (rl?.[0] && !rl[0].allowed) {
      const retrySec = Math.max(1, Number(rl[0].retry_after_sec || 60));
      return jsonResponse(
        { error: 'Too many messages sent recently. Please wait a moment and try again.' },
        429,
        { 'Retry-After': String(retrySec) }
      );
    }

    // 2. Per-recipient global flood limit across all visitors
    const recipientBucket = await sha256Hex(`send-recipient:${handleCheck.normalized}`);
    const { data: recRl, error: recRlErr } = await adminClient.rpc('consume_rate_limit', {
      p_bucket_key: recipientBucket,
      p_max_hits: 30,
      p_window_seconds: 60,
    });
    if (recRlErr) {
      return jsonResponse({ error: 'Service is temporarily unavailable. Please try again shortly.' }, 503);
    }
    if (recRl?.[0] && !recRl[0].allowed) {
      const retrySec = Math.max(1, Number(recRl[0].retry_after_sec || 60));
      return jsonResponse(
        { error: 'This inbox is receiving too many messages right now. Please try again shortly.' },
        429,
        { 'Retry-After': String(retrySec) }
      );
    }

    const { data: recipient, error: recErr } = await adminClient
      .from('profiles')
      .select('id, username, prompt_text, accepting_messages, is_suspended')
      .eq('username', handleCheck.normalized)
      .maybeSingle();

    if (recErr) {
      return jsonResponse({ error: 'Could not deliver message right now.' }, 503);
    }
    if (!recipient || recipient.is_suspended) {
      return jsonResponse({ error: 'Recipient not found.' }, 404);
    }
    if (!recipient.accepting_messages) {
      return jsonResponse({ error: 'This user is temporarily paused from receiving messages.' }, 403);
    }

    // Enforce recipient's blocked keyword filters server-side
    const { data: blocks } = await adminClient
      .from('blocked_users')
      .select('blocked_tag')
      .eq('user_id', recipient.id)
      .not('blocked_tag', 'is', null);

    const blockedTags = (blocks || [])
      .map((b) => String(b.blocked_tag || ''))
      .filter(Boolean);

    const mod = moderateMessageInput(content, blockedTags);
    if (!mod.allowed) {
      return jsonResponse({ error: mod.reason || 'Message could not be sent.' }, 400);
    }

    // No sender identity, IP, or headers are stored on the message row
    const { data: inserted, error: insertErr } = await adminClient
      .from('messages')
      .insert({
        recipient_id: recipient.id,
        recipient_username: recipient.username,
        content: mod.sanitized,
        category,
        prompt_text: String(recipient.prompt_text || 'Send an anonymous message.').slice(0, 140),
        status: 'active',
        is_read: false,
        is_favorite: false,
        is_reported: false,
      })
      .select('id')
      .single();

    if (insertErr || !inserted) {
      return jsonResponse({ error: 'Could not deliver message right now.' }, 500);
    }

    // Best-effort privacy-safe push notification (never blocks message delivery or exposes sender)
    try {
      await dispatchPushNotification(adminClient, {
        userId: recipient.id,
        event: 'new_message',
      });
    } catch {
      // Non-blocking
    }

    return jsonResponse({ ok: true, id: inserted.id }, 201);
  } catch {
    return jsonResponse({ error: 'Internal server error.' }, 500);
  }
});
