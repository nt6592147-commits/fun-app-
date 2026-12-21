import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import {
  corsHeaders,
  isUuid,
  jsonResponse,
  readJsonBody,
} from '../_shared/cors.ts';
import { dispatchPushNotification } from '../_shared/push.ts';

const ALLOWED_MESSAGE_STATUSES = new Set(['active', 'flagged', 'removed']);
const ALLOWED_REPORT_STATUSES = new Set(['open', 'reviewed', 'resolved', 'dismissed']);
const MUTATION_ACTIONS = new Set(['suspend-user', 'update-message-status', 'update-report-status']);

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

  const authHeader = req.headers.get('Authorization') || '';
  const token = authHeader.replace(/^Bearer\s+/i, '').trim();
  if (!token) {
    return jsonResponse({ error: 'Authentication required.' }, 401);
  }

  const parsedBody = await readJsonBody(req);
  if (!parsedBody.ok) {
    return jsonResponse({ error: parsedBody.error }, parsedBody.status);
  }
  const body = parsedBody.data;
  const action = typeof body.action === 'string' ? body.action : '';

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // Always verify caller identity and role strictly from PostgreSQL — never trust client flags
  const { data: userData, error: userErr } = await adminClient.auth.getUser(token);
  if (userErr || !userData.user) {
    return jsonResponse({ error: 'Invalid or expired session.' }, 401);
  }

  const actorId = userData.user.id;
  const { data: actor, error: actorErr } = await adminClient
    .from('profiles')
    .select('role, is_suspended')
    .eq('id', actorId)
    .maybeSingle();

  if (actorErr || !actor || actor.role !== 'admin' || actor.is_suspended) {
    return jsonResponse({ error: 'Administrator privileges required.' }, 403);
  }

  // Server-side rate limiting on administrative operations
  const isMutation = MUTATION_ACTIONS.has(action);
  const { data: rl, error: rlErr } = await adminClient.rpc('consume_rate_limit', {
    p_bucket_key: `admin:${isMutation ? 'write' : 'read'}:${actorId}`,
    p_max_hits: isMutation ? 20 : 60,
    p_window_seconds: 60,
  });
  if (rlErr) {
    return jsonResponse({ error: 'Service is temporarily unavailable. Please try again shortly.' }, 503);
  }
  if (rl?.[0] && !rl[0].allowed) {
    const retrySec = Math.max(1, Number(rl[0].retry_after_sec || 60));
    return jsonResponse(
      { error: 'Too many requests. Please wait a moment and try again.' },
      429,
      { 'Retry-After': String(retrySec) }
    );
  }

  const writeAuditLog = async (
    auditAction: string,
    targetType: 'user' | 'message' | 'report' | 'system',
    targetId: string,
    details: Record<string, unknown>
  ): Promise<void> => {
    try {
      await adminClient.from('admin_audit_logs').insert({
        actor_id: actorId,
        action: auditAction,
        target_type: targetType,
        target_id: targetId,
        details,
      });
    } catch {
      // Non-blocking if migration 0004 has not been applied yet
    }
  };

  try {
    if (action === 'stats') {
      const [usersRes, msgsRes, reportsRes, suspendedRes] = await Promise.all([
        adminClient.from('profiles').select('id', { count: 'exact', head: true }),
        adminClient.from('messages').select('id', { count: 'exact', head: true }),
        adminClient.from('reports').select('id', { count: 'exact', head: true }).eq('status', 'open'),
        adminClient.from('profiles').select('id', { count: 'exact', head: true }).eq('is_suspended', true),
      ]);
      return jsonResponse({
        totalUsers: usersRes.count || 0,
        totalMessages: msgsRes.count || 0,
        openReports: reportsRes.count || 0,
        suspendedAccounts: suspendedRes.count || 0,
      });
    }

    if (action === 'list-users') {
      const { data, error } = await adminClient
        .from('profiles')
        .select('id, username, display_name, avatar_url, bio, theme, prompt_text, accepting_messages, role, is_suspended, created_at, updated_at')
        .order('created_at', { ascending: false })
        .limit(100);
      if (error) return jsonResponse({ error: 'Failed to load users.' }, 500);
      return jsonResponse({ users: data || [] });
    }

    if (action === 'suspend-user') {
      const userId = typeof body.userId === 'string' ? body.userId.trim() : '';
      if (!isUuid(userId) || typeof body.isSuspended !== 'boolean') {
        return jsonResponse({ error: 'Invalid suspension request.' }, 400);
      }
      if (userId === actorId && body.isSuspended) {
        return jsonResponse({ error: 'You cannot suspend your own admin account.' }, 400);
      }
      const { data: updated, error } = await adminClient
        .from('profiles')
        .update({ is_suspended: body.isSuspended })
        .eq('id', userId)
        .select('id, is_suspended')
        .maybeSingle();
      if (error) return jsonResponse({ error: 'Failed to update account status.' }, 500);
      if (!updated) return jsonResponse({ error: 'User not found.' }, 404);
      await writeAuditLog(
        body.isSuspended ? 'suspend_user' : 'reinstate_user',
        'user',
        userId,
        { is_suspended: body.isSuspended }
      );
      try {
        await dispatchPushNotification(adminClient, { userId, event: 'account' });
      } catch {
        // Non-blocking
      }
      return jsonResponse({ ok: true });
    }

    if (action === 'list-messages') {
      const { data, error } = await adminClient
        .from('messages')
        .select('id, recipient_id, recipient_username, content, category, prompt_text, status, is_read, is_favorite, is_reported, response_text, response_theme, created_at, updated_at')
        .order('created_at', { ascending: false })
        .limit(100);
      if (error) return jsonResponse({ error: 'Failed to load messages.' }, 500);
      return jsonResponse({ messages: data || [] });
    }

    if (action === 'update-message-status') {
      const messageId = typeof body.messageId === 'string' ? body.messageId.trim() : '';
      const status = typeof body.status === 'string' ? body.status : '';
      if (!isUuid(messageId) || !ALLOWED_MESSAGE_STATUSES.has(status)) {
        return jsonResponse({ error: 'Invalid status update.' }, 400);
      }
      const { data: updated, error } = await adminClient
        .from('messages')
        .update({ status })
        .eq('id', messageId)
        .select('id, status')
        .maybeSingle();
      if (error) return jsonResponse({ error: 'Failed to update message status.' }, 500);
      if (!updated) return jsonResponse({ error: 'Message not found.' }, 404);
      await writeAuditLog('update_message_status', 'message', messageId, { status });
      return jsonResponse({ ok: true });
    }

    if (action === 'list-reports') {
      const { data, error } = await adminClient
        .from('reports')
        .select('id, message_id, reporter_id, reported_username, reason, details, status, created_at, updated_at')
        .order('created_at', { ascending: false })
        .limit(100);
      if (error) return jsonResponse({ error: 'Failed to load reports.' }, 500);
      return jsonResponse({ reports: data || [] });
    }

    if (action === 'update-report-status') {
      const reportId = typeof body.reportId === 'string' ? body.reportId.trim() : '';
      const status = typeof body.status === 'string' ? body.status : '';
      if (!isUuid(reportId) || !ALLOWED_REPORT_STATUSES.has(status)) {
        return jsonResponse({ error: 'Invalid report status.' }, 400);
      }
      const { data: updated, error } = await adminClient
        .from('reports')
        .update({ status })
        .eq('id', reportId)
        .select('id, status')
        .maybeSingle();
      if (error) return jsonResponse({ error: 'Failed to update report.' }, 500);
      if (!updated) return jsonResponse({ error: 'Report not found.' }, 404);
      await writeAuditLog('update_report_status', 'report', reportId, { status });
      return jsonResponse({ ok: true });
    }

    return jsonResponse({ error: 'Unsupported admin action.' }, 400);
  } catch {
    return jsonResponse({ error: 'Internal admin error.' }, 500);
  }
});
