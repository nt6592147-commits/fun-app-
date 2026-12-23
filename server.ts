import crypto from 'crypto';
import dotenv from 'dotenv';
import express, { NextFunction, Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { createServer as createViteServer } from 'vite';
import * as webpush from 'web-push';
import { moderateMessageInput, MESSAGE_MAX_LENGTH, validateUsername } from './src/utils/moderation.ts';
import {
  buildPushPayload,
  shouldSuppressDuplicatePush,
  validatePushSubscriptionInput,
  type PushEventKind,
} from './src/utils/pushHelpers.ts';
import {
  generateRecoveryCode,
  generateUsernameSuggestions,
  normalizeHandle,
  normalizeRecoveryCode,
} from './src/utils/usernameSuggestions.ts';
import { registerSocialRoutes } from './server/socialRoutes.ts';
import { registerCirclesRoutes } from './server/circlesRoutes.ts';
import { registerFeedbackRoutes } from './server/feedbackRoutes.ts';
import {
  ensureEmailPreferencesRow,
  generateOneTimeToken,
  hashOneTimeToken,
  registerAuthEmailRoutes,
} from './server/authEmailRoutes.ts';
import { resolveAppBaseUrl, sendVerificationEmail } from './server/emailService.ts';
import {
  looksLikeEmail,
  validateEmailAddress,
  validatePasswordPair,
} from './src/utils/authValidation.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MIN_PASSWORD_LENGTH = 6;
const MAX_PASSWORD_LENGTH = 128;
const MAX_RAW_CONTENT_LENGTH = 2000;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ALLOWED_CATEGORIES = new Set(['question', 'compliment', 'confession', 'general']);
const ALLOWED_MESSAGE_STATUSES = new Set(['active', 'flagged', 'removed']);
const ALLOWED_REPORT_STATUSES = new Set(['open', 'reviewed', 'resolved', 'dismissed']);
const ADMIN_MUTATION_ACTIONS = new Set(['suspend-user', 'update-message-status', 'update-report-status']);

function cleanEnv(value: string | undefined): string {
  return (value || '').trim().replace(/^["']|["']$/g, '').trim();
}

function normalizeSupabaseUrl(raw: string): string {
  const trimmed = cleanEnv(raw).replace(/\/+$/, '');
  const dashboardMatch = trimmed.match(
    /^https?:\/\/(?:app\.)?supabase\.(?:com|io)\/(?:dashboard\/)?project\/([a-z0-9]+)/i
  );
  if (dashboardMatch?.[1]) {
    return `https://${dashboardMatch[1].toLowerCase()}.supabase.co`;
  }
  return trimmed.replace(/\/(rest|auth|storage|functions)\/v1$/i, '');
}

function isPlaceholder(value: string): boolean {
  return /^(YOUR_|MY_|<)/i.test(value) || value.includes('YOUR_SUPABASE') || value.includes('MY_SUPABASE');
}

function isUuid(value: string): boolean {
  return UUID_RE.test(value.trim());
}

const PORT = Number(process.env.PORT || 3000);
const SUPABASE_URL = normalizeSupabaseUrl(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '');
const SUPABASE_ANON_KEY = cleanEnv(process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '');
const SUPABASE_SERVICE_ROLE_KEY = cleanEnv(process.env.SUPABASE_SERVICE_ROLE_KEY || '');
const INTERNAL_AUTH_DOMAIN = 'accounts.hushdrop.internal';
const SALT = process.env.MODERATION_SALT || crypto.randomBytes(16).toString('hex');
const VAPID_PUBLIC_KEY = cleanEnv(process.env.VAPID_PUBLIC_KEY || process.env.VITE_VAPID_PUBLIC_KEY || '');
const VAPID_PRIVATE_KEY = cleanEnv(process.env.VAPID_PRIVATE_KEY || '');
const VAPID_SUBJECT = cleanEnv(process.env.VAPID_SUBJECT || 'mailto:support@hushdrop.app');
const hasVapidKeys = Boolean(
  VAPID_PUBLIC_KEY &&
    VAPID_PRIVATE_KEY &&
    !isPlaceholder(VAPID_PUBLIC_KEY) &&
    !isPlaceholder(VAPID_PRIVATE_KEY)
);
if (hasVapidKeys) {
  try {
    webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
  } catch {
    // Invalid VAPID key format — push delivery remains disabled cleanly
  }
}

const hasValidUrl = (() => {
  if (!SUPABASE_URL || isPlaceholder(SUPABASE_URL)) return false;
  try {
    const parsed = new URL(SUPABASE_URL);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
})();

const hasSupabaseAdmin = Boolean(
  hasValidUrl &&
    SUPABASE_SERVICE_ROLE_KEY &&
    !isPlaceholder(SUPABASE_SERVICE_ROLE_KEY) &&
    SUPABASE_ANON_KEY &&
    !isPlaceholder(SUPABASE_ANON_KEY)
);

function isMissingRpcError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { code?: unknown; message?: unknown };
  const code = typeof e.code === 'string' ? e.code : '';
  const msg = typeof e.message === 'string' ? e.message : '';
  return code === 'PGRST202' || code === '42883' || /could not find the function public\./i.test(msg);
}

function formatSupabaseError(err: unknown, fallback: string): string {
  const msg =
    err && typeof err === 'object' && 'message' in err && typeof (err as { message?: unknown }).message === 'string'
      ? String((err as { message: string }).message)
      : '';
  if (/<!doctype html|<html/i.test(msg)) {
    return 'We could not reach your account data right now. Please try again in a moment.';
  }
  if (/unexpected end of json input|json parse error|unexpected token/i.test(msg)) {
    return 'We received an incomplete reply. Please try again in a moment.';
  }
  if (isMissingRpcError(err)) {
    return 'This feature is still being set up. Please try again later.';
  }
  if (/invalid schema:\s*private/i.test(msg)) {
    return 'Sign-in is still being set up. Please try again later.';
  }
  if (
    err &&
    typeof err === 'object' &&
    'code' in err &&
    (err as { code?: unknown }).code === '42501'
  ) {
    return 'Access to this feature is still being turned on. Please try again later.';
  }
  if (/could not find the table 'public\.profiles'|relation "public\.profiles" does not exist/i.test(msg)) {
    return 'Accounts are still being set up. Please check back soon.';
  }
  if (
    /could not find the table 'public\.(push_subscriptions|notification_preferences)'|relation "public\.(push_subscriptions|notification_preferences)" does not exist/i.test(
      msg
    )
  ) {
    return 'Phone alerts are still being set up. Please check back soon.';
  }
  if (
    err &&
    typeof err === 'object' &&
    'code' in err &&
    (err as { code?: unknown }).code === '23503'
  ) {
    return 'Please sign out, log back in, and try again.';
  }
  return fallback;
}

const supabaseAdmin: SupabaseClient | null = hasSupabaseAdmin
  ? createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    })
  : null;

const supabasePublic: SupabaseClient | null = hasSupabaseAdmin
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    })
  : null;

