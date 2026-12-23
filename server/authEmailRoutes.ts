import crypto from 'crypto';
import type { Express, Request, Response } from 'express';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  DEFAULT_EMAIL_PREFERENCES,
  looksLikeEmail,
  validateEmailAddress,
  validatePasswordPair,
} from '../src/utils/authValidation.ts';
import { normalizeHandle } from '../src/utils/usernameSuggestions.ts';
import {
  isEmailProviderConfigured,
  resolveAppBaseUrl,
  sendPasswordResetEmail,
  sendVerificationEmail,
} from './emailService.ts';

interface AuthEmailRouteDeps {
  supabaseAdmin: SupabaseClient | null;
  getClientIp: (req: Request) => string;
  hashBucket: (scope: string, key: string) => string;
  enforceRateLimit: (
    bucketKey: string,
    maxHits: number,
    windowSeconds: number
  ) => Promise<{ ok: true } | { ok: false; status: number; error: string; retryAfterSec?: number }>;
  sendRateLimitResponse: (
    res: Response,
    limited: { status: number; error: string; retryAfterSec?: number }
  ) => void;
  verifyAuthenticatedCaller: (
    req: Request
  ) => Promise<{ ok: true; userId: string } | { ok: false; status: number; error: string }>;
  dispatchServerPush?: (
    userId: string,
    event: 'account',
    targetId?: string
  ) => Promise<{ sent: number; removed: number; skipped?: string }>;
}

const VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;
const RESET_TTL_MS = 60 * 60 * 1000;

export function hashOneTimeToken(prefix: string, token: string): string {
  return crypto.createHash('sha256').update(`hushdrop-${prefix}:${token.trim()}`).digest('hex');
}

export function generateOneTimeToken(): string {
  return crypto.randomBytes(24).toString('base64url');
}

function isMissingMigrationError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { code?: unknown; message?: unknown };
  const code = typeof e.code === 'string' ? e.code : '';
  const msg = typeof e.message === 'string' ? e.message : '';
  return (
    code === 'PGRST202' ||
    code === 'PGRST205' ||
    code === '42883' ||
    code === '42P01' ||
    /could not find the function|could not find the table|relation .* does not exist/i.test(msg)
  );
}

export async function ensureEmailPreferencesRow(
  supabaseAdmin: SupabaseClient,
  userId: string,
  marketingOptIn?: boolean
): Promise<string | null> {
  try {
    const { data: existing } = await supabaseAdmin
      .from('email_preferences')
      .select('unsubscribe_token')
      .eq('user_id', userId)
      .maybeSingle();
    if (existing?.unsubscribe_token) {
      return String(existing.unsubscribe_token);
    }
    const token = generateOneTimeToken();
    const optedIn = Boolean(marketingOptIn);
    await supabaseAdmin.from('email_preferences').insert({
      user_id: userId,
      account_alerts: true,
      game_invites: true,
      product_updates: optedIn,
      release_announcements: optedIn,
      marketing_opt_in_at: optedIn ? new Date().toISOString() : null,
      unsubscribe_token: token,
    });
    return token;
  } catch {
    return null;
  }
}

