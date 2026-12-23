import type { Express, Request, Response } from 'express';
import crypto from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  getDefaultFeatureFlags,
  isMonthlyGameId,
  MONTHLY_GAMES,
  type MonthlyGameId,
} from '../src/config/monthlyGames.ts';
import {
  buildFeedbackEmailContent,
  buildFeedbackFingerprint,
  FEEDBACK_ADMIN_NOTE_MAX,
  FEEDBACK_OFFICIAL_EMAIL,
  isValidFeedbackCategory,
  isValidFeedbackStatus,
  sanitizeHeaderEmail,
  validateFeedbackInput,
  type FeedbackCategory,
  type FeedbackEmailStatus,
  type FeedbackStatus,
} from '../src/utils/feedback.ts';
import { isEmailProviderConfigured, sendTransactionalEmail } from './emailService.ts';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DUPLICATE_WINDOW_MS = 2 * 60 * 1000;

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  const first = Array.isArray(fwd) ? fwd[0] : typeof fwd === 'string' ? fwd.split(',')[0] : '';
  return (first || req.socket?.remoteAddress || 'unknown').trim().slice(0, 80);
}

interface FeedbackRoutesDeps {
  supabaseAdmin: SupabaseClient | null;
  hashBucket: (scope: string, key: string) => string;
  enforceRateLimit: (
    bucketKey: string,
    maxHits: number,
    windowSeconds: number
  ) => Promise<{ ok: true } | { ok: false; status: number; error: string; retryAfterSec?: number }>;
  sendRateLimitResponse: (
    res: Response,
    result: { ok: false; status: number; error: string; retryAfterSec?: number }
  ) => void;
  verifyAuthenticatedCaller: (
    req: Request
  ) => Promise<{ ok: true; userId: string } | { ok: false; status: number; error: string }>;
  verifyAdminCaller: (
    req: Request
  ) => Promise<{ ok: true; userId: string } | { ok: false; status: number; error: string }>;
  writeAdminAuditLog: (
    actorId: string,
    action: string,
    targetType: 'user' | 'message' | 'report' | 'system' | 'feedback' | 'feature',
    targetId: string,
    details: Record<string, unknown>
  ) => Promise<void>;
}

