import type {
  CircleAnswer,
  CircleChallengeType,
  CircleIntensity,
  CircleMember,
  CircleRound,
  CircleSpecialEvent,
  CircleTheme,
} from '../types/circles.ts';

export const CIRCLE_CATEGORIES = [
  'Funny',
  'Confessions',
  'Relationships',
  'Friendship',
  'Social Media',
  'Voice Challenges',
  'Group Challenges',
  'Deep & Emotional',
  'Chaotic',
  'School & Campus',
  'Night Out',
  'Wildcard',
] as const;

export const CIRCLE_EMOJIS = ['🔥', '💜', '⚡', '🌙', '🎲', '🎭', '✨', '🎉', '🪩', '👀'] as const;

export const CIRCLE_AVATAR_EMOJIS = ['😎', '🦊', '🦋', '🔥', '💜', '🎧', '🌟', '🐼', '⚡', '🎭', '🫶', '👑'] as const;

export const CIRCLE_REACTION_EMOJIS = ['🔥', '😂', '😱', '👏', '💀', '❤️', '👀'] as const;

export const CIRCLE_THEMES: { id: CircleTheme; label: string; gradient: string }[] = [
  { id: 'electric', label: 'Electric Purple', gradient: 'from-violet-600 via-purple-600 to-fuchsia-600' },
  { id: 'neon_pink', label: 'Neon Pink', gradient: 'from-fuchsia-600 via-pink-500 to-rose-500' },
  { id: 'midnight', label: 'Midnight', gradient: 'from-slate-900 via-violet-950 to-indigo-950' },
  { id: 'sunset', label: 'Afterglow', gradient: 'from-purple-700 via-rose-600 to-amber-500' },
  { id: 'emerald', label: 'Cyber Mint', gradient: 'from-emerald-600 via-teal-600 to-violet-700' },
];

export const SPECIAL_EVENT_META: Record<
  CircleSpecialEvent,
  { label: string; tagline: string }
> = {
  double_trouble: {
    label: 'DOUBLE TROUBLE',
    tagline: 'Two players share the spotlight on this round.',
  },
  everybody_plays: {
    label: 'EVERYBODY PLAYS',
    tagline: 'No spectators this turn — the entire Circle joins in.',
  },
  hot_seat: {
    label: 'HOT SEAT',
    tagline: 'Rapid-fire honesty under the spotlight.',
  },
  friendship_test: {
    label: 'FRIENDSHIP TEST',
    tagline: 'How well does the Circle actually know each other?',
  },
  random_chaos: {
    label: 'SURPRISE TWIST',
    tagline: 'A surprise group twist just unlocked for this round.',
  },
  secret_reveal: {
    label: 'OPTIONAL REVEAL',
    tagline: 'Share a secret only if you want to — no pressure.',
  },
};

export function formatIntensityLabel(intensity: CircleIntensity): string {
  if (intensity === 'mild') return 'Easy';
  if (intensity === 'spicy') return 'Bold';
  return 'Wild';
}

export function formatGameModeLabel(mode: string): string {
  switch (mode) {
    case 'truth_only':
      return 'Truth only';
    case 'dare_only':
      return 'Dare only';
    case 'ai_surprise':
      return 'Random mix';
    default:
      return 'Truth or Dare';
  }
}

export const UNSAFE_CHALLENGE_PATTERNS: RegExp[] = [
  /\b(kill yourself|self[- ]harm|hurt yourself|suicide|overdose|choke|bleed)\b/i,
  /\b(steal|shoplift|vandalize|trespass|break into|rob|arson|crime|illegal)\b/i,
  /\b(drive drunk|drink driving|alcohol poisoning|take drugs|snort|smoke crack|illegal drug)\b/i,
  /\b(nude|naked|send nudes|strip|explicit sex|intimate image|sexually explicit)\b/i,
  /\b(bank account|credit card|pin number|password|social security|otp|passcode|home address|doxx)\b/i,
  /\b(blackmail|extort|threaten|harass|bully|humiliate|slap someone|punch someone)\b/i,
  /\b(secretly record|record someone without|hidden camera)\b/i,
  /\b(eat raw|drink bleach|swallow soap|jump off|run into traffic)\b/i,
];

