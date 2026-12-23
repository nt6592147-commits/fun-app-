import crypto from 'crypto';
import type { Express, Request, Response } from 'express';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  buildCircleInviteUrl,
  buildDefaultRoomName,
  BUILTIN_FALLBACK_CHALLENGES,
  canMemberAskQuestion,
  canMemberChooseChallenge,
  canMemberCompleteOrSkip,
  CIRCLE_REACTION_EMOJIS,
  computeBottleTargetAngle,
  getActiveSeatedPlayers,
  getNextSpinnerAfterDeparture,
  getRequiredPlayersForMode,
  isAllowedChatReaction,
  isChallengeTextSafe,
  isDuplicateAnswer,
  normalizeChatReactions,
  normalizeRoomCode,
  pickNextHostCandidate,
  pickSpinTargetIndexExcludingSpinner,
  resolveCurrentSpinner,
  SPECIAL_EVENT_META,
  toggleChatReaction,
  validateCircleCapacity,
  validateCircleChatMessage,
  type StructuredChallengeCandidate,
} from '../src/utils/circles.ts';
import type {
  CircleChallenge,
  CircleChallengeType,
  CircleChatMessage,
  CircleGameMode,
  CircleIntensity,
  CircleInviteItem,
  CircleMember,
  CircleRoom,
  CircleRound,
  CircleSnapshot,
  CircleSpecialEvent,
  CircleTheme,
} from '../src/types/circles.ts';
import type { PushEventKind } from '../src/utils/pushHelpers.ts';
import { generateReplySuggestions, generateSafeCircleChallenge } from './aiGameMaster.ts';
import { resolveAppBaseUrl, sendCircleInviteEmail } from './emailService.ts';

interface CirclesRouteDeps {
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

const VALID_THEMES = new Set<CircleTheme>(['electric', 'neon_pink', 'midnight', 'sunset', 'emerald']);
const VALID_INTENSITIES = new Set<CircleIntensity>(['mild', 'spicy', 'extreme']);
const VALID_MODES = new Set<CircleGameMode>(['truth_only', 'dare_only', 'truth_or_dare', 'ai_surprise']);
const VALID_EVENTS = new Set<CircleSpecialEvent>([
  'double_trouble',
  'everybody_plays',
  'hot_seat',
  'friendship_test',
  'random_chaos',
  'secret_reveal',
]);
const VALID_REACTIONS = new Set<string>(CIRCLE_REACTION_EMOJIS);
const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isMissingTableError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { code?: unknown; message?: unknown };
  const code = typeof e.code === 'string' ? e.code : '';
  const msg = typeof e.message === 'string' ? e.message : '';
  return (
    code === 'PGRST205' ||
    code === '42P01' ||
    /could not find the table 'public\.(circles|circle_|ai_)/i.test(msg) ||
    /relation "public\.(circles|circle_|ai_)/i.test(msg)
  );
}

function sendMigrationRequired(res: Response): void {
  res.status(503).json({
    error: 'Group rooms are still being set up. You can still browse and play the questions below!',
    migrationRequired: true,
  });
}

function generateRoomCode(): string {
  const bytes = crypto.randomBytes(6);
  let out = '';
  for (let i = 0; i < 6; i += 1) {
    out += ROOM_CODE_ALPHABET[bytes[i] % ROOM_CODE_ALPHABET.length];
  }
  return out;
}

function hashPassword(plain: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plain, salt, 32).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(plain: string, stored: string | null): boolean {
  if (!stored || !stored.includes(':')) return false;
  const [salt, expectedHex] = stored.split(':');
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(plain, salt, 32);
    const expected = Buffer.from(expectedHex, 'hex');
    return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function hashGuestToken(token: string): string {
  return crypto.createHash('sha256').update(`hushdrop-circle-guest:${token}`).digest('hex');
}

function cleanText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').replace(/[<>]/g, '').trim().slice(0, maxLen);
}

function mapCircleRow(row: Record<string, unknown>, activeCount?: number): CircleRoom {
  return {
    id: String(row.id),
    roomCode: String(row.room_code),
    name: String(row.name),
    description: String(row.description || ''),
    theme: (VALID_THEMES.has(row.theme as CircleTheme) ? row.theme : 'electric') as CircleTheme,
    avatarEmoji: String(row.avatar_emoji || '🔥'),
    hostId: row.host_id ? String(row.host_id) : null,
    hostMemberId: row.host_member_id ? String(row.host_member_id) : null,
    isPublic: Boolean(row.is_public),
    hasPassword: Boolean(row.has_password),
    minPlayers: Number(row.min_players || 2),
    maxPlayers: Number(row.max_players || 8),
    allowLateJoin: row.allow_late_join !== false,
    allowSpectators: Boolean(row.allow_spectators),
    requireApproval: Boolean(row.require_approval),
    maxRounds: Number(row.max_rounds || 10),
    turnDurationSec: Number(row.turn_duration_sec || 60),
    intensity: (VALID_INTENSITIES.has(row.intensity as CircleIntensity) ? row.intensity : 'spicy') as CircleIntensity,
    gameMode: (VALID_MODES.has(row.game_mode as CircleGameMode) ? row.game_mode : 'truth_or_dare') as CircleGameMode,
    aiEnabled: row.ai_enabled !== false,
    status: (['lobby', 'playing', 'paused', 'ended'].includes(String(row.status)) ? row.status : 'lobby') as CircleRoom['status'],
    currentRound: Number(row.current_round || 0),
    bottleAngle: Number(row.bottle_angle || 0),
    spinNonce: String(row.spin_nonce || ''),
    selectedMemberId: row.selected_member_id ? String(row.selected_member_id) : null,
    activeEvent: row.active_event && VALID_EVENTS.has(row.active_event as CircleSpecialEvent)
      ? (row.active_event as CircleSpecialEvent)
      : null,
    saved: Boolean(row.saved),
    inviteToken: row.invite_token ? String(row.invite_token) : null,
    activeCount,
    createdAt: String(row.created_at || ''),
    updatedAt: String(row.updated_at || ''),
    endedAt: row.ended_at ? String(row.ended_at) : null,
  };
}

function mapMemberRow(row: Record<string, unknown>): CircleMember {
  return {
    id: String(row.id),
    circleId: String(row.circle_id),
    userId: row.user_id ? String(row.user_id) : null,
    isGuest: Boolean(row.is_guest),
    displayName: String(row.display_name || 'Player'),
    avatarEmoji: String(row.avatar_emoji || '😎'),
    avatarUrl: String(row.avatar_url || ''),
    role: (['host', 'player', 'spectator'].includes(String(row.role)) ? row.role : 'player') as CircleMember['role'],
    status: (['pending', 'active', 'left', 'removed'].includes(String(row.status)) ? row.status : 'active') as CircleMember['status'],
    seatIndex: Number(row.seat_index || 0),
    turnsTaken: Number(row.turns_taken || 0),
    challengesCompleted: Number(row.challenges_completed || 0),
    skipsUsed: Number(row.skips_used || 0),
    lastSeenAt: String(row.last_seen_at || ''),
  };
}

function mapRoundRow(row: Record<string, unknown>): CircleRound {
  return {
    id: String(row.id),
    circleId: String(row.circle_id),
    roundNumber: Number(row.round_number || 1),
    selectedMemberId: row.selected_member_id ? String(row.selected_member_id) : null,
    secondaryMemberId: row.secondary_member_id ? String(row.secondary_member_id) : null,
    bottleAngle: Number(row.bottle_angle || 0),
    spinNonce: String(row.spin_nonce || ''),
    choice: (row.choice ? String(row.choice) : null) as CircleRound['choice'],
    eventType: row.event_type && VALID_EVENTS.has(row.event_type as CircleSpecialEvent)
      ? (row.event_type as CircleSpecialEvent)
      : null,
    challengeId: row.challenge_id ? String(row.challenge_id) : null,
    status: (['spinning', 'awaiting_choice', 'active_challenge', 'completed', 'skipped'].includes(String(row.status))
      ? row.status
      : 'spinning') as CircleRound['status'],
    startedAt: String(row.started_at || ''),
    completedAt: row.completed_at ? String(row.completed_at) : null,
  };
}

function mapChallengeRow(row: Record<string, unknown>): CircleChallenge {
  return {
    id: String(row.id),
    circleId: String(row.circle_id),
    roundNumber: Number(row.round_number || 1),
    challengeType: String(row.challenge_type || 'truth') as CircleChallengeType,
    category: String(row.category || 'Funny'),
    intensity: (VALID_INTENSITIES.has(row.intensity as CircleIntensity) ? row.intensity : 'mild') as CircleIntensity,
    title: String(row.title || 'Challenge'),
    challengeText: String(row.challenge_text || ''),
    estimatedDuration: String(row.estimated_duration || '30 sec'),
    targetType: (['single', 'pair', 'everyone'].includes(String(row.target_type)) ? row.target_type : 'single') as CircleChallenge['targetType'],
    requiresAnswer: Boolean(row.requires_answer),
    source: (['ai', 'fallback', 'host_custom'].includes(String(row.source)) ? row.source : 'ai') as CircleChallenge['source'],
    createdAt: String(row.created_at || ''),
  };
}