function cleanEnv(value: string | undefined): string {
  return (value || '').trim().replace(/^["']|["']$/g, '').trim();
}

function isMissingTableError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { code?: unknown; message?: unknown };
  const code = typeof e.code === 'string' ? e.code : '';
  const msg = typeof e.message === 'string' ? e.message : '';
  return (
    code === 'PGRST205' ||
    code === '42P01' ||
    /could not find the table|relation .* does not exist/i.test(msg)
  );
}

async function sendFeedbackNotificationEmail(params: {
  id: string;
  category: FeedbackCategory;
  message: string;
  details?: string;
  displayName?: string | null;
  username?: string | null;
  userEmail?: string | null;
  createdAt: string;
}): Promise<{ status: FeedbackEmailStatus; error?: string }> {
  const toEmail =
    sanitizeHeaderEmail(cleanEnv(process.env.FEEDBACK_NOTIFY_EMAIL)) || FEEDBACK_OFFICIAL_EMAIL;
  const email = buildFeedbackEmailContent(params);
  return sendTransactionalEmail({
    to: toEmail,
    subject: email.subject,
    text: email.text,
    html: email.html,
    replyTo: sanitizeHeaderEmail(params.userEmail),
    tag: `feedback/${params.id}`,
  });
}

export function registerFeedbackRoutes(app: Express, deps: FeedbackRoutesDeps): void {
  const {
    supabaseAdmin,
    hashBucket,
    enforceRateLimit,
    sendRateLimitResponse,
    verifyAuthenticatedCaller,
    verifyAdminCaller,
    writeAdminAuditLog,
  } = deps;

  // In-memory recent duplicate fingerprint guard per user (supplemented by DB check)
  const recentFingerprints = new Map<string, number>();

  // ---------------------------------------------------------------------------
  // Public Feature Flags (safe booleans only — admin-controlled, no auto timer)
  // ---------------------------------------------------------------------------
  app.get('/api/features', async (_req: Request, res: Response) => {
    const flags = getDefaultFeatureFlags();
    if (!supabaseAdmin) {
      res.json({ flags, source: 'defaults' });
      return;
    }
    const { data, error } = await supabaseAdmin
      .from('feature_flags')
      .select('id, enabled');
    if (error) {
      if (!isMissingTableError(error)) {
        console.warn('[features] Could not read feature_flags:', error.message);
      }
      res.json({ flags, source: 'defaults' });
      return;
    }
    for (const row of data || []) {
      const id = String(row.id || '');
      if (isMonthlyGameId(id)) {
        flags[id] = Boolean(row.enabled);
      }
    }
    res.json({ flags, source: 'database' });
  });

  // ---------------------------------------------------------------------------
  // Admin Feature Flag Management
  // ---------------------------------------------------------------------------
  app.get('/api/admin/features', async (req: Request, res: Response) => {
    const auth = await verifyAdminCaller(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }
    const flagMap = getDefaultFeatureFlags();
    const updatedMap = new Map<string, string>();
    let migrationRequired = false;

    if (supabaseAdmin) {
      const { data, error } = await supabaseAdmin
        .from('feature_flags')
        .select('id, enabled, updated_at');
      if (error) {
        if (isMissingTableError(error)) {
          migrationRequired = true;
        } else {
          res.status(500).json({ error: 'Could not load feature flags.' });
          return;
        }
      } else {
        for (const row of data || []) {
          const id = String(row.id || '');
          if (isMonthlyGameId(id)) {
            flagMap[id] = Boolean(row.enabled);
            if (row.updated_at) updatedMap.set(id, String(row.updated_at));
          }
        }
      }
    }

    const features = Object.values(MONTHLY_GAMES).map((entry) => ({
      id: entry.id,
      title: entry.title,
      description: entry.description,
      releaseWindow: entry.releaseWindow,
      appRoute: entry.appRoute,
      enabled: flagMap[entry.id],
      updatedAt: updatedMap.get(entry.id) || null,
    }));

    res.json({ features, migrationRequired });
  });

  app.patch('/api/admin/features/:id', async (req: Request, res: Response) => {
    const auth = await verifyAdminCaller(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }
    if (!supabaseAdmin) {
      res.status(503).json({ error: 'Database is not configured on the server yet.' });
      return;
    }
    const id = String(req.params.id || '');
    if (!isMonthlyGameId(id)) {
      res.status(400).json({ error: 'Unknown feature ID.' });
      return;
    }
    const body = req.body as Record<string, unknown> | undefined;
    if (typeof body?.enabled !== 'boolean') {
      res.status(400).json({ error: 'Please specify enabled as true or false.' });
      return;
    }
    const meta = MONTHLY_GAMES[id as MonthlyGameId];
    const nowIso = new Date().toISOString();
    const { data, error } = await supabaseAdmin
      .from('feature_flags')
      .upsert(
        {
          id,
          title: meta.title,
          enabled: body.enabled,
          release_window: meta.releaseWindow,
          updated_by: auth.userId,
          updated_at: nowIso,
        },
        { onConflict: 'id' }
      )
      .select('id, enabled, updated_at')
      .single();

    if (error || !data) {
      if (isMissingTableError(error)) {
        res.status(503).json({
          error: 'Feature release table is not ready yet. Run migration 0009 in Supabase first.',
          migrationRequired: true,
        });
        return;
      }
      res.status(500).json({ error: 'Could not update feature visibility.' });
      return;
    }

    await writeAdminAuditLog(auth.userId, 'toggle_feature_flag', 'feature', id, {
      enabled: body.enabled,
      title: meta.title,
    });

    res.json({
      feature: {
        id,
        title: meta.title,
        enabled: Boolean(data.enabled),
        updatedAt: String(data.updated_at || nowIso),
      },
    });
  });

  // ---------------------------------------------------------------------------
  // Feedback Storage & Email Readiness Status (public safe booleans, no secrets)
  // ---------------------------------------------------------------------------
  app.get('/api/feedback/status', async (_req: Request, res: Response) => {
    const emailConfigured = isEmailProviderConfigured();
    if (!supabaseAdmin) {
      res.json({ storageReady: false, migrationRequired: true, emailConfigured });
      return;
    }
    const { error } = await supabaseAdmin.from('feedback').select('id').limit(1);
    if (error) {
      if (isMissingTableError(error)) {
        res.json({ storageReady: false, migrationRequired: true, emailConfigured });
        return;
      }
      res.json({ storageReady: false, migrationRequired: false, emailConfigured });
      return;
    }
    res.json({ storageReady: true, migrationRequired: false, emailConfigured });
  });

  // ---------------------------------------------------------------------------
  // Real-Time User & Guest Feedback Submission (DB save + immediate email alert)
  // ---------------------------------------------------------------------------
  app.post('/api/feedback', async (req: Request, res: Response) => {
    const authHeader = req.headers.authorization;
    const hasBearer = typeof authHeader === 'string' && authHeader.startsWith('Bearer ');
    const auth = hasBearer ? await verifyAuthenticatedCaller(req) : null;
    const callerUserId = auth && auth.ok ? auth.userId : null;
    const rateKey = callerUserId
      ? hashBucket('feedback-submit', callerUserId)
      : hashBucket('feedback-guest-ip', getClientIp(req));
    const maxHits = callerUserId ? 6 : 4;

    const rate = await enforceRateLimit(rateKey, maxHits, 600);
    if (!rate.ok) {
      sendRateLimitResponse(res, rate);
      return;
    }

    const body = req.body as Record<string, unknown> | undefined;
    const validation = validateFeedbackInput({
      category: body?.category,
      message: body?.message,
      details: body?.details,
      contactEmail: body?.contactEmail,
      senderName: body?.senderName,
    });
    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }

    // Prevent accidental duplicate submissions within 2 minutes
    const fingerprint = hashBucket(
      'feedback-dup',
      `${callerUserId || getClientIp(req)}:${buildFeedbackFingerprint(validation.category, validation.message, validation.details)}`
    );
    const now = Date.now();
    const lastSent = recentFingerprints.get(fingerprint);
    if (lastSent && now - lastSent < DUPLICATE_WINDOW_MS) {
      res.status(409).json({
        error: 'We already received this exact feedback a moment ago. Thank you!',
      });
      return;
    }

    let username: string | null = null;
    let displayName: string | null = validation.senderName;
    let safeUserEmail: string | null = validation.contactEmail;

    // Look up safe profile + contact email metadata for signed-in users
    if (callerUserId && supabaseAdmin) {
      const [profileRes, emailStatusRes] = await Promise.all([
        supabaseAdmin
          .from('profiles')
          .select('username, display_name')
          .eq('id', callerUserId)
          .maybeSingle(),
        supabaseAdmin.rpc('get_user_email_status', { p_user_id: callerUserId }),
      ]);

      let accountEmail = '';
      if (!emailStatusRes.error) {
        const emailRow = Array.isArray(emailStatusRes.data) ? emailStatusRes.data[0] : null;
        accountEmail =
          (emailRow && typeof emailRow.email === 'string' && emailRow.email.trim()) ||
          (emailRow && typeof emailRow.backup_email === 'string' && emailRow.backup_email.trim()) ||
          '';
      } else {
        const recoveryRes = await supabaseAdmin.rpc('get_recovery_status', { p_user_id: callerUserId });
        const backupRow = Array.isArray(recoveryRes.data) ? recoveryRes.data[0] : null;
        accountEmail =
          backupRow && typeof backupRow.backup_email === 'string'
            ? backupRow.backup_email.trim()
            : '';
      }

      const authUserRes = await supabaseAdmin.auth.admin.getUserById(callerUserId).catch(() => null);
      const authEmail = authUserRes?.data?.user?.email || '';
      safeUserEmail =
        validation.contactEmail ||
        accountEmail ||
        (authEmail && !authEmail.endsWith('@accounts.hushdrop.internal') ? authEmail : '') ||
        null;

      username = profileRes.data?.username ? String(profileRes.data.username) : null;
      displayName = profileRes.data?.display_name
        ? String(profileRes.data.display_name)
        : validation.senderName;
    }

    let feedbackId = `fb-${crypto.randomUUID()}`;
    let createdAt = new Date().toISOString();
    let savedToDb = false;

    // 1. Persist to Supabase when authenticated/table is available (never blocks real-time email)
    if (supabaseAdmin && callerUserId) {
      const { data: inserted, error: insErr } = await supabaseAdmin
        .from('feedback')
        .insert({
          user_id: callerUserId,
          username,
          display_name: displayName,
          user_email: safeUserEmail,
          category: validation.category,
          message: validation.message,
          details: validation.details,
          status: 'new',
        })
        .select('id, category, message, details, status, created_at')
        .single();

      if (!insErr && inserted) {
        feedbackId = String(inserted.id);
        createdAt = String(inserted.created_at || createdAt);
        savedToDb = true;
      } else if (insErr && !isMissingTableError(insErr)) {
        console.error('[feedback/create]', insErr.code, insErr.message);
      }
    }

    recentFingerprints.set(fingerprint, now);
    for (const [k, ts] of recentFingerprints.entries()) {
      if (now - ts > DUPLICATE_WINDOW_MS) recentFingerprints.delete(k);
    }

    // 2. Real-time email notification directly to FEEDBACK_NOTIFY_EMAIL (defaults to bignate09129607331@gmail.com)
    const emailResult = await sendFeedbackNotificationEmail({
      id: feedbackId,
      category: validation.category,
      message: validation.message,
      details: validation.details,
      displayName: displayName || (callerUserId ? null : 'Guest visitor'),
      username,
      userEmail: safeUserEmail,
      createdAt,
    });

    if (savedToDb && supabaseAdmin) {
      await supabaseAdmin
        .from('feedback')
        .update({
          email_sent: emailResult.status === 'sent',
          email_error: emailResult.status === 'sent' ? null : emailResult.error || emailResult.status,
        })
        .eq('id', feedbackId);
    }

    res.status(201).json({
      ok: true,
      feedback: {
        id: feedbackId,
        category: validation.category,
        message: validation.message,
        details: validation.details,
        status: 'new' as FeedbackStatus,
        createdAt,
      },
      savedToDb,
      emailStatus: emailResult.status,
    });
  });

  // ---------------------------------------------------------------------------
  // Current User's Own Feedback History
  // ---------------------------------------------------------------------------
  app.get('/api/feedback/mine', async (req: Request, res: Response) => {
    const auth = await verifyAuthenticatedCaller(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }
    if (!supabaseAdmin) {
      res.json({ items: [] });
      return;
    }
    const { data, error } = await supabaseAdmin
      .from('feedback')
      .select('id, category, message, details, status, created_at, updated_at')
      .eq('user_id', auth.userId)
      .order('created_at', { ascending: false })
      .limit(25);

    if (error) {
      if (isMissingTableError(error)) {
        res.json({ items: [], migrationRequired: true });
        return;
      }
      res.status(500).json({ error: 'Could not load your feedback history.' });
      return;
    }

    res.json({
      items: (data || []).map((row) => ({
        id: String(row.id),
        category: String(row.category) as FeedbackCategory,
        message: String(row.message || ''),
        details: String(row.details || ''),
        status: String(row.status || 'new') as FeedbackStatus,
        createdAt: String(row.created_at || ''),
        updatedAt: String(row.updated_at || row.created_at || ''),
      })),
    });
  });

  // ---------------------------------------------------------------------------
  // Admin Feedback Management
  // ---------------------------------------------------------------------------
  app.get('/api/admin/feedback', async (req: Request, res: Response) => {
    const auth = await verifyAdminCaller(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }
    if (!supabaseAdmin) {
      res.json({ items: [], migrationRequired: true });
      return;
    }

    let query = supabaseAdmin
      .from('feedback')
      .select(
        'id, user_id, username, display_name, user_email, category, message, details, status, admin_note, email_sent, email_error, created_at, updated_at'
      )
      .order('created_at', { ascending: false })
      .limit(100);

    const categoryParam = typeof req.query.category === 'string' ? req.query.category : '';
    const statusParam = typeof req.query.status === 'string' ? req.query.status : '';
    if (categoryParam && categoryParam !== 'all' && isValidFeedbackCategory(categoryParam)) {
      query = query.eq('category', categoryParam);
    }
    if (statusParam && statusParam !== 'all' && isValidFeedbackStatus(statusParam)) {
      query = query.eq('status', statusParam);
    }

    const { data, error } = await query;
    if (error) {
      if (isMissingTableError(error)) {
        res.json({ items: [], migrationRequired: true });
        return;
      }
      res.status(500).json({ error: 'Could not load feedback submissions.' });
      return;
    }

    res.json({
      items: (data || []).map((row) => ({
        id: String(row.id),
        userId: row.user_id ? String(row.user_id) : null,
        username: row.username ? String(row.username) : null,
        displayName: row.display_name ? String(row.display_name) : null,
        userEmail: row.user_email ? String(row.user_email) : null,
        category: String(row.category) as FeedbackCategory,
        message: String(row.message || ''),
        details: String(row.details || ''),
        status: String(row.status || 'new') as FeedbackStatus,
        adminNote: String(row.admin_note || ''),
        emailSent: Boolean(row.email_sent),
        emailError: row.email_error ? String(row.email_error) : null,
        createdAt: String(row.created_at || ''),
        updatedAt: String(row.updated_at || row.created_at || ''),
      })),
    });
  });

  app.patch('/api/admin/feedback/:id', async (req: Request, res: Response) => {
    const auth = await verifyAdminCaller(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }
    if (!supabaseAdmin) {
      res.status(503).json({ error: 'Database is not configured yet.' });
      return;
    }
    const id = String(req.params.id || '');
    if (!UUID_RE.test(id)) {
      res.status(400).json({ error: 'Invalid feedback ID.' });
      return;
    }
    const body = req.body as Record<string, unknown> | undefined;
    const status = body?.status;
    if (!isValidFeedbackStatus(status)) {
      res.status(400).json({ error: 'Invalid feedback status.' });
      return;
    }
    const adminNote =
      typeof body?.adminNote === 'string'
        ? body.adminNote.trim().slice(0, FEEDBACK_ADMIN_NOTE_MAX)
        : undefined;

    const patch: Record<string, unknown> = {
      status,
      updated_at: new Date().toISOString(),
    };
    if (adminNote !== undefined) {
      patch.admin_note = adminNote;
    }

    const { data, error } = await supabaseAdmin
      .from('feedback')
      .update(patch)
      .eq('id', id)
      .select('id, status, admin_note, updated_at')
      .single();

    if (error || !data) {
      res.status(404).json({ error: 'Feedback entry not found.' });
      return;
    }

    await writeAdminAuditLog(auth.userId, 'update_feedback_status', 'feedback', id, {
      status,
    });

    res.json({
      ok: true,
      id: String(data.id),
      status: String(data.status) as FeedbackStatus,
      adminNote: String(data.admin_note || ''),
      updatedAt: String(data.updated_at || ''),
    });
  });
}