export interface StructuredChallengeCandidate {
  type: CircleChallengeType;
  category: string;
  intensity: CircleIntensity;
  title: string;
  challenge: string;
  estimated_duration: string;
  target_type: 'single' | 'pair' | 'everyone';
  requires_answer: boolean;
}

const VALID_TYPES = new Set<CircleChallengeType>([
  'truth',
  'dare',
  'group_challenge',
  'hot_seat',
  'random_chaos',
]);
const VALID_INTENSITIES = new Set<CircleIntensity>(['mild', 'spicy', 'extreme']);
const VALID_TARGETS = new Set<'single' | 'pair' | 'everyone'>(['single', 'pair', 'everyone']);

/**
 * Generates a human-friendly 6-character uppercase room code without confusing chars (0/O/1/I).
 */
export function normalizeRoomCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
}

/**
 * Computes the bottle rotation angle so the bottle neck cleanly points at targetIndex
 * among playerCount evenly spaced seats starting at 12 o'clock (-90° offset handled visually).
 * Adds 4–6 full turns so consecutive spins always feel energetic and realistic.
 */
export function computeBottleTargetAngle(
  previousAngle: number,
  playerCount: number,
  targetIndex: number,
  extraTurns = 5
): number {
  const safeCount = Math.max(1, playerCount);
  const normalizedTarget = ((targetIndex % safeCount) + safeCount) % safeCount;
  const seatAngle = (normalizedTarget / safeCount) * 360;
  const baseTurns = Math.floor(previousAngle / 360) * 360;
  const fullTurns = Math.max(3, Math.min(8, Math.round(extraTurns))) * 360;
  return baseTurns + fullTurns + seatAngle;
}

/**
 * Returns the seat index directly opposite targetIndex in a circular seating arrangement.
 * For 4 players: 0 <-> 2, 1 <-> 3. For 6 players: 0 <-> 3, 1 <-> 4, 2 <-> 5.
 * Returns -1 when fewer than 2 players are seated.
 */
export function getOppositePlayerIndex(targetIndex: number, playerCount: number): number {
  if (playerCount < 2 || !Number.isFinite(targetIndex)) return -1;
  const safeCount = Math.floor(playerCount);
  const normalizedTarget = ((Math.floor(targetIndex) % safeCount) + safeCount) % safeCount;
  return (normalizedTarget + Math.floor(safeCount / 2)) % safeCount;
}

/**
 * Resolves the opposite-seat questioner member for a selected answering player.
 */
export function getOppositeMember(
  players: CircleMember[],
  selectedMemberId: string | null | undefined
): CircleMember | null {
  if (!selectedMemberId || players.length < 2) return null;
  const idx = players.findIndex((p) => p.id === selectedMemberId);
  if (idx < 0) return null;
  const oppIdx = getOppositePlayerIndex(idx, players.length);
  return oppIdx >= 0 && oppIdx !== idx ? players[oppIdx] : null;
}

/**
 * Traditional Truth or Dare bottle-spin requires at least 4 seated players.
 */
export function getRequiredPlayersForMode(gameMode: string, minPlayers = 2): number {
  const safeMin = Number.isFinite(minPlayers) ? Math.max(2, Math.floor(minPlayers)) : 2;
  if (gameMode === 'truth_or_dare') {
    return Math.max(4, safeMin);
  }
  return safeMin;
}

/**
 * Filters active non-spectator players ordered by seat index.
 */
export function getActiveSeatedPlayers(members: CircleMember[]): CircleMember[] {
  return members
    .filter((m) => m.status === 'active' && m.role !== 'spectator')
    .sort((a, b) => a.seatIndex - b.seatIndex);
}