interface BucketEntry {
  timestamps: number[];
}

const rateBuckets = new Map<string, BucketEntry>();
const recentPushCache = new Map<string, number>();

function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  return Array.isArray(forwarded)
    ? forwarded[0]
    : typeof forwarded === 'string'
      ? forwarded.split(',')[0].trim()
      : req.socket.remoteAddress || 'unknown';
}

function hashBucket(scope: string, key: string): string {
  return crypto
    .createHash('sha256')
    .update(`${SALT}:${scope}:${key.toLowerCase()}`)
    .digest('hex');
}

function checkMemoryRateLimit(
  key: string,
  windowMs: number,
  maxRequests: number
): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const entry = rateBuckets.get(key) || { timestamps: [] };
  const recent = entry.timestamps.filter((t) => now - t < windowMs);
  if (recent.length >= maxRequests) {
    const oldest = recent[0];
    const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000));
    rateBuckets.set(key, { timestamps: recent });
    return { allowed: false, retryAfterSec };
  }
  recent.push(now);
  rateBuckets.set(key, { timestamps: recent });
  return { allowed: true, retryAfterSec: 0 };
}

async function enforceRateLimit(
  bucketKey: string,
  maxHits: number,
  windowSeconds: number
): Promise<{ ok: true } | { ok: false; status: number; error: string; retryAfterSec?: number }> {
  if (supabaseAdmin) {
    const { data: rl, error: rlErr } = await supabaseAdmin.rpc('consume_rate_limit', {
      p_bucket_key: bucketKey,
      p_max_hits: maxHits,
      p_window_seconds: windowSeconds,
    });
    if (!rlErr && rl?.[0]) {
      if (!rl[0].allowed) {
        return {
          ok: false,
          status: 429,
          error: 'Too many requests. Please wait a moment and try again.',
          retryAfterSec: Math.max(1, Number(rl[0].retry_after_sec || 60)),
        };
      }
      return { ok: true };
    }
    if (rlErr && !isMissingRpcError(rlErr)) {
      return {
        ok: false,
        status: 503,
        error: formatSupabaseError(rlErr, 'Service is temporarily unavailable. Please try again shortly.'),
      };
    }
  }

  // In-memory fallback only when Supabase is not configured yet (e.g., local demo mode)
  const mem = checkMemoryRateLimit(bucketKey, windowSeconds * 1000, maxHits);
  if (!mem.allowed) {
    return {
      ok: false,
      status: 429,
      error: 'Too many requests. Please wait a moment and try again.',
      retryAfterSec: mem.retryAfterSec,
    };
  }
  return { ok: true };
}

function sendRateLimitResponse(
  res: Response,
  limited: { status: number; error: string; retryAfterSec?: number }
): void {
  if (limited.retryAfterSec) {
    res.setHeader('Retry-After', String(limited.retryAfterSec));
  }
  res.status(limited.status).json({ error: limited.error });
}

function sha256Recovery(code: string): string {
  return crypto
    .createHash('sha256')
    .update(`hushdrop-recovery:${normalizeRecoveryCode(code)}`)
    .digest('hex');
}

function timingSafeEqualHex(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
  } catch {
    return false;
  }
}

setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of rateBuckets.entries()) {
    const active = entry.timestamps.filter((t) => now - t < 15 * 60_000);
    if (active.length === 0) rateBuckets.delete(key);
    else rateBuckets.set(key, { timestamps: active });
  }
}, 5 * 60_000).unref();

async function verifyAdminCaller(
  req: Request
): Promise<{ ok: true; userId: string } | { ok: false; status: number; error: string }> {
  if (!supabaseAdmin) {
    return { ok: false, status: 503, error: 'Supabase is not configured on the server yet.' };
  }
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
  if (!token) {
    return { ok: false, status: 401, error: 'Authentication required.' };
  }
  const { data: userData, error: userErr } = await supabaseAdmin.auth.getUser(token);
  if (userErr || !userData.user) {
    return { ok: false, status: 401, error: 'Invalid or expired session.' };
  }
  const { data: actor, error: actorErr } = await supabaseAdmin
    .from('profiles')
    .select('role, is_suspended')
    .eq('id', userData.user.id)
    .maybeSingle();
  if (actorErr || !actor || actor.role !== 'admin' || actor.is_suspended) {
    return { ok: false, status: 403, error: 'Administrator privileges required.' };
  }
  return { ok: true, userId: userData.user.id };
}

async function writeAdminAuditLog(
  actorId: string,
  action: string,
  targetType: 'user' | 'message' | 'report' | 'system' | 'feedback' | 'feature',
  targetId: string,
  details: Record<string, unknown>
): Promise<void> {
  if (!supabaseAdmin) return;
  try {
    await supabaseAdmin.from('admin_audit_logs').insert({
      actor_id: actorId,
      action,
      target_type: targetType,
      target_id: targetId,
      details,
    });
  } catch {
    // Non-blocking if migration 0004 has not been applied yet
  }
}