export function registerAuthEmailRoutes(app: Express, deps: AuthEmailRouteDeps): void {
  const {
    supabaseAdmin,
    getClientIp,
    hashBucket,
    enforceRateLimit,
    sendRateLimitResponse,
    verifyAuthenticatedCaller,
    dispatchServerPush,
  } = deps;

  // ---------------------------------------------------------------------------
  // Authenticated email & verification status
  // ---------------------------------------------------------------------------
  app.get('/api/auth/email-status', async (req: Request, res: Response) => {
    const auth = await verifyAuthenticatedCaller(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }
    if (!supabaseAdmin) {
      res.status(503).json({ error: 'Account settings are not ready yet.' });
      return;
    }

    const { data, error } = await supabaseAdmin.rpc('get_user_email_status', {
      p_user_id: auth.userId,
    });
    if (error) {
      if (isMissingMigrationError(error)) {
        const legacy = await supabaseAdmin.rpc('get_recovery_status', { p_user_id: auth.userId });
        const legacyRow = Array.isArray(legacy.data) ? legacy.data[0] || null : null;
        res.json({
          email: legacyRow?.backup_email || '',
          verified: false,
          hasRecoveryCode: Boolean(legacyRow?.has_recovery_code),
          backupEmail: legacyRow?.backup_email || '',
          emailProviderConfigured: isEmailProviderConfigured(),
          migrationRequired: true,
        });
        return;
      }
      res.status(500).json({ error: 'Could not load your email settings right now.' });
      return;
    }

    const row = Array.isArray(data) ? data[0] || null : null;
    res.json({
      email: String(row?.email || ''),
      verified: Boolean(row?.email_verified_at),
      verifiedAt: row?.email_verified_at ? String(row.email_verified_at) : null,
      hasRecoveryCode: Boolean(row?.has_recovery_code),
      backupEmail: String(row?.backup_email || ''),
      emailProviderConfigured: isEmailProviderConfigured(),
    });
  });

  // ---------------------------------------------------------------------------
  // Verify email via one-time link token
  // ---------------------------------------------------------------------------
  app.post('/api/auth/verify-email', async (req: Request, res: Response) => {
    const rate = await enforceRateLimit(hashBucket('verify-email', getClientIp(req)), 15, 300);
    if (!rate.ok) {
      sendRateLimitResponse(res, rate);
      return;
    }
    if (!supabaseAdmin) {
      res.status(503).json({ error: 'Verification is temporarily unavailable.' });
      return;
    }
    const body = req.body as Record<string, unknown> | undefined;
    const token = typeof body?.token === 'string' ? body.token.trim() : '';
    if (token.length < 16 || token.length > 128) {
      res.status(400).json({ error: 'This verification link is invalid or expired.' });
      return;
    }

    const { data, error } = await supabaseAdmin.rpc('verify_email_by_token_hash', {
      p_token_hash: hashOneTimeToken('verify', token),
    });
    if (error) {
      res.status(isMissingMigrationError(error) ? 503 : 500).json({
        error: 'Could not verify your email right now. Please try again.',
      });
      return;
    }
    const verifiedRow = Array.isArray(data) ? data[0] || null : null;
    if (!verifiedRow) {
      res.status(400).json({ error: 'This verification link is invalid or has expired. Request a new link from Settings.' });
      return;
    }
    res.json({
      ok: true,
      username: String(verifiedRow.username || ''),
      email: String(verifiedRow.email || ''),
    });
  });

  // ---------------------------------------------------------------------------
  // Resend verification email (authenticated)
  // ---------------------------------------------------------------------------
  app.post('/api/auth/resend-verification', async (req: Request, res: Response) => {
    const auth = await verifyAuthenticatedCaller(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }
    if (!supabaseAdmin) {
      res.status(503).json({ error: 'Verification is temporarily unavailable.' });
      return;
    }
    const rate = await enforceRateLimit(hashBucket('resend-verify', auth.userId), 3, 600);
    if (!rate.ok) {
      sendRateLimitResponse(res, rate);
      return;
    }

    const { data: statusRows, error: statusErr } = await supabaseAdmin.rpc('get_user_email_status', {
      p_user_id: auth.userId,
    });
    if (statusErr) {
      res.status(isMissingMigrationError(statusErr) ? 503 : 500).json({
        error: 'Email verification is still being set up. Please try again soon.',
      });
      return;
    }
    const row = Array.isArray(statusRows) ? statusRows[0] || null : null;
    const email = String(row?.email || '').trim();
    if (!email) {
      res.status(400).json({ error: 'Add your email address first before verifying.' });
      return;
    }
    if (row?.email_verified_at) {
      res.json({ ok: true, alreadyVerified: true, emailStatus: 'sent' });
      return;
    }

    const { data: profile } = await supabaseAdmin
      .from('profiles')
      .select('username')
      .eq('id', auth.userId)
      .maybeSingle();

    const token = generateOneTimeToken();
    const expiresAt = new Date(Date.now() + VERIFICATION_TTL_MS).toISOString();
    const { error: setErr } = await supabaseAdmin.rpc('set_user_email_and_verification', {
      p_user_id: auth.userId,
      p_email: email,
      p_token_hash: hashOneTimeToken('verify', token),
      p_expires_at: expiresAt,
      p_reset_verified: false,
    });
    if (setErr) {
      res.status(500).json({ error: 'Could not create a verification link right now.' });
      return;
    }

    const verifyUrl = `${resolveAppBaseUrl(req)}/verify-email?token=${encodeURIComponent(token)}`;
    const delivery = await sendVerificationEmail({
      to: email,
      username: String(profile?.username || 'friend'),
      verifyUrl,
    });

    res.json({
      ok: true,
      emailStatus: delivery.status,
      message:
        delivery.status === 'sent'
          ? 'Verification link sent! Check your inbox and spam folder.'
          : delivery.status === 'not_configured'
            ? 'Your email is saved, but live email sending is not configured on this server yet.'
            : 'We saved your email, but could not send the verification email just now. Try again shortly.',
    });
  });

  // ---------------------------------------------------------------------------
  // Link or update account email (authenticated)
  // ---------------------------------------------------------------------------
  app.post('/api/auth/update-email', async (req: Request, res: Response) => {
    const auth = await verifyAuthenticatedCaller(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }
    if (!supabaseAdmin) {
      res.status(503).json({ error: 'Account settings are temporarily unavailable.' });
      return;
    }
    const rate = await enforceRateLimit(hashBucket('update-email', auth.userId), 5, 600);
    if (!rate.ok) {
      sendRateLimitResponse(res, rate);
      return;
    }

    const body = req.body as Record<string, unknown> | undefined;
    const check = validateEmailAddress(typeof body?.email === 'string' ? body.email : '');
    if (!check.ok) {
      res.status(400).json({ error: check.error });
      return;
    }

    // Ensure no other account owns this email
    const { data: existingRows, error: lookupErr } = await supabaseAdmin.rpc(
      'get_auth_mapping_by_email',
      { p_email: check.email }
    );
    if (lookupErr) {
      if (isMissingMigrationError(lookupErr)) {
        res.status(503).json({ error: 'Email updates require the latest database migration.' });
        return;
      }
      res.status(500).json({ error: 'Could not check email availability right now.' });
      return;
    }
    const owner = Array.isArray(existingRows) ? existingRows[0] || null : null;
    if (owner && String(owner.user_id) !== auth.userId) {
      res.status(409).json({ error: 'That email is already linked to another Whisper account.' });
      return;
    }

    const token = generateOneTimeToken();
    const expiresAt = new Date(Date.now() + VERIFICATION_TTL_MS).toISOString();
    const { error: updateErr } = await supabaseAdmin.rpc('set_user_email_and_verification', {
      p_user_id: auth.userId,
      p_email: check.email,
      p_token_hash: hashOneTimeToken('verify', token),
      p_expires_at: expiresAt,
      p_reset_verified: true,
    });
    if (updateErr) {
      res.status(updateErr.code === '23505' ? 409 : 500).json({
        error:
          updateErr.code === '23505'
            ? 'That email is already linked to another Whisper account.'
            : 'Could not update your email right now.',
      });
      return;
    }

    await ensureEmailPreferencesRow(supabaseAdmin, auth.userId, false);

    const { data: profile } = await supabaseAdmin
      .from('profiles')
      .select('username')
      .eq('id', auth.userId)
      .maybeSingle();

    const verifyUrl = `${resolveAppBaseUrl(req)}/verify-email?token=${encodeURIComponent(token)}`;
    const delivery = await sendVerificationEmail({
      to: check.email,
      username: String(profile?.username || 'friend'),
      verifyUrl,
    });

    if (dispatchServerPush) {
      void dispatchServerPush(auth.userId, 'account').catch(() => {});
    }

    res.json({
      ok: true,
      email: check.email,
      verified: false,
      emailStatus: delivery.status,
      message:
        delivery.status === 'sent'
          ? 'Email updated! We sent a verification link to confirm it.'
          : delivery.status === 'not_configured'
            ? 'Email saved. Live verification email sending is not configured on this server yet.'
            : 'Email saved, though we could not send the verification link right now. You can resend it from Settings.',
    });
  });

  // ---------------------------------------------------------------------------
  // Forgot password (sends reset link to verified email — non-enumerating)
  // ---------------------------------------------------------------------------
  app.post('/api/auth/forgot-password', async (req: Request, res: Response) => {
    const rate = await enforceRateLimit(hashBucket('forgot-pw', getClientIp(req)), 6, 300);
    if (!rate.ok) {
      sendRateLimitResponse(res, rate);
      return;
    }
    const genericOk = {
      ok: true,
      message:
        'If an account with a verified email matches that info, we sent a password reset link. Check your inbox and spam folder.',
      emailProviderConfigured: isEmailProviderConfigured(),
    };
    if (!supabaseAdmin) {
      res.status(503).json({ error: 'Password reset is not available right now.' });
      return;
    }

    const body = req.body as Record<string, unknown> | undefined;
    const rawIdentifier = typeof body?.identifier === 'string' ? body.identifier.trim() : '';
    if (!rawIdentifier || rawIdentifier.length < 3 || rawIdentifier.length > 254) {
      res.status(400).json({ error: 'Enter your email address or username.' });
      return;
    }

    let mapping: {
      user_id?: string;
      username?: string;
      email?: string;
      email_verified_at?: string | null;
    } | null = null;

    if (looksLikeEmail(rawIdentifier)) {
      const emailCheck = validateEmailAddress(rawIdentifier);
      if (!emailCheck.ok) {
        res.status(400).json({ error: 'Enter a valid email address or username.' });
        return;
      }
      const { data, error } = await supabaseAdmin.rpc('get_auth_mapping_by_email', {
        p_email: emailCheck.email,
      });
      if (error) {
        res.json(genericOk);
        return;
      }
      mapping = Array.isArray(data) ? data[0] || null : null;
    } else {
      const normalized = normalizeHandle(rawIdentifier);
      const { data: userLookup, error: userErr } = await supabaseAdmin.rpc(
        'get_auth_mapping_by_username',
        { p_username: normalized }
      );
      if (userErr || !Array.isArray(userLookup) || !userLookup[0]?.user_id) {
        res.json(genericOk);
        return;
      }
      const userId = String(userLookup[0].user_id);
      const { data: statusRows } = await supabaseAdmin.rpc('get_user_email_status', {
        p_user_id: userId,
      });
      const st = Array.isArray(statusRows) ? statusRows[0] || null : null;
      if (st?.email) {
        mapping = {
          user_id: userId,
          username: String(userLookup[0].username || normalized),
          email: String(st.email),
          email_verified_at: st.email_verified_at ? String(st.email_verified_at) : null,
        };
      }
    }

    if (!mapping?.user_id || !mapping.email || !mapping.email_verified_at) {
      res.json(genericOk);
      return;
    }

    const token = generateOneTimeToken();
    const expiresAt = new Date(Date.now() + RESET_TTL_MS).toISOString();
    const { error: setErr } = await supabaseAdmin.rpc('set_password_reset_token', {
      p_user_id: mapping.user_id,
      p_token_hash: hashOneTimeToken('reset', token),
      p_expires_at: expiresAt,
    });
    if (!setErr) {
      const resetUrl = `${resolveAppBaseUrl(req)}/reset-password?token=${encodeURIComponent(token)}`;
      await sendPasswordResetEmail({
        to: mapping.email,
        username: mapping.username || 'friend',
        resetUrl,
      });
    }

    res.json(genericOk);
  });

  // ---------------------------------------------------------------------------
  // Complete password reset using one-time token
  // ---------------------------------------------------------------------------
  app.post('/api/auth/reset-password', async (req: Request, res: Response) => {
    const rate = await enforceRateLimit(hashBucket('reset-pw', getClientIp(req)), 8, 300);
    if (!rate.ok) {
      sendRateLimitResponse(res, rate);
      return;
    }
    if (!supabaseAdmin) {
      res.status(503).json({ error: 'Password reset is temporarily unavailable.' });
      return;
    }

    const body = req.body as Record<string, unknown> | undefined;
    const token = typeof body?.token === 'string' ? body.token.trim() : '';
    const newPassword = typeof body?.newPassword === 'string' ? body.newPassword : '';
    const confirmPassword =
      typeof body?.confirmPassword === 'string' ? body.confirmPassword : undefined;

    if (token.length < 16 || token.length > 128) {
      res.status(400).json({ error: 'This password reset link is invalid or expired.' });
      return;
    }
    const pwCheck = validatePasswordPair(newPassword, confirmPassword);
    if (!pwCheck.ok) {
      res.status(400).json({ error: pwCheck.error });
      return;
    }

    const { data, error } = await supabaseAdmin.rpc('consume_password_reset_token', {
      p_token_hash: hashOneTimeToken('reset', token),
    });
    if (error) {
      res.status(isMissingMigrationError(error) ? 503 : 500).json({
        error: 'Could not reset password right now. Please try again.',
      });
      return;
    }
    const row = Array.isArray(data) ? data[0] || null : null;
    if (!row?.user_id) {
      res.status(400).json({ error: 'This reset link is invalid or has expired. Request a new one.' });
      return;
    }

    const { error: pwErr } = await supabaseAdmin.auth.admin.updateUserById(String(row.user_id), {
      password: newPassword,
    });
    if (pwErr) {
      res.status(500).json({ error: 'Could not save your new password. Please try again.' });
      return;
    }

    if (dispatchServerPush) {
      void dispatchServerPush(String(row.user_id), 'account').catch(() => {});
    }

    res.json({ ok: true, username: String(row.username || '') });
  });

  // ---------------------------------------------------------------------------
  // Email notification & optional marketing preferences
  // ---------------------------------------------------------------------------
  app.get('/api/account/email-preferences', async (req: Request, res: Response) => {
    const auth = await verifyAuthenticatedCaller(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }
    if (!supabaseAdmin) {
      res.status(503).json({ error: 'Email preferences are not ready yet.' });
      return;
    }

    await ensureEmailPreferencesRow(supabaseAdmin, auth.userId, false);
    const { data, error } = await supabaseAdmin
      .from('email_preferences')
      .select('account_alerts, game_invites, product_updates, release_announcements, marketing_opt_in_at')
      .eq('user_id', auth.userId)
      .maybeSingle();

    if (error) {
      res.json({ ...DEFAULT_EMAIL_PREFERENCES, migrationRequired: isMissingMigrationError(error) });
      return;
    }

    res.json({
      accountAlerts: data ? data.account_alerts !== false : true,
      gameInvites: data ? data.game_invites !== false : true,
      productUpdates: Boolean(data?.product_updates),
      releaseAnnouncements: Boolean(data?.release_announcements),
      marketingOptInAt: data?.marketing_opt_in_at ? String(data.marketing_opt_in_at) : null,
    });
  });

  app.patch('/api/account/email-preferences', async (req: Request, res: Response) => {
    const auth = await verifyAuthenticatedCaller(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }
    if (!supabaseAdmin) {
      res.status(503).json({ error: 'Email preferences are not ready yet.' });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    await ensureEmailPreferencesRow(supabaseAdmin, auth.userId, false);

    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (typeof body.accountAlerts === 'boolean') patch.account_alerts = body.accountAlerts;
    if (typeof body.gameInvites === 'boolean') patch.game_invites = body.gameInvites;
    if (typeof body.productUpdates === 'boolean') patch.product_updates = body.productUpdates;
    if (typeof body.releaseAnnouncements === 'boolean') {
      patch.release_announcements = body.releaseAnnouncements;
    }
    if (body.productUpdates === true || body.releaseAnnouncements === true) {
      patch.marketing_opt_in_at = new Date().toISOString();
    } else if (body.productUpdates === false && body.releaseAnnouncements === false) {
      patch.marketing_opt_in_at = null;
    }

    const { data, error } = await supabaseAdmin
      .from('email_preferences')
      .update(patch)
      .eq('user_id', auth.userId)
      .select('account_alerts, game_invites, product_updates, release_announcements, marketing_opt_in_at')
      .single();

    if (error) {
      res.status(isMissingMigrationError(error) ? 503 : 500).json({
        error: 'Could not save email preferences right now.',
      });
      return;
    }

    res.json({
      accountAlerts: data.account_alerts !== false,
      gameInvites: data.game_invites !== false,
      productUpdates: Boolean(data.product_updates),
      releaseAnnouncements: Boolean(data.release_announcements),
      marketingOptInAt: data.marketing_opt_in_at ? String(data.marketing_opt_in_at) : null,
    });
  });

  // ---------------------------------------------------------------------------
  // One-click unsubscribe (no login required, token-verified)
  // ---------------------------------------------------------------------------
  app.post('/api/email/unsubscribe', async (req: Request, res: Response) => {
    const rate = await enforceRateLimit(hashBucket('email-unsub', getClientIp(req)), 15, 300);
    if (!rate.ok) {
      sendRateLimitResponse(res, rate);
      return;
    }
    if (!supabaseAdmin) {
      res.status(503).json({ error: 'Unsubscribe is temporarily unavailable.' });
      return;
    }
    const body = req.body as Record<string, unknown> | undefined;
    const token = typeof body?.token === 'string' ? body.token.trim() : '';
    if (token.length < 16 || token.length > 128) {
      res.status(400).json({ error: 'This unsubscribe link is invalid.' });
      return;
    }

    const { data, error } = await supabaseAdmin
      .from('email_preferences')
      .update({
        product_updates: false,
        release_announcements: false,
        game_invites: false,
        marketing_opt_in_at: null,
        updated_at: new Date().toISOString(),
      })
      .eq('unsubscribe_token', token)
      .select('user_id')
      .maybeSingle();

    if (error || !data) {
      res.status(400).json({ error: 'This unsubscribe link is invalid or already expired.' });
      return;
    }
    res.json({ ok: true });
  });
}
