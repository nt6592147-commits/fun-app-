import type {
  DailyGameType,
  GuessCategory,
  HotSeatCategory,
  PollCategory,
  SentenceCategory,
} from '../types/games';

// =============================================================================
// 1. Guess Who? Categories (purely playful — never claims sender identity)
// =============================================================================
export const GUESS_CATEGORIES: ReadonlyArray<{
  id: GuessCategory;
  label: string;
  emoji: string;
  description: string;
}> = [
  { id: 'school', label: 'Someone from school', emoji: '🎓', description: 'A classmate or campus friend.' },
  { id: 'work', label: 'Someone from work', emoji: '💼', description: 'A teammate or coworker.' },
  { id: 'close_friend', label: 'A close friend', emoji: '🤝', description: 'Someone in your inner circle.' },
  { id: 'secret_crush', label: 'Someone who secretly likes me', emoji: '💘', description: 'A secret admirer shooting their shot.' },
  { id: 'old_friend', label: "Someone I haven't spoken to in a while", emoji: '🕰️', description: 'Someone checking back in from the past.' },
  { id: 'neighbourhood', label: 'Someone from my neighbourhood', emoji: '📍', description: 'Someone who lives nearby.' },
];

export const VALID_GUESS_CATEGORY_SET = new Set<string>(GUESS_CATEGORIES.map((c) => c.id));

// =============================================================================
// 2. Hot Seat Curated Starter Prompts (for quick random generation)
// =============================================================================
export const HOT_SEAT_CATEGORIES: ReadonlyArray<{ id: HotSeatCategory; label: string }> = [
  { id: 'spicy', label: 'Spicy' },
  { id: 'relationships', label: 'Relationships' },
  { id: 'confessions', label: 'Confessions' },
  { id: 'deep', label: 'Deep' },
  { id: 'funny', label: 'Funny' },
  { id: 'daily', label: 'Daily' },
];

export const HOT_SEAT_STARTER_QUESTIONS: ReadonlyArray<{
  category: HotSeatCategory;
  text: string;
}> = [
  { category: 'relationships', text: "What's your biggest relationship red flag?" },
  { category: 'confessions', text: "What's something you've never told anyone?" },
  { category: 'relationships', text: 'Who was your last crush?' },
  { category: 'deep', text: "What's your biggest regret?" },
  { category: 'deep', text: "What's one thing people misunderstand about you?" },
  { category: 'spicy', text: "Have you ever had feelings for a friend's partner?" },
  { category: 'funny', text: "What's your most embarrassing moment?" },
  { category: 'spicy', text: 'What is a secret opinion you only admit anonymously?' },
  { category: 'relationships', text: 'Do you think exes can stay genuinely good friends?' },
  { category: 'confessions', text: 'What is the wildest excuse you used to cancel plans?' },
  { category: 'funny', text: 'What song do you secretly love but never play out loud?' },
  { category: 'deep', text: 'What advice would you give yourself three years ago?' },
  { category: 'daily', text: 'If your week had a movie title, what would it be?' },
  { category: 'spicy', text: 'What instantly makes you lose respect for someone?' },
  { category: 'funny', text: 'What is the funniest rumor you have ever heard about yourself?' },
];

export function pickRandomHotSeatQuestion(
  category?: HotSeatCategory | 'all',
  excludeText?: string,
  randomFn: () => number = Math.random
): { category: HotSeatCategory; text: string } {
  const pool = HOT_SEAT_STARTER_QUESTIONS.filter(
    (q) =>
      (!category || category === 'all' || q.category === category) &&
      q.text !== excludeText
  );
  const safePool = pool.length > 0 ? pool : HOT_SEAT_STARTER_QUESTIONS;
  const idx = Math.floor(randomFn() * safePool.length) % safePool.length;
  return safePool[Math.max(0, idx)];
}

// =============================================================================
// 3. This or That Starters & Percentage Calculations
// =============================================================================
export const POLL_CATEGORIES: ReadonlyArray<{ id: PollCategory; label: string }> = [
  { id: 'love', label: 'Love' },
  { id: 'money', label: 'Money' },
  { id: 'friendship', label: 'Friendship' },
  { id: 'life', label: 'Life' },
  { id: 'fun', label: 'Fun' },
  { id: 'chaos', label: 'Hot Takes' },
];