async function dispatchServerPush(
  userId: string,
  event: PushEventKind,
  targetId?: string
): Promise<{ sent: number; removed: number; skipped?: string }> {
  if (!supabaseAdmin || !hasVapidKeys) {
    return { sent: 0, removed: 0, skipped: 'not_configured' };
  }
  if (!isUuid(userId)) {
    return { sent: 0, removed: 0, skipped: 'invalid_user' };
  }
  const rl = await enforceRateLimit(hashBucket('push-deliver', userId), 20, 60);
  if (!rl.ok) {
    return { sent: 0, removed: 0, skipped: 'rate_limited' };
  }

  const { data: prefs } = await supabaseAdmin
    .from('notification_preferences')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();

  if (prefs) {
    if (prefs.push_enabled === false) {
      return { sent: 0, removed: 0, skipped: 'disabled_by_user' };
    }
    if (event === 'new_message' && prefs.notify_new_message === false) {
      return { sent: 0, removed: 0, skipped: 'disabled_by_user' };
    }
    if (event === 'reaction' && prefs.notify_reaction === false) {
      return { sent: 0, removed: 0, skipped: 'disabled_by_user' };
    }
    if (event === 'response' && prefs.notify_response === false) {
      return { sent: 0, removed: 0, skipped: 'disabled_by_user' };
    }
    if (event === 'account' && prefs.notify_account === false) {
      return { sent: 0, removed: 0, skipped: 'disabled_by_user' };
    }
    if (
      (event === 'quiz_attempt' ||
        event === 'hot_seat_answer' ||
        event === 'challenge_response' ||
        event === 'circle_invite' ||
        event === 'circle_invite_accepted' ||
        event === 'circle_turn' ||
        event === 'circle_update') &&
      prefs.notify_game_activity === false
    ) {
      return { sent: 0, removed: 0, skipped: 'disabled_by_user' };
    }
    if (event === 'daily_drop' && prefs.notify_daily_drop === false) {
      return { sent: 0, removed: 0, skipped: 'disabled_by_user' };
    }
    if (event === 'achievement' && prefs.notify_achievement === false) {
      return { sent: 0, removed: 0, skipped: 'disabled_by_user' };
    }
  }

  const builtPayload = buildPushPayload(event, targetId);
  if (
    event !== 'test' &&
    shouldSuppressDuplicatePush(recentPushCache, `${userId}:${event}:${builtPayload.tag}`, Date.now(), 10_000)
  ) {
    return { sent: 0, removed: 0, skipped: 'duplicate_suppressed' };
  }

  const { data: subs, error: subsErr } = await supabaseAdmin
    .from('push_subscriptions')
    .select('id, endpoint, p256dh, auth')
    .eq('user_id', userId)
    .limit(20);
  if (subsErr || !subs || subs.length === 0) {
    return { sent: 0, removed: 0, skipped: 'no_subscriptions' };
  }

  // Deduplicate endpoints defensively so one physical device never receives repeat copies
  const seenEndpoints = new Set<string>();
  const uniqueSubs = subs.filter((row) => {
    const ep = String(row.endpoint || '');
    if (!ep || seenEndpoints.has(ep)) return false;
    seenEndpoints.add(ep);
    return true;
  });

  const payload = JSON.stringify(builtPayload);
  let sent = 0;
  const expiredIds: string[] = [];

  await Promise.all(
    uniqueSubs.map(async (row) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: String(row.endpoint),
            keys: { p256dh: String(row.p256dh), auth: String(row.auth) },
          },
          payload,
          {
            TTL: 86_400,
            urgency:
              event === 'new_message' || event === 'circle_invite' || event === 'circle_turn' || event === 'account'
                ? 'high'
                : 'normal',
          }
        );
        sent += 1;
      } catch (err) {
        const statusCode =
          err && typeof err === 'object' && 'statusCode' in err
            ? Number((err as { statusCode?: unknown }).statusCode)
            : 0;
        if (statusCode === 404 || statusCode === 410) {
          expiredIds.push(String(row.id));
        }
      }
    })
  );

  if (expiredIds.length > 0) {
    await supabaseAdmin.from('push_subscriptions').delete().in('id', expiredIds);
  }
  return { sent, removed: expiredIds.length };
}

async function verifyAuthenticatedCaller(
  req: Request
): Promise<{ ok: true; userId: string } | { ok: false; status: number; error: string }> {
  if (!supabaseAdmin) {
    return { ok: false, status: 503, error: 'Supabase is not configured on the server yet.' };
  }
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
  if (!token) {
    return { ok: false, status: 401, error: 'Authentication required.' };
  }
  const { data: userData, error: userErr } = await supabaseAdmin.auth.getUser(token);
  if (userErr || !userData.user) {
    return { ok: false, status: 401, error: 'Invalid or expired session.' };
  }
  return { ok: true, userId: userData.user.id };
}

