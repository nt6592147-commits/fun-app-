import crypto from 'crypto';
import type { Express, Request, Response } from 'express';
import type { SupabaseClient } from '@supabase/supabase-js';
import { moderateMessageInput, sanitizeText } from '../src/utils/moderation.ts';
import type { PushEventKind } from '../src/utils/pushHelpers.ts';
import {
  DEFAULT_RATING_CATEGORIES,
  VALID_GUESS_CATEGORY_SET,
  clampRatingScore,
  computeNextStreak,
  computePollPercentages,
  computeRatingStats,
  evaluateUnlockedAchievements,
  scoreQuizAttempt,
} from '../src/utils/games.ts';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SHARE_CODE_RE = /^[a-f0-9]{6,20}$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const VALID_HOT_SEAT_CATS = new Set(['relationships', 'confessions', 'deep', 'funny', 'spicy', 'daily']);
const VALID_POLL_CATS = new Set(['love', 'life', 'money', 'friendship', 'fun', 'chaos']);
const VALID_SENTENCE_CATS = new Set(['friends', 'honesty', 'funny', 'future', 'relationships']);
const VALID_DAILY_TYPES = new Set([
  'confession',
  'truth_or_dare',
  'quiz',
  'rate_me',
  'hot_seat',
  'this_or_that',
  'complete_sentence',
]);
const VALID_ACCENT_COLORS = new Set(['violet', 'rose', 'amber', 'emerald', 'indigo', 'fuchsia']);
const VALID_REPORT_TYPES = new Set([
  'hot_seat_session',
  'hot_seat_answer',
  'poll',
  'sentence_prompt',
  'sentence_response',
  'quiz',
  'rating_session',
  'rating_response',
  'daily_challenge',
]);
const VALID_REPORT_REASONS = new Set([
  'harassment',
  'hate_speech',
  'spam',
  'threats',
  'impersonation',
  'inappropriate',
  'other',
]);

export interface SocialRouteDeps {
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
  verifyAdminCaller: (
    req: Request
  ) => Promise<{ ok: true; userId: string } | { ok: false; status: number; error: string }>;
  dispatchServerPush: (
    userId: string,
    event: PushEventKind,
    targetId?: string
  ) => Promise<{ sent: number; removed: number; skipped?: string }>;
}

function isMissingTableError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { code?: unknown; message?: unknown };
  const code = typeof e.code === 'string' ? e.code : '';
  const msg = typeof e.message === 'string' ? e.message : '';
  return (
    code === 'PGRST205' ||
    code === '42P01' ||
    /could not find the table 'public\./i.test(msg) ||
    /relation "public\.[^"]+" does not exist/i.test(msg)
  );
}

function handleDbError(res: Response, err: unknown, fallback: string): void {
  if (isMissingTableError(err)) {
    res.status(503).json({
      error:
        'This game is still being set up. Please check back in a little while.',
      migrationRequired: true,
    });
    return;
  }
  const e = err as { code?: string; message?: string } | null;
  if (e?.code) {
    console.error('[social]', e.code, e.message);
  }
  res.status(500).json({ error: fallback });
}

function randomShareCode(): string {
  return crypto.randomBytes(5).toString('hex');
}

function todayUtcIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function getDayNameFromIso(iso: string): string {
  const days = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const dt = new Date(`${iso}T00:00:00Z`);
  return days[dt.getUTCDay()] || 'monday';
}

function isUuid(v: string): boolean {
  return UUID_RE.test(v.trim());
}

function isShareCode(v: string): boolean {
  return SHARE_CODE_RE.test(v.trim());
}

function makeVoterHash(hashBucket: SocialRouteDeps['hashBucket'], req: Request, body: Record<string, unknown>, scopeId: string): string {
  const clientToken = typeof body?.voterToken === 'string' ? body.voterToken.trim().slice(0, 80) : '';
  const ip =
    typeof req.headers['x-forwarded-for'] === 'string'
      ? req.headers['x-forwarded-for'].split(',')[0].trim()
      : req.socket.remoteAddress || 'anon';
  return hashBucket(`vote:${scopeId}`, clientToken || ip);
}