export const THIS_OR_THAT_STARTERS: ReadonlyArray<{
  question: string;
  optionA: string;
  emojiA: string;
  optionB: string;
  emojiB: string;
  category: PollCategory;
}> = [
  { question: 'Love vs Money', optionA: 'Love', emojiA: '❤️', optionB: 'Money', emojiB: '💰', category: 'love' },
  { question: 'Calling vs Texting', optionA: 'Calling', emojiA: '📞', optionB: 'Texting', emojiB: '💬', category: 'friendship' },
  { question: 'Loyalty vs Honesty', optionA: 'Loyalty', emojiA: '🛡️', optionB: 'Honesty', emojiB: '💎', category: 'friendship' },
  { question: 'Beauty vs Intelligence', optionA: 'Beauty', emojiA: '✨', optionB: 'Intelligence', emojiB: '🧠', category: 'life' },
  { question: 'Rich but lonely vs Poor but happy', optionA: 'Rich but lonely', emojiA: '🏦', optionB: 'Poor but happy', emojiB: '😊', category: 'money' },
  { question: 'Read minds vs See the future', optionA: 'Read minds', emojiA: '🔮', optionB: 'See the future', emojiB: '⏳', category: 'fun' },
  { question: 'Forgive & forget vs Cut them off', optionA: 'Forgive & forget', emojiA: '🕊️', optionB: 'Cut them off', emojiB: '✂️', category: 'chaos' },
];

export function computePollPercentages(voteCounts: number[]): { total: number; percentages: number[] } {
  const safeCounts = voteCounts.map((c) => Math.max(0, Math.floor(Number(c) || 0)));
  const total = safeCounts.reduce((acc, n) => acc + n, 0);
  if (total === 0) {
    return { total: 0, percentages: safeCounts.map(() => 0) };
  }
  const exact = safeCounts.map((c) => (c / total) * 100);
  const rounded = exact.map((p) => Math.floor(p));
  let remainder = 100 - rounded.reduce((a, b) => a + b, 0);
  const byFraction = exact
    .map((p, idx) => ({ idx, frac: p - Math.floor(p) }))
    .sort((a, b) => b.frac - a.frac);
  for (let i = 0; i < byFraction.length && remainder > 0; i += 1) {
    rounded[byFraction[i].idx] += 1;
    remainder -= 1;
  }
  return { total, percentages: rounded };
}

// =============================================================================
// 4. Complete the Sentence Templates
// =============================================================================
export const SENTENCE_CATEGORIES: ReadonlyArray<{ id: SentenceCategory; label: string }> = [
  { id: 'friends', label: 'Friends' },
  { id: 'honesty', label: 'Honesty' },
  { id: 'funny', label: 'Funny' },
  { id: 'relationships', label: 'Love' },
  { id: 'future', label: 'Future' },
];

export function buildSentenceTemplates(name: string): ReadonlyArray<{
  category: SentenceCategory;
  text: string;
}> {
  const clean = name.trim().replace(/^@+/, '') || 'Me';
  return [
    { category: 'honesty', text: `${clean} would be happier if they...` },
    { category: 'honesty', text: `One thing I wish ${clean} knew is...` },
    { category: 'friends', text: `${clean}'s biggest weakness is...` },
    { category: 'relationships', text: `If I could tell ${clean} one thing, it would be...` },
    { category: 'funny', text: `The funniest thing about ${clean} is...` },
    { category: 'future', text: `In five years, ${clean} will probably be...` },
    { category: 'friends', text: `${clean} always makes me smile when...` },
    { category: 'funny', text: `If ${clean} were a movie character, they would be...` },
  ];
}

// =============================================================================
// 5. Who Knows Me Better? Quiz Templates & Pure Scoring
// =============================================================================
export interface QuizTemplateQuestion {
  questionText: string;
  options: string[];
}