async function bootstrap() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '16kb' }));

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    if (req.path.startsWith('/api/auth') || req.path.startsWith('/api/admin') || req.path.startsWith('/api/push')) {
      res.setHeader('Cache-Control', 'no-store');
    }
    next();
  });

  // Catch malformed JSON bodies cleanly without leaking stack traces
  app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (err instanceof SyntaxError && 'body' in err) {
      res.status(400).json({ error: 'Invalid JSON request body.' });
      return;
    }
    next(err);
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, supabaseConfigured: hasSupabaseAdmin });
  });

  // ---------------------------------------------------------------------------
  // Username check & smart suggestions (rate-limited, checks PostgreSQL)
  // ---------------------------------------------------------------------------
  const handleCheckUsername = async (req: Request, res: Response) => {
    const rate = await enforceRateLimit(hashBucket('check', getClientIp(req)), 30, 60);
    if (!rate.ok) {
      sendRateLimitResponse(res, rate);
      return;
    }

    const body = req.body as Record<string, unknown> | undefined;
    const raw =
      typeof req.query.username === 'string'
        ? req.query.username
        : typeof body?.username === 'string'
          ? body.username
          : '';
    const check = validateUsername(raw);
    const candidates = generateUsernameSuggestions(raw);
    const taken = new Set<string>(['nathan', 'maya', 'devon']);

    if (supabaseAdmin && (check.normalized.length >= 3 || candidates.length > 0)) {
      const lookup = Array.from(
        new Set([check.normalized, ...candidates.map((c) => c.handle)].filter((h) => h.length >= 3))
      );
      if (lookup.length > 0) {
        const { data, error: lookupErr } = await supabaseAdmin
          .from('public_profiles')
          .select('username')
          .in('username', lookup);
        if (lookupErr) {
          console.error('[auth/check-username] lookup failed:', lookupErr.code || 'unknown', lookupErr.message || '');
          res.status(503).json({
            error: 'Could not check username right now. Please try again.',
          });
          return;
        }
        for (const row of data || []) {
          taken.add(String(row.username).toLowerCase());
        }
      }
    }

    const suggestionStatuses = candidates.map((c) => ({
      ...c,
      available: !taken.has(c.handle),
    }));
    const suggestions = suggestionStatuses.filter((c) => c.available);
    if (!check.valid) {
      res.json({
        valid: false,
        available: false,
        normalized: check.normalized,
        error: check.error || null,
        suggestions,
        suggestionStatuses,
      });
      return;
    }

    const isTaken = taken.has(check.normalized);
    res.json({
      valid: true,
      available: !isTaken,
      normalized: check.normalized,
      error: isTaken ? `"${raw.trim()}" is already taken. Try one of these:` : null,
      suggestions,
      suggestionStatuses,
    });
  };
  app.get('/api/auth/check-username', handleCheckUsername);
  app.post('/api/auth/check-username', handleCheckUsername);

  // ---------------------------------------------------------------------------
  // Trusted server-side username + password auth (strictly uses Migration 0002 RPCs)
  // ---------------------------------------------------------------------------
  app.post('/api/auth/signup', async (req: Request, res: Response) => {
    const rate = await enforceRateLimit(hashBucket('signup', getClientIp(req)), 8, 300);
    if (!rate.ok) {
      sendRateLimitResponse(res, rate);
      return;
    }
    if (!supabaseAdmin || !supabasePublic) {
      res.status(503).json({
        error: 'Sign-ups are not ready yet. Please try again in a little while.',
      });
      return;
    }

    const body = req.body as Record<string, unknown> | undefined;
    const rawUsername = typeof body?.username === 'string' ? body.username : '';
    const rawEmail = typeof body?.email === 'string' ? body.email : '';
    const password = typeof body?.password === 'string' ? body.password : '';
    const confirmPassword =
      typeof body?.confirmPassword === 'string' ? body.confirmPassword : undefined;
    const marketingOptIn = body?.marketingOptIn === true;

    const check = validateUsername(rawUsername);
    if (!check.valid) {
      res.status(400).json({ error: check.error || 'Choose a valid username.' });
      return;
    }
    const emailCheck = validateEmailAddress(rawEmail);
    if (!emailCheck.ok) {
      res.status(400).json({ error: emailCheck.error });
      return;
    }
    const pwCheck = validatePasswordPair(password, confirmPassword);
    if (!pwCheck.ok) {
      res.status(400).json({ error: pwCheck.error });
      return;
    }

    const { data: emailOwner, error: emailLookupErr } = await supabaseAdmin.rpc(
      'get_auth_mapping_by_email',
      { p_email: emailCheck.email }
    );
    if (!emailLookupErr && Array.isArray(emailOwner) && emailOwner.length > 0) {
      res.status(409).json({
        error: 'An account already uses that email. Try signing in or resetting your password.',
      });
      return;
    }

    const { data: existing, error: existingErr } = await supabaseAdmin
      .from('profiles')
      .select('id')
      .eq('username', check.normalized)
      .maybeSingle();
    if (existingErr) {
      res.status(502).json({
        error: formatSupabaseError(existingErr, 'Account registration is temporarily unavailable.'),
      });
      return;
    }
    if (existing) {
      res.status(409).json({ error: 'That username is already taken. Try one of the suggestions below.' });
      return;
    }

    const internalEmail = `u.${crypto.randomUUID()}@${INTERNAL_AUTH_DOMAIN}`;
    const recoveryCode = generateRecoveryCode();
    const recoveryCodeHash = sha256Recovery(recoveryCode);
    const displayName = rawUsername.trim().replace(/^@+/, '').slice(0, 50) || check.normalized;

    const { data: created, error: createErr } = await supabaseAdmin.auth.admin.createUser({
      email: internalEmail,
      password,
      email_confirm: true,
      user_metadata: { username: check.normalized, display_name: displayName },
    });
    if (createErr || !created.user) {
      res.status(400).json({ error: formatSupabaseError(createErr, 'Could not create account. Please try again.') });
      return;
    }

    const { error: profileErr } = await supabaseAdmin.from('profiles').insert({
      id: created.user.id,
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
      await supabaseAdmin.auth.admin.deleteUser(created.user.id);
      res.status(profileErr.code === '23505' ? 409 : 500).json({
        error: profileErr.code === '23505' ? 'That username is already taken.' : 'Could not create account. Please try again.',
      });
      return;
    }

    // Strictly use Migration 0002 RPC — never store recovery hashes in user-visible app_metadata
    const { error: mapErr } = await supabaseAdmin.rpc('create_auth_mapping', {
      p_user_id: created.user.id,
      p_username: check.normalized,
      p_internal_email: internalEmail,
      p_recovery_code_hash: recoveryCodeHash,
    });
    if (mapErr) {
      await supabaseAdmin.auth.admin.deleteUser(created.user.id);
      res.status(isMissingRpcError(mapErr) ? 503 : 500).json({
        error: formatSupabaseError(mapErr, 'Could not create account. Please try again.'),
      });
      return;
    }

    let signInResult = await supabasePublic.auth.signInWithPassword({
      email: internalEmail,
      password,
    });
    if (signInResult.error || !signInResult.data?.session) {
      await new Promise((resolve) => setTimeout(resolve, 250));
      signInResult = await supabasePublic.auth.signInWithPassword({
        email: internalEmail,
        password,
      });
    }
    if (signInResult.error || !signInResult.data?.session) {
      console.error(
        '[auth/signup] post-signup signInWithPassword failed:',
        signInResult.error?.code || 'no_session',
        signInResult.error?.message || ''
      );
    }

    // Store real user email & hashed verification token (gracefully tolerates pre-0010 DBs)
    const verifyToken = generateOneTimeToken();
    const verifyExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    let emailStatus: 'sent' | 'not_configured' | 'failed' = 'not_configured';
    const { error: emailSaveErr } = await supabaseAdmin.rpc('set_user_email_and_verification', {
      p_user_id: created.user.id,
      p_email: emailCheck.email,
      p_token_hash: hashOneTimeToken('verify', verifyToken),
      p_expires_at: verifyExpiresAt,
      p_reset_verified: true,
    });
    if (!emailSaveErr) {
      await ensureEmailPreferencesRow(supabaseAdmin, created.user.id, marketingOptIn);
      const verifyUrl = `${resolveAppBaseUrl(req)}/verify-email?token=${encodeURIComponent(verifyToken)}`;
      const delivery = await sendVerificationEmail({
        to: emailCheck.email,
        username: check.normalized,
        verifyUrl,
      });
      emailStatus = delivery.status;
    } else if (isMissingRpcError(emailSaveErr)) {
      await supabaseAdmin.rpc('update_backup_email', {
        p_user_id: created.user.id,
        p_backup_email: emailCheck.email,
      });
    }

    const activeSession = signInResult.data?.session || null;
    res.json({
      username: check.normalized,
      email: emailCheck.email,
      emailVerified: false,
      emailStatus,
      sessionReady: Boolean(activeSession),
      session: activeSession
        ? {
            access_token: activeSession.access_token,
            refresh_token: activeSession.refresh_token,
          }
        : null,
    });
  });

  app.post('/api/auth/login', async (req: Request, res: Response) => {
    const ip = getClientIp(req);
    const ipRate = await enforceRateLimit(hashBucket('login', ip), 12, 60);
    if (!ipRate.ok) {
      sendRateLimitResponse(res, ipRate);
      return;
    }
    if (!supabaseAdmin || !supabasePublic) {
      res.status(503).json({
        error: 'Log-in is not ready yet. Please try again in a little while.',
      });
      return;
    }

    const body = req.body as Record<string, unknown> | undefined;
    const rawIdentifier =
      typeof body?.identifier === 'string'
        ? body.identifier.trim()
        : typeof body?.username === 'string'
          ? body.username.trim()
          : '';
    const password = typeof body?.password === 'string' ? body.password : '';
    if (!rawIdentifier || !password || password.length > MAX_PASSWORD_LENGTH) {
      res.status(401).json({ error: 'Username/email or password is incorrect.' });
      return;
    }

    const isEmailLogin = looksLikeEmail(rawIdentifier);
    const lookupKey = isEmailLogin ? rawIdentifier.toLowerCase() : normalizeHandle(rawIdentifier);
    if (!isEmailLogin && !/^[a-z0-9_]{3,24}$/.test(lookupKey)) {
      res.status(401).json({ error: 'Username/email or password is incorrect.' });
      return;
    }

    const acctRate = await enforceRateLimit(hashBucket('login-acct', `${ip}:${lookupKey}`), 8, 300);
    if (!acctRate.ok) {
      sendRateLimitResponse(res, acctRate);
      return;
    }

    const { data: mappingRows, error: mapErr } = isEmailLogin
      ? await supabaseAdmin.rpc('get_auth_mapping_by_email', { p_email: lookupKey })
      : await supabaseAdmin.rpc('get_auth_mapping_by_username', { p_username: lookupKey });
    if (mapErr) {
      console.error('[auth/login] mapping RPC failed:', mapErr.code || 'unknown', mapErr.message || '');
      res.status(isMissingRpcError(mapErr) ? 503 : 502).json({
        error: formatSupabaseError(mapErr, 'Authentication service is temporarily unavailable.'),
      });
      return;
    }

    const mapping = Array.isArray(mappingRows) ? mappingRows[0] || null : null;
    if (!mapping) {
      res.status(401).json({ error: 'Username/email or password is incorrect.' });
      return;
    }

    const { data: signInData, error: signInErr } = await supabasePublic.auth.signInWithPassword({
      email: mapping.internal_email,
      password,
    });
    if (signInErr || !signInData.session) {
      res.status(401).json({ error: 'Username/email or password is incorrect.' });
      return;
    }

    res.json({
      username: mapping.username,
      session: {
        access_token: signInData.session.access_token,
        refresh_token: signInData.session.refresh_token,
      },
    });
  });

  app.post('/api/auth/recovery', async (req: Request, res: Response) => {
    const ip = getClientIp(req);
    const rate = await enforceRateLimit(hashBucket('recovery', ip), 6, 300);
    if (!rate.ok) {
      sendRateLimitResponse(res, rate);
      return;
    }
    if (!supabaseAdmin) {
      res.status(503).json({ error: 'Supabase is not configured on the server yet.' });
      return;
    }

    const body = req.body as Record<string, unknown> | undefined;
    const action = typeof body?.action === 'string' ? body.action : '';

    if (action === 'reset-with-recovery-code') {
      const username = normalizeHandle(typeof body?.username === 'string' ? body.username : '');
      const recoveryCode = typeof body?.recoveryCode === 'string' ? body.recoveryCode : '';
      const newPassword = typeof body?.newPassword === 'string' ? body.newPassword : '';
      if (!/^[a-z0-9_]{3,24}$/.test(username) || normalizeRecoveryCode(recoveryCode).length < 8) {
        res.status(401).json({ error: 'Username or recovery code is incorrect.' });
        return;
      }
      if (newPassword.length < MIN_PASSWORD_LENGTH) {
        res.status(400).json({ error: 'New password must be at least 6 characters.' });
        return;
      }
      if (newPassword.length > MAX_PASSWORD_LENGTH) {
        res.status(400).json({ error: 'Password must be 128 characters or fewer.' });
        return;
      }

      const acctRate = await enforceRateLimit(hashBucket('recover-acct', `${ip}:${username}`), 5, 900);
      if (!acctRate.ok) {
        sendRateLimitResponse(res, acctRate);
        return;
      }

      const codeHash = sha256Recovery(recoveryCode);
      const { data: mappingRows, error: mapErr } = await supabaseAdmin.rpc(
        'get_auth_mapping_by_username',
        { p_username: username }
      );
      if (mapErr) {
        res.status(isMissingRpcError(mapErr) ? 503 : 502).json({
          error: formatSupabaseError(mapErr, 'Recovery service is temporarily unavailable.'),
        });
        return;
      }
      const mapping = Array.isArray(mappingRows) ? mappingRows[0] || null : null;
      const storedHash = typeof mapping?.recovery_code_hash === 'string' ? mapping.recovery_code_hash : '';
      if (!mapping || !timingSafeEqualHex(storedHash, codeHash)) {
        res.status(401).json({ error: 'Username or recovery code is incorrect.' });
        return;
      }

      const nextCode = generateRecoveryCode();
      const nextHash = sha256Recovery(nextCode);
      const { error: pwErr } = await supabaseAdmin.auth.admin.updateUserById(mapping.user_id, {
        password: newPassword,
      });
      if (pwErr) {
        res.status(500).json({ error: 'Could not update password. Please try again.' });
        return;
      }
      const { error: rotErr } = await supabaseAdmin.rpc('update_recovery_code_hash', {
        p_user_id: mapping.user_id,
        p_recovery_code_hash: nextHash,
      });
      if (rotErr) {
        res.status(500).json({ error: 'Password updated, please rotate your recovery code in settings.' });
        return;
      }
      res.json({ ok: true, recoveryCode: nextCode });
      return;
    }

    // Authenticated recovery actions (strictly scoped to caller's verified JWT user ID)
    const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
    if (!token) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const { data: authData, error: userErr } = await supabaseAdmin.auth.getUser(token);
    if (userErr || !authData.user) {
      res.status(401).json({ error: 'Invalid or expired session.' });
      return;
    }

    const userId = authData.user.id;
    const userRate = await enforceRateLimit(hashBucket('recovery-user', userId), 15, 300);
    if (!userRate.ok) {
      sendRateLimitResponse(res, userRate);
      return;
    }

    if (action === 'rotate-recovery-code') {
      const recoveryCode = generateRecoveryCode();
      const { error: rotErr } = await supabaseAdmin.rpc('update_recovery_code_hash', {
        p_user_id: userId,
        p_recovery_code_hash: sha256Recovery(recoveryCode),
      });
      if (rotErr) {
        res.status(500).json({ error: formatSupabaseError(rotErr, 'Could not create recovery code.') });
        return;
      }
      void dispatchServerPush(userId, 'account').catch(() => {});
      res.json({ ok: true, recoveryCode });
      return;
    }

    if (action === 'update-backup-email') {
      const email = typeof body?.email === 'string' ? body.email.trim().slice(0, 254) : '';
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        res.status(400).json({ error: 'Enter a valid backup email address.' });
        return;
      }
      const { error: emailErr } = await supabaseAdmin.rpc('update_backup_email', {
        p_user_id: userId,
        p_backup_email: email || '',
      });
      if (emailErr) {
        res.status(500).json({ error: formatSupabaseError(emailErr, 'Could not save backup email.') });
        return;
      }
      void dispatchServerPush(userId, 'account').catch(() => {});
      res.json({ ok: true, backupEmail: email });
      return;
    }

    if (action === 'get-recovery-status') {
      const { data: statusRows, error: statusErr } = await supabaseAdmin.rpc('get_recovery_status', {
        p_user_id: userId,
      });
      if (statusErr) {
        res.status(500).json({ error: formatSupabaseError(statusErr, 'Could not load recovery status.') });
        return;
      }
      const status = Array.isArray(statusRows) ? statusRows[0] || null : null;
      res.json({
        hasRecoveryCode: Boolean(status?.has_recovery_code),
        backupEmail: status?.backup_email || '',
      });
      return;
    }

    res.status(400).json({ error: 'Unsupported recovery action.' });
  });

  // ---------------------------------------------------------------------------
  // Server-side anonymous message validation & delivery (mirrors Edge Function)
  // ---------------------------------------------------------------------------
  app.post('/api/validate-message', async (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown> | undefined;
    const content = typeof body?.content === 'string' ? body.content : '';
    const recipientUsername = typeof body?.recipientUsername === 'string'
      ? body.recipientUsername.trim().toLowerCase()
      : '';
    const honeypot = typeof body?.website === 'string' ? body.website.trim() : '';

    if (honeypot.length > 0) {
      res.status(400).json({ allowed: false, code: 'spam', reason: 'Submission blocked by spam filter.' });
      return;
    }
    if (content.length > MAX_RAW_CONTENT_LENGTH) {
      res.status(400).json({ allowed: false, code: 'validation', reason: 'Message is too long.' });
      return;
    }
    if (!/^[a-z0-9_]{3,24}$/.test(recipientUsername)) {
      res.status(400).json({ allowed: false, code: 'invalid_recipient', reason: 'Invalid recipient handle.' });
      return;
    }
    const rate = await enforceRateLimit(hashBucket('msg', `${getClientIp(req)}:${recipientUsername}`), 6, 60);
    if (!rate.ok) {
      if (rate.retryAfterSec) res.setHeader('Retry-After', String(rate.retryAfterSec));
      res.status(rate.status).json({
        allowed: false,
        code: 'rate_limited',
        reason: rate.error,
      });
      return;
    }
    const result = moderateMessageInput(content);
    if (!result.allowed) {
      res.status(400).json({
        allowed: false,
        code: result.flagged ? 'moderation' : 'validation',
        reason: result.reason,
        maxLength: MESSAGE_MAX_LENGTH,
      });
      return;
    }
    res.json({ allowed: true, sanitized: result.sanitized, flagged: result.flagged });
  });

  app.post('/api/send-message', async (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown> | undefined;
    const rawRecipient = typeof body?.recipientUsername === 'string' ? body.recipientUsername : '';
    const content = typeof body?.content === 'string' ? body.content : '';
    const categoryRaw = typeof body?.category === 'string' ? body.category : 'general';
    const category = ALLOWED_CATEGORIES.has(categoryRaw) ? categoryRaw : 'general';
    const honeypot = typeof body?.website === 'string' ? body.website.trim() : '';

    if (honeypot.length > 0) {
      res.status(400).json({ error: 'Submission blocked by spam filter.' });
      return;
    }
    if (content.length > MAX_RAW_CONTENT_LENGTH) {
      res.status(400).json({ error: 'Message is too long.' });
      return;
    }
    const handleCheck = validateUsername(rawRecipient);
    if (!handleCheck.valid) {
      res.status(400).json({ error: 'Invalid recipient handle.' });
      return;
    }
    const ip = getClientIp(req);
    const visitorRate = await enforceRateLimit(hashBucket('send', `${ip}:${handleCheck.normalized}`), 6, 60);
    if (!visitorRate.ok) {
      sendRateLimitResponse(res, visitorRate);
      return;
    }
    const recipientRate = await enforceRateLimit(hashBucket('send-recipient', handleCheck.normalized), 30, 60);
    if (!recipientRate.ok) {
      sendRateLimitResponse(res, recipientRate);
      return;
    }

    if (!supabaseAdmin) {
      res.status(503).json({ error: 'Supabase is not configured on the server yet.' });
      return;
    }

    const { data: recipient, error: recErr } = await supabaseAdmin
      .from('profiles')
      .select('id, username, prompt_text, accepting_messages, is_suspended')
      .eq('username', handleCheck.normalized)
      .maybeSingle();

    if (recErr) {
      res.status(503).json({ error: formatSupabaseError(recErr, 'Could not deliver message right now.') });
      return;
    }
    if (!recipient || recipient.is_suspended) {
      res.status(404).json({ error: 'Recipient not found.' });
      return;
    }
    if (!recipient.accepting_messages) {
      res.status(403).json({ error: 'This user is temporarily paused from receiving messages.' });
      return;
    }

    const { data: blocks } = await supabaseAdmin
      .from('blocked_users')
      .select('blocked_tag')
      .eq('user_id', recipient.id)
      .not('blocked_tag', 'is', null);
    const blockedTags = (blocks || []).map((b) => String(b.blocked_tag || '')).filter(Boolean);

    const mod = moderateMessageInput(content, blockedTags);
    if (!mod.allowed) {
      res.status(400).json({ error: mod.reason || 'Message could not be sent.' });
      return;
    }

    // No sender identity, IP, or request headers are stored
    const { data: inserted, error: insertErr } = await supabaseAdmin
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
      res.status(500).json({ error: 'Could not deliver message right now.' });
      return;
    }
    void dispatchServerPush(recipient.id, 'new_message', String(inserted.id)).catch(() => {});
    res.status(201).json({ ok: true, id: inserted.id });
  });

  // ---------------------------------------------------------------------------
  // Server-verified Admin actions (rate-limited + audited, mirrors Edge Fn)
  // ---------------------------------------------------------------------------
  app.post('/api/admin/actions', async (req: Request, res: Response) => {
    const authCheck = await verifyAdminCaller(req);
    if (!authCheck.ok) {
      res.status(authCheck.status).json({ error: authCheck.error });
      return;
    }
    if (!supabaseAdmin) return;

    const body = req.body as Record<string, unknown> | undefined;
    const action = typeof body?.action === 'string' ? body.action : '';
    const isMutation = ADMIN_MUTATION_ACTIONS.has(action);
    const rate = await enforceRateLimit(
      hashBucket(`admin-${isMutation ? 'write' : 'read'}`, authCheck.userId),
      isMutation ? 20 : 60,
      60
    );
    if (!rate.ok) {
      sendRateLimitResponse(res, rate);
      return;
    }

    if (action === 'stats') {
      const [usersRes, msgsRes, reportsRes, suspendedRes] = await Promise.all([
        supabaseAdmin.from('profiles').select('id', { count: 'exact', head: true }),
        supabaseAdmin.from('messages').select('id', { count: 'exact', head: true }),
        supabaseAdmin.from('reports').select('id', { count: 'exact', head: true }).eq('status', 'open'),
        supabaseAdmin.from('profiles').select('id', { count: 'exact', head: true }).eq('is_suspended', true),
      ]);
      res.json({
        totalUsers: usersRes.count || 0,
        totalMessages: msgsRes.count || 0,
        openReports: reportsRes.count || 0,
        suspendedAccounts: suspendedRes.count || 0,
      });
      return;
    }

    if (action === 'list-users') {
      const { data, error } = await supabaseAdmin
        .from('profiles')
        .select('id, username, display_name, avatar_url, bio, theme, prompt_text, accepting_messages, role, is_suspended, created_at, updated_at')
        .order('created_at', { ascending: false })
        .limit(100);
      if (error) {
        res.status(500).json({ error: 'Failed to load users.' });
        return;
      }
      res.json({ users: data || [] });
      return;
    }

    if (action === 'suspend-user') {
      const userId = typeof body?.userId === 'string' ? body.userId.trim() : '';
      if (!isUuid(userId) || typeof body?.isSuspended !== 'boolean') {
        res.status(400).json({ error: 'Invalid suspension request.' });
        return;
      }
      if (userId === authCheck.userId && body.isSuspended) {
        res.status(400).json({ error: 'You cannot suspend your own admin account.' });
        return;
      }
      const { data: updated, error } = await supabaseAdmin
        .from('profiles')
        .update({ is_suspended: body.isSuspended })
        .eq('id', userId)
        .select('id, is_suspended')
        .maybeSingle();
      if (error) {
        res.status(500).json({ error: 'Failed to update account status.' });
        return;
      }
      if (!updated) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }
      await writeAdminAuditLog(
        authCheck.userId,
        body.isSuspended ? 'suspend_user' : 'reinstate_user',
        'user',
        userId,
        { is_suspended: body.isSuspended }
      );
      void dispatchServerPush(userId, 'account').catch(() => {});
      res.json({ ok: true });
      return;
    }

    if (action === 'list-messages') {
      const { data, error } = await supabaseAdmin
        .from('messages')
        .select('id, recipient_id, recipient_username, content, category, prompt_text, status, is_read, is_favorite, is_reported, response_text, response_theme, created_at, updated_at')
        .order('created_at', { ascending: false })
        .limit(100);
      if (error) {
        res.status(500).json({ error: 'Failed to load messages.' });
        return;
      }
      res.json({ messages: data || [] });
      return;
    }

    if (action === 'update-message-status') {
      const messageId = typeof body?.messageId === 'string' ? body.messageId.trim() : '';
      const status = typeof body?.status === 'string' ? body.status : '';
      if (!isUuid(messageId) || !ALLOWED_MESSAGE_STATUSES.has(status)) {
        res.status(400).json({ error: 'Invalid message status.' });
        return;
      }
      const { data: updated, error } = await supabaseAdmin
        .from('messages')
        .update({ status })
        .eq('id', messageId)
        .select('id, status')
        .maybeSingle();
      if (error) {
        res.status(500).json({ error: 'Failed to update message status.' });
        return;
      }
      if (!updated) {
        res.status(404).json({ error: 'Message not found.' });
        return;
      }
      await writeAdminAuditLog(authCheck.userId, 'update_message_status', 'message', messageId, { status });
      res.json({ ok: true });
      return;
    }

    if (action === 'list-reports') {
      const { data, error } = await supabaseAdmin
        .from('reports')
        .select('id, message_id, reporter_id, reported_username, reason, details, status, created_at, updated_at')
        .order('created_at', { ascending: false })
        .limit(100);
      if (error) {
        res.status(500).json({ error: 'Failed to load reports.' });
        return;
      }
      res.json({ reports: data || [] });
      return;
    }

    if (action === 'update-report-status') {
      const reportId = typeof body?.reportId === 'string' ? body.reportId.trim() : '';
      const status = typeof body?.status === 'string' ? body.status : '';
      if (!isUuid(reportId) || !ALLOWED_REPORT_STATUSES.has(status)) {
        res.status(400).json({ error: 'Invalid report status.' });
        return;
      }
      const { data: updated, error } = await supabaseAdmin
        .from('reports')
        .update({ status })
        .eq('id', reportId)
        .select('id, status')
        .maybeSingle();
      if (error) {
        res.status(500).json({ error: 'Failed to update report.' });
        return;
      }
      if (!updated) {
        res.status(404).json({ error: 'Report not found.' });
        return;
      }
      await writeAdminAuditLog(authCheck.userId, 'update_report_status', 'report', reportId, { status });
      res.json({ ok: true });
      return;
    }

    res.status(400).json({ error: 'Unsupported admin action.' });
  });

  // ---------------------------------------------------------------------------
  // Web Push notifications API (mirrors Supabase send-push Edge Function)
  // ---------------------------------------------------------------------------
  app.post('/api/push', async (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown> | undefined;
    const action = typeof body?.action === 'string' ? body.action : '';

    if (action === 'config') {
      res.json({ configured: hasVapidKeys, publicKey: hasVapidKeys ? VAPID_PUBLIC_KEY : '' });
      return;
    }

    const auth = await verifyAuthenticatedCaller(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }
    if (!supabaseAdmin) return;

    const rate = await enforceRateLimit(hashBucket('push-api', auth.userId), 30, 60);
    if (!rate.ok) {
      sendRateLimitResponse(res, rate);
      return;
    }

    if (action === 'subscribe') {
      const subObj = body?.subscription && typeof body.subscription === 'object'
        ? (body.subscription as Record<string, unknown>)
        : {};
      const valid = validatePushSubscriptionInput({
        ...subObj,
        deviceLabel: body?.deviceLabel,
        userAgent: body?.userAgent,
      });
      if (!valid.ok) {
        res.status(400).json({ error: valid.error });
        return;
      }
      const { error: deleteErr } = await supabaseAdmin
        .from('push_subscriptions')
        .delete()
        .eq('endpoint', valid.endpoint)
        .neq('user_id', auth.userId);
      if (deleteErr) {
        console.error('[push/subscribe-cleanup]', deleteErr.code, deleteErr.message);
        res.status(500).json({ error: formatSupabaseError(deleteErr, 'Could not save notification subscription.') });
        return;
      }

      const { data, error } = await supabaseAdmin
        .from('push_subscriptions')
        .upsert(
          {
            user_id: auth.userId,
            endpoint: valid.endpoint,
            p256dh: valid.p256dh,
            auth: valid.auth,
            device_label: valid.deviceLabel,
            user_agent: valid.userAgent,
          },
          { onConflict: 'endpoint' }
        )
        .select('id, user_id, endpoint, device_label, created_at, updated_at')
        .single();
      if (error || !data) {
        if (error) console.error('[push/subscribe]', error.code, error.message);
        res.status(500).json({ error: formatSupabaseError(error, 'Could not save notification subscription.') });
        return;
      }
      res.json({ ok: true, subscription: data });
      return;
    }

    if (action === 'unsubscribe') {
      const subscriptionId = typeof body?.subscriptionId === 'string' ? body.subscriptionId.trim() : '';
      const endpoint = typeof body?.endpoint === 'string' ? body.endpoint.trim() : '';
      if (subscriptionId && isUuid(subscriptionId)) {
        await supabaseAdmin
          .from('push_subscriptions')
          .delete()
          .eq('id', subscriptionId)
          .eq('user_id', auth.userId);
        res.json({ ok: true });
        return;
      }
      if (endpoint && endpoint.startsWith('https://') && endpoint.length <= 2048) {
        await supabaseAdmin
          .from('push_subscriptions')
          .delete()
          .eq('endpoint', endpoint)
          .eq('user_id', auth.userId);
        res.json({ ok: true });
        return;
      }
      res.status(400).json({ error: 'Provide a valid subscription ID or endpoint.' });
      return;
    }

    if (action === 'list-devices') {
      const { data, error } = await supabaseAdmin
        .from('push_subscriptions')
        .select('id, user_id, endpoint, device_label, created_at, updated_at')
        .eq('user_id', auth.userId)
        .order('updated_at', { ascending: false })
        .limit(20);
      if (error) {
        res.status(500).json({ error: formatSupabaseError(error, 'Could not load registered devices.') });
        return;
      }
      res.json({ devices: data || [] });
      return;
    }

    if (action === 'get-preferences') {
      const { data, error } = await supabaseAdmin
        .from('notification_preferences')
        .select('push_enabled, notify_new_message, notify_reaction, notify_response, notify_account, notify_game_activity')
        .eq('user_id', auth.userId)
        .maybeSingle();
      if (error && /notify_game_activity/i.test(String(error.message || ''))) {
        const fallback = await supabaseAdmin
          .from('notification_preferences')
          .select('push_enabled, notify_new_message, notify_reaction, notify_response, notify_account')
          .eq('user_id', auth.userId)
          .maybeSingle();
        res.json({
          preferences: fallback.data
            ? { ...fallback.data, notify_game_activity: true }
            : {
                push_enabled: true,
                notify_new_message: true,
                notify_reaction: true,
                notify_response: true,
                notify_account: true,
                notify_game_activity: true,
              },
        });
        return;
      }
      res.json({
        preferences: data || {
          push_enabled: true,
          notify_new_message: true,
          notify_reaction: true,
          notify_response: true,
          notify_account: true,
          notify_game_activity: true,
        },
      });
      return;
    }

    if (action === 'update-preferences') {
      const coreRow = {
        user_id: auth.userId,
        push_enabled: typeof body?.pushEnabled === 'boolean' ? body.pushEnabled : true,
        notify_new_message: typeof body?.notifyNewMessage === 'boolean' ? body.notifyNewMessage : true,
        notify_reaction: typeof body?.notifyReaction === 'boolean' ? body.notifyReaction : true,
        notify_response: typeof body?.notifyResponse === 'boolean' ? body.notifyResponse : true,
        notify_account: typeof body?.notifyAccount === 'boolean' ? body.notifyAccount : true,
      };
      const extendedRow = {
        ...coreRow,
        notify_game_activity: typeof body?.notifyGameActivity === 'boolean' ? body.notifyGameActivity : true,
      };
      let { data, error } = await supabaseAdmin
        .from('notification_preferences')
        .upsert(extendedRow, { onConflict: 'user_id' })
        .select('push_enabled, notify_new_message, notify_reaction, notify_response, notify_account, notify_game_activity')
        .single();
      if (error && /notify_game_activity/i.test(String(error.message || ''))) {
        const retry = await supabaseAdmin
          .from('notification_preferences')
          .upsert(coreRow, { onConflict: 'user_id' })
          .select('push_enabled, notify_new_message, notify_reaction, notify_response, notify_account')
          .single();
        data = retry.data ? { ...retry.data, notify_game_activity: true } : null;
        error = retry.error;
      }
      if (error || !data) {
        if (error) console.error('[push/update-preferences]', error.code, error.message);
        res.status(500).json({ error: formatSupabaseError(error, 'Could not save notification preferences.') });
        return;
      }
      res.json({ ok: true, preferences: data });
      return;
    }

    if (action === 'notify') {
      const event = typeof body?.event === 'string' ? (body.event as PushEventKind) : 'test';
      const targetId = typeof body?.targetId === 'string' ? body.targetId.trim() : undefined;
      if (!new Set<PushEventKind>(['reaction', 'response', 'account', 'test']).has(event)) {
        res.status(400).json({ error: 'Unsupported notification event.' });
        return;
      }
      if (targetId && (event === 'reaction' || event === 'response')) {
        if (!isUuid(targetId)) {
          res.status(400).json({ error: 'Invalid target message ID.' });
          return;
        }
        const { data: msg } = await supabaseAdmin
          .from('messages')
          .select('id, recipient_id')
          .eq('id', targetId)
          .maybeSingle();
        if (!msg || msg.recipient_id !== auth.userId) {
          res.status(403).json({ error: 'Forbidden.' });
          return;
        }
      }
      if (event === 'test') {
        const testRate = await enforceRateLimit(hashBucket('push-test', auth.userId), 5, 300);
        if (!testRate.ok) {
          sendRateLimitResponse(res, testRate);
          return;
        }
      }
      const result = await dispatchServerPush(auth.userId, event, targetId);
      res.json({ ok: true, ...result });
      return;
    }

    res.status(400).json({ error: 'Unsupported push action.' });
  });

  // ---------------------------------------------------------------------------
  // Social Entertainment, Games, Daily Whisper, Discover, Streaks & Achievements
  // ---------------------------------------------------------------------------
  registerSocialRoutes(app, {
    supabaseAdmin,
    getClientIp,
    hashBucket,
    enforceRateLimit,
    sendRateLimitResponse,
    verifyAuthenticatedCaller,
    verifyAdminCaller,
    dispatchServerPush,
  });

  // ---------------------------------------------------------------------------
  // Whisper Circles (Multiplayer Rooms, Bottle Spin, AI Game Master)
  // ---------------------------------------------------------------------------
  registerCirclesRoutes(app, {
    supabaseAdmin,
    getClientIp,
    hashBucket,
    enforceRateLimit,
    sendRateLimitResponse,
    verifyAuthenticatedCaller,
    verifyAdminCaller,
    dispatchServerPush,
  });

  // ---------------------------------------------------------------------------
  // User Feedback (DB + Resend email to bignate09129607331@gmail.com) & Feature Flags
  // ---------------------------------------------------------------------------
  registerFeedbackRoutes(app, {
    supabaseAdmin,
    hashBucket,
    enforceRateLimit,
    sendRateLimitResponse,
    verifyAuthenticatedCaller,
    verifyAdminCaller,
    writeAdminAuditLog,
  });

  // ---------------------------------------------------------------------------
  // Email Verification, Password Reset & Notification Preferences
  // ---------------------------------------------------------------------------
  registerAuthEmailRoutes(app, {
    supabaseAdmin,
    getClientIp,
    hashBucket,
    enforceRateLimit,
    sendRateLimitResponse,
    verifyAuthenticatedCaller,
    dispatchServerPush,
  });

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    const STATIC_EXT_RE = /\.(?:js|mjs|css|map|png|jpe?g|webp|gif|svg|ico|woff2?|ttf|webmanifest|json)$/i;
    app.use(
      express.static(distPath, {
        setHeaders: (res, filePath) => {
          const base = path.basename(filePath);
          if (base === 'sw.js') {
            res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
            res.setHeader('Service-Worker-Allowed', '/');
            res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
          } else if (base === 'manifest.webmanifest') {
            res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
            res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
          } else if (base === 'offline.html' || base === 'index.html') {
            res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
          }
        },
      })
    );
    app.get('*', (req, res) => {
      if (STATIC_EXT_RE.test(req.path)) {
        res.status(404).end();
        return;
      }
      res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Whisper server running at http://localhost:${PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start Whisper server:', err);
  process.exit(1);
});