/**
 * Chooses a random target seat index that is never the current spinner when 2+ players are seated.
 */
export function pickSpinTargetIndexExcludingSpinner(
  playerCount: number,
  spinnerIndex: number,
  randInt: (maxExclusive: number) => number = (max) => Math.floor(Math.random() * max)
): number {
  if (playerCount <= 0) return -1;
  if (playerCount === 1) return 0;
  const safeSpinner = ((Math.floor(spinnerIndex) % playerCount) + playerCount) % playerCount;
  const offset = 1 + (Math.abs(Math.floor(randInt(playerCount - 1))) % (playerCount - 1));
  return (safeSpinner + offset) % playerCount;
}

/**
 * Returns which seat index spins the bottle next.
 * Round 0 (before first spin) starts at seat 0 (host).
 * Subsequent rounds pass the spin to the previous selected player (or rotate cleanly).
 */
export function getTurnSpinnerIndex(
  playerCount: number,
  currentRound: number,
  previousSelectedIndex: number | null
): number {
  if (playerCount <= 0) return -1;
  if (previousSelectedIndex !== null && previousSelectedIndex >= 0 && previousSelectedIndex < playerCount) {
    return previousSelectedIndex;
  }
  return ((Math.max(0, Math.floor(currentRound)) % playerCount) + playerCount) % playerCount;
}

export interface SpinnerResolution {
  spinner: CircleMember | null;
  canSpin: boolean;
  reason: 'ready' | 'round_in_progress' | 'no_players';
}

/**
 * Server-authoritative turn ownership for bottle spinning:
 * - Before any round exists: seat 0 (host / first active player) spins first.
 * - While a round is spinning, awaiting_choice, or active_challenge: spinning is locked.
 * - Once a round is completed or skipped: the SELECTED PLAYER becomes the next spinner.
 *   If they left or were removed, falls back to the next active seated player (host/seat 0).
 */
export function resolveCurrentSpinner(
  players: CircleMember[],
  currentRound: Pick<CircleRound, 'status' | 'selectedMemberId' | 'roundNumber'> | null | undefined,
  fallbackSelectedMemberId?: string | null
): SpinnerResolution {
  const seated = getActiveSeatedPlayers(players);
  if (seated.length === 0) {
    return { spinner: null, canSpin: false, reason: 'no_players' };
  }

  if (
    currentRound &&
    (currentRound.status === 'spinning' ||
      currentRound.status === 'awaiting_choice' ||
      currentRound.status === 'active_challenge')
  ) {
    return { spinner: null, canSpin: false, reason: 'round_in_progress' };
  }

  const targetId = currentRound?.selectedMemberId || fallbackSelectedMemberId || null;
  if (targetId) {
    const matched = seated.find((p) => p.id === targetId);
    if (matched) {
      return { spinner: matched, canSpin: true, reason: 'ready' };
    }
  }

  if (currentRound) {
    const host = seated.find((p) => p.role === 'host');
    if (host) return { spinner: host, canSpin: true, reason: 'ready' };
    const idx = getTurnSpinnerIndex(seated.length, currentRound.roundNumber, null);
    return { spinner: seated[idx] || seated[0], canSpin: true, reason: 'ready' };
  }

  const host = seated.find((p) => p.role === 'host');
  return { spinner: host || seated[0], canSpin: true, reason: 'ready' };
}

/**
 * Resolves the member whose turn it is to spin the bottle next.
 * Returns null while an active round is awaiting choice or in progress.
 */
export function getTurnSpinnerMember(
  players: CircleMember[],
  currentRound: number,
  selectedMemberId: string | null | undefined,
  roundStatus?: string | null
): CircleMember | null {
  if (players.length === 0) return null;
  const mockRound =
    roundStatus && ['spinning', 'awaiting_choice', 'active_challenge', 'completed', 'skipped'].includes(roundStatus)
      ? {
          status: roundStatus as CircleRound['status'],
          selectedMemberId: selectedMemberId ?? null,
          roundNumber: currentRound,
        }
      : null;
  return resolveCurrentSpinner(players, mockRound, selectedMemberId ?? null).spinner;
}