export const QUIZ_TEMPLATES: ReadonlyArray<{
  id: string;
  label: string;
  titleSuffix: string;
  questions: QuizTemplateQuestion[];
}> = [
  {
    id: 'classic',
    label: 'Classic Favorites',
    titleSuffix: 'How well do you know me?',
    questions: [
      { questionText: "What's my favourite food?", options: ['Jollof rice / Rice', 'Pizza', 'Burgers', 'Pasta'] },
      { questionText: "What's my biggest dream?", options: ['Travel the world', 'Build a business', 'Master my craft', 'Own my dream home'] },
      { questionText: "What's my favourite football club?", options: ['Arsenal', 'Barcelona', 'Real Madrid', 'Man United'] },
      { questionText: "What's my favourite movie genre?", options: ['Comedy', 'Action', 'Thriller', 'Romance'] },
      { questionText: "What's something I cannot live without?", options: ['Music', 'My phone', 'Coffee / Tea', 'Good sleep'] },
    ],
  },
  {
    id: 'vibes',
    label: 'Everyday Vibes',
    titleSuffix: 'Do you actually know my vibe?',
    questions: [
      { questionText: 'My ideal weekend looks like...', options: ['Sleeping all day', 'Out with friends', 'Gaming / movies', 'Working on goals'] },
      { questionText: 'When I get stressed, I usually...', options: ['Go quiet', 'Listen to music', 'Vent to a friend', 'Eat comfort food'] },
      { questionText: 'My biggest pet peeve is...', options: ['Being late', 'Loud chewing', 'Slow replies', 'Fake energy'] },
      { questionText: 'Late night snack I always crave?', options: ['Fries', 'Noodles', 'Ice cream', 'Wings'] },
      { questionText: 'Which app do I open first every morning?', options: ['WhatsApp', 'TikTok', 'Instagram', 'X / Twitter'] },
    ],
  },
];

export function scoreQuizAttempt(
  correctByQuestionId: Map<string, string>,
  submittedAnswers: ReadonlyArray<{ questionId: string; optionId: string }>
): {
  score: number;
  totalQuestions: number;
  percentage: number;
  graded: Array<{ questionId: string; optionId: string; isCorrect: boolean }>;
} {
  const totalQuestions = correctByQuestionId.size;
  if (totalQuestions === 0) {
    return { score: 0, totalQuestions: 0, percentage: 0, graded: [] };
  }
  const seen = new Set<string>();
  const graded: Array<{ questionId: string; optionId: string; isCorrect: boolean }> = [];
  let score = 0;

  for (const ans of submittedAnswers) {
    if (seen.has(ans.questionId)) continue;
    const expected = correctByQuestionId.get(ans.questionId);
    if (!expected) continue;
    seen.add(ans.questionId);
    const isCorrect = ans.optionId === expected;
    if (isCorrect) score += 1;
    graded.push({ questionId: ans.questionId, optionId: ans.optionId, isCorrect });
  }

  const percentage = Math.round((score / totalQuestions) * 100);
  return { score, totalQuestions, percentage, graded };
}

export function sortLeaderboard<T extends { score: number; createdAt: Date | string }>(attempts: T[]): T[] {
  return [...attempts].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
  });
}

// =============================================================================
// 6. Rate Me Categories (strictly positive & respectful — no body-shaming!)
// =============================================================================
export const DEFAULT_RATING_CATEGORIES: readonly string[] = [
  'Sense of humour',
  'Intelligence',
  'Friendliness',
  'Dressing',
  'Confidence',
  'Communication',
  'Relationship compatibility',
];

export function computeRatingStats(
  responses: ReadonlyArray<{ scores: Record<string, number> }>,
  categories: readonly string[]
): { averageOverall: number; categoryAverages: Record<string, number>; count: number } {
  if (responses.length === 0 || categories.length === 0) {
    return { averageOverall: 0, categoryAverages: {}, count: 0 };
  }
  const categoryAverages: Record<string, number> = {};
  let totalSum = 0;
  let totalCount = 0;

  for (const cat of categories) {
    let sum = 0;
    let cnt = 0;
    for (const r of responses) {
      const val = Number(r.scores?.[cat]);
      if (Number.isFinite(val) && val >= 1 && val <= 10) {
        sum += val;
        cnt += 1;
      }
    }
    const avg = cnt > 0 ? Math.round((sum / cnt) * 10) / 10 : 0;
    categoryAverages[cat] = avg;
    totalSum += sum;
    totalCount += cnt;
  }

  const averageOverall = totalCount > 0 ? Math.round((totalSum / totalCount) * 10) / 10 : 0;
  return { averageOverall, categoryAverages, count: responses.length };
}

