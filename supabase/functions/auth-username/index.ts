import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import {
  corsHeaders,
  getClientIp,
  jsonResponse,
  readJsonBody,
  sha256Hex,
  timingSafeEqualStr,
} from '../_shared/cors.ts';
import { generateSuggestions, validateUsername } from '../_shared/moderation.ts';
import { dispatchPushNotification } from '../_shared/push.ts';

const INTERNAL_DOMAIN = 'accounts.hushdrop.internal';
const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MIN_PASSWORD_LENGTH = 6;
const MAX_PASSWORD_LENGTH = 128;

function createRecoveryCode(): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  const chars = Array.from(bytes, (b) => RECOVERY_ALPHABET[b % RECOVERY_ALPHABET.length]).join('');
  return `HD-${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}`;
}

function normalizeRecoveryCode(code: string): string {
  return code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function isMissingRpcError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { code?: unknown; message?: unknown };
  const code = typeof e.code === 'string' ? e.code : '';
  const msg = typeof e.message === 'string' ? e.message : '';
  return code === 'PGRST202' || code === '42883' || /could not find the function public\./i.test(msg);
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
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY') || '';

  if (!supabaseUrl || !serviceRoleKey || !anonKey) {
    return jsonResponse({ error: 'Service is not configured yet.' }, 503);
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

  const ipHash = await sha256Hex(`auth:${getClientIp(req)}`);

  const enforceRateLimit = async (
    bucketKey: string,
    maxHits: number,
    windowSeconds: number
  ): Promise<Response | null> => {
    const { data: rl, error: rlErr } = await adminClient.rpc('consume_rate_limit', {
      p_bucket_key: bucketKey,
      p_max_hits: maxHits,
      p_window_seconds: windowSeconds,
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
    return null;
  };

  try {
    // 1. Rate-limited username availability check & smart suggestions
    if (action === 'check') {
      const limited = await enforceRateLimit(`check:${ipHash}`, 30, 60);
      if (limited) return limited;

      const rawUsername = typeof body.username === 'string' ? body.username : '';
      const check = validateUsername(rawUsername);
      const candidates = generateSuggestions(rawUsername);

      const lookupHandles = Array.from(
        new Set([check.normalized, ...candidates.map((c) => c.handle)].filter((h) => h.length >= 3))
      );

      const taken = new Set<string>();
      if (lookupHandles.length > 0) {
        const { data: existing, error: existingErr } = await adminClient
          .from('profiles')
          .select('username')
          .in('username', lookupHandles);
        if (existingErr) {
          return jsonResponse({ error: 'Could not check username right now.' }, 503);
        }
        for (const row of existing || []) {
          taken.add(String(row.username).toLowerCase());
        }
      }

      const availableSuggestions = candidates.filter((c) => !taken.has(c.handle));
      if (!check.valid) {
        return jsonResponse({
          available: false,
          normalized: check.normalized,
          error: check.error,
          suggestions: availableSuggestions,
        });
      }

      const isTaken = taken.has(check.normalized);
      return jsonResponse({
        available: !isTaken,
        normalized: check.normalized,
        error: isTaken ? `"${rawUsername.trim()}" is already taken. Try one of these:` : null,
        suggestions: isTaken ? availableSuggestions : [],
      });
    }

    // 2. Register with ONLY username + password (strictly uses Migration 0002 RPC)
    if (action === 'signup') {
      const limited = await enforceRateLimit(`signup:${ipHash}`, 8, 300);
      if (limited) return limited;

      const rawUsername = typeof body.username === 'string' ? body.username : '';
      const password = typeof body.password === 'string' ? body.password : '';
      const check = validateUsername(rawUsername);
      if (!check.valid) {
        return jsonResponse({ error: check.error || 'Choose a valid username.' }, 400);
      }
      if (password.length < MIN_PASSWORD_LENGTH) {
        return jsonResponse({ error: 'Choose a password with at least 6 characters.' }, 400);
      }
      if (password.length > MAX_PASSWORD_LENGTH) {
        return jsonResponse({ error: 'Password must be 128 characters or fewer.' }, 400);
      }

      const { data: existing, error: existingErr } = await adminClient
        .from('profiles')
        .select('id')
        .eq('username', check.normalized)
        .maybeSingle();
      if (existingErr) {
        return jsonResponse({ error: 'Account registration is temporarily unavailable.' }, 503);
      }
      if (existing) {
        return jsonResponse(
          { error: 'That username is already taken. Try one of the suggestions below.' },
          409
        );
      }

      const internalEmail = `u.${crypto.randomUUID()}@${INTERNAL_DOMAIN}`;
      const recoveryCode = createRecoveryCode();
      const recoveryCodeHash = await sha256Hex(`hushdrop-recovery:${normalizeRecoveryCode(recoveryCode)}`);
      const displayName = rawUsername.trim().replace(/^@+/, '').slice(0, 50) || check.normalized;

      const { data: created, error: createErr } = await adminClient.auth.admin.createUser({
        email: internalEmail,
        password,
        email_confirm: true,
        user_metadata: { username: check.normalized, display_name: displayName },
      });

      if (createErr || !created.user) {
        return jsonResponse({ error: 'Could not create account. Please try again.' }, 400);
      }

      const userId = created.user.id;
      const { error: profileErr } = await adminClient.from('profiles').insert({
        id: userId,
        username: check.normalized,
        display_name: displayName,
        avatar_url: '',
        bio: '',
        theme: 'violet',
        prompt_text: 'Send an anonymous message.',
        accepting_messages: true,
        role: 'user',
        is_suspended: false,
      });

      if (profileErr) {
        await adminClient.auth.admin.deleteUser(userId);
        if (profileErr.code === '23505') {
          return jsonResponse({ error: 'That username is already taken.' }, 409);
        }
        return jsonResponse({ error: 'Could not create account. Please try again.' }, 500);
      }

      // Strictly use Migration 0002 RPC — never store recovery hashes in user-visible app_metadata
      const { error: mapErr } = await adminClient.rpc('create_auth_mapping', {
        p_user_id: userId,
        p_username: check.normalized,
        p_internal_email: internalEmail,
        p_recovery_code_hash: recoveryCodeHash,
      });

      if (mapErr) {
        await adminClient.auth.admin.deleteUser(userId);
        return jsonResponse(
          {
            error: isMissingRpcError(mapErr)
              ? 'Authentication database setup is incomplete. Please contact the administrator.'
              : 'Could not create account. Please try again.',
          },
          isMissingRpcError(mapErr) ? 503 : 500
        );
      }

      const publicClient = createClient(supabaseUrl, anonKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      });
      const { data: signInData, error: signInErr } = await publicClient.auth.signInWithPassword({
        email: internalEmail,
        password,
      });

      if (signInErr || !signInData.session) {
        return jsonResponse({
          username: check.normalized,
          recoveryCode,
          session: null,
        });
      }

      return jsonResponse({
        username: check.normalized,
        recoveryCode,
        session: {
          access_token: signInData.session.access_token,
          refresh_token: signInData.session.refresh_token,
        },
      });
    }

    // 3. Log in with ONLY username + password (generic errors prevent enumeration)
    if (action === 'login') {
      const ipLimited = await enforceRateLimit(`login:${ipHash}`, 12, 60);
      if (ipLimited) return ipLimited;

      const rawUsername = typeof body.username === 'string' ? body.username : '';
      const password = typeof body.password === 'string' ? body.password : '';
      const normalized = rawUsername.trim().replace(/^@+/, '').toLowerCase();

      if (!/^[a-z0-9_]{3,24}$/.test(normalized) || !password || password.length > MAX_PASSWORD_LENGTH) {
        return jsonResponse({ error: 'Username or password is incorrect.' }, 401);
      }

      const acctHash = await sha256Hex(`login-acct:${ipHash}:${normalized}`);
      const acctLimited = await enforceRateLimit(acctHash, 8, 300);
      if (acctLimited) return acctLimited;

      const { data: mappingRows, error: mapErr } = await adminClient.rpc(
        'get_auth_mapping_by_username',
        { p_username: normalized }
      );

      if (mapErr) {
        return jsonResponse(
          { error: 'Authentication service is temporarily unavailable.' },
          isMissingRpcError(mapErr) ? 503 : 502
        );
      }

      const mapping = Array.isArray(mappingRows) ? mappingRows[0] || null : null;
      if (!mapping) {
        return jsonResponse({ error: 'Username or password is incorrect.' }, 401);
      }

      const publicClient = createClient(supabaseUrl, anonKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      });
      const { data: signInData, error: signInErr } = await publicClient.auth.signInWithPassword({
        email: mapping.internal_email,
        password,
      });

      if (signInErr || !signInData.session) {
        return jsonResponse({ error: 'Username or password is incorrect.' }, 401);
      }

      return jsonResponse({
        username: mapping.username,
        session: {
          access_token: signInData.session.access_token,
          refresh_token: signInData.session.refresh_token,
        },
      });
    }

    // 4. Reset password using verified one-time recovery code (constant-time hash comparison)
    if (action === 'reset-with-recovery-code') {
      const ipLimited = await enforceRateLimit(`recover:${ipHash}`, 6, 300);
      if (ipLimited) return ipLimited;

      const rawUsername = typeof body.username === 'string' ? body.username : '';
      const rawCode = typeof body.recoveryCode === 'string' ? body.recoveryCode : '';
      const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';
      const normalized = rawUsername.trim().replace(/^@+/, '').toLowerCase();

      if (!/^[a-z0-9_]{3,24}$/.test(normalized) || normalizeRecoveryCode(rawCode).length < 8) {
        return jsonResponse({ error: 'Username or recovery code is incorrect.' }, 401);
      }
      if (newPassword.length < MIN_PASSWORD_LENGTH) {
        return jsonResponse({ error: 'New password must be at least 6 characters.' }, 400);
      }
      if (newPassword.length > MAX_PASSWORD_LENGTH) {
        return jsonResponse({ error: 'Password must be 128 characters or fewer.' }, 400);
      }

      const acctRecoverHash = await sha256Hex(`recover-acct:${ipHash}:${normalized}`);
      const acctLimited = await enforceRateLimit(acctRecoverHash, 5, 900);
      if (acctLimited) return acctLimited;

      const codeHash = await sha256Hex(`hushdrop-recovery:${normalizeRecoveryCode(rawCode)}`);
      const { data: mappingRows, error: mapErr } = await adminClient.rpc(
        'get_auth_mapping_by_username',
        { p_username: normalized }
      );
      if (mapErr) {
        return jsonResponse(
          { error: 'Recovery service is temporarily unavailable.' },
          isMissingRpcError(mapErr) ? 503 : 502
        );
      }

      const mapping = Array.isArray(mappingRows) ? mappingRows[0] || null : null;
      const storedHash = typeof mapping?.recovery_code_hash === 'string' ? mapping.recovery_code_hash : '';
      if (!mapping || !timingSafeEqualStr(storedHash, codeHash)) {
        return jsonResponse({ error: 'Username or recovery code is incorrect.' }, 401);
      }

      const nextRecoveryCode = createRecoveryCode();
      const nextHash = await sha256Hex(`hushdrop-recovery:${normalizeRecoveryCode(nextRecoveryCode)}`);

      const { error: updateErr } = await adminClient.auth.admin.updateUserById(mapping.user_id, {
        password: newPassword,
      });
      if (updateErr) {
        return jsonResponse({ error: 'Could not update password. Please try again.' }, 500);
      }

      const { error: rotErr } = await adminClient.rpc('update_recovery_code_hash', {
        p_user_id: mapping.user_id,
        p_recovery_code_hash: nextHash,
      });
      if (rotErr) {
        return jsonResponse({ error: 'Password updated, please rotate your recovery code in settings.' }, 500);
      }

      return jsonResponse({ ok: true, recoveryCode: nextRecoveryCode });
    }

    // 5. Authenticated recovery settings management (strictly scoped to authData.user.id)
    const authHeader = req.headers.get('Authorization') || '';
    const token = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (!token) {
      return jsonResponse({ error: 'Authentication required.' }, 401);
    }

    const { data: authData, error: userErr } = await adminClient.auth.getUser(token);
    if (userErr || !authData.user) {
      return jsonResponse({ error: 'Invalid or expired session.' }, 401);
    }

    const userId = authData.user.id;
    const authLimited = await enforceRateLimit(`recovery-user:${userId}`, 15, 300);
    if (authLimited) return authLimited;

    if (action === 'rotate-recovery-code') {
      const recoveryCode = createRecoveryCode();
      const recoveryCodeHash = await sha256Hex(`hushdrop-recovery:${normalizeRecoveryCode(recoveryCode)}`);
      const { error: rotErr } = await adminClient.rpc('update_recovery_code_hash', {
        p_user_id: userId,
        p_recovery_code_hash: recoveryCodeHash,
      });
      if (rotErr) {
        return jsonResponse({ error: 'Could not create recovery code.' }, 500);
      }
      try {
        await dispatchPushNotification(adminClient, { userId, event: 'account' });
      } catch {
        // Non-blocking
      }
      return jsonResponse({ ok: true, recoveryCode });
    }

    if (action === 'update-backup-email') {
      const email = typeof body.email === 'string' ? body.email.trim().slice(0, 254) : '';
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return jsonResponse({ error: 'Enter a valid backup email address.' }, 400);
      }
      const { error: emailErr } = await adminClient.rpc('update_backup_email', {
        p_user_id: userId,
        p_backup_email: email || '',
      });
      if (emailErr) {
        return jsonResponse({ error: 'Could not save backup email.' }, 500);
      }
      try {
        await dispatchPushNotification(adminClient, { userId, event: 'account' });
      } catch {
        // Non-blocking
      }
      return jsonResponse({ ok: true, backupEmail: email });
    }

    if (action === 'get-recovery-status') {
      const { data: statusRows, error: statusErr } = await adminClient.rpc('get_recovery_status', {
        p_user_id: userId,
      });
      if (statusErr) {
        return jsonResponse({ error: 'Could not load recovery status.' }, 500);
      }
      const status = Array.isArray(statusRows) ? statusRows[0] || null : null;
      return jsonResponse({
        hasRecoveryCode: Boolean(status?.has_recovery_code),
        backupEmail: status?.backup_email || '',
      });
    }

    return jsonResponse({ error: 'Unsupported action.' }, 400);
  } catch {
    return jsonResponse({ error: 'Internal authentication error.' }, 500);
  }
});