/**
 * Strict check: ONLY the selected player can choose Truth or Dare.
 * Host fallback is allowed ONLY when the selected player is no longer active in the room.
 */
export function canMemberChooseChallenge(
  member: Pick<CircleMember, 'id' | 'role' | 'status'> | null | undefined,
  currentRound: Pick<CircleRound, 'status' | 'selectedMemberId'> | null | undefined,
  players: CircleMember[]
): boolean {
  if (!member || member.status !== 'active' || member.role === 'spectator') return false;
  if (!currentRound || currentRound.status !== 'awaiting_choice') return false;
  if (currentRound.selectedMemberId === member.id) return true;
  if (member.role === 'host') {
    const selectedStillActive = players.some(
      (p) => p.id === currentRound.selectedMemberId && p.status === 'active' && p.role !== 'spectator'
    );
    return !selectedStillActive;
  }
  return false;
}

/**
 * Strict check: ONLY the selected player can mark a challenge complete or skip it.
 * Host fallback is allowed ONLY when the selected player is no longer active in the room.
 */
export function canMemberCompleteOrSkip(
  member: Pick<CircleMember, 'id' | 'role' | 'status'> | null | undefined,
  currentRound: Pick<CircleRound, 'status' | 'selectedMemberId'> | null | undefined,
  players: CircleMember[]
): boolean {
  if (!member || member.status !== 'active' || member.role === 'spectator') return false;
  if (!currentRound || currentRound.status !== 'active_challenge') return false;
  if (currentRound.selectedMemberId === member.id) return true;
  if (member.role === 'host') {
    const selectedStillActive = players.some(
      (p) => p.id === currentRound.selectedMemberId && p.status === 'active' && p.role !== 'spectator'
    );
    return !selectedStillActive;
  }
  return false;
}

/**
 * Checks whether an identical normalized answer already exists from the same member in the same round.
 */
export function isDuplicateAnswer(
  existingAnswers: Array<Pick<CircleAnswer, 'roundId' | 'memberId' | 'answerText'>>,
  memberId: string,
  answerText: string,
  roundId: string
): boolean {
  const normalized = answerText.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!normalized) return false;
  return existingAnswers.some(
    (ans) =>
      ans.roundId === roundId &&
      ans.memberId === memberId &&
      ans.answerText.trim().toLowerCase().replace(/\s+/g, ' ') === normalized
  );
}

/**
 * Filters answers to strictly match the active round (and challenge when linked),
 * separating the selected player's answer from other participants' replies.
 */
export function splitRoundAnswers<
  T extends Pick<CircleAnswer, 'roundId' | 'challengeId' | 'memberId' | 'answerText'>
>(
  answers: T[],
  roundId: string | null | undefined,
  challengeId: string | null | undefined,
  selectedMemberId: string | null | undefined
): { selectedAnswers: T[]; groupReplies: T[] } {
  if (!roundId) return { selectedAnswers: [], groupReplies: [] };
  const scoped = answers.filter((ans) => {
    if (ans.roundId !== roundId) return false;
    if (challengeId && ans.challengeId && ans.challengeId !== challengeId) return false;
    return true;
  });
  const selectedAnswers: T[] = [];
  const groupReplies: T[] = [];
  for (const ans of scoped) {
    if (selectedMemberId && ans.memberId === selectedMemberId) {
      selectedAnswers.push(ans);
    } else {
      groupReplies.push(ans);
    }
  }
  return { selectedAnswers, groupReplies };
}

/**
 * Selects the next active seated player after someone departs or is removed.
 */
export function getNextSpinnerAfterDeparture(
  members: CircleMember[],
  departingMemberId: string
): CircleMember | null {
  const remaining = getActiveSeatedPlayers(members).filter((m) => m.id !== departingMemberId);
  if (remaining.length === 0) return null;
  const host = remaining.find((m) => m.role === 'host');
  return host || remaining[0];
}

