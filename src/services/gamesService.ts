import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type {
  DailyChallenge,
  DailyGameType,
  DiscoverFeed,
  DiscoverFilterType,
  GameAccentColor,
  GameContentType,
  GameReport,
  GuessCategory,
  HotSeatAnswer,
  HotSeatCategory,
  HotSeatSession,
  MessageGuess,
  MessageRevealStatus,
  PersonalityQuiz,
  PollCategory,
  QuizAttempt,
  RatingResponse,
  RatingSession,
  SentenceCategory,
  SentencePrompt,
  SentenceResponse,
  ThisOrThatPoll,
  UserAchievement,
  UserStreak,
} from '../types/games';

async function getAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (isSupabaseConfigured) {
    const { data } = await supabase.auth.getSession();
    if (data.session?.access_token) {
      headers.Authorization = `Bearer ${data.session.access_token}`;
    }
  }
  return headers;
}

export function getOrCreateVoterToken(): string {
  const key = 'hushdrop_voter_id';
  try {
    const existing = localStorage.getItem(key);
    if (existing && existing.length >= 16) return existing;
    const next =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `v_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
    localStorage.setItem(key, next);
    return next;
  } catch {
    return `v_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  }
}

async function apiJson<T>(
  url: string,
  options: { method?: 'GET' | 'POST' | 'DELETE'; body?: Record<string, unknown>; auth?: boolean } = {}
): Promise<T> {
  const headers = options.auth ? await getAuthHeaders() : { 'Content-Type': 'application/json' };
  const res = await fetch(url, {
    method: options.method || 'GET',
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string; migrationRequired?: boolean };
  if (!res.ok) {
    const err = new Error(data.error || 'Request failed. Please try again.') as Error & {
      status?: number;
      migrationRequired?: boolean;
      payload?: unknown;
    };
    err.status = res.status;
    err.migrationRequired = Boolean(data.migrationRequired);
    err.payload = data;
    throw err;
  }
  return data;
}

function mapHotSeat(row: Record<string, unknown>): HotSeatSession & { answers?: HotSeatAnswer[] } {
  const rawAns = Array.isArray(row.hot_seat_answers) ? row.hot_seat_answers : [];
  return {
    id: String(row.id || ''),
    ownerId: String(row.owner_id || ''),
    ownerUsername: String(row.owner_username || ''),
    shareCode: String(row.share_code || ''),
    title: String(row.title || ''),
    category: (row.category as HotSeatCategory) || 'spicy',
    questionText: String(row.question_text || ''),
    isPublic: Boolean(row.is_public),
    isActive: row.is_active !== false,
    isDaily: Boolean(row.is_daily),
    answerCount: Number(row.answer_count || 0),
    createdAt: new Date(String(row.created_at || Date.now())),
    answers: rawAns.map((a: Record<string, unknown>) => ({
      id: String(a.id || ''),
      sessionId: String(a.session_id || ''),
      answerText: String(a.answer_text || ''),
      isReported: Boolean(a.is_reported),
      status: (a.status as 'active' | 'flagged' | 'removed') || 'active',
      createdAt: new Date(String(a.created_at || Date.now())),
    })),
  };
}

function mapPoll(row: Record<string, unknown>): ThisOrThatPoll {
  const rawOpts = Array.isArray(row.options)
    ? row.options
    : Array.isArray(row.poll_options)
      ? row.poll_options
      : [];
  return {
    id: String(row.id || ''),
    ownerId: String(row.owner_id || ''),
    ownerUsername: String(row.owner_username || ''),
    shareCode: String(row.share_code || ''),
    question: String(row.question || ''),
    category: (row.category as PollCategory) || 'life',
    isPublic: Boolean(row.is_public),
    isActive: row.is_active !== false,
    totalVotes: Number(row.total_votes || 0),
    options: rawOpts.map((o: Record<string, unknown>) => ({
      id: String(o.id || ''),
      pollId: String(o.poll_id || ''),
      label: String(o.label || ''),
      emoji: String(o.emoji || ''),
      sortOrder: Number(o.sort_order || 0),
      voteCount: Number(o.vote_count || 0),
      percentage: Number(o.percentage || 0),
    })),
    createdAt: new Date(String(row.created_at || Date.now())),
  };
}

function mapSentence(row: Record<string, unknown>): SentencePrompt & { responses?: SentenceResponse[] } {
  const rawRes = Array.isArray(row.sentence_responses) ? row.sentence_responses : [];
  return {
    id: String(row.id || ''),
    ownerId: String(row.owner_id || ''),
    ownerUsername: String(row.owner_username || ''),
    shareCode: String(row.share_code || ''),
    promptText: String(row.prompt_text || ''),
    category: (row.category as SentenceCategory) || 'friends',
    isPublic: Boolean(row.is_public),
    isActive: row.is_active !== false,
    responseCount: Number(row.response_count || 0),
    createdAt: new Date(String(row.created_at || Date.now())),
    responses: rawRes.map((r: Record<string, unknown>) => ({
      id: String(r.id || ''),
      promptId: String(r.prompt_id || ''),
      completionText: String(r.completion_text || ''),
      isReported: Boolean(r.is_reported),
      status: (r.status as 'active' | 'flagged' | 'removed') || 'active',
      createdAt: new Date(String(r.created_at || Date.now())),
    })),
  };
}

function mapQuiz(row: Record<string, unknown>): PersonalityQuiz & { attempts?: QuizAttempt[] } {
  const rawQs = Array.isArray(row.questions) ? row.questions : [];
  const rawAtt = Array.isArray(row.quiz_attempts) ? row.quiz_attempts : [];
  return {
    id: String(row.id || ''),
    ownerId: String(row.owner_id || ''),
    ownerUsername: String(row.owner_username || ''),
    shareCode: String(row.share_code || ''),
    title: String(row.title || ''),
    description: String(row.description || ''),
    showParticipantNames: row.show_participant_names !== false,
    isPublic: Boolean(row.is_public),
    isActive: row.is_active !== false,
    attemptCount: Number(row.attempt_count || 0),
    questions: rawQs.map((q: Record<string, unknown>) => ({
      id: String(q.id || ''),
      quizId: String(q.quiz_id || ''),
      questionText: String(q.question_text || ''),
      sortOrder: Number(q.sort_order || 0),
      options: (Array.isArray(q.options) ? q.options : []).map((o: Record<string, unknown>) => ({
        id: String(o.id || ''),
        questionId: String(o.question_id || ''),
        optionText: String(o.option_text || ''),
        sortOrder: Number(o.sort_order || 0),
      })),
    })),
    attempts: rawAtt.map((a: Record<string, unknown>) => ({
      id: String(a.id || ''),
      quizId: String(row.id || ''),
      participantName: String(a.participant_name || 'Anonymous Friend'),
      score: Number(a.score || 0),
      totalQuestions: Number(a.total_questions || 0),
      percentage: Number(a.percentage || 0),
      createdAt: new Date(String(a.created_at || Date.now())),
    })),
    createdAt: new Date(String(row.created_at || Date.now())),
  };
}

function mapRating(row: Record<string, unknown>): RatingSession & { responses?: RatingResponse[] } {
  const rawRes = Array.isArray(row.rating_responses) ? row.rating_responses : [];
  return {
    id: String(row.id || ''),
    ownerId: String(row.owner_id || ''),
    ownerUsername: String(row.owner_username || ''),
    shareCode: String(row.share_code || ''),
    title: String(row.title || ''),
    categories: Array.isArray(row.categories) ? (row.categories as string[]) : [],
    isPublic: Boolean(row.is_public),
    isActive: row.is_active !== false,
    responseCount: Number(row.response_count || 0),
    averageOverall: Number(row.averageOverall || 0),
    categoryAverages: (row.categoryAverages as Record<string, number>) || {},
    responses: rawRes.map((r: Record<string, unknown>) => ({
      id: String(r.id || ''),
      sessionId: String(row.id || ''),
      scores: (r.scores as Record<string, number>) || {},
      averageScore: Number(r.average_score || 0),
      complimentNote: String(r.compliment_note || ''),
      isReported: Boolean(r.is_reported),
      status: (r.status as 'active' | 'flagged' | 'removed') || 'active',
      createdAt: new Date(String(r.created_at || Date.now())),
    })),
    createdAt: new Date(String(row.created_at || Date.now())),
  };
}

function mapDaily(row: Record<string, unknown>): DailyChallenge {
  return {
    id: String(row.id || ''),
    challengeDate: String(row.challenge_date || ''),
    dayOfWeek: String(row.day_of_week || ''),
    gameType: (row.game_type as DailyGameType) || 'hot_seat',
    title: String(row.title || ''),
    description: String(row.description || ''),
    promptText: String(row.prompt_text || ''),
    accentColor: (row.accent_color as GameAccentColor) || 'violet',
    shareCode: String(row.share_code || ''),
    isActive: row.is_active !== false,
    participationCount: Number(row.participation_count || 0),
    hasParticipated: Boolean(row.hasParticipated),
  };
}

// Discover
export async function fetchDiscoverFeed(
  query = '',
  type: DiscoverFilterType = 'all'
): Promise<DiscoverFeed> {
  const params = new URLSearchParams();
  if (query.trim()) params.set('q', query.trim());
  if (type !== 'all') params.set('type', type);
  const qs = params.toString() ? `?${params.toString()}` : '';
  const data = await apiJson<Record<string, unknown>>(`/api/social/discover${qs}`);
  return {
    dailyDrop: data.dailyDrop ? mapDaily(data.dailyDrop as Record<string, unknown>) : null,
    hotSeats: ((data.hotSeats as Record<string, unknown>[]) || []).map(mapHotSeat),
    polls: ((data.polls as Record<string, unknown>[]) || []).map(mapPoll),
    sentences: ((data.sentences as Record<string, unknown>[]) || []).map(mapSentence),
    quizzes: ((data.quizzes as Record<string, unknown>[]) || []).map(mapQuiz),
    ratings: ((data.ratings as Record<string, unknown>[]) || []).map(mapRating),
    activeType: (data.activeType as DiscoverFilterType) || type,
    migrationRequired: Boolean(data.migrationRequired),
  };
}

// Guess Who?
export async function fetchMessageGuesses(
  messageId: string
): Promise<{ guesses: MessageGuess[]; reveal: MessageRevealStatus }> {
  const data = await apiJson<{
    guesses: Record<string, unknown>[];
    reveal: { hasReveal: boolean; revealedName?: string; revealedHint?: string; revealedAt?: string };
  }>(`/api/social/messages/${messageId}/guesses`, { auth: true });
  return {
    guesses: (data.guesses || []).map((g) => ({
      id: String(g.id || ''),
      messageId: String(g.message_id || ''),
      guessCategory: (g.guess_category as GuessCategory) || 'close_friend',
      suspectNote: String(g.suspect_note || ''),
      createdAt: new Date(String(g.created_at || Date.now())),
    })),
    reveal: {
      hasReveal: Boolean(data.reveal?.hasReveal),
      revealedName: data.reveal?.revealedName,
      revealedHint: data.reveal?.revealedHint,
      revealedAt: data.reveal?.revealedAt ? new Date(data.reveal.revealedAt) : undefined,
    },
  };
}

export async function submitMessageGuess(
  messageId: string,
  guessCategory: GuessCategory,
  suspectNote: string
): Promise<{ guess: MessageGuess; unlocked: string[] }> {
  const data = await apiJson<{ guess: Record<string, unknown>; unlocked?: string[] }>(
    `/api/social/messages/${messageId}/guess`,
    { method: 'POST', auth: true, body: { guessCategory, suspectNote } }
  );
  return {
    guess: {
      id: String(data.guess.id || ''),
      messageId: String(data.guess.message_id || ''),
      guessCategory: (data.guess.guess_category as GuessCategory) || guessCategory,
      suspectNote: String(data.guess.suspect_note || ''),
      createdAt: new Date(String(data.guess.created_at || Date.now())),
    },
    unlocked: data.unlocked || [],
  };
}

// Hot Seat
export async function listMyHotSeats() {
  const data = await apiJson<{ sessions: Record<string, unknown>[] }>('/api/social/hot-seat/mine', {
    auth: true,
  });
  return (data.sessions || []).map(mapHotSeat);
}

export async function createHotSeat(input: {
  title: string;
  questionText: string;
  category: HotSeatCategory;
  isPublic?: boolean;
}) {
  const data = await apiJson<{ session: Record<string, unknown>; unlocked?: string[] }>(
    '/api/social/hot-seat',
    { method: 'POST', auth: true, body: input }
  );
  return { session: mapHotSeat(data.session), unlocked: data.unlocked || [] };
}

export async function fetchPublicHotSeat(shareCode: string) {
  const data = await apiJson<{ session: Record<string, unknown> }>(`/api/social/hot-seat/${shareCode}`);
  return mapHotSeat(data.session);
}

export async function submitHotSeatAnswer(shareCode: string, answerText: string, honeypot = '') {
  return apiJson<{ ok: boolean; id: string }>(`/api/social/hot-seat/${shareCode}/answer`, {
    method: 'POST',
    body: { answerText, website: honeypot },
  });
}

export async function deleteHotSeatAnswer(answerId: string) {
  return apiJson<{ ok: boolean }>(`/api/social/hot-seat-answers/${answerId}`, {
    method: 'DELETE',
    auth: true,
  });
}

// This or That Polls
export async function listPolls(mine = false) {
  const data = await apiJson<{ polls: Record<string, unknown>[] }>(
    `/api/social/polls${mine ? '?mine=true' : ''}`,
    { auth: mine }
  );
  return (data.polls || []).map(mapPoll);
}

export async function createPoll(input: {
  question: string;
  optionA: string;
  emojiA: string;
  optionB: string;
  emojiB: string;
  category: PollCategory;
  isPublic?: boolean;
}) {
  const data = await apiJson<{ poll: Record<string, unknown>; unlocked?: string[] }>(
    '/api/social/polls',
    { method: 'POST', auth: true, body: input }
  );
  return { poll: mapPoll(data.poll), unlocked: data.unlocked || [] };
}

export async function fetchPublicPoll(shareCode: string) {
  const data = await apiJson<{ poll: Record<string, unknown> }>(`/api/social/polls/${shareCode}`);
  return mapPoll(data.poll);
}

export async function voteOnPoll(shareCode: string, optionId: string) {
  const res = await fetch(`/api/social/polls/${shareCode}/vote`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ optionId, voterToken: getOrCreateVoterToken() }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    error?: string;
    alreadyVoted?: boolean;
    totalVotes?: number;
    votedOptionId?: string;
    options?: Record<string, unknown>[];
  };
  if (!res.ok && !data.alreadyVoted) {
    throw new Error(data.error || 'Could not record vote.');
  }
  return {
    alreadyVoted: Boolean(data.alreadyVoted),
    totalVotes: Number(data.totalVotes || 0),
    votedOptionId: data.votedOptionId || optionId,
    options: (data.options || []).map((o) => ({
      id: String(o.id || ''),
      pollId: String(o.poll_id || ''),
      label: String(o.label || ''),
      emoji: String(o.emoji || ''),
      sortOrder: Number(o.sort_order || 0),
      voteCount: Number(o.vote_count || 0),
      percentage: Number(o.percentage || 0),
    })),
  };
}