export function clampRatingScore(value: unknown): number | null {
  const num = Number(value);
  if (!Number.isFinite(num)) return null;
  const rounded = Math.round(num);
  if (rounded < 1 || rounded > 10) return null;
  return rounded;
}

// =============================================================================
// 7. Daily Whisper Schedule & Countdown Math
// =============================================================================
export const WEEKLY_DAILY_DROPS: Record<
  number,
  { day: string; gameType: DailyGameType; title: string; route: string }
> = {
  1: { day: 'Monday', gameType: 'confession', title: 'Confession Monday', route: '/games/hot-seat' },
  2: { day: 'Tuesday', gameType: 'truth_or_dare', title: 'Truth or Dare', route: '/games/hot-seat' },
  3: { day: 'Wednesday', gameType: 'quiz', title: 'Who Knows Me Better?', route: '/games/quiz' },
  4: { day: 'Thursday', gameType: 'rate_me', title: 'Rate My Personality', route: '/games/rate-me' },
  5: { day: 'Friday', gameType: 'hot_seat', title: 'Hot Seat', route: '/games/hot-seat' },
  6: { day: 'Saturday', gameType: 'this_or_that', title: 'This or That', route: '/games/this-or-that' },
  0: { day: 'Sunday', gameType: 'complete_sentence', title: 'Complete the Sentence', route: '/games/sentences' },
};

export function getTimeUntilNextDrop(nowMs: number = Date.now()): {
  hours: number;
  minutes: number;
  seconds: number;
  formatted: string;
} {
  const now = new Date(nowMs);
  const nextMidnightUtc = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + 1,
    0,
    0,
    0,
    0
  );
  const diffSec = Math.max(0, Math.floor((nextMidnightUtc - nowMs) / 1000));
  const hours = Math.floor(diffSec / 3600);
  const minutes = Math.floor((diffSec % 3600) / 60);
  const seconds = diffSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    hours,
    minutes,
    seconds,
    formatted: `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`,
  };
}

// =============================================================================
// 8. Streaks & Achievements (rewards meaningful play, NOT message spam)
// =============================================================================
export interface AchievementDefinition {
  badgeKey: string;
  title: string;
  description: string;
  unlockedTheme: string | null;
  goal: number;
  metric: 'totalChallengesCompleted' | 'hotSeatCount' | 'quizzesCreated' | 'currentStreak' | 'guessesMade';
}

export const ACHIEVEMENT_CATALOG: readonly AchievementDefinition[] = [
  {
    badgeKey: 'first_drop',
    title: 'First Drop',
    description: 'Complete your first Whisper challenge.',
    unlockedTheme: 'lavender',
    goal: 1,
    metric: 'totalChallengesCompleted',
  },
  {
    badgeKey: 'social_butterfly',
    title: 'Social Butterfly',
    description: 'Participate in five games or challenges.',
    unlockedTheme: 'sunset',
    goal: 5,
    metric: 'totalChallengesCompleted',
  },
  {
    badgeKey: 'hot_seat_regular',
    title: 'Hot Seat Regular',
    description: 'Complete ten Hot Seat sessions or answers.',
    unlockedTheme: 'obsidian',
    goal: 10,
    metric: 'hotSeatCount',
  },
  {
    badgeKey: 'quiz_master',
    title: 'Quiz Master',
    description: 'Create your first Who Knows Me Better? quiz.',
    unlockedTheme: 'midnight',
    goal: 1,
    metric: 'quizzesCreated',
  },
  {
    badgeKey: 'daily_player',
    title: 'Daily Player',
    description: 'Keep a 3-day Daily Whisper streak going.',
    unlockedTheme: 'violet',
    goal: 3,
    metric: 'currentStreak',
  },
  {
    badgeKey: 'mystery_hunter',
    title: 'Mystery Hunter',
    description: 'Play Guess Who? on three anonymous messages.',
    unlockedTheme: null,
    goal: 3,
    metric: 'guessesMade',
  },
];