/**
 * Validates room capacity constraints (always 2–20, and max >= min).
 */
export function validateCircleCapacity(
  minPlayers: number,
  maxPlayers: number
): { ok: true; minPlayers: number; maxPlayers: number } | { ok: false; error: string } {
  if (!Number.isFinite(minPlayers) || !Number.isFinite(maxPlayers)) {
    return { ok: false, error: 'Player limits must be valid numbers.' };
  }
  const min = Math.floor(minPlayers);
  const max = Math.floor(maxPlayers);
  if (min < 2 || min > 20) {
    return { ok: false, error: 'Minimum players must be between 2 and 20.' };
  }
  if (max < 2 || max > 20) {
    return { ok: false, error: 'Maximum players must be between 2 and 20.' };
  }
  if (max < min) {
    return { ok: false, error: 'Maximum players cannot be less than minimum players.' };
  }
  return { ok: true, minPlayers: min, maxPlayers: max };
}

/**
 * Picks the next eligible host member when the current host leaves or disconnects.
 */
export function pickNextHostCandidate(
  members: CircleMember[],
  excludeMemberId: string
): CircleMember | null {
  const eligible = members
    .filter((m) => m.id !== excludeMemberId && m.status === 'active')
    .sort((a, b) => {
      // Prefer registered users slightly over guests if both are active, then earliest seat
      if (a.isGuest !== b.isGuest) return a.isGuest ? 1 : -1;
      return a.seatIndex - b.seatIndex;
    });
  return eligible[0] || null;
}

/**
 * Returns true if the challenge text passes all safety guidelines.
 */
export function isChallengeTextSafe(text: string): boolean {
  const clean = text.trim();
  if (clean.length < 5 || clean.length > 420) return false;
  return !UNSAFE_CHALLENGE_PATTERNS.some((re) => re.test(clean));
}

/**
 * Validates and sanitizes an AI-generated structured challenge payload.
 */
export function validateChallengePayload(raw: unknown): StructuredChallengeCandidate | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const type = typeof obj.type === 'string' && VALID_TYPES.has(obj.type as CircleChallengeType)
    ? (obj.type as CircleChallengeType)
    : null;
  const intensity = typeof obj.intensity === 'string' && VALID_INTENSITIES.has(obj.intensity as CircleIntensity)
    ? (obj.intensity as CircleIntensity)
    : 'mild';
  const targetType = typeof obj.target_type === 'string' && VALID_TARGETS.has(obj.target_type as 'single' | 'pair' | 'everyone')
    ? (obj.target_type as 'single' | 'pair' | 'everyone')
    : 'single';
  const category = typeof obj.category === 'string' ? obj.category.trim().slice(0, 40) : 'Funny';
  const title = typeof obj.title === 'string' ? obj.title.trim().slice(0, 80) : '';
  const challenge = typeof obj.challenge === 'string' ? obj.challenge.trim().slice(0, 420) : '';
  const estimatedDuration =
    typeof obj.estimated_duration === 'string' && obj.estimated_duration.trim()
      ? obj.estimated_duration.trim().slice(0, 40)
      : '30 sec';
  const requiresAnswer = typeof obj.requires_answer === 'boolean' ? obj.requires_answer : true;

  if (!type || !title || !challenge) return null;
  if (!isChallengeTextSafe(title) || !isChallengeTextSafe(challenge)) return null;

  return {
    type,
    category: category || 'Funny',
    intensity,
    title,
    challenge,
    estimated_duration: estimatedDuration,
    target_type: targetType,
    requires_answer: requiresAnswer,
  };
}