// Complete the Sentence
export async function listMySentencePrompts() {
  const data = await apiJson<{ prompts: Record<string, unknown>[] }>('/api/social/sentences/mine', {
    auth: true,
  });
  return (data.prompts || []).map(mapSentence);
}

export async function createSentencePrompt(input: {
  promptText: string;
  category: SentenceCategory;
  isPublic?: boolean;
}) {
  const data = await apiJson<{ prompt: Record<string, unknown>; unlocked?: string[] }>(
    '/api/social/sentences',
    { method: 'POST', auth: true, body: input }
  );
  return { prompt: mapSentence(data.prompt), unlocked: data.unlocked || [] };
}

export async function fetchPublicSentencePrompt(shareCode: string) {
  const data = await apiJson<{ prompt: Record<string, unknown> }>(`/api/social/sentences/${shareCode}`);
  return mapSentence(data.prompt);
}

export async function submitSentenceCompletion(shareCode: string, completionText: string, honeypot = '') {
  return apiJson<{ ok: boolean; id: string }>(`/api/social/sentences/${shareCode}/respond`, {
    method: 'POST',
    body: { completionText, website: honeypot },
  });
}

export async function deleteSentenceResponse(responseId: string) {
  return apiJson<{ ok: boolean }>(`/api/social/sentence-responses/${responseId}`, {
    method: 'DELETE',
    auth: true,
  });
}