export function registerSocialRoutes(app: Express, deps: SocialRouteDeps): void {
  const {
    supabaseAdmin,
    getClientIp,
    hashBucket,
    enforceRateLimit,
    sendRateLimitResponse,
    verifyAuthenticatedCaller,
    verifyAdminCaller,
    dispatchServerPush,
  } = deps;

  async function getUserProfileBasics(userId: string): Promise<{ username: string; displayName: string } | null> {
    if (!supabaseAdmin) return null;
    const { data } = await supabaseAdmin
      .from('profiles')
      .select('username, display_name, is_suspended')
      .eq('id', userId)
      .maybeSingle();
    if (!data || data.is_suspended || !data.username) return null;
    return { username: String(data.username), displayName: String(data.display_name || data.username) };
  }

  async function bumpStreakAndAchievements(
    userId: string,
    delta: {
      challengeCompleted?: boolean;
      hotSeat?: boolean;
      quizCreated?: boolean;
      pollCreated?: boolean;
      sentenceCreated?: boolean;
      ratingCreated?: boolean;
      guessMade?: boolean;
    }
  ): Promise<string[]> {
    if (!supabaseAdmin) return [];
    const today = todayUtcIso();
    const { data: existing } = await supabaseAdmin
      .from('user_streaks')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();

    const prevCurrent = Number(existing?.current_streak || 0);
    const prevLongest = Number(existing?.longest_streak || 0);
    const prevDate = typeof existing?.last_active_date === 'string' ? existing.last_active_date : null;
    const nextStreak = computeNextStreak(prevDate, prevCurrent, prevLongest, today);

    const updatedMetrics = {
      totalChallengesCompleted: Number(existing?.total_challenges_completed || 0) + (delta.challengeCompleted ? 1 : 0),
      hotSeatCount: Number(existing?.hot_seat_count || 0) + (delta.hotSeat ? 1 : 0),
      quizzesCreated: Number(existing?.quizzes_created || 0) + (delta.quizCreated ? 1 : 0),
      pollsCreated: Number(existing?.polls_created || 0) + (delta.pollCreated ? 1 : 0),
      sentencesCreated: Number(existing?.sentences_created || 0) + (delta.sentenceCreated ? 1 : 0),
      ratingsCreated: Number(existing?.ratings_created || 0) + (delta.ratingCreated ? 1 : 0),
      guessesMade: Number(existing?.guesses_made || 0) + (delta.guessMade ? 1 : 0),
    };

    await supabaseAdmin.from('user_streaks').upsert(
      {
        user_id: userId,
        current_streak: nextStreak.currentStreak,
        longest_streak: nextStreak.longestStreak,
        last_active_date: nextStreak.lastActiveDate,
        total_challenges_completed: updatedMetrics.totalChallengesCompleted,
        hot_seat_count: updatedMetrics.hotSeatCount,
        quizzes_created: updatedMetrics.quizzesCreated,
        polls_created: updatedMetrics.pollsCreated,
        sentences_created: updatedMetrics.sentencesCreated,
        ratings_created: updatedMetrics.ratingsCreated,
        guesses_made: updatedMetrics.guessesMade,
      },
      { onConflict: 'user_id' }
    );

    const qualified = evaluateUnlockedAchievements({
      totalChallengesCompleted: updatedMetrics.totalChallengesCompleted,
      hotSeatCount: updatedMetrics.hotSeatCount,
      quizzesCreated: updatedMetrics.quizzesCreated,
      currentStreak: nextStreak.currentStreak,
      guessesMade: updatedMetrics.guessesMade,
    });

    if (qualified.length === 0) return [];
    const { data: existingBadges } = await supabaseAdmin
      .from('user_achievements')
      .select('badge_key')
      .eq('user_id', userId);
    const have = new Set((existingBadges || []).map((b) => String(b.badge_key)));
    const newlyUnlocked: string[] = [];

    for (const badge of qualified) {
      if (have.has(badge.badgeKey)) continue;
      const { error: insErr } = await supabaseAdmin.from('user_achievements').insert({
        user_id: userId,
        badge_key: badge.badgeKey,
        title: badge.title,
        description: badge.description,
        unlocked_theme: badge.unlockedTheme,
      });
      if (!insErr) {
        newlyUnlocked.push(badge.title);
      }
    }

    if (newlyUnlocked.length > 0) {
      void dispatchServerPush(userId, 'achievement').catch(() => {});
    }
    return newlyUnlocked;
  }

  function requireDb(res: Response): boolean {
    if (!supabaseAdmin) {
      res.status(503).json({
        error: 'Supabase is not configured on the server yet.',
        migrationRequired: true,
      });
      return false;
    }
    return true;
  }

  // ---------------------------------------------------------------------------
  // 1. Discover Feed (public active games + search + category filter)
  // ---------------------------------------------------------------------------
  app.get('/api/social/discover', async (req: Request, res: Response) => {
    const rl = await enforceRateLimit(hashBucket('discover', getClientIp(req)), 60, 60);
    if (!rl.ok) {
      sendRateLimitResponse(res, rl);
      return;
    }
    if (!supabaseAdmin) {
      res.json({
        dailyDrop: null,
        hotSeats: [],
        polls: [],
        sentences: [],
        quizzes: [],
        ratings: [],
        migrationRequired: true,
      });
      return;
    }

    const q = typeof req.query.q === 'string' ? sanitizeText(req.query.q).slice(0, 60).toLowerCase() : '';
    const rawType = typeof req.query.type === 'string' ? req.query.type.trim().toLowerCase() : 'all';
    const allowedTypes = new Set(['all', 'hot_seat', 'polls', 'quizzes', 'sentences', 'ratings']);
    if (!allowedTypes.has(rawType)) {
      res.status(400).json({ error: 'Invalid Discover category filter.' });
      return;
    }
    const activeType = rawType;
    const today = todayUtcIso();

    const wantDaily = activeType === 'all';
    const wantHot = activeType === 'all' || activeType === 'hot_seat';
    const wantPolls = activeType === 'all' || activeType === 'polls';
    const wantSentences = activeType === 'all' || activeType === 'sentences';
    const wantQuizzes = activeType === 'all' || activeType === 'quizzes';
    const wantRatings = activeType === 'all' || activeType === 'ratings';

    const emptyList = Promise.resolve({ data: [], error: null });

    const [dailyRes, hotRes, pollRes, sentRes, quizRes, rateRes] = await Promise.all([
      wantDaily
        ? supabaseAdmin
            .from('daily_challenges')
            .select('*')
            .eq('is_active', true)
            .lte('challenge_date', today)
            .order('challenge_date', { ascending: false })
            .limit(1)
            .maybeSingle()
        : Promise.resolve({ data: null, error: null }),
      wantHot
        ? supabaseAdmin
            .from('hot_seat_sessions')
            .select('*')
            .eq('is_public', true)
            .eq('is_active', true)
            .order('answer_count', { ascending: false })
            .order('created_at', { ascending: false })
            .limit(12)
        : emptyList,
      wantPolls
        ? supabaseAdmin
            .from('this_or_that_polls')
            .select('*, poll_options(*)')
            .eq('is_public', true)
            .eq('is_active', true)
            .order('total_votes', { ascending: false })
            .order('created_at', { ascending: false })
            .limit(12)
        : emptyList,
      wantSentences
        ? supabaseAdmin
            .from('sentence_prompts')
            .select('*')
            .eq('is_public', true)
            .eq('is_active', true)
            .order('response_count', { ascending: false })
            .order('created_at', { ascending: false })
            .limit(12)
        : emptyList,
      wantQuizzes
        ? supabaseAdmin
            .from('personality_quizzes')
            .select('id, owner_id, owner_username, share_code, title, description, show_participant_names, is_public, is_active, attempt_count, created_at')
            .eq('is_public', true)
            .eq('is_active', true)
            .order('attempt_count', { ascending: false })
            .order('created_at', { ascending: false })
            .limit(12)
        : emptyList,
      wantRatings
        ? supabaseAdmin
            .from('rating_sessions')
            .select('*')
            .eq('is_public', true)
            .eq('is_active', true)
            .order('response_count', { ascending: false })
            .order('created_at', { ascending: false })
            .limit(12)
        : emptyList,
    ]);

    const anyErr = dailyRes.error || hotRes.error || pollRes.error || sentRes.error || quizRes.error || rateRes.error;
    if (anyErr && isMissingTableError(anyErr)) {
      res.json({
        dailyDrop: null,
        hotSeats: [],
        polls: [],
        sentences: [],
        quizzes: [],
        ratings: [],
        activeType,
        migrationRequired: true,
      });
      return;
    }

    const matches = (text: string) => !q || text.toLowerCase().includes(q);
    const hotSeats = wantHot
      ? (hotRes.data || []).filter((r) => matches(`${r.title} ${r.question_text} ${r.category}`))
      : [];
    const polls = wantPolls
      ? (pollRes.data || [])
          .filter((p) => matches(`${p.question} ${p.category}`))
          .map((p) => {
            const opts = Array.isArray(p.poll_options)
              ? [...p.poll_options].sort((a, b) => Number(a.sort_order) - Number(b.sort_order))
              : [];
            const { total, percentages } = computePollPercentages(opts.map((o) => Number(o.vote_count || 0)));
            return {
              ...p,
              total_votes: total,
              options: opts.map((o, i) => ({ ...o, percentage: percentages[i] ?? 0 })),
            };
          })
      : [];
    const sentences = wantSentences
      ? (sentRes.data || []).filter((s) => matches(`${s.prompt_text} ${s.category}`))
      : [];
    const quizzes = wantQuizzes
      ? (quizRes.data || []).filter((qz) => matches(`${qz.title} ${qz.description}`))
      : [];
    const ratings = wantRatings
      ? (rateRes.data || []).filter((rt) => matches(`${rt.title}`))
      : [];

    res.json({
      dailyDrop: dailyRes.data || null,
      hotSeats,
      polls,
      sentences,
      quizzes,
      ratings,
      activeType,
      migrationRequired: false,
    });
  });

  // ---------------------------------------------------------------------------
  // 2. Guess Who? (owner guesses + optional voluntary reveal mechanism)
  // ---------------------------------------------------------------------------
  app.get('/api/social/messages/:messageId/guesses', async (req: Request, res: Response) => {
    const auth = await verifyAuthenticatedCaller(req);
    if (!auth.ok) return void res.status(auth.status).json({ error: auth.error });
    if (!requireDb(res)) return;
    const messageId = String(req.params.messageId || '');
    if (!isUuid(messageId)) return void res.status(400).json({ error: 'Invalid message ID.' });

    const { data: msg } = await supabaseAdmin!
      .from('messages')
      .select('id, recipient_id')
      .eq('id', messageId)
      .maybeSingle();
    if (!msg || msg.recipient_id !== auth.userId) {
      return void res.status(404).json({ error: 'Message not found.' });
    }

    const [guessesRes, revealRes] = await Promise.all([
      supabaseAdmin!
        .from('message_guesses')
        .select('id, message_id, guess_category, suspect_note, created_at')
        .eq('message_id', messageId)
        .eq('owner_id', auth.userId)
        .order('created_at', { ascending: false })
        .limit(10),
      supabaseAdmin!
        .from('message_reveals')
        .select('revealed_name, revealed_hint, revealed_at')
        .eq('message_id', messageId)
        .maybeSingle(),
    ]);

    if (guessesRes.error) return handleDbError(res, guessesRes.error, 'Could not load guesses.');
    const revealRow = revealRes.data;
    res.json({
      guesses: guessesRes.data || [],
      reveal: revealRow?.revealed_at
        ? {
            hasReveal: true,
            revealedName: revealRow.revealed_name || undefined,
            revealedHint: revealRow.revealed_hint || undefined,
            revealedAt: revealRow.revealed_at,
          }
        : { hasReveal: false },
    });
  });

  app.post('/api/social/messages/:messageId/guess', async (req: Request, res: Response) => {
    const auth = await verifyAuthenticatedCaller(req);
    if (!auth.ok) return void res.status(auth.status).json({ error: auth.error });
    if (!requireDb(res)) return;

    const rl = await enforceRateLimit(hashBucket('guess', auth.userId), 30, 60);
    if (!rl.ok) return void sendRateLimitResponse(res, rl);

    const messageId = String(req.params.messageId || '');
    if (!isUuid(messageId)) return void res.status(400).json({ error: 'Invalid message ID.' });

    const body = (req.body || {}) as Record<string, unknown>;
    const guessCategory = typeof body.guessCategory === 'string' ? body.guessCategory.trim() : '';
    const suspectNote = typeof body.suspectNote === 'string' ? sanitizeText(body.suspectNote).slice(0, 120) : '';
    if (!VALID_GUESS_CATEGORY_SET.has(guessCategory)) {
      return void res.status(400).json({ error: 'Pick a valid Guess Who? category.' });
    }

    const { data: msg } = await supabaseAdmin!
      .from('messages')
      .select('id, recipient_id')
      .eq('id', messageId)
      .maybeSingle();
    if (!msg || msg.recipient_id !== auth.userId) {
      return void res.status(404).json({ error: 'Message not found.' });
    }

    const { data: inserted, error } = await supabaseAdmin!
      .from('message_guesses')
      .insert({
        message_id: messageId,
        owner_id: auth.userId,
        guess_category: guessCategory,
        suspect_note: suspectNote,
      })
      .select('id, message_id, guess_category, suspect_note, created_at')
      .single();

    if (error || !inserted) return handleDbError(res, error, 'Could not save your guess.');
    const unlocked = await bumpStreakAndAchievements(auth.userId, { guessMade: true, challengeCompleted: true });
    res.status(201).json({ ok: true, guess: inserted, unlocked });
  });

  // Voluntary sender reveal (requires the secret revealToken issued to the sender when they sent the message)
  app.post('/api/social/reveal', async (req: Request, res: Response) => {
    const rl = await enforceRateLimit(hashBucket('reveal', getClientIp(req)), 10, 300);
    if (!rl.ok) return void sendRateLimitResponse(res, rl);
    if (!requireDb(res)) return;

    const body = (req.body || {}) as Record<string, unknown>;
    const token = typeof body.revealToken === 'string' ? body.revealToken.trim() : '';
    const name = typeof body.name === 'string' ? sanitizeText(body.name).slice(0, 60) : '';
    const hint = typeof body.hint === 'string' ? sanitizeText(body.hint).slice(0, 140) : '';
    if (token.length < 16 || token.length > 128) {
      return void res.status(400).json({ error: 'Invalid reveal token.' });
    }
    if (!name && !hint) {
      return void res.status(400).json({ error: 'Add a name or playful hint to reveal.' });
    }
    const tokenHash = crypto.createHash('sha256').update(`hd-reveal:${token}`).digest('hex');
    const { data: updated, error } = await supabaseAdmin!
      .from('message_reveals')
      .update({
        revealed_name: name || null,
        revealed_hint: hint || null,
        revealed_at: new Date().toISOString(),
      })
      .eq('reveal_token_hash', tokenHash)
      .select('message_id')
      .maybeSingle();
    if (error) return handleDbError(res, error, 'Could not reveal right now.');
    if (!updated) return void res.status(404).json({ error: 'Reveal link not found or expired.' });
    res.json({ ok: true });
  });

  // ---------------------------------------------------------------------------
  // 3. The Hot Seat
  // ---------------------------------------------------------------------------
  app.get('/api/social/hot-seat/mine', async (req: Request, res: Response) => {
    const auth = await verifyAuthenticatedCaller(req);
    if (!auth.ok) return void res.status(auth.status).json({ error: auth.error });
    if (!requireDb(res)) return;

    const { data: sessions, error } = await supabaseAdmin!
      .from('hot_seat_sessions')
      .select('*, hot_seat_answers(id, session_id, answer_text, is_reported, status, created_at)')
      .eq('owner_id', auth.userId)
      .order('created_at', { ascending: false })
      .limit(30);
    if (error) return handleDbError(res, error, 'Could not load your Hot Seat sessions.');
    res.json({ sessions: sessions || [] });
  });

  app.post('/api/social/hot-seat', async (req: Request, res: Response) => {
    const auth = await verifyAuthenticatedCaller(req);
    if (!auth.ok) return void res.status(auth.status).json({ error: auth.error });
    if (!requireDb(res)) return;

    const rl = await enforceRateLimit(hashBucket('hotseat-create', auth.userId), 15, 300);
    if (!rl.ok) return void sendRateLimitResponse(res, rl);

    const profile = await getUserProfileBasics(auth.userId);
    if (!profile) return void res.status(400).json({ error: 'Finish setting up your username first.' });

    const body = (req.body || {}) as Record<string, unknown>;
    const rawQuestion = typeof body.questionText === 'string' ? body.questionText : '';
    const mod = moderateMessageInput(rawQuestion);
    if (!mod.allowed || mod.sanitized.length < 5) {
      return void res.status(400).json({ error: mod.reason || 'Write a question of at least 5 characters.' });
    }
    const rawTitle = typeof body.title === 'string' ? sanitizeText(body.title).slice(0, 120) : '';
    const category = typeof body.category === 'string' && VALID_HOT_SEAT_CATS.has(body.category)
      ? body.category
      : 'spicy';
    const isPublic = body.isPublic !== false;

    const { data, error } = await supabaseAdmin!
      .from('hot_seat_sessions')
      .insert({
        owner_id: auth.userId,
        owner_username: profile.username,
        share_code: randomShareCode(),
        title: (rawTitle || `${profile.displayName}'s Hot Seat`).slice(0, 120),
        category,
        question_text: mod.sanitized.slice(0, 240),
        is_public: isPublic,
      })
      .select('*')
      .single();

    if (error || !data) return handleDbError(res, error, 'Could not create Hot Seat session.');
    const unlocked = await bumpStreakAndAchievements(auth.userId, { hotSeat: true, challengeCompleted: true });
    res.status(201).json({ ok: true, session: data, unlocked });
  });

  app.get('/api/social/hot-seat/:shareCode', async (req: Request, res: Response) => {
    const shareCode = String(req.params.shareCode || '');
    if (!isShareCode(shareCode)) return void res.status(400).json({ error: 'Invalid Hot Seat link.' });
    if (!requireDb(res)) return;

    const { data: session, error } = await supabaseAdmin!
      .from('hot_seat_sessions')
      .select('id, owner_username, share_code, title, category, question_text, is_public, is_active, is_daily, answer_count, created_at')
      .eq('share_code', shareCode)
      .maybeSingle();
    if (error) return handleDbError(res, error, 'Could not load Hot Seat.');
    if (!session || !session.is_active) return void res.status(404).json({ error: 'Hot Seat session not found.' });
    res.json({ session });
  });

  app.post('/api/social/hot-seat/:shareCode/answer', async (req: Request, res: Response) => {
    const shareCode = String(req.params.shareCode || '');
    if (!isShareCode(shareCode)) return void res.status(400).json({ error: 'Invalid Hot Seat link.' });
    if (!requireDb(res)) return;

    const body = (req.body || {}) as Record<string, unknown>;
    if (typeof body.website === 'string' && body.website.trim().length > 0) {
      return void res.status(400).json({ error: 'Blocked by spam filter.' });
    }
    const rl = await enforceRateLimit(hashBucket('hotseat-ans', `${getClientIp(req)}:${shareCode}`), 8, 60);
    if (!rl.ok) return void sendRateLimitResponse(res, rl);

    const mod = moderateMessageInput(typeof body.answerText === 'string' ? body.answerText : '');
    if (!mod.allowed) return void res.status(400).json({ error: mod.reason || 'Please adjust your answer.' });

    const { data: session } = await supabaseAdmin!
      .from('hot_seat_sessions')
      .select('id, owner_id, answer_count, is_active')
      .eq('share_code', shareCode)
      .maybeSingle();
    if (!session || !session.is_active) return void res.status(404).json({ error: 'Hot Seat session not found.' });

    const { data: inserted, error } = await supabaseAdmin!
      .from('hot_seat_answers')
      .insert({ session_id: session.id, answer_text: mod.sanitized, status: 'active' })
      .select('id')
      .single();
    if (error || !inserted) return handleDbError(res, error, 'Could not submit answer.');

    await supabaseAdmin!
      .from('hot_seat_sessions')
      .update({ answer_count: Number(session.answer_count || 0) + 1 })
      .eq('id', session.id);

    void dispatchServerPush(session.owner_id, 'hot_seat_answer').catch(() => {});
    res.status(201).json({ ok: true, id: inserted.id });
  });

  app.delete('/api/social/hot-seat-answers/:answerId', async (req: Request, res: Response) => {
    const auth = await verifyAuthenticatedCaller(req);
    if (!auth.ok) return void res.status(auth.status).json({ error: auth.error });
    if (!requireDb(res)) return;
    const answerId = String(req.params.answerId || '');
    if (!isUuid(answerId)) return void res.status(400).json({ error: 'Invalid answer ID.' });

    const { data: row } = await supabaseAdmin!
      .from('hot_seat_answers')
      .select('id, session_id, hot_seat_sessions!inner(owner_id, answer_count)')
      .eq('id', answerId)
      .maybeSingle();
    const owner = (row as { hot_seat_sessions?: { owner_id?: string; answer_count?: number } } | null)?.hot_seat_sessions;
    if (!row || owner?.owner_id !== auth.userId) return void res.status(404).json({ error: 'Answer not found.' });

    await supabaseAdmin!.from('hot_seat_answers').delete().eq('id', answerId);
    await supabaseAdmin!
      .from('hot_seat_sessions')
      .update({ answer_count: Math.max(0, Number(owner.answer_count || 1) - 1) })
      .eq('id', row.session_id);
    res.json({ ok: true });
  });

  // ---------------------------------------------------------------------------
  // 4. This or That Polls
  // ---------------------------------------------------------------------------
  app.get('/api/social/polls', async (req: Request, res: Response) => {
    if (!supabaseAdmin) return void res.json({ polls: [], migrationRequired: true });
    const mine = req.query.mine === 'true';
    let ownerFilter: string | null = null;
    if (mine) {
      const auth = await verifyAuthenticatedCaller(req);
      if (!auth.ok) return void res.status(auth.status).json({ error: auth.error });
      ownerFilter = auth.userId;
    }

    let query = supabaseAdmin
      .from('this_or_that_polls')
      .select('*, poll_options(*)')
      .eq('is_active', true)
      .order('total_votes', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(30);
    if (ownerFilter) query = query.eq('owner_id', ownerFilter);
    else query = query.eq('is_public', true);

    const { data, error } = await query;
    if (error) return handleDbError(res, error, 'Could not load polls.');
    const polls = (data || []).map((p) => {
      const opts = Array.isArray(p.poll_options)
        ? [...p.poll_options].sort((a, b) => Number(a.sort_order) - Number(b.sort_order))
        : [];
      const { total, percentages } = computePollPercentages(opts.map((o) => Number(o.vote_count || 0)));
      return { ...p, total_votes: total, options: opts.map((o, i) => ({ ...o, percentage: percentages[i] ?? 0 })) };
    });
    res.json({ polls });
  });

  app.post('/api/social/polls', async (req: Request, res: Response) => {
    const auth = await verifyAuthenticatedCaller(req);
    if (!auth.ok) return void res.status(auth.status).json({ error: auth.error });
    if (!requireDb(res)) return;

    const rl = await enforceRateLimit(hashBucket('poll-create', auth.userId), 15, 300);
    if (!rl.ok) return void sendRateLimitResponse(res, rl);

    const profile = await getUserProfileBasics(auth.userId);
    if (!profile) return void res.status(400).json({ error: 'Finish setting up your username first.' });

    const body = (req.body || {}) as Record<string, unknown>;
    const optA = sanitizeText(typeof body.optionA === 'string' ? body.optionA : '').slice(0, 80);
    const optB = sanitizeText(typeof body.optionB === 'string' ? body.optionB : '').slice(0, 80);
    const emojiA = sanitizeText(typeof body.emojiA === 'string' ? body.emojiA : '').slice(0, 8);
    const emojiB = sanitizeText(typeof body.emojiB === 'string' ? body.emojiB : '').slice(0, 8);
    const rawQ = typeof body.question === 'string' ? body.question : `${optA} vs ${optB}`;
    const qMod = moderateMessageInput(rawQ);
    if (!optA || !optB) return void res.status(400).json({ error: 'Enter both choices for your poll.' });
    if (!qMod.allowed || qMod.sanitized.length < 3) {
      return void res.status(400).json({ error: qMod.reason || 'Write a poll question of at least 3 characters.' });
    }
    if (!moderateMessageInput(optA).allowed || !moderateMessageInput(optB).allowed) {
      return void res.status(400).json({ error: 'Keep poll options respectful.' });
    }
    const category = typeof body.category === 'string' && VALID_POLL_CATS.has(body.category) ? body.category : 'life';

    const { data: poll, error } = await supabaseAdmin!
      .from('this_or_that_polls')
      .insert({
        owner_id: auth.userId,
        owner_username: profile.username,
        share_code: randomShareCode(),
        question: qMod.sanitized.slice(0, 160),
        category,
        is_public: body.isPublic !== false,
      })
      .select('*')
      .single();
    if (error || !poll) return handleDbError(res, error, 'Could not create poll.');

    const { data: options, error: optErr } = await supabaseAdmin!
      .from('poll_options')
      .insert([
        { poll_id: poll.id, label: optA, emoji: emojiA, sort_order: 0, vote_count: 0 },
        { poll_id: poll.id, label: optB, emoji: emojiB, sort_order: 1, vote_count: 0 },
      ])
      .select('*')
      .order('sort_order', { ascending: true });
    if (optErr) return handleDbError(res, optErr, 'Could not save poll choices.');

    const unlocked = await bumpStreakAndAchievements(auth.userId, { pollCreated: true, challengeCompleted: true });
    res.status(201).json({
      ok: true,
      poll: { ...poll, options: (options || []).map((o) => ({ ...o, percentage: 0 })) },
      unlocked,
    });
  });

  app.get('/api/social/polls/:shareCode', async (req: Request, res: Response) => {
    const shareCode = String(req.params.shareCode || '');
    if (!isShareCode(shareCode)) return void res.status(400).json({ error: 'Invalid poll link.' });
    if (!requireDb(res)) return;

    const { data: poll, error } = await supabaseAdmin!
      .from('this_or_that_polls')
      .select('*, poll_options(*)')
      .eq('share_code', shareCode)
      .maybeSingle();
    if (error) return handleDbError(res, error, 'Could not load poll.');
    if (!poll || !poll.is_active) return void res.status(404).json({ error: 'Poll not found.' });

    const opts = Array.isArray(poll.poll_options)
      ? [...poll.poll_options].sort((a, b) => Number(a.sort_order) - Number(b.sort_order))
      : [];
    const { total, percentages } = computePollPercentages(opts.map((o) => Number(o.vote_count || 0)));
    res.json({
      poll: {
        ...poll,
        total_votes: total,
        options: opts.map((o, i) => ({ ...o, percentage: percentages[i] ?? 0 })),
      },
    });
  });

  app.post('/api/social/polls/:shareCode/vote', async (req: Request, res: Response) => {
    const shareCode = String(req.params.shareCode || '');
    if (!isShareCode(shareCode)) return void res.status(400).json({ error: 'Invalid poll link.' });
    if (!requireDb(res)) return;

    const rl = await enforceRateLimit(hashBucket('poll-vote', getClientIp(req)), 30, 60);
    if (!rl.ok) return void sendRateLimitResponse(res, rl);

    const body = (req.body || {}) as Record<string, unknown>;
    const optionId = typeof body.optionId === 'string' ? body.optionId.trim() : '';
    if (!isUuid(optionId)) return void res.status(400).json({ error: 'Select a valid option.' });

    const { data: poll } = await supabaseAdmin!
      .from('this_or_that_polls')
      .select('id, owner_id, total_votes, is_active, poll_options(*)')
      .eq('share_code', shareCode)
      .maybeSingle();
    if (!poll || !poll.is_active) return void res.status(404).json({ error: 'Poll not found.' });

    const opts = Array.isArray(poll.poll_options) ? poll.poll_options : [];
    const targetOpt = opts.find((o) => o.id === optionId);
    if (!targetOpt) return void res.status(400).json({ error: 'Option does not belong to this poll.' });

    const voterHash = makeVoterHash(hashBucket, req, body, poll.id);
    const { error: voteErr } = await supabaseAdmin!.from('poll_votes').insert({
      poll_id: poll.id,
      option_id: optionId,
      voter_hash: voterHash,
    });

    if (voteErr) {
      if ((voteErr as { code?: string }).code === '23505') {
        const sorted = [...opts].sort((a, b) => Number(a.sort_order) - Number(b.sort_order));
        const { total, percentages } = computePollPercentages(sorted.map((o) => Number(o.vote_count || 0)));
        return void res.status(409).json({
          error: 'You already voted on this poll.',
          alreadyVoted: true,
          totalVotes: total,
          options: sorted.map((o, i) => ({ ...o, percentage: percentages[i] ?? 0 })),
        });
      }
      return handleDbError(res, voteErr, 'Could not record vote.');
    }

    await Promise.all([
      supabaseAdmin!
        .from('poll_options')
        .update({ vote_count: Number(targetOpt.vote_count || 0) + 1 })
        .eq('id', optionId),
      supabaseAdmin!
        .from('this_or_that_polls')
        .update({ total_votes: Number(poll.total_votes || 0) + 1 })
        .eq('id', poll.id),
    ]);

    const sorted = [...opts]
      .sort((a, b) => Number(a.sort_order) - Number(b.sort_order))
      .map((o) => ({
        ...o,
        vote_count: o.id === optionId ? Number(o.vote_count || 0) + 1 : Number(o.vote_count || 0),
      }));
    const { total, percentages } = computePollPercentages(sorted.map((o) => o.vote_count));

    void dispatchServerPush(poll.owner_id, 'challenge_response').catch(() => {});
    res.json({
      ok: true,
      votedOptionId: optionId,
      totalVotes: total,
      options: sorted.map((o, i) => ({ ...o, percentage: percentages[i] ?? 0 })),
    });
  });

  // ---------------------------------------------------------------------------
  // 5. Complete the Sentence
  // ---------------------------------------------------------------------------
  app.get('/api/social/sentences/mine', async (req: Request, res: Response) => {
    const auth = await verifyAuthenticatedCaller(req);
    if (!auth.ok) return void res.status(auth.status).json({ error: auth.error });
    if (!requireDb(res)) return;

    const { data, error } = await supabaseAdmin!
      .from('sentence_prompts')
      .select('*, sentence_responses(id, prompt_id, completion_text, is_reported, status, created_at)')
      .eq('owner_id', auth.userId)
      .order('created_at', { ascending: false })
      .limit(30);
    if (error) return handleDbError(res, error, 'Could not load your sentence prompts.');
    res.json({ prompts: data || [] });
  });

  app.post('/api/social/sentences', async (req: Request, res: Response) => {
    const auth = await verifyAuthenticatedCaller(req);
    if (!auth.ok) return void res.status(auth.status).json({ error: auth.error });
    if (!requireDb(res)) return;

    const rl = await enforceRateLimit(hashBucket('sent-create', auth.userId), 15, 300);
    if (!rl.ok) return void sendRateLimitResponse(res, rl);

    const profile = await getUserProfileBasics(auth.userId);
    if (!profile) return void res.status(400).json({ error: 'Finish setting up your username first.' });

    const body = (req.body || {}) as Record<string, unknown>;
    const mod = moderateMessageInput(typeof body.promptText === 'string' ? body.promptText : '');
    if (!mod.allowed || mod.sanitized.length < 5) {
      return void res.status(400).json({ error: mod.reason || 'Write a sentence prompt of at least 5 characters.' });
    }
    const category = typeof body.category === 'string' && VALID_SENTENCE_CATS.has(body.category)
      ? body.category
      : 'friends';

    const { data, error } = await supabaseAdmin!
      .from('sentence_prompts')
      .insert({
        owner_id: auth.userId,
        owner_username: profile.username,
        share_code: randomShareCode(),
        prompt_text: mod.sanitized.slice(0, 180),
        category,
        is_public: body.isPublic !== false,
      })
      .select('*')
      .single();
    if (error || !data) return handleDbError(res, error, 'Could not create sentence prompt.');
    const unlocked = await bumpStreakAndAchievements(auth.userId, { sentenceCreated: true, challengeCompleted: true });
    res.status(201).json({ ok: true, prompt: data, unlocked });
  });

  app.get('/api/social/sentences/:shareCode', async (req: Request, res: Response) => {
    const shareCode = String(req.params.shareCode || '');
    if (!isShareCode(shareCode)) return void res.status(400).json({ error: 'Invalid link.' });
    if (!requireDb(res)) return;

    const { data, error } = await supabaseAdmin!
      .from('sentence_prompts')
      .select('id, owner_username, share_code, prompt_text, category, is_public, is_active, response_count, created_at')
      .eq('share_code', shareCode)
      .maybeSingle();
    if (error) return handleDbError(res, error, 'Could not load prompt.');
    if (!data || !data.is_active) return void res.status(404).json({ error: 'Prompt not found.' });
    res.json({ prompt: data });
  });

  app.post('/api/social/sentences/:shareCode/respond', async (req: Request, res: Response) => {
    const shareCode = String(req.params.shareCode || '');
    if (!isShareCode(shareCode)) return void res.status(400).json({ error: 'Invalid link.' });
    if (!requireDb(res)) return;

    const body = (req.body || {}) as Record<string, unknown>;
    if (typeof body.website === 'string' && body.website.trim().length > 0) {
      return void res.status(400).json({ error: 'Blocked by spam filter.' });
    }
    const rl = await enforceRateLimit(hashBucket('sent-resp', `${getClientIp(req)}:${shareCode}`), 8, 60);
    if (!rl.ok) return void sendRateLimitResponse(res, rl);

    const mod = moderateMessageInput(typeof body.completionText === 'string' ? body.completionText : '');
    if (!mod.allowed) return void res.status(400).json({ error: mod.reason || 'Adjust your completion.' });

    const { data: prompt } = await supabaseAdmin!
      .from('sentence_prompts')
      .select('id, owner_id, response_count, is_active')
      .eq('share_code', shareCode)
      .maybeSingle();
    if (!prompt || !prompt.is_active) return void res.status(404).json({ error: 'Prompt not found.' });

    const { data: inserted, error } = await supabaseAdmin!
      .from('sentence_responses')
      .insert({ prompt_id: prompt.id, completion_text: mod.sanitized.slice(0, 300), status: 'active' })
      .select('id')
      .single();
    if (error || !inserted) return handleDbError(res, error, 'Could not save response.');

    await supabaseAdmin!
      .from('sentence_prompts')
      .update({ response_count: Number(prompt.response_count || 0) + 1 })
      .eq('id', prompt.id);
    void dispatchServerPush(prompt.owner_id, 'challenge_response').catch(() => {});
    res.status(201).json({ ok: true, id: inserted.id });
  });

  app.delete('/api/social/sentence-responses/:responseId', async (req: Request, res: Response) => {
    const auth = await verifyAuthenticatedCaller(req);
    if (!auth.ok) return void res.status(auth.status).json({ error: auth.error });
    if (!requireDb(res)) return;
    const responseId = String(req.params.responseId || '');
    if (!isUuid(responseId)) return void res.status(400).json({ error: 'Invalid response ID.' });

    const { data: row } = await supabaseAdmin!
      .from('sentence_responses')
      .select('id, prompt_id, sentence_prompts!inner(owner_id, response_count)')
      .eq('id', responseId)
      .maybeSingle();
    const owner = (row as { sentence_prompts?: { owner_id?: string; response_count?: number } } | null)?.sentence_prompts;
    if (!row || owner?.owner_id !== auth.userId) return void res.status(404).json({ error: 'Response not found.' });

    await supabaseAdmin!.from('sentence_responses').delete().eq('id', responseId);
    await supabaseAdmin!
      .from('sentence_prompts')
      .update({ response_count: Math.max(0, Number(owner.response_count || 1) - 1) })
      .eq('id', row.prompt_id);
    res.json({ ok: true });
  });

  // ---------------------------------------------------------------------------
  // 6. Who Knows Me Better? (Personality Quizzes — answers hidden server-side!)
  // ---------------------------------------------------------------------------
  app.get('/api/social/quizzes/mine', async (req: Request, res: Response) => {
    const auth = await verifyAuthenticatedCaller(req);
    if (!auth.ok) return void res.status(auth.status).json({ error: auth.error });
    if (!requireDb(res)) return;

    const { data: quizzes, error } = await supabaseAdmin!
      .from('personality_quizzes')
      .select('*, quiz_attempts(id, participant_name, score, total_questions, percentage, created_at)')
      .eq('owner_id', auth.userId)
      .order('created_at', { ascending: false })
      .limit(20);
    if (error) return handleDbError(res, error, 'Could not load your quizzes.');
    res.json({ quizzes: quizzes || [] });
  });

  app.post('/api/social/quizzes', async (req: Request, res: Response) => {
    const auth = await verifyAuthenticatedCaller(req);
    if (!auth.ok) return void res.status(auth.status).json({ error: auth.error });
    if (!requireDb(res)) return;

    const rl = await enforceRateLimit(hashBucket('quiz-create', auth.userId), 10, 300);
    if (!rl.ok) return void sendRateLimitResponse(res, rl);

    const profile = await getUserProfileBasics(auth.userId);
    if (!profile) return void res.status(400).json({ error: 'Finish setting up your username first.' });

    const body = (req.body || {}) as Record<string, unknown>;
    const titleMod = moderateMessageInput(typeof body.title === 'string' ? body.title : '');
    if (!titleMod.allowed || titleMod.sanitized.length < 3) {
      return void res.status(400).json({ error: titleMod.reason || 'Enter a quiz title.' });
    }
    const rawQuestions = Array.isArray(body.questions) ? body.questions.slice(0, 10) : [];
    if (rawQuestions.length < 2) {
      return void res.status(400).json({ error: 'Add at least 2 questions to your quiz.' });
    }

    const sanitizedQuestions: Array<{
      questionText: string;
      options: Array<{ text: string; isCorrect: boolean }>;
    }> = [];

    for (const rq of rawQuestions) {
      const qObj = (rq || {}) as Record<string, unknown>;
      const qText = sanitizeText(typeof qObj.questionText === 'string' ? qObj.questionText : '').slice(0, 200);
      const rawOpts = Array.isArray(qObj.options) ? qObj.options.slice(0, 5) : [];
      const cleanOpts = rawOpts
        .map((o) => sanitizeText(typeof o === 'string' ? o : '').slice(0, 120))
        .filter(Boolean);
      const correctIndex = Number(qObj.correctIndex);
      if (qText.length < 3 || cleanOpts.length < 2 || !Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex >= cleanOpts.length) {
        return void res.status(400).json({ error: 'Each question needs text, at least 2 choices, and 1 correct answer.' });
      }
      sanitizedQuestions.push({
        questionText: qText,
        options: cleanOpts.map((text, idx) => ({ text, isCorrect: idx === correctIndex })),
      });
    }

    const { data: quiz, error } = await supabaseAdmin!
      .from('personality_quizzes')
      .insert({
        owner_id: auth.userId,
        owner_username: profile.username,
        share_code: randomShareCode(),
        title: titleMod.sanitized.slice(0, 120),
        description: sanitizeText(typeof body.description === 'string' ? body.description : '').slice(0, 240),
        show_participant_names: body.showParticipantNames !== false,
        is_public: body.isPublic !== false,
      })
      .select('*')
      .single();
    if (error || !quiz) return handleDbError(res, error, 'Could not create quiz.');

    for (let qi = 0; qi < sanitizedQuestions.length; qi += 1) {
      const sq = sanitizedQuestions[qi];
      const { data: qRow, error: qErr } = await supabaseAdmin!
        .from('quiz_questions')
        .insert({ quiz_id: quiz.id, question_text: sq.questionText, sort_order: qi })
        .select('id')
        .single();
      if (qErr || !qRow) {
        await supabaseAdmin!.from('personality_quizzes').delete().eq('id', quiz.id);
        return handleDbError(res, qErr, 'Could not save quiz questions.');
      }
      const { error: oErr } = await supabaseAdmin!.from('quiz_options').insert(
        sq.options.map((opt, oi) => ({
          question_id: qRow.id,
          option_text: opt.text,
          is_correct: opt.isCorrect,
          sort_order: oi,
        }))
      );
      if (oErr) {
        await supabaseAdmin!.from('personality_quizzes').delete().eq('id', quiz.id);
        return handleDbError(res, oErr, 'Could not save quiz choices.');
      }
    }

    const unlocked = await bumpStreakAndAchievements(auth.userId, { quizCreated: true, challengeCompleted: true });
    res.status(201).json({ ok: true, quiz, unlocked });
  });

  app.get('/api/social/quizzes/:shareCode', async (req: Request, res: Response) => {
    const shareCode = String(req.params.shareCode || '');
    if (!isShareCode(shareCode)) return void res.status(400).json({ error: 'Invalid quiz link.' });
    if (!requireDb(res)) return;

    const { data: quiz, error } = await supabaseAdmin!
      .from('personality_quizzes')
      .select('id, owner_username, share_code, title, description, show_participant_names, is_public, is_active, attempt_count, created_at')
      .eq('share_code', shareCode)
      .maybeSingle();
    if (error) return handleDbError(res, error, 'Could not load quiz.');
    if (!quiz || !quiz.is_active) return void res.status(404).json({ error: 'Quiz not found.' });

    const { data: questions } = await supabaseAdmin!
      .from('quiz_questions')
      .select('id, quiz_id, question_text, sort_order, quiz_options(id, question_id, option_text, sort_order)')
      .eq('quiz_id', quiz.id)
      .order('sort_order', { ascending: true });

    const { data: attempts } = await supabaseAdmin!
      .from('quiz_attempts')
      .select('id, participant_name, score, total_questions, percentage, created_at')
      .eq('quiz_id', quiz.id)
      .order('score', { ascending: false })
      .order('created_at', { ascending: true })
      .limit(20);

    // Strip participant names when creator chose private leaderboard names
    const safeLeaderboard = (attempts || []).map((a, idx) => ({
      ...a,
      participant_name: quiz.show_participant_names ? a.participant_name : `Player #${idx + 1}`,
    }));

    const cleanQuestions = (questions || []).map((q) => ({
      id: q.id,
      quiz_id: q.quiz_id,
      question_text: q.question_text,
      sort_order: q.sort_order,
      options: Array.isArray(q.quiz_options)
        ? [...q.quiz_options].sort((a, b) => Number(a.sort_order) - Number(b.sort_order))
        : [],
    }));

    res.json({ quiz: { ...quiz, questions: cleanQuestions }, leaderboard: safeLeaderboard });
  });

  app.post('/api/social/quizzes/:shareCode/submit', async (req: Request, res: Response) => {
    const shareCode = String(req.params.shareCode || '');
    if (!isShareCode(shareCode)) return void res.status(400).json({ error: 'Invalid quiz link.' });
    if (!requireDb(res)) return;

    const rl = await enforceRateLimit(hashBucket('quiz-submit', getClientIp(req)), 15, 60);
    if (!rl.ok) return void sendRateLimitResponse(res, rl);

    const body = (req.body || {}) as Record<string, unknown>;
    const rawName = sanitizeText(typeof body.participantName === 'string' ? body.participantName : '').slice(0, 40);
    const submitted = Array.isArray(body.answers) ? body.answers : [];

    const { data: quiz } = await supabaseAdmin!
      .from('personality_quizzes')
      .select('id, owner_id, show_participant_names, attempt_count, is_active')
      .eq('share_code', shareCode)
      .maybeSingle();
    if (!quiz || !quiz.is_active) return void res.status(404).json({ error: 'Quiz not found.' });

    const { data: qRows } = await supabaseAdmin!
      .from('quiz_questions')
      .select('id, quiz_options(id, is_correct)')
      .eq('quiz_id', quiz.id);

    const correctMap = new Map<string, string>();
    for (const q of qRows || []) {
      const opts = Array.isArray(q.quiz_options) ? q.quiz_options : [];
      const correct = opts.find((o) => o.is_correct === true);
      if (correct) correctMap.set(String(q.id), String(correct.id));
    }

    const cleanAnswers = submitted
      .map((a) => {
        const obj = (a || {}) as Record<string, unknown>;
        return {
          questionId: typeof obj.questionId === 'string' ? obj.questionId : '',
          optionId: typeof obj.optionId === 'string' ? obj.optionId : '',
        };
      })
      .filter((a) => isUuid(a.questionId) && isUuid(a.optionId));

    const result = scoreQuizAttempt(correctMap, cleanAnswers);
    if (result.totalQuestions <= 0) {
      return void res.status(400).json({ error: 'This quiz has no scoreable questions yet.' });
    }
    const displayName = quiz.show_participant_names && rawName ? rawName : 'Anonymous Friend';

    const { data: attempt, error } = await supabaseAdmin!
      .from('quiz_attempts')
      .insert({
        quiz_id: quiz.id,
        participant_name: displayName,
        score: result.score,
        total_questions: result.totalQuestions,
        percentage: result.percentage,
      })
      .select('id, participant_name, score, total_questions, percentage, created_at')
      .single();
    if (error || !attempt) return handleDbError(res, error, 'Could not save quiz attempt.');

    if (result.graded.length > 0) {
      await supabaseAdmin!.from('quiz_answers').insert(
        result.graded.map((g) => ({
          attempt_id: attempt.id,
          question_id: g.questionId,
          selected_option_id: g.optionId,
          is_correct: g.isCorrect,
        }))
      );
    }

    await supabaseAdmin!
      .from('personality_quizzes')
      .update({ attempt_count: Number(quiz.attempt_count || 0) + 1 })
      .eq('id', quiz.id);

    void dispatchServerPush(quiz.owner_id, 'quiz_attempt').catch(() => {});
    res.status(201).json({ ok: true, attempt });
  });

  // ---------------------------------------------------------------------------
  // 7. Rate Me (Positive Personality Ratings, 1-10)
  // ---------------------------------------------------------------------------
  app.get('/api/social/ratings/mine', async (req: Request, res: Response) => {
    const auth = await verifyAuthenticatedCaller(req);
    if (!auth.ok) return void res.status(auth.status).json({ error: auth.error });
    if (!requireDb(res)) return;

    const { data: sessions, error } = await supabaseAdmin!
      .from('rating_sessions')
      .select('*, rating_responses(id, scores, average_score, compliment_note, status, created_at)')
      .eq('owner_id', auth.userId)
      .order('created_at', { ascending: false })
      .limit(20);
    if (error) return handleDbError(res, error, 'Could not load your Rate Me sessions.');

    const enriched = (sessions || []).map((s) => {
      const cats = Array.isArray(s.categories) ? (s.categories as string[]) : [...DEFAULT_RATING_CATEGORIES];
      const activeRes = (
        Array.isArray(s.rating_responses) ? s.rating_responses : []
      ).filter((r: { status?: string; scores?: Record<string, number> }) => r.status === 'active');
      const stats = computeRatingStats(activeRes, cats);
      return {
        ...s,
        averageOverall: stats.averageOverall,
        categoryAverages: stats.categoryAverages,
        rating_responses: activeRes,
      };
    });
    res.json({ sessions: enriched });
  });

  app.post('/api/social/ratings', async (req: Request, res: Response) => {
    const auth = await verifyAuthenticatedCaller(req);
    if (!auth.ok) return void res.status(auth.status).json({ error: auth.error });
    if (!requireDb(res)) return;

    const rl = await enforceRateLimit(hashBucket('rate-create', auth.userId), 15, 300);
    if (!rl.ok) return void sendRateLimitResponse(res, rl);

    const profile = await getUserProfileBasics(auth.userId);
    if (!profile) return void res.status(400).json({ error: 'Finish setting up your username first.' });

    const body = (req.body || {}) as Record<string, unknown>;
    const rawCats = Array.isArray(body.categories) ? body.categories : [...DEFAULT_RATING_CATEGORIES];
    const cleanCats = Array.from(
      new Set(
        rawCats
          .map((c) => sanitizeText(typeof c === 'string' ? c : '').slice(0, 40))
          .filter((c) => c.length >= 2 && moderateMessageInput(c).allowed)
      )
    ).slice(0, 8);
    if (cleanCats.length === 0) return void res.status(400).json({ error: 'Pick at least one rating category.' });

    const rawTitle = sanitizeText(typeof body.title === 'string' ? body.title : '').slice(0, 120);
    if (rawTitle && rawTitle.length < 3) {
      return void res.status(400).json({ error: 'Use a title of at least 3 characters.' });
    }
    const { data, error } = await supabaseAdmin!
      .from('rating_sessions')
      .insert({
        owner_id: auth.userId,
        owner_username: profile.username,
        share_code: randomShareCode(),
        title: rawTitle || `Rate ${profile.displayName}'s Personality`,
        categories: cleanCats,
        is_public: body.isPublic !== false,
      })
      .select('*')
      .single();
    if (error || !data) return handleDbError(res, error, 'Could not create Rate Me session.');
    const unlocked = await bumpStreakAndAchievements(auth.userId, { ratingCreated: true, challengeCompleted: true });
    res.status(201).json({ ok: true, session: data, unlocked });
  });

  app.get('/api/social/ratings/:shareCode', async (req: Request, res: Response) => {
    const shareCode = String(req.params.shareCode || '');
    if (!isShareCode(shareCode)) return void res.status(400).json({ error: 'Invalid link.' });
    if (!requireDb(res)) return;

    const { data: session, error } = await supabaseAdmin!
      .from('rating_sessions')
      .select('id, owner_username, share_code, title, categories, is_public, is_active, response_count, created_at')
      .eq('share_code', shareCode)
      .maybeSingle();
    if (error) return handleDbError(res, error, 'Could not load Rate Me session.');
    if (!session || !session.is_active) return void res.status(404).json({ error: 'Rate Me session not found.' });
    res.json({ session });
  });

  app.post('/api/social/ratings/:shareCode/submit', async (req: Request, res: Response) => {
    const shareCode = String(req.params.shareCode || '');
    if (!isShareCode(shareCode)) return void res.status(400).json({ error: 'Invalid link.' });
    if (!requireDb(res)) return;

    const body = (req.body || {}) as Record<string, unknown>;
    if (typeof body.website === 'string' && body.website.trim().length > 0) {
      return void res.status(400).json({ error: 'Blocked by spam filter.' });
    }
    const rl = await enforceRateLimit(hashBucket('rate-sub', `${getClientIp(req)}:${shareCode}`), 10, 60);
    if (!rl.ok) return void sendRateLimitResponse(res, rl);

    const { data: session } = await supabaseAdmin!
      .from('rating_sessions')
      .select('id, owner_id, categories, response_count, is_active')
      .eq('share_code', shareCode)
      .maybeSingle();
    if (!session || !session.is_active) return void res.status(404).json({ error: 'Rate Me session not found.' });

    const cats = Array.isArray(session.categories) ? (session.categories as string[]) : [...DEFAULT_RATING_CATEGORIES];
    const rawScores = body.scores && typeof body.scores === 'object' ? (body.scores as Record<string, unknown>) : {};
    const scores: Record<string, number> = {};
    let sum = 0;
    let cnt = 0;
    for (const c of cats) {
      const clamped = clampRatingScore(rawScores[c]);
      if (clamped !== null) {
        scores[c] = clamped;
        sum += clamped;
        cnt += 1;
      }
    }
    if (cnt === 0) return void res.status(400).json({ error: 'Rate at least one category from 1 to 10.' });

    let compliment = '';
    if (typeof body.complimentNote === 'string' && body.complimentNote.trim()) {
      const mod = moderateMessageInput(body.complimentNote);
      if (!mod.allowed) return void res.status(400).json({ error: mod.reason || 'Keep notes positive and respectful.' });
      compliment = mod.sanitized.slice(0, 240);
    }

    const avg = Math.round((sum / cnt) * 100) / 100;
    const voterHash = makeVoterHash(hashBucket, req, body, session.id);

    const { error } = await supabaseAdmin!.from('rating_responses').insert({
      session_id: session.id,
      scores,
      average_score: avg,
      compliment_note: compliment,
      voter_hash: voterHash,
      status: 'active',
    });
    if (error) {
      if ((error as { code?: string }).code === '23505') {
        return void res.status(409).json({ error: 'You already submitted a rating for this link.' });
      }
      return handleDbError(res, error, 'Could not submit rating.');
    }

    await supabaseAdmin!
      .from('rating_sessions')
      .update({ response_count: Number(session.response_count || 0) + 1 })
      .eq('id', session.id);
    void dispatchServerPush(session.owner_id, 'challenge_response').catch(() => {});
    res.status(201).json({ ok: true, averageScore: avg });
  });

  // ---------------------------------------------------------------------------
  // 8. Daily Whisper
  // ---------------------------------------------------------------------------
  app.get('/api/social/daily-drop', async (req: Request, res: Response) => {
    if (!supabaseAdmin) return void res.json({ today: null, history: [], migrationRequired: true });
    const today = todayUtcIso();

    const [todayRes, histRes] = await Promise.all([
      supabaseAdmin
        .from('daily_challenges')
        .select('*, challenge_questions(*)')
        .eq('is_active', true)
        .lte('challenge_date', today)
        .order('challenge_date', { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabaseAdmin
        .from('daily_challenges')
        .select('*')
        .eq('is_active', true)
        .order('challenge_date', { ascending: false })
        .limit(14),
    ]);

    if (todayRes.error && isMissingTableError(todayRes.error)) {
      return void res.json({ today: null, history: [], migrationRequired: true });
    }

    let hasParticipated = false;
    const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
    if (token && todayRes.data) {
      const { data: userData } = await supabaseAdmin.auth.getUser(token);
      if (userData?.user) {
        const { data: entry } = await supabaseAdmin
          .from('daily_challenge_entries')
          .select('id')
          .eq('challenge_id', todayRes.data.id)
          .eq('user_id', userData.user.id)
          .maybeSingle();
        hasParticipated = Boolean(entry);
      }
    }

    res.json({
      today: todayRes.data ? { ...todayRes.data, hasParticipated } : null,
      history: histRes.data || [],
    });
  });

  app.post('/api/social/daily-drop/:challengeId/join', async (req: Request, res: Response) => {
    const auth = await verifyAuthenticatedCaller(req);
    if (!auth.ok) return void res.status(auth.status).json({ error: auth.error });
    if (!requireDb(res)) return;

    const challengeId = String(req.params.challengeId || '');
    if (!isUuid(challengeId)) return void res.status(400).json({ error: 'Invalid challenge ID.' });

    const body = (req.body || {}) as Record<string, unknown>;
    let responseText = '';
    if (typeof body.responseText === 'string' && body.responseText.trim()) {
      const mod = moderateMessageInput(body.responseText);
      if (!mod.allowed) return void res.status(400).json({ error: mod.reason || 'Adjust your response.' });
      responseText = mod.sanitized.slice(0, 500);
    }

    const { data: challenge } = await supabaseAdmin!
      .from('daily_challenges')
      .select('id, participation_count, is_active')
      .eq('id', challengeId)
      .maybeSingle();
    if (!challenge || !challenge.is_active) return void res.status(404).json({ error: 'Daily Whisper not found.' });

    const { error } = await supabaseAdmin!.from('daily_challenge_entries').insert({
      challenge_id: challengeId,
      user_id: auth.userId,
      response_text: responseText || null,
    });
    if (error) {
      if ((error as { code?: string }).code === '23505') {
        return void res.json({ ok: true, alreadyJoined: true, unlocked: [] });
      }
      return handleDbError(res, error, 'Could not save your Daily Whisper entry.');
    }

    await supabaseAdmin!
      .from('daily_challenges')
      .update({ participation_count: Number(challenge.participation_count || 0) + 1 })
      .eq('id', challengeId);

    const unlocked = await bumpStreakAndAchievements(auth.userId, { challengeCompleted: true });
    res.status(201).json({ ok: true, unlocked });
  });

  // ---------------------------------------------------------------------------
  // 9. Streaks & Achievements
  // ---------------------------------------------------------------------------
  app.get('/api/social/progress', async (req: Request, res: Response) => {
    const auth = await verifyAuthenticatedCaller(req);
    if (!auth.ok) return void res.status(auth.status).json({ error: auth.error });
    if (!requireDb(res)) return;

    const [streakRes, badgesRes] = await Promise.all([
      supabaseAdmin!.from('user_streaks').select('*').eq('user_id', auth.userId).maybeSingle(),
      supabaseAdmin!
        .from('user_achievements')
        .select('id, badge_key, title, description, unlocked_theme, unlocked_at')
        .eq('user_id', auth.userId)
        .order('unlocked_at', { ascending: false }),
    ]);

    if (streakRes.error && isMissingTableError(streakRes.error)) {
      return void res.json({ streak: null, achievements: [], migrationRequired: true });
    }

    res.json({
      streak: streakRes.data || {
        user_id: auth.userId,
        current_streak: 0,
        longest_streak: 0,
        last_active_date: null,
        total_challenges_completed: 0,
        hot_seat_count: 0,
        quizzes_created: 0,
        polls_created: 0,
        sentences_created: 0,
        ratings_created: 0,
        guesses_made: 0,
      },
      achievements: badgesRes.data || [],
    });
  });

  // ---------------------------------------------------------------------------
  // 10. Game Reports (anonymous or authenticated, rate-limited)
  // ---------------------------------------------------------------------------
  app.post('/api/social/report', async (req: Request, res: Response) => {
    const rl = await enforceRateLimit(hashBucket('game-report', getClientIp(req)), 10, 300);
    if (!rl.ok) return void sendRateLimitResponse(res, rl);
    if (!requireDb(res)) return;

    const body = (req.body || {}) as Record<string, unknown>;
    const contentType = typeof body.contentType === 'string' ? body.contentType : '';
    const contentId = typeof body.contentId === 'string' ? body.contentId.trim() : '';
    const reason = typeof body.reason === 'string' ? body.reason : 'inappropriate';
    const details = sanitizeText(typeof body.details === 'string' ? body.details : '').slice(0, 500);

    if (!VALID_REPORT_TYPES.has(contentType) || !isUuid(contentId) || !VALID_REPORT_REASONS.has(reason)) {
      return void res.status(400).json({ error: 'Invalid report details.' });
    }

    let reporterId: string | null = null;
    const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
    if (token) {
      const { data: userData } = await supabaseAdmin!.auth.getUser(token);
      if (userData?.user) reporterId = userData.user.id;
    }

    const { error } = await supabaseAdmin!.from('game_reports').insert({
      content_type: contentType,
      content_id: contentId,
      reporter_id: reporterId,
      reason,
      details,
      status: 'open',
    });
    if (error) return handleDbError(res, error, 'Could not submit report.');
    res.status(201).json({ ok: true });
  });

  // ---------------------------------------------------------------------------
  // 11. Admin Daily Whisper Scheduler & Game Reports Management
  // ---------------------------------------------------------------------------
  app.post('/api/social/admin', async (req: Request, res: Response) => {
    const auth = await verifyAdminCaller(req);
    if (!auth.ok) return void res.status(auth.status).json({ error: auth.error });
    if (!requireDb(res)) return;

    const body = (req.body || {}) as Record<string, unknown>;
    const action = typeof body.action === 'string' ? body.action : '';

    if (action === 'list-daily') {
      const { data, error } = await supabaseAdmin!
        .from('daily_challenges')
        .select('*, challenge_questions(*)')
        .order('challenge_date', { ascending: false })
        .limit(30);
      if (error) return handleDbError(res, error, 'Could not load Daily Whispers.');
      return void res.json({ challenges: data || [] });
    }

    if (action === 'save-daily') {
      const challengeDate = typeof body.challengeDate === 'string' ? body.challengeDate.trim() : '';
      const gameType = typeof body.gameType === 'string' ? body.gameType : 'hot_seat';
      const title = sanitizeText(typeof body.title === 'string' ? body.title : '').slice(0, 120);
      const description = sanitizeText(typeof body.description === 'string' ? body.description : '').slice(0, 300);
      const promptText = sanitizeText(typeof body.promptText === 'string' ? body.promptText : '').slice(0, 240);
      const accentColor = typeof body.accentColor === 'string' && VALID_ACCENT_COLORS.has(body.accentColor)
        ? body.accentColor
        : 'violet';
      if (!DATE_RE.test(challengeDate) || !VALID_DAILY_TYPES.has(gameType) || title.length < 3 || promptText.length < 3) {
        return void res.status(400).json({ error: 'Provide a valid date, game type, title, and prompt.' });
      }
      const { data, error } = await supabaseAdmin!
        .from('daily_challenges')
        .upsert(
          {
            challenge_date: challengeDate,
            day_of_week: getDayNameFromIso(challengeDate),
            game_type: gameType,
            title,
            description: description || promptText,
            prompt_text: promptText,
            accent_color: accentColor,
            is_active: body.isActive !== false,
            created_by: auth.userId,
          },
          { onConflict: 'challenge_date' }
        )
        .select('*')
        .single();
      if (error) return handleDbError(res, error, 'Could not schedule Daily Whisper.');
      return void res.json({ ok: true, challenge: data });
    }

    if (action === 'list-game-reports') {
      const { data, error } = await supabaseAdmin!
        .from('game_reports')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(50);
      if (error) return handleDbError(res, error, 'Could not load game reports.');
      return void res.json({ reports: data || [] });
    }

    if (action === 'update-game-report') {
      const reportId = typeof body.reportId === 'string' ? body.reportId : '';
      const status = typeof body.status === 'string' ? body.status : '';
      if (!isUuid(reportId) || !['open', 'reviewed', 'resolved', 'dismissed'].includes(status)) {
        return void res.status(400).json({ error: 'Invalid report update.' });
      }
      const { error } = await supabaseAdmin!.from('game_reports').update({ status }).eq('id', reportId);
      if (error) return handleDbError(res, error, 'Could not update game report.');
      return void res.json({ ok: true });
    }

    res.status(400).json({ error: 'Unsupported admin social action.' });
  });
}