export const BUILTIN_FALLBACK_CHALLENGES: StructuredChallengeCandidate[] = [
  {
    type: 'truth',
    category: 'Funny',
    intensity: 'mild',
    title: 'Most Replayed Song',
    challenge: 'What song would embarrass you the most if the Circle saw how many times you played it this month?',
    estimated_duration: '30 sec',
    target_type: 'single',
    requires_answer: true,
  },
  {
    type: 'truth',
    category: 'Friendship',
    intensity: 'mild',
    title: 'First Vibe Check',
    challenge: 'What was your very first honest impression of the host when you met them?',
    estimated_duration: '45 sec',
    target_type: 'single',
    requires_answer: true,
  },
  {
    type: 'truth',
    category: 'Relationships',
    intensity: 'spicy',
    title: 'Instant Green Flag',
    challenge: 'What small everyday habit makes someone instantly more attractive to you?',
    estimated_duration: '45 sec',
    target_type: 'single',
    requires_answer: true,
  },
  {
    type: 'truth',
    category: 'Confessions',
    intensity: 'spicy',
    title: 'Harmless Plot Twist',
    challenge: 'What is the funniest harmless lie you ever told just to skip an awkward plan?',
    estimated_duration: '45 sec',
    target_type: 'single',
    requires_answer: true,
  },
  {
    type: 'dare',
    category: 'Voice Challenges',
    intensity: 'mild',
    title: 'Movie Trailer Mode',
    challenge: 'Introduce the last snack you ate like you are narrating a summer blockbuster trailer.',
    estimated_duration: '30 sec',
    target_type: 'single',
    requires_answer: false,
  },
  {
    type: 'dare',
    category: 'Social Media',
    intensity: 'mild',
    title: 'Five-Emoji Recap',
    challenge: 'Type exactly five emojis that describe your week — let the Circle guess what happened.',
    estimated_duration: '45 sec',
    target_type: 'single',
    requires_answer: true,
  },
  {
    type: 'dare',
    category: 'Chaotic',
    intensity: 'spicy',
    title: 'Compliment Sprint',
    challenge: 'Give a genuine, oddly specific compliment to two different players in the Circle right now.',
    estimated_duration: '45 sec',
    target_type: 'single',
    requires_answer: true,
  },
  {
    type: 'group_challenge',
    category: 'Group Challenges',
    intensity: 'mild',
    title: 'Two-Word Mood',
    challenge: 'Everyone in the Circle submits exactly two words describing their energy tonight.',
    estimated_duration: '45 sec',
    target_type: 'everyone',
    requires_answer: true,
  },
  {
    type: 'hot_seat',
    category: 'Deep & Emotional',
    intensity: 'spicy',
    title: 'Plot Twist Advice',
    challenge: 'What is one piece of honest advice you wish everyone in this Circle actually heard sooner?',
    estimated_duration: '60 sec',
    target_type: 'single',
    requires_answer: true,
  },
];

/**
 * Selects a non-repeating safe fallback challenge matching requested type/intensity when possible.
 */
export function pickFallbackChallenge(
  options: {
    type?: CircleChallengeType;
    intensity?: CircleIntensity;
    avoidTexts?: string[];
  } = {},
  pool: StructuredChallengeCandidate[] = BUILTIN_FALLBACK_CHALLENGES
): StructuredChallengeCandidate {
  const avoid = new Set((options.avoidTexts || []).map((t) => t.toLowerCase().trim()));
  const fresh = pool.filter((item) => !avoid.has(item.challenge.toLowerCase().trim()));
  const candidates = fresh.length > 0 ? fresh : pool;

  const exact = candidates.filter(
    (item) =>
      (!options.type || item.type === options.type) &&
      (!options.intensity || item.intensity === options.intensity)
  );
  if (exact.length > 0) {
    return exact[Math.floor(Math.random() * exact.length)];
  }
  const byType = options.type ? candidates.filter((item) => item.type === options.type) : [];
  if (byType.length > 0) {
    return byType[Math.floor(Math.random() * byType.length)];
  }
  return candidates[Math.floor(Math.random() * candidates.length)] || BUILTIN_FALLBACK_CHALLENGES[0];
}