// Who Knows Me Better? Quizzes
export async function listMyQuizzes() {
  const data = await apiJson<{ quizzes: Record<string, unknown>[] }>('/api/social/quizzes/mine', {
    auth: true,
  });
  return (data.quizzes || []).map(mapQuiz);
}

export async function createQuiz(input: {
  title: string;
  description?: string;
  showParticipantNames: boolean;
  questions: Array<{ questionText: string; options: string[]; correctIndex: number }>;
}) {
  const data = await apiJson<{ quiz: Record<string, unknown>; unlocked?: string[] }>(
    '/api/social/quizzes',
    { method: 'POST', auth: true, body: input }
  );
  return { quiz: mapQuiz(data.quiz), unlocked: data.unlocked || [] };
}

export async function fetchPublicQuiz(shareCode: string) {
  const data = await apiJson<{
    quiz: Record<string, unknown>;
    leaderboard: Record<string, unknown>[];
  }>(`/api/social/quizzes/${shareCode}`);
  return {
    quiz: mapQuiz(data.quiz),
    leaderboard: (data.leaderboard || []).map((a) => ({
      id: String(a.id || ''),
      quizId: String(data.quiz.id || ''),
      participantName: String(a.participant_name || 'Anonymous Friend'),
      score: Number(a.score || 0),
      totalQuestions: Number(a.total_questions || 0),
      percentage: Number(a.percentage || 0),
      createdAt: new Date(String(a.created_at || Date.now())),
    })),
  };
}