export function computeNextStreak(
  lastActiveDate: string | null,
  currentStreak: number,
  longestStreak: number,
  todayIso: string
): { currentStreak: number; longestStreak: number; lastActiveDate: string } {
  const safeCurrent = Math.max(0, Math.floor(currentStreak || 0));
  const safeLongest = Math.max(safeCurrent, Math.floor(longestStreak || 0));

  if (lastActiveDate === todayIso) {
    return {
      currentStreak: safeCurrent > 0 ? safeCurrent : 1,
      longestStreak: Math.max(safeLongest, safeCurrent > 0 ? safeCurrent : 1),
      lastActiveDate: todayIso,
    };
  }

  let isConsecutive = false;
  if (lastActiveDate && /^\d{4}-\d{2}-\d{2}$/.test(lastActiveDate)) {
    const prev = Date.parse(`${lastActiveDate}T00:00:00Z`);
    const today = Date.parse(`${todayIso}T00:00:00Z`);
    const diffDays = Math.round((today - prev) / 86_400_000);
    isConsecutive = diffDays === 1;
  }

  const nextCurrent = isConsecutive ? safeCurrent + 1 : 1;
  return {
    currentStreak: nextCurrent,
    longestStreak: Math.max(safeLongest, nextCurrent),
    lastActiveDate: todayIso,
  };
}

export function evaluateUnlockedAchievements(metrics: {
  totalChallengesCompleted: number;
  hotSeatCount: number;
  quizzesCreated: number;
  currentStreak: number;
  guessesMade: number;
}): AchievementDefinition[] {
  return ACHIEVEMENT_CATALOG.filter((def) => (metrics[def.metric] || 0) >= def.goal);
}

// =============================================================================
// 9. Game Share Card Copy Helper
// =============================================================================
export type ShareCardKind =
  | 'profile'
  | 'hot_seat'
  | 'poll'
  | 'sentence'
  | 'quiz'
  | 'rate_me'
  | 'daily_drop';

export function getShareCardCopy(kind: ShareCardKind, customSubtitle?: string): {
  headline: string;
  subtitle: string;
  ctaLabel: string;
  badgeText: string;
} {
  switch (kind) {
    case 'quiz':
      return {
        headline: 'Think you know me? Prove it!',
        subtitle: customSubtitle || 'Take my quick quiz and see where you land on the leaderboard.',
        ctaLabel: 'TAKE THE QUIZ',
        badgeText: 'WHO KNOWS ME BETTER?',
      };
    case 'hot_seat':
      return {
        headline: 'Ask me anything. I dare you.',
        subtitle: customSubtitle || 'Drop your most honest anonymous answer in the Hot Seat.',
        ctaLabel: 'ANSWER ANONYMOUSLY',
        badgeText: 'THE HOT SEAT',
      };
    case 'poll':
      return {
        headline: 'Choose one. No cheating!',
        subtitle: customSubtitle || 'Vote anonymously and see how everyone else picked.',
        ctaLabel: 'VOTE NOW',
        badgeText: 'THIS OR THAT',
      };
    case 'sentence':
      return {
        headline: 'Complete this sentence about me.',
        subtitle: customSubtitle || 'Fill in the blank anonymously — keep it real.',
        ctaLabel: 'FILL IN THE BLANK',
        badgeText: 'COMPLETE THE SENTENCE',
      };
    case 'rate_me':
      return {
        headline: 'Rate my personality anonymously.',
        subtitle: customSubtitle || 'Drop honest 1–10 ratings across humor, style & vibes.',
        ctaLabel: 'RATE ME 1–10',
        badgeText: 'RATE ME',
      };
    case 'daily_drop':
      return {
        headline: "Today's Daily Whisper is live!",
        subtitle: customSubtitle || 'Join today’s challenge before the countdown resets.',
        ctaLabel: 'PLAY TODAY’S DROP',
        badgeText: 'DAILY WHISPER',
      };
    case 'profile':
    default:
      return {
        headline: 'Send me something on Whisper!',
        subtitle:
          customSubtitle ||
          "Anonymous messages, honest answers and good vibes. Let's see what you've got.",
        ctaLabel: 'SEND MESSAGE',
        badgeText: 'Whisper',
      };
  }
}

