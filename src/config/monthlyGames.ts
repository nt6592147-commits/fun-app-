export type MonthlyGameId =
  | 'hot_seat'
  | 'this_or_that'
  | 'quiz'
  | 'complete_sentence'
  | 'rate_me'
  | 'daily_drop'
  | 'guess_who'
  | 'discover';

export interface MonthlyGameEntry {
  id: MonthlyGameId;
  title: string;
  description: string;
  releaseWindow: string;
  enabled: boolean;
  appRoute: string;
  publicRoute?: string;
  pageFile: string;
}

/**
 * Games preserved from the initial launch for scheduled future releases.
 * Strategy: introduce new games approximately every 5 months, controlled
 * explicitly by administrators via the Admin Console (never auto-unlocked
 * by a timer). All pages, services, backend endpoints, and DB tables remain
 * fully intact.
 */
export const MONTHLY_GAMES: Record<MonthlyGameId, MonthlyGameEntry> = {
  hot_seat: {
    id: 'hot_seat',
    title: 'Hot Seat',
    description: 'Take turns answering questions from the group.',
    releaseWindow: 'Wave 1 · Target +5 months',
    enabled: false,
    appRoute: '/games/hot-seat',
    publicRoute: '/hot-seat/:code',
    pageFile: 'src/pages/HotSeatPage.tsx',
  },
  this_or_that: {
    id: 'this_or_that',
    title: 'This or That',
    description: 'Pick between two choices and compare answers.',
    releaseWindow: 'Wave 2 · Target +10 months',
    enabled: false,
    appRoute: '/games/this-or-that',
    publicRoute: '/poll/:code',
    pageFile: 'src/pages/ThisOrThatPage.tsx',
  },
  quiz: {
    id: 'quiz',
    title: 'Who Knows Me Better?',
    description: 'See which friend knows you best.',
    releaseWindow: 'Wave 3 · Target +15 months',
    enabled: false,
    appRoute: '/games/quiz',
    publicRoute: '/quiz/:code',
    pageFile: 'src/pages/PersonalityQuizPage.tsx',
  },
  complete_sentence: {
    id: 'complete_sentence',
    title: 'Complete the Sentence',
    description: 'Finish prompts with your own take.',
    releaseWindow: 'Wave 4 · Target +20 months',
    enabled: false,
    appRoute: '/games/sentences',
    publicRoute: '/sentence/:code',
    pageFile: 'src/pages/CompleteSentencePage.tsx',
  },
  rate_me: {
    id: 'rate_me',
    title: 'Rate Me',
    description: 'Get friendly ratings from 1 to 10.',
    releaseWindow: 'Wave 5 · Target +25 months',
    enabled: false,
    appRoute: '/games/rate-me',
    publicRoute: '/rate/:code',
    pageFile: 'src/pages/RateMePage.tsx',
  },
  guess_who: {
    id: 'guess_who',
    title: 'Guess Who?',
    description: 'Match anonymous messages to friends.',
    releaseWindow: 'Wave 6 · Target +30 months',
    enabled: false,
    appRoute: '/inbox',
    pageFile: 'src/components/GuessWhoPanel.tsx',
  },
  daily_drop: {
    id: 'daily_drop',
    title: 'Daily Whisper',
    description: "Today's shared question for everyone.",
    releaseWindow: 'Wave 7 · Target +35 months',
    enabled: false,
    appRoute: '/daily-drop',
    pageFile: 'src/pages/DailyDropPage.tsx',
  },
  discover: {
    id: 'discover',
    title: 'Discover',
    description: 'Browse public games and prompts shared by players.',
    releaseWindow: 'Wave 8 · Target +40 months',
    enabled: false,
    appRoute: '/discover',
    pageFile: 'src/pages/DiscoverPage.tsx',
  },
};

export const MONTHLY_GAME_IDS = Object.keys(MONTHLY_GAMES) as MonthlyGameId[];

export function isMonthlyGameId(value: string): value is MonthlyGameId {
  return value in MONTHLY_GAMES;
}

export function getDefaultFeatureFlags(): Record<MonthlyGameId, boolean> {
  const flags = {} as Record<MonthlyGameId, boolean>;
  for (const id of MONTHLY_GAME_IDS) {
    flags[id] = MONTHLY_GAMES[id].enabled;
  }
  return flags;
}

export function isMonthlyGameEnabled(
  id: MonthlyGameId,
  overrides?: Partial<Record<MonthlyGameId, boolean>>
): boolean {
  if (overrides && typeof overrides[id] === 'boolean') {
    return Boolean(overrides[id]);
  }
  return MONTHLY_GAMES[id].enabled;
}

export function getSavedMonthlyGames(
  overrides?: Partial<Record<MonthlyGameId, boolean>>
): MonthlyGameEntry[] {
  return Object.values(MONTHLY_GAMES).filter((entry) => !isMonthlyGameEnabled(entry.id, overrides));
}

export function getEnabledMonthlyGames(
  overrides?: Partial<Record<MonthlyGameId, boolean>>
): MonthlyGameEntry[] {
  return Object.values(MONTHLY_GAMES).filter((entry) => isMonthlyGameEnabled(entry.id, overrides));
}