export function registerCirclesRoutes(app: Express, deps: CirclesRouteDeps): void {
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

  async function resolveOptionalUser(req: Request): Promise<{ userId: string | null; username?: string; displayName?: string; avatarUrl?: string }> {
    if (!supabaseAdmin) return { userId: null };
    const authHeader = req.headers.authorization || '';
    const token = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (!token) return { userId: null };
    const { data: userData } = await supabaseAdmin.auth.getUser(token);
    if (!userData?.user) return { userId: null };
    const { data: prof } = await supabaseAdmin
      .from('profiles')
      .select('username, display_name, avatar_url')
      .eq('id', userData.user.id)
      .maybeSingle();
    return {
      userId: userData.user.id,
      username: prof?.username ? String(prof.username) : undefined,
      displayName: prof?.display_name ? String(prof.display_name) : undefined,
      avatarUrl: prof?.avatar_url ? String(prof.avatar_url) : '',
    };
  }

  async function resolveCallerMember(
    req: Request,
    circleId: string
  ): Promise<{ member: CircleMember | null; userId: string | null }> {
    if (!supabaseAdmin) return { member: null, userId: null };
    const authUser = await resolveOptionalUser(req);
    if (authUser.userId) {
      const { data: row } = await supabaseAdmin
        .from('circle_members')
        .select('*')
        .eq('circle_id', circleId)
        .eq('user_id', authUser.userId)
        .in('status', ['active', 'pending'])
        .maybeSingle();
      if (row) return { member: mapMemberRow(row), userId: authUser.userId };
    }
    const guestToken = cleanText(req.headers['x-circle-guest-token'], 128);
    if (guestToken) {
      const tokenHash = hashGuestToken(guestToken);
      const { data: row } = await supabaseAdmin
        .from('circle_members')
        .select('*')
        .eq('circle_id', circleId)
        .eq('guest_token_hash', tokenHash)
        .in('status', ['active', 'pending'])
        .maybeSingle();
      if (row) return { member: mapMemberRow(row), userId: null };
    }
    return { member: null, userId: authUser.userId };
  }

  async function loadSnapshot(circleRow: Record<string, unknown>, me: CircleMember | null): Promise<CircleSnapshot> {
    if (!supabaseAdmin) {
      throw new Error('Supabase not configured');
    }
    const circleId = String(circleRow.id);
    const [membersRes, roundsRes, eventsRes, chatRes, reactionsRes, historyRes] = await Promise.all([
      supabaseAdmin
        .from('circle_members')
        .select('*')
        .eq('circle_id', circleId)
        .in('status', ['active', 'pending'])
        .order('seat_index', { ascending: true }),
      supabaseAdmin
        .from('circle_rounds')
        .select('*')
        .eq('circle_id', circleId)
        .order('round_number', { ascending: false })
        .limit(1),
      supabaseAdmin
        .from('circle_events')
        .select('id, event_kind, actor_name, summary, created_at')
        .eq('circle_id', circleId)
        .neq('event_kind', 'chat_message')
        .order('created_at', { ascending: false })
        .limit(20),
      supabaseAdmin
        .from('circle_events')
        .select('id, actor_name, summary, payload, created_at')
        .eq('circle_id', circleId)
        .eq('event_kind', 'chat_message')
        .order('created_at', { ascending: false })
        .limit(60),
      supabaseAdmin
        .from('circle_reactions')
        .select('id, round_id, member_id, emoji, created_at')
        .eq('circle_id', circleId)
        .order('created_at', { ascending: false })
        .limit(24),
      supabaseAdmin
        .from('circle_history')
        .select('rounds_played, total_players, challenges_completed, skips_used, events_triggered')
        .eq('circle_id', circleId)
        .order('ended_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

    const allMembers = (membersRes.data || []).map((r) => mapMemberRow(r as Record<string, unknown>));
    const activeMembers = allMembers.filter((m) => m.status === 'active');
    const pendingMembers = allMembers.filter((m) => m.status === 'pending');
    const memberNameById = new Map(allMembers.map((m) => [m.id, m.displayName]));

    const latestRoundRow = roundsRes.data?.[0] as Record<string, unknown> | undefined;
    const currentRound = latestRoundRow ? mapRoundRow(latestRoundRow) : null;

    let currentChallenge: CircleChallenge | null = null;
    let answers: CircleSnapshot['answers'] = [];

    if (currentRound) {
      const [chRes, ansRes] = await Promise.all([
        currentRound.challengeId
          ? supabaseAdmin.from('circle_challenges').select('*').eq('id', currentRound.challengeId).maybeSingle()
          : Promise.resolve({ data: null }),
        supabaseAdmin
          .from('circle_answers')
          .select('id, round_id, member_id, answer_text, created_at')
          .eq('round_id', currentRound.id)
          .order('created_at', { ascending: true })
          .limit(30),
      ]);
      if (chRes.data) currentChallenge = mapChallengeRow(chRes.data as Record<string, unknown>);
      answers = (ansRes.data || []).map((a) => ({
        id: String(a.id),
        roundId: String(a.round_id),
        challengeId: currentRound.challengeId,
        memberId: a.member_id ? String(a.member_id) : null,
        authorName: a.member_id ? memberNameById.get(String(a.member_id)) || 'Player' : 'Player',
        answerText: String(a.answer_text || ''),
        createdAt: String(a.created_at || ''),
      }));
    }

    const mappedCircle = mapCircleRow(circleRow, activeMembers.length);
    const spinnerResolution = resolveCurrentSpinner(
      activeMembers,
      currentRound,
      mappedCircle.selectedMemberId
    );

    const hist = historyRes.data;
    return {
      circle: mappedCircle,
      members: activeMembers,
      pendingMembers: me?.role === 'host' ? pendingMembers : [],
      currentRound,
      currentChallenge,
      currentSpinnerMemberId: spinnerResolution.spinner?.id ?? null,
      answers,
      events: (eventsRes.data || []).map((ev) => ({
        id: String(ev.id),
        eventKind: String(ev.event_kind),
        actorName: String(ev.actor_name || 'Whisper'),
        summary: String(ev.summary || ''),
        createdAt: String(ev.created_at || ''),
      })),
      chatMessages: (chatRes.data || [])
        .slice()
        .reverse()
        .map((row): CircleChatMessage => {
          const payload = (row.payload && typeof row.payload === 'object'
            ? (row.payload as Record<string, unknown>)
            : {}) as Record<string, unknown>;
          return {
            id: String(row.id),
            memberId: typeof payload.memberId === 'string' ? payload.memberId : null,
            authorName: String(row.actor_name || 'Player'),
            avatarEmoji: typeof payload.avatarEmoji === 'string' ? payload.avatarEmoji : '💬',
            text: String(row.summary || ''),
            createdAt: String(row.created_at || ''),
            reactions: normalizeChatReactions(payload.reactions),
          };
        }),
      reactions: (reactionsRes.data || []).map((rx) => ({
        id: String(rx.id),
        roundId: rx.round_id ? String(rx.round_id) : null,
        memberId: rx.member_id ? String(rx.member_id) : null,
        emoji: String(rx.emoji),
        createdAt: String(rx.created_at || ''),
      })),
      summary: hist
        ? {
            roundsPlayed: Number(hist.rounds_played || 0),
            totalPlayers: Number(hist.total_players || 0),
            challengesCompleted: Number(hist.challenges_completed || 0),
            skipsUsed: Number(hist.skips_used || 0),
            eventsTriggered: Number(hist.events_triggered || 0),
          }
        : null,
      me,
    };
  }

  async function logEvent(circleId: string, eventKind: string, actorName: string, summary: string, payload: Record<string, unknown> = {}) {
    if (!supabaseAdmin) return;
    await supabaseAdmin.from('circle_events').insert({
      circle_id: circleId,
      event_kind: eventKind,
      actor_name: actorName.slice(0, 40),
      summary: summary.slice(0, 240),
      payload,
    });
  }

  /**
   * Unblocks the game cleanly if the departing/removed player owned an unfinished round
   * or was queued as the next spinner.
   */
  async function handleMemberDeparture(circleId: string, departingMemberId: string, departingName: string): Promise<void> {
    if (!supabaseAdmin) return;
    const [{ data: remainingRows }, { data: latestRound }] = await Promise.all([
      supabaseAdmin
        .from('circle_members')
        .select('*')
        .eq('circle_id', circleId)
        .eq('status', 'active')
        .order('seat_index', { ascending: true }),
      supabaseAdmin
        .from('circle_rounds')
        .select('*')
        .eq('circle_id', circleId)
        .order('round_number', { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

    const remainingMembers = (remainingRows || []).map((r) => mapMemberRow(r as Record<string, unknown>));
    const nextSpinner = getNextSpinnerAfterDeparture(remainingMembers, departingMemberId);

    if (
      latestRound &&
      latestRound.selected_member_id === departingMemberId &&
      ['spinning', 'awaiting_choice', 'active_challenge'].includes(String(latestRound.status))
    ) {
      await supabaseAdmin
        .from('circle_rounds')
        .update({ status: 'skipped', completed_at: new Date().toISOString() })
        .eq('id', latestRound.id)
        .in('status', ['spinning', 'awaiting_choice', 'active_challenge']);
      await supabaseAdmin
        .from('circles')
        .update({
          active_event: null,
          selected_member_id: nextSpinner ? nextSpinner.id : null,
        })
        .eq('id', circleId);
      if (nextSpinner) {
        await logEvent(
          circleId,
          'turn_skipped',
          departingName,
          `${departingName} left mid-round — ${nextSpinner.displayName} spins next!`
        );
      }
      return;
    }

    if (latestRound && latestRound.selected_member_id === departingMemberId && nextSpinner) {
      await supabaseAdmin
        .from('circles')
        .update({ selected_member_id: nextSpinner.id })
        .eq('id', circleId);
      await logEvent(
        circleId,
        'turn_passed',
        departingName,
        `${nextSpinner.displayName} takes the next spin.`
      );
    }
  }

  async function logAiUsage(feature: 'circle_challenge' | 'circle_event' | 'reply_suggestion', circleId: string | null, source: 'ai' | 'fallback' | 'blocked', latencyMs: number) {
    if (!supabaseAdmin) return;
    try {
      await supabaseAdmin.from('ai_usage_logs').insert({
        feature,
        circle_id: circleId,
        model: 'gemini-helium',
        source,
        latency_ms: Math.max(0, Math.round(latencyMs)),
      });
    } catch {
      // Non-blocking stats log
    }
  }

  async function getFallbackPool(): Promise<StructuredChallengeCandidate[]> {
    if (!supabaseAdmin) return BUILTIN_FALLBACK_CHALLENGES;
    try {
      const { data } = await supabaseAdmin
        .from('ai_fallback_challenges')
        .select('challenge_type, category, intensity, title, challenge_text, estimated_duration, target_type, requires_answer')
        .eq('is_active', true)
        .limit(60);
      if (data && data.length > 0) {
        return data.map((r) => ({
          type: String(r.challenge_type) as CircleChallengeType,
          category: String(r.category),
          intensity: String(r.intensity) as CircleIntensity,
          title: String(r.title),
          challenge: String(r.challenge_text),
          estimated_duration: String(r.estimated_duration || '30 sec'),
          target_type: String(r.target_type || 'single') as 'single' | 'pair' | 'everyone',
          requires_answer: Boolean(r.requires_answer),
        }));
      }
    } catch {
      // Fallback to built-in pool
    }
    return BUILTIN_FALLBACK_CHALLENGES;
  }

  // ---------------------------------------------------------------------------
  // AI Inbox Reply Suggestions (available even before Circles migration!)
  // ---------------------------------------------------------------------------
  app.post('/api/ai/reply-suggestions', async (req: Request, res: Response) => {
    const caller = await verifyAuthenticatedCaller(req);
    if (!caller.ok) {
      res.status(caller.status).json({ error: caller.error });
      return;
    }
    const rate = await enforceRateLimit(hashBucket('ai-reply', caller.userId), 15, 60);
    if (!rate.ok) {
      sendRateLimitResponse(res, rate);
      return;
    }
    const body = req.body as Record<string, unknown> | undefined;
    const content = cleanText(body?.messageContent, 500);
    if (!content) {
      res.status(400).json({ error: 'Message content is required.' });
      return;
    }
    const result = await generateReplySuggestions(content);
    void logAiUsage('reply_suggestion', null, result.source, result.latencyMs);
    res.json({ suggestions: result.suggestions, source: result.source });
  });

  // ---------------------------------------------------------------------------
  // List Public & My Circles
  // ---------------------------------------------------------------------------
  app.get('/api/circles', async (req: Request, res: Response) => {
    if (!supabaseAdmin) {
      sendMigrationRequired(res);
      return;
    }
    const authUser = await resolveOptionalUser(req);

    const { data: publicRows, error: pubErr } = await supabaseAdmin
      .from('circles')
      .select('*')
      .eq('is_public', true)
      .in('status', ['lobby', 'playing', 'paused'])
      .order('updated_at', { ascending: false })
      .limit(24);

    if (pubErr) {
      if (isMissingTableError(pubErr)) {
        sendMigrationRequired(res);
        return;
      }
      res.status(500).json({ error: 'Could not load Circles right now.' });
      return;
    }

    let myCircles: CircleRoom[] = [];
    if (authUser.userId) {
      const { data: memberRows } = await supabaseAdmin
        .from('circle_members')
        .select('circle_id')
        .eq('user_id', authUser.userId)
        .in('status', ['active', 'pending', 'left'])
        .order('joined_at', { ascending: false })
        .limit(20);
      const circleIds = Array.from(new Set((memberRows || []).map((m) => String(m.circle_id))));
      if (circleIds.length > 0) {
        const { data: ownRows } = await supabaseAdmin
          .from('circles')
          .select('*')
          .in('id', circleIds)
          .order('updated_at', { ascending: false });
        myCircles = (ownRows || []).map((r) => mapCircleRow(r as Record<string, unknown>));
      }
    }

    const publicIds = (publicRows || []).map((r) => String(r.id));
    const countMap = new Map<string, number>();
    if (publicIds.length > 0) {
      const { data: counts } = await supabaseAdmin
        .from('circle_members')
        .select('circle_id')
        .in('circle_id', publicIds)
        .eq('status', 'active');
      for (const row of counts || []) {
        const cid = String(row.circle_id);
        countMap.set(cid, (countMap.get(cid) || 0) + 1);
      }
    }

    res.json({
      publicCircles: (publicRows || []).map((r) =>
        mapCircleRow(r as Record<string, unknown>, countMap.get(String(r.id)) || 0)
      ),
      myCircles,
    });
  });

  // ---------------------------------------------------------------------------
  // Create a Circle (Authenticated Host)
  // ---------------------------------------------------------------------------
  app.post('/api/circles', async (req: Request, res: Response) => {
    const auth = await verifyAuthenticatedCaller(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }
    if (!supabaseAdmin) {
      sendMigrationRequired(res);
      return;
    }
    const rate = await enforceRateLimit(hashBucket('circle-create', auth.userId), 10, 300);
    if (!rate.ok) {
      sendRateLimitResponse(res, rate);
      return;
    }

    const { data: hostProfile } = await supabaseAdmin
      .from('profiles')
      .select('username, display_name, avatar_url')
      .eq('id', auth.userId)
      .maybeSingle();

    const hostDisplayName = String(hostProfile?.display_name || hostProfile?.username || 'Host').slice(0, 32);
    const body = req.body as Record<string, unknown> | undefined;
    const providedName = cleanText(body?.name, 60);
    const name = providedName.length >= 2 ? providedName : buildDefaultRoomName(hostDisplayName);
    const cap = validateCircleCapacity(Number(body?.minPlayers ?? 2), Number(body?.maxPlayers ?? 8));
    if (!cap.ok) {
      res.status(400).json({ error: cap.error });
      return;
    }

    const description = cleanText(body?.description, 220);
    const theme: CircleTheme = VALID_THEMES.has(body?.theme as CircleTheme) ? (body?.theme as CircleTheme) : 'electric';
    const avatarEmoji = cleanText(body?.avatarEmoji, 12) || '🔥';
    const isPublic = Boolean(body?.isPublic);
    const rawPassword = cleanText(body?.password, 64);
    const hasPassword = rawPassword.length > 0;
    const passwordHash = hasPassword ? hashPassword(rawPassword) : null;
    const intensity: CircleIntensity = VALID_INTENSITIES.has(body?.intensity as CircleIntensity)
      ? (body?.intensity as CircleIntensity)
      : 'spicy';
    const gameMode: CircleGameMode = VALID_MODES.has(body?.gameMode as CircleGameMode)
      ? (body?.gameMode as CircleGameMode)
      : 'truth_or_dare';
    const maxRounds = Math.min(50, Math.max(1, Math.floor(Number(body?.maxRounds ?? 10))));
    const turnDurationSec = Math.min(300, Math.max(15, Math.floor(Number(body?.turnDurationSec ?? 60))));

    const roomCode = generateRoomCode();
    const inviteToken = crypto.randomBytes(12).toString('base64url');
    const insertPayload: Record<string, unknown> = {
      room_code: roomCode,
      name,
      description,
      theme,
      avatar_emoji: avatarEmoji,
      host_id: auth.userId,
      is_public: isPublic,
      has_password: hasPassword,
      password_hash: passwordHash,
      min_players: cap.minPlayers,
      max_players: cap.maxPlayers,
      allow_late_join: body?.allowLateJoin !== false,
      allow_spectators: Boolean(body?.allowSpectators),
      require_approval: Boolean(body?.requireApproval),
      max_rounds: maxRounds,
      turn_duration_sec: turnDurationSec,
      intensity,
      game_mode: gameMode,
      ai_enabled: body?.aiEnabled !== false,
      status: 'lobby',
      invite_token: inviteToken,
    };
    let { data: created, error: createErr } = await supabaseAdmin
      .from('circles')
      .insert(insertPayload)
      .select('*')
      .single();

    // Backward compatibility if migration 0010 (invite_token column) has not been applied yet
    if (createErr && /invite_token/i.test(String(createErr.message || ''))) {
      delete insertPayload.invite_token;
      const retry = await supabaseAdmin.from('circles').insert(insertPayload).select('*').single();
      created = retry.data;
      createErr = retry.error;
    }

    if (createErr || !created) {
      if (isMissingTableError(createErr)) {
        sendMigrationRequired(res);
        return;
      }
      res.status(500).json({ error: 'Could not create Circle. Please try again.' });
      return;
    }

    const { data: memberRow, error: memberErr } = await supabaseAdmin
      .from('circle_members')
      .insert({
        circle_id: created.id,
        user_id: auth.userId,
        is_guest: false,
        display_name: hostDisplayName,
        avatar_emoji: avatarEmoji,
        avatar_url: String(hostProfile?.avatar_url || ''),
        role: 'host',
        status: 'active',
        seat_index: 0,
      })
      .select('*')
      .single();

    if (memberErr || !memberRow) {
      res.status(500).json({ error: 'Circle created, but could not add host seat.' });
      return;
    }

    await supabaseAdmin
      .from('circles')
      .update({ host_member_id: memberRow.id })
      .eq('id', created.id);
    created.host_member_id = memberRow.id;

    await logEvent(String(created.id), 'circle_created', hostDisplayName, `${hostDisplayName} opened the Circle.`);
    const snapshot = await loadSnapshot(created as Record<string, unknown>, mapMemberRow(memberRow));
    res.status(201).json(snapshot);
  });

  // ---------------------------------------------------------------------------
  // Search Registered Users by Username (safe public fields only — NO emails!)
  // ---------------------------------------------------------------------------
  app.get('/api/users/search', async (req: Request, res: Response) => {
    const auth = await verifyAuthenticatedCaller(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }
    if (!supabaseAdmin) {
      res.status(503).json({ error: 'Player search is not ready yet.' });
      return;
    }
    const rate = await enforceRateLimit(hashBucket('user-search', auth.userId), 30, 60);
    if (!rate.ok) {
      sendRateLimitResponse(res, rate);
      return;
    }
    const raw = typeof req.query.q === 'string' ? req.query.q : '';
    const cleaned = raw.trim().toLowerCase().replace(/^@+/, '').replace(/[^a-z0-9_]/g, '');
    if (cleaned.length < 2) {
      res.json({ users: [] });
      return;
    }

    const { data, error } = await supabaseAdmin
      .from('public_profiles')
      .select('owner_id, username, display_name, avatar_url, is_suspended')
      .ilike('username', `${cleaned}%`)
      .eq('is_suspended', false)
      .limit(15);

    if (error) {
      res.status(500).json({ error: 'Could not search players right now.' });
      return;
    }

    const users = (data || [])
      .filter((row) => String(row.owner_id) !== auth.userId)
      .slice(0, 12)
      .map((row) => ({
        username: String(row.username || ''),
        displayName: String(row.display_name || row.username || 'Player'),
        avatarUrl: String(row.avatar_url || ''),
      }));

    res.json({ users });
  });

  // ---------------------------------------------------------------------------
  // List Caller's Pending Truth or Dare Invitations (must be before /:code!)
  // ---------------------------------------------------------------------------
  app.get('/api/circles/invites/mine', async (req: Request, res: Response) => {
    const auth = await verifyAuthenticatedCaller(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }
    if (!supabaseAdmin) {
      res.json({ invites: [] });
      return;
    }

    const { data: rows, error } = await supabaseAdmin
      .from('circle_invitations')
      .select('id, circle_id, inviter_id, status, created_at, expires_at')
      .eq('invitee_id', auth.userId)
      .eq('status', 'pending')
      .order('created_at', { ascending: false })
      .limit(20);

    if (error) {
      if (isMissingTableError(error)) {
        res.json({ invites: [] });
        return;
      }
      res.status(500).json({ error: 'Could not load invitations right now.' });
      return;
    }

    const nowMs = Date.now();
    const activeRows = (rows || []).filter((r) => {
      if (!r.expires_at) return true;
      const exp = Date.parse(String(r.expires_at));
      return Number.isNaN(exp) || exp > nowMs;
    });
    if (activeRows.length === 0) {
      res.json({ invites: [] });
      return;
    }

    const circleIds = Array.from(new Set(activeRows.map((r) => String(r.circle_id))));
    const inviterIds = Array.from(
      new Set(activeRows.map((r) => (r.inviter_id ? String(r.inviter_id) : '')).filter(Boolean))
    );

    const [circlesRes, countsRes, invitersRes] = await Promise.all([
      supabaseAdmin
        .from('circles')
        .select('id, room_code, name, avatar_emoji, status, max_players, invite_token')
        .in('id', circleIds),
      supabaseAdmin
        .from('circle_members')
        .select('circle_id')
        .in('circle_id', circleIds)
        .eq('status', 'active'),
      inviterIds.length > 0
        ? supabaseAdmin
            .from('public_profiles')
            .select('owner_id, username, display_name')
            .in('owner_id', inviterIds)
        : Promise.resolve({ data: [] as Array<Record<string, unknown>> }),
    ]);

    const circleMap = new Map<string, Record<string, unknown>>();
    for (const c of circlesRes.data || []) circleMap.set(String(c.id), c as Record<string, unknown>);
    const countMap = new Map<string, number>();
    for (const m of countsRes.data || []) {
      const cid = String(m.circle_id);
      countMap.set(cid, (countMap.get(cid) || 0) + 1);
    }
    const inviterMap = new Map<string, Record<string, unknown>>();
    for (const p of invitersRes.data || []) {
      inviterMap.set(String(p.owner_id), p as Record<string, unknown>);
    }

    const invites: CircleInviteItem[] = [];
    for (const row of activeRows) {
      const circle = circleMap.get(String(row.circle_id));
      if (!circle || circle.status === 'ended') continue;
      const inviter = row.inviter_id ? inviterMap.get(String(row.inviter_id)) : null;
      invites.push({
        id: String(row.id),
        circleId: String(row.circle_id),
        roomCode: String(circle.room_code),
        roomName: String(circle.name || 'Truth or Dare Room'),
        roomEmoji: String(circle.avatar_emoji || '🔥'),
        roomStatus: (circle.status || 'lobby') as CircleInviteItem['roomStatus'],
        activeCount: countMap.get(String(row.circle_id)) || 0,
        maxPlayers: Number(circle.max_players || 8),
        inviteToken: circle.invite_token ? String(circle.invite_token) : null,
        inviterName: String(inviter?.display_name || inviter?.username || 'A friend'),
        inviterUsername: String(inviter?.username || ''),
        createdAt: String(row.created_at || ''),
        expiresAt: row.expires_at ? String(row.expires_at) : null,
      });
    }

    res.json({ invites });
  });

  // ---------------------------------------------------------------------------
  // Accept or Decline a Pending Circle Invitation
  // ---------------------------------------------------------------------------
  app.post('/api/circles/invites/:inviteId/respond', async (req: Request, res: Response) => {
    const auth = await verifyAuthenticatedCaller(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }
    if (!supabaseAdmin) {
      res.status(503).json({ error: 'Invitations are not ready yet.' });
      return;
    }
    const inviteId = cleanText(req.params.inviteId, 64);
    if (!UUID_RE.test(inviteId)) {
      res.status(400).json({ error: 'Invalid invitation.' });
      return;
    }
    const body = req.body as Record<string, unknown> | undefined;
    const action = body?.action === 'accept' ? 'accept' : body?.action === 'decline' ? 'decline' : null;
    if (!action) {
      res.status(400).json({ error: 'Choose accept or decline.' });
      return;
    }

    const { data: inviteRow } = await supabaseAdmin
      .from('circle_invitations')
      .select('id, circle_id, inviter_id, invitee_id, status, expires_at')
      .eq('id', inviteId)
      .maybeSingle();

    if (!inviteRow || String(inviteRow.invitee_id || '') !== auth.userId) {
      res.status(404).json({ error: 'Invitation not found.' });
      return;
    }
    if (inviteRow.status !== 'pending') {
      res.status(409).json({ error: `This invitation was already ${String(inviteRow.status)}.` });
      return;
    }
    if (inviteRow.expires_at && Date.parse(String(inviteRow.expires_at)) < Date.now()) {
      await supabaseAdmin.from('circle_invitations').update({ status: 'declined' }).eq('id', inviteId);
      res.status(410).json({ error: 'This invitation has expired.' });
      return;
    }

    if (action === 'decline') {
      await supabaseAdmin.from('circle_invitations').update({ status: 'declined' }).eq('id', inviteId);
      res.json({ ok: true, status: 'declined' });
      return;
    }

    const { data: circleRow } = await supabaseAdmin
      .from('circles')
      .select('id, room_code, status, invite_token')
      .eq('id', inviteRow.circle_id)
      .maybeSingle();
    if (!circleRow || circleRow.status === 'ended') {
      await supabaseAdmin.from('circle_invitations').update({ status: 'declined' }).eq('id', inviteId);
      res.status(409).json({ error: 'This room has already ended.' });
      return;
    }

    await supabaseAdmin.from('circle_invitations').update({ status: 'accepted' }).eq('id', inviteId);
    const inviterId = inviteRow.inviter_id ? String(inviteRow.inviter_id) : '';
    const roomCode = String(circleRow.room_code);
    if (inviterId && inviterId !== auth.userId) {
      void dispatchServerPush(inviterId, 'circle_invite_accepted', roomCode).catch(() => {});
    }
    res.json({
      ok: true,
      status: 'accepted',
      roomCode,
      inviteToken: circleRow.invite_token ? String(circleRow.invite_token) : null,
    });
  });

  // ---------------------------------------------------------------------------
  // Invite Player by Username (Host or Active Seated Player)
  // ---------------------------------------------------------------------------
  app.post('/api/circles/:code/invite', async (req: Request, res: Response) => {
    const auth = await verifyAuthenticatedCaller(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }
    if (!supabaseAdmin) {
      sendMigrationRequired(res);
      return;
    }
    const rate = await enforceRateLimit(hashBucket('circle-invite', auth.userId), 20, 60);
    if (!rate.ok) {
      sendRateLimitResponse(res, rate);
      return;
    }

    const code = normalizeRoomCode(String(req.params.code || ''));
    const { data: circleRow } = await supabaseAdmin
      .from('circles')
      .select('*')
      .eq('room_code', code)
      .maybeSingle();
    if (!circleRow) {
      res.status(404).json({ error: 'Room not found.' });
      return;
    }
    if (circleRow.status === 'ended') {
      res.status(409).json({ error: 'This room has already ended.' });
      return;
    }

    const { member } = await resolveCallerMember(req, String(circleRow.id));
    if (!member || member.role === 'spectator' || member.status !== 'active') {
      res.status(403).json({ error: 'Only players inside this room can send invites.' });
      return;
    }

    const body = req.body as Record<string, unknown> | undefined;
    const username = cleanText(body?.username, 24).toLowerCase().replace(/^@+/, '');
    if (!/^[a-z0-9_]{3,24}$/.test(username)) {
      res.status(400).json({ error: 'Enter a valid username to invite.' });
      return;
    }

    const { data: targetProfile } = await supabaseAdmin
      .from('public_profiles')
      .select('owner_id, username, display_name, is_suspended')
      .eq('username', username)
      .maybeSingle();
    if (!targetProfile || targetProfile.is_suspended) {
      res.status(404).json({ error: `We couldn't find @${username} on Whisper.` });
      return;
    }
    const targetUserId = String(targetProfile.owner_id);
    if (targetUserId === auth.userId) {
      res.status(400).json({ error: 'You are already in this room.' });
      return;
    }

    const { data: alreadyMember } = await supabaseAdmin
      .from('circle_members')
      .select('id, status')
      .eq('circle_id', circleRow.id)
      .eq('user_id', targetUserId)
      .in('status', ['active', 'pending'])
      .maybeSingle();
    if (alreadyMember) {
      res.status(409).json({ error: `@${username} is already in this room.` });
      return;
    }

    const { data: activeMembers } = await supabaseAdmin
      .from('circle_members')
      .select('id')
      .eq('circle_id', circleRow.id)
      .eq('status', 'active');
    if ((activeMembers || []).length >= Number(circleRow.max_players || 8)) {
      res.status(409).json({ error: 'All seats are full right now.' });
      return;
    }

    const { data: dupInvite } = await supabaseAdmin
      .from('circle_invitations')
      .select('id, expires_at')
      .eq('circle_id', circleRow.id)
      .eq('invitee_id', targetUserId)
      .eq('status', 'pending')
      .maybeSingle();
    if (dupInvite && (!dupInvite.expires_at || Date.parse(String(dupInvite.expires_at)) > Date.now())) {
      res.status(409).json({ error: `@${username} already has a pending invite to this room.` });
      return;
    }

    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    const insertInvite: Record<string, unknown> = {
      circle_id: circleRow.id,
      inviter_id: auth.userId,
      invitee_username: username,
      invitee_id: targetUserId,
      status: 'pending',
      expires_at: expiresAt,
    };
    let { data: createdInvite, error: inviteErr } = await supabaseAdmin
      .from('circle_invitations')
      .insert(insertInvite)
      .select('id')
      .single();

    if (inviteErr && /expires_at/i.test(String(inviteErr.message || ''))) {
      delete insertInvite.expires_at;
      const retry = await supabaseAdmin
        .from('circle_invitations')
        .insert(insertInvite)
        .select('id')
        .single();
      createdInvite = retry.data;
      inviteErr = retry.error;
    }

    if (inviteErr || !createdInvite) {
      if (inviteErr?.code === '23505') {
        res.status(409).json({ error: `@${username} already has a pending invite.` });
        return;
      }
      res.status(500).json({ error: 'Could not send invitation right now.' });
      return;
    }

    const inviteUrl = buildCircleInviteUrl(
      String(circleRow.room_code),
      circleRow.invite_token ? String(circleRow.invite_token) : null,
      resolveAppBaseUrl(req)
    );
    const linkPath = circleRow.invite_token
      ? `/join/${String(circleRow.room_code)}?t=${encodeURIComponent(String(circleRow.invite_token))}`
      : `/join/${String(circleRow.room_code)}`;

    // Create in-app notification so invitee can accept or decline from Notifications too
    await supabaseAdmin
      .from('notifications')
      .insert({
        user_id: targetUserId,
        type: 'circle_invite',
        title: `${member.displayName} invited you to Truth or Dare`,
        body: `Join "${String(circleRow.name || 'Truth or Dare Room')}" before the seat fills up!`,
        link_path: linkPath,
      })
      .then(() => undefined, () => undefined);

    void dispatchServerPush(targetUserId, 'circle_invite', String(circleRow.room_code)).catch(() => {});

    // Optional invite email ONLY if user has a verified email & game_invites enabled
    void (async () => {
      try {
        const [{ data: statusRows }, { data: prefs }] = await Promise.all([
          supabaseAdmin.rpc('get_user_email_status', { p_user_id: targetUserId }),
          supabaseAdmin
            .from('email_preferences')
            .select('game_invites, unsubscribe_token')
            .eq('user_id', targetUserId)
            .maybeSingle(),
        ]);
        const st = Array.isArray(statusRows) ? statusRows[0] || null : null;
        if (st?.email && st.email_verified_at && (!prefs || prefs.game_invites !== false)) {
          const unsubUrl = prefs?.unsubscribe_token
            ? `${resolveAppBaseUrl(req)}/unsubscribe?token=${encodeURIComponent(String(prefs.unsubscribe_token))}`
            : undefined;
          await sendCircleInviteEmail({
            to: String(st.email),
            inviteeName: String(targetProfile.display_name || username),
            inviterName: member.displayName,
            roomName: String(circleRow.name || 'Truth or Dare'),
            joinUrl: inviteUrl,
            unsubscribeUrl: unsubUrl,
          });
        }
      } catch {
        // Non-blocking
      }
    })();

    res.status(201).json({
      ok: true,
      inviteId: String(createdInvite.id),
      username,
    });
  });

  // ---------------------------------------------------------------------------
  // Get Circle Snapshot by Room Code
  // ---------------------------------------------------------------------------
  app.get('/api/circles/:code', async (req: Request, res: Response) => {
    if (!supabaseAdmin) {
      sendMigrationRequired(res);
      return;
    }
    const code = normalizeRoomCode(String(req.params.code || ''));
    if (code.length < 4) {
      res.status(400).json({ error: 'Invalid room code.' });
      return;
    }
    const { data: circleRow, error } = await supabaseAdmin
      .from('circles')
      .select('*')
      .eq('room_code', code)
      .maybeSingle();

    if (error) {
      if (isMissingTableError(error)) {
        sendMigrationRequired(res);
        return;
      }
      res.status(500).json({ error: 'Could not load Circle.' });
      return;
    }
    if (!circleRow) {
      res.status(404).json({ error: 'Circle not found. Check your room code.' });
      return;
    }

    const { member } = await resolveCallerMember(req, String(circleRow.id));
    const providedToken = typeof req.query.t === 'string' ? req.query.t.trim() : '';
    if (
      !member &&
      providedToken &&
      circleRow.invite_token &&
      providedToken !== String(circleRow.invite_token)
    ) {
      res.status(403).json({ error: 'This invite link is invalid or has expired.' });
      return;
    }
    if (member) {
      void supabaseAdmin
        .from('circle_members')
        .update({ last_seen_at: new Date().toISOString() })
        .eq('id', member.id);
    }

    // Return lightweight preview for non-members (never leak private events/answers or invite token!)
    if (!member && !circleRow.is_public) {
      const preview = mapCircleRow(circleRow as Record<string, unknown>);
      preview.inviteToken = null;
      res.json({
        circle: preview,
        members: [],
        pendingMembers: [],
        currentRound: null,
        currentChallenge: null,
        answers: [],
        events: [],
        reactions: [],
        summary: null,
        me: null,
      } satisfies CircleSnapshot);
      return;
    }

    const snapshot = await loadSnapshot(circleRow as Record<string, unknown>, member);
    if (!member) {
      snapshot.circle.inviteToken = null;
    }
    res.json(snapshot);
  });

  // ---------------------------------------------------------------------------
  // Join Circle (Registered user or guest with nickname + avatar)
  // ---------------------------------------------------------------------------
  app.post('/api/circles/:code/join', async (req: Request, res: Response) => {
    if (!supabaseAdmin) {
      sendMigrationRequired(res);
      return;
    }
    const ip = getClientIp(req);
    const rate = await enforceRateLimit(hashBucket('circle-join', ip), 20, 60);
    if (!rate.ok) {
      sendRateLimitResponse(res, rate);
      return;
    }
    const code = normalizeRoomCode(String(req.params.code || ''));
    const { data: circleRow, error } = await supabaseAdmin
      .from('circles')
      .select('*')
      .eq('room_code', code)
      .maybeSingle();

    if (error) {
      if (isMissingTableError(error)) {
        sendMigrationRequired(res);
        return;
      }
      res.status(500).json({ error: 'Could not join Circle.' });
      return;
    }
    if (!circleRow) {
      res.status(404).json({ error: 'Circle not found.' });
      return;
    }
    if (circleRow.status === 'ended') {
      res.status(409).json({ error: 'This Circle has already ended.' });
      return;
    }

    const body = req.body as Record<string, unknown> | undefined;
    const providedToken = typeof body?.inviteToken === 'string' ? body.inviteToken.trim() : '';
    const { member: existingMember } = await resolveCallerMember(req, String(circleRow.id));
    if (existingMember) {
      const snapshot = await loadSnapshot(circleRow as Record<string, unknown>, existingMember);
      res.json(snapshot);
      return;
    }

    if (
      providedToken &&
      circleRow.invite_token &&
      providedToken !== String(circleRow.invite_token)
    ) {
      res.status(403).json({ error: 'This invite link is invalid or has expired.' });
      return;
    }

    if (circleRow.has_password) {
      const password = cleanText(body?.password, 64);
      if (!verifyPassword(password, circleRow.password_hash ? String(circleRow.password_hash) : null)) {
        res.status(403).json({ error: 'Incorrect Circle password.' });
        return;
      }
    }

    const { data: activeMembers } = await supabaseAdmin
      .from('circle_members')
      .select('id, seat_index, role')
      .eq('circle_id', circleRow.id)
      .eq('status', 'active');

    const activeCount = (activeMembers || []).length;
    const wantsSpectator = Boolean(body?.asSpectator) && Boolean(circleRow.allow_spectators);
    if (!wantsSpectator && activeCount >= Number(circleRow.max_players || 8)) {
      res.status(409).json({ error: 'This room is full right now. Ask the host to add more seats.' });
      return;
    }
    if (circleRow.status === 'playing' && !circleRow.allow_late_join && !wantsSpectator) {
      res.status(409).json({ error: 'This Circle is already playing and late joins are paused.' });
      return;
    }

    const authUser = await resolveOptionalUser(req);
    const maxSeat = (activeMembers || []).reduce((m, r) => Math.max(m, Number(r.seat_index || 0)), -1);
    const initialStatus = circleRow.require_approval && !wantsSpectator ? 'pending' : 'active';

    let displayName = '';
    let avatarUrl = '';
    let guestToken: string | undefined;
    let guestTokenHash: string | null = null;
    const avatarEmoji = cleanText(body?.avatarEmoji, 12) || '😎';

    if (authUser.userId) {
      displayName = String(authUser.displayName || authUser.username || 'Player').slice(0, 32);
      avatarUrl = authUser.avatarUrl || '';
    } else {
      const nickname = cleanText(body?.nickname, 32);
      if (nickname.length < 2) {
        res.status(400).json({ error: 'Enter a nickname (at least 2 characters) to join as a guest.' });
        return;
      }
      displayName = nickname;
      guestToken = crypto.randomBytes(24).toString('hex');
      guestTokenHash = hashGuestToken(guestToken);
    }

    const { data: inserted, error: insertErr } = await supabaseAdmin
      .from('circle_members')
      .insert({
        circle_id: circleRow.id,
        user_id: authUser.userId,
        is_guest: !authUser.userId,
        guest_token_hash: guestTokenHash,
        display_name: displayName,
        avatar_emoji: avatarEmoji,
        avatar_url: avatarUrl,
        role: wantsSpectator ? 'spectator' : 'player',
        status: initialStatus,
        seat_index: maxSeat + 1,
      })
      .select('*')
      .single();

    if (insertErr || !inserted) {
      res.status(500).json({ error: 'Could not join Circle right now.' });
      return;
    }

    await logEvent(
      String(circleRow.id),
      initialStatus === 'pending' ? 'join_requested' : 'member_joined',
      displayName,
      initialStatus === 'pending' ? `${displayName} asked to join.` : `${displayName} joined the Circle.`
    );

    const snapshot = await loadSnapshot(circleRow as Record<string, unknown>, mapMemberRow(inserted));
    if (guestToken) snapshot.guestToken = guestToken;
    res.status(201).json(snapshot);
  });

  // ---------------------------------------------------------------------------
  // Leave Circle (with automatic safe host transfer)
  // ---------------------------------------------------------------------------
  app.post('/api/circles/:code/leave', async (req: Request, res: Response) => {
    if (!supabaseAdmin) {
      sendMigrationRequired(res);
      return;
    }
    const code = normalizeRoomCode(String(req.params.code || ''));
    const { data: circleRow } = await supabaseAdmin.from('circles').select('*').eq('room_code', code).maybeSingle();
    if (!circleRow) {
      res.status(404).json({ error: 'Circle not found.' });
      return;
    }
    const { member } = await resolveCallerMember(req, String(circleRow.id));
    if (!member) {
      res.json({ ok: true });
      return;
    }

    await supabaseAdmin.from('circle_members').update({ status: 'left' }).eq('id', member.id);
    await logEvent(String(circleRow.id), 'member_left', member.displayName, `${member.displayName} stepped out.`);

    if (member.role === 'host') {
      const { data: remaining } = await supabaseAdmin
        .from('circle_members')
        .select('*')
        .eq('circle_id', circleRow.id)
        .eq('status', 'active');
      const nextHost = pickNextHostCandidate(
        (remaining || []).map((r) => mapMemberRow(r as Record<string, unknown>)),
        member.id
      );
      if (nextHost) {
        await supabaseAdmin.from('circle_members').update({ role: 'host' }).eq('id', nextHost.id);
        await supabaseAdmin
          .from('circles')
          .update({ host_member_id: nextHost.id, host_id: nextHost.userId })
          .eq('id', circleRow.id);
        await logEvent(String(circleRow.id), 'host_transferred', nextHost.displayName, `${nextHost.displayName} is now the host.`);
      } else {
        await supabaseAdmin
          .from('circles')
          .update({ status: 'ended', ended_at: new Date().toISOString() })
          .eq('id', circleRow.id);
      }
    }

    await handleMemberDeparture(String(circleRow.id), member.id, member.displayName);

    res.json({ ok: true });
  });

  // ---------------------------------------------------------------------------
  // Host Controls: start, pause, resume, end, save, capacity, approve, remove, transfer
  // ---------------------------------------------------------------------------
  app.post('/api/circles/:code/host-action', async (req: Request, res: Response) => {
    if (!supabaseAdmin) {
      sendMigrationRequired(res);
      return;
    }
    const code = normalizeRoomCode(String(req.params.code || ''));
    const { data: circleRow } = await supabaseAdmin.from('circles').select('*').eq('room_code', code).maybeSingle();
    if (!circleRow) {
      res.status(404).json({ error: 'Circle not found.' });
      return;
    }
    const { member } = await resolveCallerMember(req, String(circleRow.id));
    if (!member || member.role !== 'host') {
      res.status(403).json({ error: 'Only the Circle host can do that.' });
      return;
    }

    const body = req.body as Record<string, unknown> | undefined;
    const action = cleanText(body?.action, 40);

    if (action === 'start') {
      const { data: activePlayers } = await supabaseAdmin
        .from('circle_members')
        .select('*')
        .eq('circle_id', circleRow.id)
        .eq('status', 'active')
        .in('role', ['host', 'player'])
        .order('seat_index', { ascending: true });
      const seatedPlayers = getActiveSeatedPlayers(
        (activePlayers || []).map((r) => mapMemberRow(r as Record<string, unknown>))
      );
      const required = getRequiredPlayersForMode(String(circleRow.game_mode || 'truth_or_dare'), Number(circleRow.min_players || 2));
      if (seatedPlayers.length < required) {
        res.status(400).json({
          error:
            String(circleRow.game_mode || 'truth_or_dare') === 'truth_or_dare'
              ? `Invite at least ${required} players for traditional bottle-spin Truth or Dare.`
              : `Invite at least ${required} players before starting the Circle.`,
        });
        return;
      }
      const firstSpinner = seatedPlayers.find((p) => p.role === 'host') || seatedPlayers[0] || member;
      const startPatch: Record<string, unknown> = { status: 'playing' };
      if (!circleRow.current_round || Number(circleRow.current_round) === 0) {
        startPatch.selected_member_id = firstSpinner.id;
      }
      await supabaseAdmin.from('circles').update(startPatch).eq('id', circleRow.id);
      await logEvent(
        String(circleRow.id),
        'game_started',
        member.displayName,
        `${member.displayName} started the game — ${firstSpinner.displayName} spins first!`
      );
      const roomCode = String(circleRow.room_code);
      for (const p of seatedPlayers) {
        if (p.userId && p.id !== member.id && p.userId !== member.userId) {
          void dispatchServerPush(p.userId, 'circle_update', roomCode).catch(() => {});
        }
      }
    } else if (action === 'pause') {
      await supabaseAdmin.from('circles').update({ status: 'paused' }).eq('id', circleRow.id);
      await logEvent(String(circleRow.id), 'game_paused', member.displayName, `${member.displayName} paused the game.`);
    } else if (action === 'resume') {
      await supabaseAdmin.from('circles').update({ status: 'playing' }).eq('id', circleRow.id);
      await logEvent(String(circleRow.id), 'game_resumed', member.displayName, `${member.displayName} resumed the game.`);
    } else if (action === 'end') {
      const [roundsRes, membersRes, eventsRes] = await Promise.all([
        supabaseAdmin.from('circle_rounds').select('status, event_type').eq('circle_id', circleRow.id),
        supabaseAdmin.from('circle_members').select('id').eq('circle_id', circleRow.id),
        supabaseAdmin.from('circle_events').select('id').eq('circle_id', circleRow.id).eq('event_kind', 'special_event'),
      ]);
      const rounds = roundsRes.data || [];
      await supabaseAdmin.from('circle_history').insert({
        circle_id: circleRow.id,
        circle_name: circleRow.name,
        rounds_played: rounds.length,
        total_players: (membersRes.data || []).length,
        challenges_completed: rounds.filter((r) => r.status === 'completed').length,
        skips_used: rounds.filter((r) => r.status === 'skipped').length,
        events_triggered: (eventsRes.data || []).length,
        summary_note: 'Thanks for playing together in Whisper Circles.',
      });
      await supabaseAdmin
        .from('circles')
        .update({ status: 'ended', ended_at: new Date().toISOString(), selected_member_id: null })
        .eq('id', circleRow.id);
      await supabaseAdmin
        .from('circle_members')
        .update({ status: 'removed' })
        .eq('circle_id', circleRow.id)
        .neq('id', member.id)
        .in('status', ['active', 'pending']);
      await logEvent(
        String(circleRow.id),
        'game_ended',
        member.displayName,
        `${member.displayName} ended the game and removed everyone from the room.`
      );
    } else if (action === 'toggle-save') {
      await supabaseAdmin.from('circles').update({ saved: !Boolean(circleRow.saved) }).eq('id', circleRow.id);
    } else if (action === 'increase-capacity') {
      const nextMax = Math.min(20, Math.max(Number(circleRow.min_players || 2), Number(body?.maxPlayers ?? Number(circleRow.max_players || 8) + 2)));
      await supabaseAdmin.from('circles').update({ max_players: nextMax }).eq('id', circleRow.id);
      await logEvent(String(circleRow.id), 'capacity_updated', member.displayName, `Room now fits up to ${nextMax} players.`);
    } else if (action === 'update-settings') {
      const patch: Record<string, unknown> = {};
      if (typeof body?.intensity === 'string' && VALID_INTENSITIES.has(body.intensity as CircleIntensity)) {
        patch.intensity = body.intensity;
      }
      if (typeof body?.maxRounds === 'number' && Number.isFinite(body.maxRounds)) {
        patch.max_rounds = Math.min(50, Math.max(1, Math.floor(body.maxRounds)));
      }
      if (Object.keys(patch).length > 0) {
        await supabaseAdmin.from('circles').update(patch).eq('id', circleRow.id);
        await logEvent(String(circleRow.id), 'settings_updated', member.displayName, `${member.displayName} updated game settings.`);
      }
    } else if (action === 'approve-member') {
      const targetId = cleanText(body?.memberId, 64);
      if (UUID_RE.test(targetId)) {
        await supabaseAdmin.from('circle_members').update({ status: 'active' }).eq('id', targetId).eq('circle_id', circleRow.id);
      }
    } else if (action === 'remove-member') {
      const targetId = cleanText(body?.memberId, 64);
      if (UUID_RE.test(targetId) && targetId !== member.id) {
        const { data: removedRow } = await supabaseAdmin
          .from('circle_members')
          .update({ status: 'removed' })
          .eq('id', targetId)
          .eq('circle_id', circleRow.id)
          .select('display_name')
          .maybeSingle();
        if (removedRow) {
          await handleMemberDeparture(
            String(circleRow.id),
            targetId,
            String(removedRow.display_name || 'Player')
          );
        }
      }
    } else if (action === 'transfer-host') {
      const targetId = cleanText(body?.memberId, 64);
      if (UUID_RE.test(targetId) && targetId !== member.id) {
        const { data: target } = await supabaseAdmin
          .from('circle_members')
          .select('*')
          .eq('id', targetId)
          .eq('circle_id', circleRow.id)
          .eq('status', 'active')
          .maybeSingle();
        if (target) {
          await supabaseAdmin.from('circle_members').update({ role: 'player' }).eq('id', member.id);
          await supabaseAdmin.from('circle_members').update({ role: 'host' }).eq('id', target.id);
          await supabaseAdmin
            .from('circles')
            .update({ host_member_id: target.id, host_id: target.user_id })
            .eq('id', circleRow.id);
          await logEvent(String(circleRow.id), 'host_transferred', member.displayName, `${String(target.display_name)} is now the host.`);
        }
      }
    } else if (action === 'trigger-event') {
      const requested = cleanText(body?.eventType, 32) as CircleSpecialEvent;
      const eventType: CircleSpecialEvent = VALID_EVENTS.has(requested)
        ? requested
        : Array.from(VALID_EVENTS)[Math.floor(Math.random() * VALID_EVENTS.size)];
      await supabaseAdmin.from('circles').update({ active_event: eventType }).eq('id', circleRow.id);
      await logEvent(
        String(circleRow.id),
        'special_event',
        'Truth or Dare',
        `${SPECIAL_EVENT_META[eventType].label}: ${SPECIAL_EVENT_META[eventType].tagline}`,
        { eventType }
      );
    } else if (action === 'invite-username') {
      const invitee = cleanText(body?.username, 24).toLowerCase().replace(/^@+/, '');
      if (invitee.length >= 3) {
        const { data: targetProfile } = await supabaseAdmin
          .from('profiles')
          .select('id, username')
          .eq('username', invitee)
          .maybeSingle();
        if (targetProfile) {
          await supabaseAdmin.from('circle_invitations').insert({
            circle_id: circleRow.id,
            inviter_id: member.userId,
            invitee_username: invitee,
            invitee_id: targetProfile.id,
          });
          void dispatchServerPush(String(targetProfile.id), 'circle_invite', String(circleRow.id)).catch(() => {});
        }
      }
    } else {
      res.status(400).json({ error: 'Unsupported host action.' });
      return;
    }

    const { data: freshCircle } = await supabaseAdmin.from('circles').select('*').eq('id', circleRow.id).single();
    const { data: freshMe } = await supabaseAdmin.from('circle_members').select('*').eq('id', member.id).maybeSingle();
    const snapshot = await loadSnapshot(
      (freshCircle || circleRow) as Record<string, unknown>,
      freshMe ? mapMemberRow(freshMe) : null
    );
    res.json(snapshot);
  });

  // ---------------------------------------------------------------------------
  // Delete Circle (host or room creator only)
  // ---------------------------------------------------------------------------
  app.delete('/api/circles/:code', async (req: Request, res: Response) => {
    if (!supabaseAdmin) {
      sendMigrationRequired(res);
      return;
    }
    const code = normalizeRoomCode(String(req.params.code || ''));
    if (code.length < 4) {
      res.status(400).json({ error: 'Invalid room code.' });
      return;
    }
    const { data: circleRow } = await supabaseAdmin
      .from('circles')
      .select('id, host_id')
      .eq('room_code', code)
      .maybeSingle();
    if (!circleRow) {
      res.status(404).json({ error: 'Room not found.' });
      return;
    }
    const { member, userId } = await resolveCallerMember(req, String(circleRow.id));
    const isHostMember = Boolean(member && member.role === 'host');
    const isOwner = Boolean(userId && circleRow.host_id && String(circleRow.host_id) === userId);
    if (!isHostMember && !isOwner) {
      res.status(403).json({ error: 'Only the host can delete this room.' });
      return;
    }

    const { error: deleteErr } = await supabaseAdmin.from('circles').delete().eq('id', circleRow.id);
    if (deleteErr) {
      res.status(500).json({ error: 'Could not delete this room right now. Please try again.' });
      return;
    }
    res.json({ ok: true });
  });

  // ---------------------------------------------------------------------------
  // Server-Authoritative Bottle Spin (atomic duplicate-spin prevention)
  // ---------------------------------------------------------------------------
  app.post('/api/circles/:code/spin', async (req: Request, res: Response) => {
    if (!supabaseAdmin) {
      sendMigrationRequired(res);
      return;
    }
    const code = normalizeRoomCode(String(req.params.code || ''));
    const { data: circleRow } = await supabaseAdmin.from('circles').select('*').eq('room_code', code).maybeSingle();
    if (!circleRow) {
      res.status(404).json({ error: 'Circle not found.' });
      return;
    }
    if (circleRow.status !== 'playing') {
      res.status(409).json({ error: 'Start the Circle first before spinning the bottle.' });
      return;
    }
    const { member } = await resolveCallerMember(req, String(circleRow.id));
    if (!member || member.role === 'spectator') {
      res.status(403).json({ error: 'Join the Circle as a player to spin the bottle.' });
      return;
    }

    const { data: players } = await supabaseAdmin
      .from('circle_members')
      .select('*')
      .eq('circle_id', circleRow.id)
      .eq('status', 'active')
      .in('role', ['host', 'player'])
      .order('seat_index', { ascending: true });

    const playerList = getActiveSeatedPlayers(
      (players || []).map((r) => mapMemberRow(r as Record<string, unknown>))
    );
    const requiredPlayers = getRequiredPlayersForMode(
      String(circleRow.game_mode || 'truth_or_dare'),
      Number(circleRow.min_players || 2)
    );
    if (String(circleRow.game_mode || '') === 'truth_or_dare' && playerList.length < Math.min(requiredPlayers, 4)) {
      res.status(400).json({ error: 'At least 4 players are needed for traditional bottle-spin Truth or Dare.' });
      return;
    }
    if (playerList.length < 2) {
      res.status(400).json({ error: 'At least 2 players are needed to spin.' });
      return;
    }

    const { data: lastRoundRow } = await supabaseAdmin
      .from('circle_rounds')
      .select('*')
      .eq('circle_id', circleRow.id)
      .order('round_number', { ascending: false })
      .limit(1)
      .maybeSingle();

    const lastRound = lastRoundRow ? mapRoundRow(lastRoundRow as Record<string, unknown>) : null;

    if (lastRound) {
      if (lastRound.status === 'spinning') {
        res.status(409).json({ error: 'The bottle is already spinning!' });
        return;
      }
      if (lastRound.status === 'awaiting_choice' || lastRound.status === 'active_challenge') {
        res.status(409).json({ error: 'Finish the current Truth or Dare round before spinning again.' });
        return;
      }
    }

    // Strict server-authoritative single-spinner ownership
    const spinnerResolution = resolveCurrentSpinner(
      playerList,
      lastRound,
      circleRow.selected_member_id ? String(circleRow.selected_member_id) : null
    );
    const expectedSpinner = spinnerResolution.spinner;
    if (!spinnerResolution.canSpin || !expectedSpinner) {
      res.status(409).json({ error: 'Wait for the current round to finish before spinning.' });
      return;
    }
    if (member.id !== expectedSpinner.id) {
      res.status(403).json({ error: `Waiting for ${expectedSpinner.displayName} to spin the bottle.` });
      return;
    }

    const spinnerIndex = playerList.findIndex((p) => p.id === member.id);
    const targetIndex = pickSpinTargetIndexExcludingSpinner(
      playerList.length,
      spinnerIndex >= 0 ? spinnerIndex : 0,
      (max) => crypto.randomInt(0, max)
    );
    const chosenPlayer = playerList[targetIndex];
    const nextRoundNumber = Number(lastRound?.roundNumber || circleRow.current_round || 0) + 1;

    const targetAngle = computeBottleTargetAngle(
      Number(circleRow.bottle_angle || 0),
      playerList.length,
      targetIndex,
      4 + crypto.randomInt(0, 3)
    );
    const spinNonce = crypto.randomBytes(6).toString('hex');

    // Occasional automatic twist event only when not interrupting standard flow
    let roundEvent: CircleSpecialEvent | null = circleRow.active_event
      ? (circleRow.active_event as CircleSpecialEvent)
      : null;
    if (!roundEvent && circleRow.ai_enabled && nextRoundNumber > 1 && nextRoundNumber % 5 === 0) {
      const eventKeys = Array.from(VALID_EVENTS);
      roundEvent = eventKeys[crypto.randomInt(0, eventKeys.length)];
    }

    const { error: roundErr } = await supabaseAdmin.from('circle_rounds').insert({
      circle_id: circleRow.id,
      round_number: nextRoundNumber,
      // Traditional bottle-spin rule:
      // - secondary_member_id = QUESTIONER (the player who SPUN the bottle)
      // - selected_member_id  = SELECTED PLAYER (the player the bottle POINTED to; spins next!)
      selected_member_id: chosenPlayer.id,
      secondary_member_id: member.id,
      bottle_angle: targetAngle,
      spin_nonce: spinNonce,
      event_type: roundEvent,
      status: 'awaiting_choice',
    });

    if (roundErr) {
      res.status(409).json({ error: 'This turn was already spun. Syncing...' });
      return;
    }

    await supabaseAdmin
      .from('circles')
      .update({
        current_round: nextRoundNumber,
        bottle_angle: targetAngle,
        spin_nonce: spinNonce,
        selected_member_id: chosenPlayer.id,
        active_event: roundEvent,
      })
      .eq('id', circleRow.id);

    await supabaseAdmin
      .from('circle_members')
      .update({ turns_taken: chosenPlayer.turnsTaken + 1 })
      .eq('id', chosenPlayer.id);

    await logEvent(
      String(circleRow.id),
      'bottle_spun',
      member.displayName,
      `${member.displayName} spun the bottle → landed on ${chosenPlayer.displayName}. ${member.displayName} asks: Truth or Dare?`
    );

    if (chosenPlayer.userId && chosenPlayer.id !== member.id && chosenPlayer.userId !== member.userId) {
      void dispatchServerPush(chosenPlayer.userId, 'circle_turn', String(circleRow.room_code)).catch(() => {});
    }

    const { data: freshCircle } = await supabaseAdmin.from('circles').select('*').eq('id', circleRow.id).single();
    const snapshot = await loadSnapshot((freshCircle || circleRow) as Record<string, unknown>, member);
    res.json(snapshot);
  });

  // ---------------------------------------------------------------------------
  // Choose Truth / Dare / Surprise -> Generate Challenge Linked to This Round
  // ---------------------------------------------------------------------------
  app.post('/api/circles/:code/choose', async (req: Request, res: Response) => {
    if (!supabaseAdmin) {
      sendMigrationRequired(res);
      return;
    }
    const code = normalizeRoomCode(String(req.params.code || ''));
    const { data: circleRow } = await supabaseAdmin.from('circles').select('*').eq('room_code', code).maybeSingle();
    if (!circleRow) {
      res.status(404).json({ error: 'Circle not found.' });
      return;
    }
    if (circleRow.status !== 'playing') {
      res.status(409).json({ error: 'The game is not currently active.' });
      return;
    }
    const { member } = await resolveCallerMember(req, String(circleRow.id));
    if (!member || member.role === 'spectator') {
      res.status(403).json({ error: 'Join the Circle as a player first.' });
      return;
    }
    const rate = await enforceRateLimit(hashBucket('circle-ai', member.id), 12, 60);
    if (!rate.ok) {
      sendRateLimitResponse(res, rate);
      return;
    }

    const [{ data: currentRoundRow }, { data: activeMembersRows }] = await Promise.all([
      supabaseAdmin
        .from('circle_rounds')
        .select('*')
        .eq('circle_id', circleRow.id)
        .order('round_number', { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabaseAdmin
        .from('circle_members')
        .select('*')
        .eq('circle_id', circleRow.id)
        .eq('status', 'active'),
    ]);

    if (!currentRoundRow) {
      res.status(400).json({ error: 'Spin the bottle first.' });
      return;
    }
    const currentRound = mapRoundRow(currentRoundRow as Record<string, unknown>);
    const activeMembers = (activeMembersRows || []).map((r) => mapMemberRow(r as Record<string, unknown>));

    const body = req.body as Record<string, unknown> | undefined;
    const requestedRoundId = cleanText(body?.roundId, 64);
    if (requestedRoundId && requestedRoundId !== currentRound.id) {
      res.status(409).json({ error: 'A new round has started. Syncing...' });
      return;
    }

    const reroll = Boolean(body?.reroll) && member.role === 'host';
    // Idempotency: if a challenge was already generated for this round, return it unless host requests reroll
    if (currentRound.challengeId && !reroll) {
      const snapshot = await loadSnapshot(circleRow as Record<string, unknown>, member);
      res.json(snapshot);
      return;
    }

    if (!reroll) {
      if (currentRound.status !== 'awaiting_choice') {
        res.status(409).json({ error: 'This round is not waiting for a Truth or Dare choice.' });
        return;
      }
      if (currentRound.choice) {
        // Idempotent: choice is already locked and waiting for the Questioner to ask
        const snapshot = await loadSnapshot(circleRow as Record<string, unknown>, member);
        res.json(snapshot);
        return;
      }
      if (!canMemberChooseChallenge(member, currentRound, activeMembers)) {
        const selected = activeMembers.find((m) => m.id === currentRound.selectedMemberId);
        res.status(403).json({
          error: selected
            ? `Waiting for ${selected.displayName} to choose Truth or Dare.`
            : 'Only the selected player can choose Truth or Dare.',
        });
        return;
      }
    }

    const rawChoice = cleanText(body?.choice, 24);
    const choice: 'truth' | 'dare' | 'ai_surprise' | 'group' =
      rawChoice === 'truth' || rawChoice === 'dare' || rawChoice === 'group' ? rawChoice : 'ai_surprise';
    const category = cleanText(body?.category, 40) || undefined;
    const customHostPrompt = member.role === 'host' ? cleanText(body?.customHostPrompt, 160) : undefined;

    const isGroupInstant = choice === 'group' || currentRound.eventType === 'everybody_plays';
    const questioner = activeMembers.find(
      (m) =>
        m.id === currentRound.secondaryMemberId &&
        m.id !== currentRound.selectedMemberId &&
        m.role !== 'spectator'
    );
    const hostFallback = activeMembers.find((m) => m.role === 'host');
    const assignedQuestioner = questioner || hostFallback || null;

    // Traditional bottle-spin flow: record the selected player's choice and immediately
    // hand the turn back to the Questioner so they can type their own question/dare or pick one.
    if (!reroll && !isGroupInstant && !customHostPrompt && assignedQuestioner) {
      const { data: lockedRound, error: lockErr } = await supabaseAdmin
        .from('circle_rounds')
        .update({ choice })
        .eq('id', currentRound.id)
        .eq('status', 'awaiting_choice')
        .is('choice', null)
        .select('id')
        .maybeSingle();

      if (lockErr) {
        res.status(500).json({ error: 'Could not save your choice. Please try again.' });
        return;
      }
      if (!lockedRound) {
        const snapshot = await loadSnapshot(circleRow as Record<string, unknown>, member);
        res.json(snapshot);
        return;
      }

      const choiceLabel = choice === 'dare' ? 'Dare' : choice === 'truth' ? 'Truth' : 'Surprise';
      const actionVerb =
        choice === 'dare'
          ? 'give a dare'
          : choice === 'truth'
            ? 'ask a truth question'
            : 'send a Truth or Dare';
      await logEvent(
        String(circleRow.id),
        'choice_selected',
        member.displayName,
        `${member.displayName} chose ${choiceLabel}! ${assignedQuestioner.displayName}, ${actionVerb}.`
      );

      const snapshot = await loadSnapshot(circleRow as Record<string, unknown>, member);
      res.json(snapshot);
      return;
    }

    const requestedType: CircleChallengeType =
      isGroupInstant
        ? 'group_challenge'
        : currentRound.eventType === 'hot_seat'
          ? 'hot_seat'
          : choice === 'truth' || choice === 'dare'
            ? choice
            : Math.random() > 0.5
              ? 'truth'
              : 'dare';

    const [prevRes, fallbackPool] = await Promise.all([
      supabaseAdmin
        .from('circle_challenges')
        .select('challenge_text')
        .eq('circle_id', circleRow.id)
        .order('created_at', { ascending: false })
        .limit(15),
      getFallbackPool(),
    ]);

    const aiRes = await generateSafeCircleChallenge({
      type: requestedType,
      intensity: (VALID_INTENSITIES.has(circleRow.intensity as CircleIntensity) ? circleRow.intensity : 'spicy') as CircleIntensity,
      category,
      customHostPrompt,
      specialEvent: currentRound.eventType as CircleSpecialEvent | null,
      playerNames: activeMembers.map((p) => p.displayName),
      previousChallenges: (prevRes.data || []).map((p) => String(p.challenge_text)),
      fallbackPool,
    });

    void logAiUsage('circle_challenge', String(circleRow.id), aiRes.source, aiRes.latencyMs);

    const { data: challengeRow, error: chErr } = await supabaseAdmin
      .from('circle_challenges')
      .insert({
        circle_id: circleRow.id,
        round_number: currentRound.roundNumber,
        challenge_type: aiRes.challenge.type,
        category: aiRes.challenge.category,
        intensity: aiRes.challenge.intensity,
        title: aiRes.challenge.title,
        challenge_text: aiRes.challenge.challenge,
        estimated_duration: aiRes.challenge.estimated_duration,
        target_type: aiRes.challenge.target_type,
        requires_answer: aiRes.challenge.requires_answer,
        source: aiRes.source,
        custom_prompt: customHostPrompt || null,
      })
      .select('*')
      .single();

    if (chErr || !challengeRow) {
      res.status(500).json({ error: 'Could not save challenge. Please try again.' });
      return;
    }

    await supabaseAdmin
      .from('circle_rounds')
      .update({
        choice,
        challenge_id: challengeRow.id,
        status: 'active_challenge',
      })
      .eq('id', currentRound.id);

    const choiceLabel = aiRes.challenge.type === 'dare' ? 'Dare' : aiRes.challenge.type === 'truth' ? 'Truth' : 'Challenge';
    await logEvent(
      String(circleRow.id),
      'challenge_ready',
      member.displayName,
      `${member.displayName} chose ${choiceLabel}: ${aiRes.challenge.title}`
    );

    const snapshot = await loadSnapshot(circleRow as Record<string, unknown>, member);
    res.json(snapshot);
  });

  // ---------------------------------------------------------------------------
  // Questioner Sends Custom Question/Dare or Picks a Suggested Prompt
  // ---------------------------------------------------------------------------
  app.post('/api/circles/:code/ask', async (req: Request, res: Response) => {
    if (!supabaseAdmin) {
      sendMigrationRequired(res);
      return;
    }
    const code = normalizeRoomCode(String(req.params.code || ''));
    const { data: circleRow } = await supabaseAdmin.from('circles').select('*').eq('room_code', code).maybeSingle();
    if (!circleRow) {
      res.status(404).json({ error: 'Circle not found.' });
      return;
    }
    if (circleRow.status !== 'playing') {
      res.status(409).json({ error: 'The game is not currently active.' });
      return;
    }
    const { member } = await resolveCallerMember(req, String(circleRow.id));
    if (!member || member.role === 'spectator') {
      res.status(403).json({ error: 'Join the Circle as a player first.' });
      return;
    }
    const rate = await enforceRateLimit(hashBucket('circle-ask', member.id), 20, 60);
    if (!rate.ok) {
      sendRateLimitResponse(res, rate);
      return;
    }

    const [{ data: currentRoundRow }, { data: activeMembersRows }] = await Promise.all([
      supabaseAdmin
        .from('circle_rounds')
        .select('*')
        .eq('circle_id', circleRow.id)
        .order('round_number', { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabaseAdmin
        .from('circle_members')
        .select('*')
        .eq('circle_id', circleRow.id)
        .eq('status', 'active'),
    ]);

    if (!currentRoundRow) {
      res.status(400).json({ error: 'Spin the bottle first.' });
      return;
    }
    const currentRound = mapRoundRow(currentRoundRow as Record<string, unknown>);
    const activeMembers = (activeMembersRows || []).map((r) => mapMemberRow(r as Record<string, unknown>));

    const body = req.body as Record<string, unknown> | undefined;
    const requestedRoundId = cleanText(body?.roundId, 64);
    if (requestedRoundId && requestedRoundId !== currentRound.id) {
      res.status(409).json({ error: 'A new round has started. Syncing...' });
      return;
    }

    // Idempotent: if a question/dare was already sent for this round, return current state
    if (currentRound.challengeId) {
      const snapshot = await loadSnapshot(circleRow as Record<string, unknown>, member);
      res.json(snapshot);
      return;
    }

    if (currentRound.status !== 'awaiting_choice' || !currentRound.choice) {
      res.status(409).json({ error: 'Wait for the selected player to choose Truth or Dare first.' });
      return;
    }

    if (!canMemberAskQuestion(member, currentRound, activeMembers)) {
      const questioner = activeMembers.find((m) => m.id === currentRound.secondaryMemberId);
      res.status(403).json({
        error: questioner
          ? `Waiting for ${questioner.displayName} to send the ${currentRound.choice === 'dare' ? 'dare' : 'question'}.`
          : 'Only the Questioner can send the question or dare.',
      });
      return;
    }

    const mode = cleanText(body?.mode, 16) === 'suggested' ? 'suggested' : 'custom';
    const rawPrompt = cleanText(body?.promptText, 360);
    const category = cleanText(body?.category, 40) || undefined;
    const overrideType = cleanText(body?.challengeType, 16);
    const requestedType: CircleChallengeType =
      currentRound.eventType === 'hot_seat'
        ? 'hot_seat'
        : currentRound.choice === 'truth'
          ? 'truth'
          : currentRound.choice === 'dare'
            ? 'dare'
            : overrideType === 'dare'
              ? 'dare'
              : 'truth';
    const intensity = (VALID_INTENSITIES.has(circleRow.intensity as CircleIntensity)
      ? circleRow.intensity
      : 'spicy') as CircleIntensity;
    const selectedPlayer = activeMembers.find((m) => m.id === currentRound.selectedMemberId);

    let challengeInsert: Record<string, unknown>;
    let logTitle: string;

    if (mode === 'custom') {
      if (rawPrompt.length < 5) {
        res.status(400).json({
          error: `Type a ${requestedType === 'dare' ? 'dare' : 'question'} (at least 5 characters).`,
        });
        return;
      }
      if (!isChallengeTextSafe(rawPrompt)) {
        res.status(400).json({ error: 'Please keep your question or dare friendly and safe.' });
        return;
      }
      const label = requestedType === 'dare' ? 'Dare' : 'Truth';
      const title = `${label} from ${member.displayName}`.slice(0, 80);
      challengeInsert = {
        circle_id: circleRow.id,
        round_number: currentRound.roundNumber,
        challenge_type: requestedType,
        category: (category && category.length >= 2 ? category : 'Custom').slice(0, 40),
        intensity,
        title,
        challenge_text: rawPrompt,
        estimated_duration: requestedType === 'dare' ? '45 sec' : '30 sec',
        target_type: 'single',
        requires_answer: true,
        source: 'host_custom',
        custom_prompt: rawPrompt,
      };
      logTitle = title;
    } else {
      const [prevRes, fallbackPool] = await Promise.all([
        supabaseAdmin
          .from('circle_challenges')
          .select('challenge_text')
          .eq('circle_id', circleRow.id)
          .order('created_at', { ascending: false })
          .limit(15),
        getFallbackPool(),
      ]);

      const aiRes = await generateSafeCircleChallenge({
        type: requestedType,
        intensity,
        category,
        specialEvent: currentRound.eventType as CircleSpecialEvent | null,
        playerNames: activeMembers.map((p) => p.displayName),
        previousChallenges: (prevRes.data || []).map((p) => String(p.challenge_text)),
        fallbackPool,
      });

      void logAiUsage('circle_challenge', String(circleRow.id), aiRes.source, aiRes.latencyMs);

      challengeInsert = {
        circle_id: circleRow.id,
        round_number: currentRound.roundNumber,
        challenge_type: aiRes.challenge.type,
        category: aiRes.challenge.category,
        intensity: aiRes.challenge.intensity,
        title: aiRes.challenge.title,
        challenge_text: aiRes.challenge.challenge,
        estimated_duration: aiRes.challenge.estimated_duration,
        target_type: aiRes.challenge.target_type,
        requires_answer: aiRes.challenge.requires_answer,
        source: aiRes.source,
        custom_prompt: null,
      };
      logTitle = aiRes.challenge.title;
    }

    const { data: challengeRow, error: chErr } = await supabaseAdmin
      .from('circle_challenges')
      .insert(challengeInsert)
      .select('*')
      .single();

    if (chErr || !challengeRow) {
      res.status(500).json({ error: 'Could not send question. Please try again.' });
      return;
    }

    const { data: updatedRound } = await supabaseAdmin
      .from('circle_rounds')
      .update({
        challenge_id: challengeRow.id,
        status: 'active_challenge',
      })
      .eq('id', currentRound.id)
      .eq('status', 'awaiting_choice')
      .is('challenge_id', null)
      .select('id')
      .maybeSingle();

    if (!updatedRound) {
      await supabaseAdmin.from('circle_challenges').delete().eq('id', challengeRow.id);
      const snapshot = await loadSnapshot(circleRow as Record<string, unknown>, member);
      res.json(snapshot);
      return;
    }

    const verb = requestedType === 'dare' ? 'dared' : 'asked';
    await logEvent(
      String(circleRow.id),
      'challenge_ready',
      member.displayName,
      selectedPlayer
        ? `${member.displayName} ${verb} ${selectedPlayer.displayName}: ${logTitle}`
        : `${member.displayName} sent: ${logTitle}`
    );

    const snapshot = await loadSnapshot(circleRow as Record<string, unknown>, member);
    res.json(snapshot);
  });

  // ---------------------------------------------------------------------------
  // Submit Answer / Complete Turn / Skip Turn (strict linking & ownership)
  // ---------------------------------------------------------------------------
  app.post('/api/circles/:code/respond', async (req: Request, res: Response) => {
    if (!supabaseAdmin) {
      sendMigrationRequired(res);
      return;
    }
    const code = normalizeRoomCode(String(req.params.code || ''));
    const { data: circleRow } = await supabaseAdmin.from('circles').select('*').eq('room_code', code).maybeSingle();
    if (!circleRow) {
      res.status(404).json({ error: 'Circle not found.' });
      return;
    }
    const { member } = await resolveCallerMember(req, String(circleRow.id));
    if (!member) {
      res.status(403).json({ error: 'Join the Circle first.' });
      return;
    }

    const [{ data: currentRoundRow }, { data: activeMembersRows }] = await Promise.all([
      supabaseAdmin
        .from('circle_rounds')
        .select('*')
        .eq('circle_id', circleRow.id)
        .order('round_number', { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabaseAdmin
        .from('circle_members')
        .select('*')
        .eq('circle_id', circleRow.id)
        .eq('status', 'active'),
    ]);

    if (!currentRoundRow) {
      res.status(400).json({ error: 'No active round.' });
      return;
    }
    const currentRound = mapRoundRow(currentRoundRow as Record<string, unknown>);
    const activeMembers = (activeMembersRows || []).map((r) => mapMemberRow(r as Record<string, unknown>));

    const body = req.body as Record<string, unknown> | undefined;
    const action = cleanText(body?.action, 20);
    const answerText = cleanText(body?.answerText, 500);
    const requestedRoundId = cleanText(body?.roundId, 64);
    const requestedChallengeId = cleanText(body?.challengeId, 64);
    const completeTurn = Boolean(body?.completeTurn);

    // Reject stale requests from an older round or question so answers never mix
    if (requestedRoundId && requestedRoundId !== currentRound.id) {
      res.status(409).json({ error: 'This round has already ended. Syncing...' });
      return;
    }
    if (requestedChallengeId && currentRound.challengeId && requestedChallengeId !== currentRound.challengeId) {
      res.status(409).json({ error: 'That question is no longer active. Syncing...' });
      return;
    }

    if (currentRound.status !== 'active_challenge') {
      res.status(409).json({ error: 'Wait for an active Truth or Dare challenge first.' });
      return;
    }

    // Helper to insert a non-duplicate answer strictly linked to currentRound.id
    const saveAnswerIfUnique = async (text: string): Promise<boolean> => {
      if (!text) return false;
      const { data: existingRows } = await supabaseAdmin
        .from('circle_answers')
        .select('round_id, member_id, answer_text')
        .eq('round_id', currentRound.id)
        .eq('member_id', member.id)
        .limit(20);
      const existing = (existingRows || []).map((r) => ({
        roundId: String(r.round_id),
        memberId: r.member_id ? String(r.member_id) : null,
        answerText: String(r.answer_text || ''),
      }));
      if (isDuplicateAnswer(existing, member.id, text, currentRound.id)) {
        return false;
      }
      await supabaseAdmin.from('circle_answers').insert({
        circle_id: circleRow.id,
        round_id: currentRound.id,
        member_id: member.id,
        answer_text: text,
      });
      return true;
    };

    const nextSpinnerAfterTurn =
      activeMembers.find((m) => m.id === currentRound.selectedMemberId && m.role !== 'spectator') ||
      getNextSpinnerAfterDeparture(activeMembers, '');

    if (action === 'answer') {
      if (!answerText) {
        res.status(400).json({ error: 'Type an answer or reply first.' });
        return;
      }
      await saveAnswerIfUnique(answerText);

      // Selected player may optionally submit & finish their turn in one action
      if (completeTurn && canMemberCompleteOrSkip(member, currentRound, activeMembers)) {
        const { data: updatedRound } = await supabaseAdmin
          .from('circle_rounds')
          .update({ status: 'completed', completed_at: new Date().toISOString() })
          .eq('id', currentRound.id)
          .eq('status', 'active_challenge')
          .select('id')
          .maybeSingle();
        if (updatedRound) {
          await supabaseAdmin
            .from('circles')
            .update({
              active_event: null,
              selected_member_id: nextSpinnerAfterTurn ? nextSpinnerAfterTurn.id : currentRound.selectedMemberId,
            })
            .eq('id', circleRow.id);
          await supabaseAdmin
            .from('circle_members')
            .update({ challenges_completed: member.challengesCompleted + 1 })
            .eq('id', member.id);
          await logEvent(
            String(circleRow.id),
            'turn_completed',
            member.displayName,
            nextSpinnerAfterTurn
              ? `${member.displayName} answered and completed the round — ${nextSpinnerAfterTurn.displayName} spins next!`
              : `${member.displayName} answered and completed the round!`
          );
        }
      }
    } else if (action === 'complete') {
      if (!canMemberCompleteOrSkip(member, currentRound, activeMembers)) {
        const selected = activeMembers.find((m) => m.id === currentRound.selectedMemberId);
        res.status(403).json({
          error: selected
            ? `Only ${selected.displayName} can mark this challenge complete.`
            : 'Only the selected player can complete this challenge.',
        });
        return;
      }
      if (answerText) {
        await saveAnswerIfUnique(answerText);
      }
      const { data: updatedRound } = await supabaseAdmin
        .from('circle_rounds')
        .update({ status: 'completed', completed_at: new Date().toISOString() })
        .eq('id', currentRound.id)
        .eq('status', 'active_challenge')
        .select('id')
        .maybeSingle();
      if (!updatedRound) {
        res.status(409).json({ error: 'This round was already finished.' });
        return;
      }
      await supabaseAdmin
        .from('circles')
        .update({
          active_event: null,
          selected_member_id: nextSpinnerAfterTurn ? nextSpinnerAfterTurn.id : currentRound.selectedMemberId,
        })
        .eq('id', circleRow.id);
      await supabaseAdmin
        .from('circle_members')
        .update({ challenges_completed: member.challengesCompleted + 1 })
        .eq('id', member.id);
      await logEvent(
        String(circleRow.id),
        'turn_completed',
        member.displayName,
        nextSpinnerAfterTurn
          ? `${member.displayName} completed the challenge — ${nextSpinnerAfterTurn.displayName} spins next!`
          : `${member.displayName} completed the challenge!`
      );
    } else if (action === 'skip') {
      if (!canMemberCompleteOrSkip(member, currentRound, activeMembers)) {
        const selected = activeMembers.find((m) => m.id === currentRound.selectedMemberId);
        res.status(403).json({
          error: selected
            ? `Only ${selected.displayName} can skip this round.`
            : 'Only the selected player can skip this round.',
        });
        return;
      }
      const { data: updatedRound } = await supabaseAdmin
        .from('circle_rounds')
        .update({ status: 'skipped', completed_at: new Date().toISOString() })
        .eq('id', currentRound.id)
        .eq('status', 'active_challenge')
        .select('id')
        .maybeSingle();
      if (!updatedRound) {
        res.status(409).json({ error: 'This round was already finished.' });
        return;
      }
      await supabaseAdmin
        .from('circles')
        .update({
          active_event: null,
          selected_member_id: nextSpinnerAfterTurn ? nextSpinnerAfterTurn.id : currentRound.selectedMemberId,
        })
        .eq('id', circleRow.id);
      await supabaseAdmin
        .from('circle_members')
        .update({ skips_used: member.skipsUsed + 1 })
        .eq('id', member.id);
      await logEvent(
        String(circleRow.id),
        'turn_skipped',
        member.displayName,
        nextSpinnerAfterTurn
          ? `${member.displayName} passed — ${nextSpinnerAfterTurn.displayName} spins next!`
          : `${member.displayName} passed this round.`
      );
    } else {
      res.status(400).json({ error: 'Invalid response action.' });
      return;
    }

    const { data: freshCircle } = await supabaseAdmin.from('circles').select('*').eq('id', circleRow.id).single();
    const snapshot = await loadSnapshot((freshCircle || circleRow) as Record<string, unknown>, member);
    res.json(snapshot);
  });

  // ---------------------------------------------------------------------------
  // Reactions & Challenge Reports
  // ---------------------------------------------------------------------------
  app.post('/api/circles/:code/react', async (req: Request, res: Response) => {
    if (!supabaseAdmin) {
      sendMigrationRequired(res);
      return;
    }
    const code = normalizeRoomCode(String(req.params.code || ''));
    const { data: circleRow } = await supabaseAdmin.from('circles').select('id').eq('room_code', code).maybeSingle();
    if (!circleRow) {
      res.status(404).json({ error: 'Circle not found.' });
      return;
    }
    const { member } = await resolveCallerMember(req, String(circleRow.id));
    if (!member) {
      res.status(403).json({ error: 'Join the Circle first.' });
      return;
    }
    const body = req.body as Record<string, unknown> | undefined;
    const emoji = cleanText(body?.emoji, 8);
    if (!VALID_REACTIONS.has(emoji)) {
      res.status(400).json({ error: 'Unsupported reaction.' });
      return;
    }
    const roundId = cleanText(body?.roundId, 64);
    await supabaseAdmin.from('circle_reactions').insert({
      circle_id: circleRow.id,
      round_id: UUID_RE.test(roundId) ? roundId : null,
      member_id: member.id,
      emoji,
    });
    res.json({ ok: true });
  });

  // ---------------------------------------------------------------------------
  // Live In-Game Chat (stored in circle_events with event_kind='chat_message')
  // ---------------------------------------------------------------------------
  app.post('/api/circles/:code/chat', async (req: Request, res: Response) => {
    if (!supabaseAdmin) {
      sendMigrationRequired(res);
      return;
    }
    const code = normalizeRoomCode(String(req.params.code || ''));
    const { data: circleRow } = await supabaseAdmin
      .from('circles')
      .select('id, status')
      .eq('room_code', code)
      .maybeSingle();
    if (!circleRow) {
      res.status(404).json({ error: 'Circle not found.' });
      return;
    }
    if (circleRow.status === 'ended') {
      res.status(409).json({ error: 'This game has ended.' });
      return;
    }
    const { member } = await resolveCallerMember(req, String(circleRow.id));
    if (!member || member.status !== 'active') {
      res.status(403).json({ error: 'Join the Circle first to chat.' });
      return;
    }
    const rate = await enforceRateLimit(hashBucket('circle-chat', member.id), 30, 60);
    if (!rate.ok) {
      sendRateLimitResponse(res, rate);
      return;
    }

    const body = req.body as Record<string, unknown> | undefined;
    const rawText = typeof body?.text === 'string' ? body.text : '';
    const check = validateCircleChatMessage(rawText);
    if (!check.ok) {
      res.status(400).json({ error: check.error });
      return;
    }

    const payload = {
      memberId: member.id,
      avatarEmoji: member.avatarEmoji,
    };

    const { data: inserted, error: insErr } = await supabaseAdmin
      .from('circle_events')
      .insert({
        circle_id: circleRow.id,
        event_kind: 'chat_message',
        actor_name: member.displayName.slice(0, 40),
        summary: check.text,
        payload,
      })
      .select('id, actor_name, summary, payload, created_at')
      .single();

    if (insErr || !inserted) {
      res.status(500).json({ error: 'Could not send message. Please try again.' });
      return;
    }

    const message: CircleChatMessage = {
      id: String(inserted.id),
      memberId: member.id,
      authorName: String(inserted.actor_name || member.displayName),
      avatarEmoji: member.avatarEmoji,
      text: String(inserted.summary || check.text),
      createdAt: String(inserted.created_at || new Date().toISOString()),
      reactions: {},
    };
    res.json({ message });
  });

  app.post('/api/circles/:code/chat/:messageId/react', async (req: Request, res: Response) => {
    if (!supabaseAdmin) {
      sendMigrationRequired(res);
      return;
    }
    const code = normalizeRoomCode(String(req.params.code || ''));
    const messageId = String(req.params.messageId || '');
    if (!UUID_RE.test(messageId)) {
      res.status(400).json({ error: 'Invalid message ID.' });
      return;
    }
    const { data: circleRow } = await supabaseAdmin
      .from('circles')
      .select('id, status')
      .eq('room_code', code)
      .maybeSingle();
    if (!circleRow) {
      res.status(404).json({ error: 'Circle not found.' });
      return;
    }
    if (circleRow.status === 'ended') {
      res.status(409).json({ error: 'This game has ended.' });
      return;
    }
    const { member } = await resolveCallerMember(req, String(circleRow.id));
    if (!member || member.status !== 'active') {
      res.status(403).json({ error: 'Join the Circle first to react.' });
      return;
    }
    const rate = await enforceRateLimit(hashBucket('circle-chat-react', member.id), 40, 60);
    if (!rate.ok) {
      sendRateLimitResponse(res, rate);
      return;
    }

    const body = req.body as Record<string, unknown> | undefined;
    const emoji = typeof body?.emoji === 'string' ? body.emoji : '';
    if (!isAllowedChatReaction(emoji)) {
      res.status(400).json({ error: 'Unsupported reaction emoji.' });
      return;
    }

    const { data: eventRow, error: fetchErr } = await supabaseAdmin
      .from('circle_events')
      .select('id, payload')
      .eq('id', messageId)
      .eq('circle_id', circleRow.id)
      .eq('event_kind', 'chat_message')
      .maybeSingle();

    if (fetchErr || !eventRow) {
      res.status(404).json({ error: 'Message not found.' });
      return;
    }

    const existingPayload = (eventRow.payload && typeof eventRow.payload === 'object'
      ? (eventRow.payload as Record<string, unknown>)
      : {}) as Record<string, unknown>;
    const nextReactions = toggleChatReaction(
      normalizeChatReactions(existingPayload.reactions),
      emoji,
      member.id
    );
    const nextPayload = {
      ...existingPayload,
      reactions: nextReactions,
    };

    const { error: updErr } = await supabaseAdmin
      .from('circle_events')
      .update({ payload: nextPayload })
      .eq('id', messageId)
      .eq('circle_id', circleRow.id)
      .eq('event_kind', 'chat_message');

    if (updErr) {
      res.status(500).json({ error: 'Could not update reaction. Please try again.' });
      return;
    }

    res.json({ messageId, reactions: nextReactions });
  });

  app.post('/api/circles/:code/report', async (req: Request, res: Response) => {
    if (!supabaseAdmin) {
      sendMigrationRequired(res);
      return;
    }
    const code = normalizeRoomCode(String(req.params.code || ''));
    const { data: circleRow } = await supabaseAdmin.from('circles').select('id').eq('room_code', code).maybeSingle();
    if (!circleRow) {
      res.status(404).json({ error: 'Circle not found.' });
      return;
    }
    const { member } = await resolveCallerMember(req, String(circleRow.id));
    const body = req.body as Record<string, unknown> | undefined;
    const challengeId = cleanText(body?.challengeId, 64);
    const reason = cleanText(body?.reason, 48) || 'inappropriate';
    const details = cleanText(body?.details, 280);

    try {
      await supabaseAdmin.from('game_reports').insert({
        content_type: 'circle_challenge',
        content_id: UUID_RE.test(challengeId) ? challengeId : String(circleRow.id),
        reporter_id: member?.userId || null,
        reason,
        details: `[Circle ${code}] ${details}`.slice(0, 300),
      });
    } catch {
      // Non-blocking if migration 0007 hasn't run yet
    }
    res.json({ ok: true });
  });

  // ---------------------------------------------------------------------------
  // Admin: Active Circles, AI Usage Stats, Fallback Challenges
  // ---------------------------------------------------------------------------
  app.post('/api/admin/circles', async (req: Request, res: Response) => {
    const admin = await verifyAdminCaller(req);
    if (!admin.ok) {
      res.status(admin.status).json({ error: admin.error });
      return;
    }
    if (!supabaseAdmin) {
      sendMigrationRequired(res);
      return;
    }
    const body = req.body as Record<string, unknown> | undefined;
    const action = cleanText(body?.action, 40);

    if (action === 'overview') {
      const [circlesRes, aiLogsRes, fallbacksRes] = await Promise.all([
        supabaseAdmin.from('circles').select('*').order('updated_at', { ascending: false }).limit(50),
        supabaseAdmin.from('ai_usage_logs').select('feature, source, latency_ms, created_at').order('created_at', { ascending: false }).limit(100),
        supabaseAdmin.from('ai_fallback_challenges').select('*').order('created_at', { ascending: false }).limit(50),
      ]);
      if (circlesRes.error && isMissingTableError(circlesRes.error)) {
        sendMigrationRequired(res);
        return;
      }
      const logs = aiLogsRes.data || [];
      res.json({
        circles: (circlesRes.data || []).map((r) => mapCircleRow(r as Record<string, unknown>)),
        aiStats: {
          totalRequests: logs.length,
          aiCount: logs.filter((l) => l.source === 'ai').length,
          fallbackCount: logs.filter((l) => l.source === 'fallback').length,
          avgLatencyMs:
            logs.length > 0
              ? Math.round(logs.reduce((sum, l) => sum + Number(l.latency_ms || 0), 0) / logs.length)
              : 0,
        },
        fallbacks: fallbacksRes.data || [],
      });
      return;
    }

    if (action === 'close-circle') {
      const circleId = cleanText(body?.circleId, 64);
      if (!UUID_RE.test(circleId)) {
        res.status(400).json({ error: 'Invalid Circle ID.' });
        return;
      }
      await supabaseAdmin
        .from('circles')
        .update({ status: 'ended', ended_at: new Date().toISOString() })
        .eq('id', circleId);
      res.json({ ok: true });
      return;
    }

    if (action === 'add-fallback') {
      const title = cleanText(body?.title, 80);
      const text = cleanText(body?.challengeText, 400);
      const type = cleanText(body?.challengeType, 24) || 'truth';
      const intensity = cleanText(body?.intensity, 16) || 'mild';
      const category = cleanText(body?.category, 40) || 'Funny';
      if (title.length < 2 || text.length < 5) {
        res.status(400).json({ error: 'Provide both a title and challenge text.' });
        return;
      }
      const { data, error } = await supabaseAdmin
        .from('ai_fallback_challenges')
        .insert({
          challenge_type: type,
          category,
          intensity,
          title,
          challenge_text: text,
          estimated_duration: '30 sec',
          target_type: type === 'group_challenge' ? 'everyone' : 'single',
          requires_answer: true,
        })
        .select('*')
        .single();
      if (error) {
        res.status(500).json({ error: 'Could not save that question. Please try again.' });
        return;
      }
      res.json({ ok: true, fallback: data });
      return;
    }

    res.status(400).json({ error: 'Unsupported admin Circle action.' });
  });
}