// =============================================================================
// 10. Discover Page Category Filtering
// =============================================================================
export interface DiscoverCategoryOption {
  id: 'all' | 'hot_seat' | 'polls' | 'quizzes' | 'sentences' | 'ratings';
  label: string;
  emptyTitle: string;
  emptyDescription: string;
  createLabel: string;
  createRoute: string;
}

export const DISCOVER_FILTER_CATEGORIES: readonly DiscoverCategoryOption[] = [
  {
    id: 'all',
    label: 'All',
    emptyTitle: 'No public games yet',
    emptyDescription:
      'Be the first to launch a Hot Seat, This or That poll, sentence prompt, or quiz — anything marked public appears here.',
    createLabel: 'Create a game',
    createRoute: '/games',
  },
  {
    id: 'hot_seat',
    label: 'Hot Seat',
    emptyTitle: 'No Hot Seat questions yet',
    emptyDescription: 'Start a public Hot Seat round and let friends drop honest anonymous answers.',
    createLabel: 'Create a Hot Seat',
    createRoute: '/games/hot-seat',
  },
  {
    id: 'polls',
    label: 'This or That',
    emptyTitle: 'No This or That polls yet',
    emptyDescription: 'Launch a quick two-choice poll and watch live anonymous votes roll in.',
    createLabel: 'Create a poll',
    createRoute: '/games/this-or-that',
  },
  {
    id: 'quizzes',
    label: 'Quizzes',
    emptyTitle: 'No public quizzes yet',
    emptyDescription: 'Build a Who Knows Me Better? quiz and see who tops your leaderboard.',
    createLabel: 'Create a quiz',
    createRoute: '/games/quiz',
  },
  {
    id: 'sentences',
    label: 'Sentences',
    emptyTitle: 'No sentence prompts yet',
    emptyDescription: 'Share a fill-in-the-blank prompt and see how friends finish it anonymously.',
    createLabel: 'Create a prompt',
    createRoute: '/games/sentences',
  },
  {
    id: 'ratings',
    label: 'Rate Me',
    emptyTitle: 'No Rate Me links yet',
    emptyDescription: 'Invite friends to rate your vibes 1–10 across positive personality traits.',
    createLabel: 'Create a Rate Me link',
    createRoute: '/games/rate-me',
  },
];

const DISCOVER_FILTER_SET = new Set<string>(DISCOVER_FILTER_CATEGORIES.map((c) => c.id));

export function isDiscoverFilterType(
  value: string | null | undefined
): value is DiscoverCategoryOption['id'] {
  return typeof value === 'string' && DISCOVER_FILTER_SET.has(value);
}

export function getDiscoverCategoryOption(id: DiscoverCategoryOption['id']): DiscoverCategoryOption {
  return DISCOVER_FILTER_CATEGORIES.find((c) => c.id === id) || DISCOVER_FILTER_CATEGORIES[0];
}

export interface DiscoverFeedCounts {
  hotSeats: unknown[];
  polls: unknown[];
  quizzes: unknown[];
  sentences: unknown[];
  ratings: unknown[];
}

export function getDiscoverCategoryCount(
  feed: DiscoverFeedCounts | null | undefined,
  type: DiscoverCategoryOption['id']
): number {
  if (!feed) return 0;
  switch (type) {
    case 'hot_seat':
      return feed.hotSeats.length;
    case 'polls':
      return feed.polls.length;
    case 'quizzes':
      return feed.quizzes.length;
    case 'sentences':
      return feed.sentences.length;
    case 'ratings':
      return feed.ratings.length;
    case 'all':
    default:
      return (
        feed.hotSeats.length +
        feed.polls.length +
        feed.quizzes.length +
        feed.sentences.length +
        feed.ratings.length
      );
  }
}

export function countVisibleDiscoverItems(
  feed: DiscoverFeedCounts | null | undefined,
  activeType: DiscoverCategoryOption['id']
): number {
  return getDiscoverCategoryCount(feed, activeType);
}