export async function submitQuizAttempt(
  shareCode: string,
  participantName: string,
  answers: Array<{ questionId: string; optionId: string }>
) {
  const data = await apiJson<{ attempt: Record<string, unknown> }>(
    `/api/social/quizzes/${shareCode}/submit`,
    { method: 'POST', body: { participantName, answers } }
  );
  const a = data.attempt;
  return {
    id: String(a.id || ''),
    participantName: String(a.participant_name || 'Anonymous Friend'),
    score: Number(a.score || 0),
    totalQuestions: Number(a.total_questions || 0),
    percentage: Number(a.percentage || 0),
    createdAt: new Date(String(a.created_at || Date.now())),
  };
}

// Rate Me
export async function listMyRatingSessions() {
  const data = await apiJson<{ sessions: Record<string, unknown>[] }>('/api/social/ratings/mine', {
    auth: true,
  });
  return (data.sessions || []).map(mapRating);
}

export async function createRatingSession(input: { title: string; categories: string[] }) {
  const data = await apiJson<{ session: Record<string, unknown>; unlocked?: string[] }>(
    '/api/social/ratings',
    { method: 'POST', auth: true, body: input }
  );
  return { session: mapRating(data.session), unlocked: data.unlocked || [] };
}

export async function fetchPublicRatingSession(shareCode: string) {
  const data = await apiJson<{ session: Record<string, unknown> }>(`/api/social/ratings/${shareCode}`);
  return mapRating(data.session);
}

export async function submitRatingResponse(
  shareCode: string,
  scores: Record<string, number>,
  complimentNote = '',
  honeypot = ''
) {
  return apiJson<{ ok: boolean; averageScore: number }>(`/api/social/ratings/${shareCode}/submit`, {
    method: 'POST',
    body: {
      scores,
      complimentNote,
      voterToken: getOrCreateVoterToken(),
      website: honeypot,
    },
  });
}

// Daily Drop
export async function fetchDailyDrop(): Promise<{
  today: DailyChallenge | null;
  history: DailyChallenge[];
  migrationRequired?: boolean;
}> {
  const data = await apiJson<{
    today: Record<string, unknown> | null;
    history: Record<string, unknown>[];
    migrationRequired?: boolean;
  }>('/api/social/daily-drop', { auth: true });
  return {
    today: data.today ? mapDaily(data.today) : null,
    history: (data.history || []).map(mapDaily),
    migrationRequired: data.migrationRequired,
  };
}

export async function joinDailyDrop(challengeId: string, responseText = '') {
  return apiJson<{ ok: boolean; alreadyJoined?: boolean; unlocked?: string[] }>(
    `/api/social/daily-drop/${challengeId}/join`,
    { method: 'POST', auth: true, body: { responseText } }
  );
}

// Streaks & Achievements
export async function fetchUserProgress(): Promise<{
  streak: UserStreak | null;
  achievements: UserAchievement[];
  migrationRequired?: boolean;
}> {
  const data = await apiJson<{
    streak: Record<string, unknown> | null;
    achievements: Record<string, unknown>[];
    migrationRequired?: boolean;
  }>('/api/social/progress', { auth: true });
  return {
    streak: data.streak
      ? {
          userId: String(data.streak.user_id || ''),
          currentStreak: Number(data.streak.current_streak || 0),
          longestStreak: Number(data.streak.longest_streak || 0),
          lastActiveDate: (data.streak.last_active_date as string) || null,
          totalChallengesCompleted: Number(data.streak.total_challenges_completed || 0),
          hotSeatCount: Number(data.streak.hot_seat_count || 0),
          quizzesCreated: Number(data.streak.quizzes_created || 0),
          pollsCreated: Number(data.streak.polls_created || 0),
          sentencesCreated: Number(data.streak.sentences_created || 0),
          ratingsCreated: Number(data.streak.ratings_created || 0),
          guessesMade: Number(data.streak.guesses_made || 0),
        }
      : null,
    achievements: (data.achievements || []).map((a) => ({
      id: String(a.id || ''),
      badgeKey: String(a.badge_key || ''),
      title: String(a.title || ''),
      description: String(a.description || ''),
      unlockedTheme: typeof a.unlocked_theme === 'string' ? a.unlocked_theme : null,
      unlockedAt: new Date(String(a.unlocked_at || Date.now())),
    })),
    migrationRequired: data.migrationRequired,
  };
}

// Game Moderation Reports
export async function submitGameReport(input: {
  contentType: GameContentType;
  contentId: string;
  reason: string;
  details?: string;
}) {
  return apiJson<{ ok: boolean }>('/api/social/report', {
    method: 'POST',
    auth: true,
    body: input,
  });
}

// Admin Daily Drop & Game Reports
export async function adminListDailyChallenges() {
  const data = await apiJson<{ challenges: Record<string, unknown>[] }>('/api/social/admin', {
    method: 'POST',
    auth: true,
    body: { action: 'list-daily' },
  });
  return (data.challenges || []).map(mapDaily);
}

export async function adminSaveDailyChallenge(input: {
  challengeDate: string;
  gameType: DailyGameType;
  title: string;
  description: string;
  promptText: string;
  accentColor: GameAccentColor;
  isActive?: boolean;
}) {
  return apiJson<{ ok: boolean; challenge: Record<string, unknown> }>('/api/social/admin', {
    method: 'POST',
    auth: true,
    body: { action: 'save-daily', ...input },
  });
}

export async function adminListGameReports(): Promise<GameReport[]> {
  const data = await apiJson<{ reports: Record<string, unknown>[] }>('/api/social/admin', {
    method: 'POST',
    auth: true,
    body: { action: 'list-game-reports' },
  });
  return (data.reports || []).map((r) => ({
    id: String(r.id || ''),
    contentType: r.content_type as GameContentType,
    contentId: String(r.content_id || ''),
    reason: String(r.reason || ''),
    details: String(r.details || ''),
    status: (r.status as GameReport['status']) || 'open',
    createdAt: new Date(String(r.created_at || Date.now())),
  }));
}

export async function adminUpdateGameReport(reportId: string, status: GameReport['status']) {
  return apiJson<{ ok: boolean }>('/api/social/admin', {
    method: 'POST',
    auth: true,
    body: { action: 'update-game-report', reportId, status },
  });
}
