export type GuessCategory =
  | 'school'
  | 'work'
  | 'close_friend'
  | 'secret_crush'
  | 'old_friend'
  | 'neighbourhood';

export type HotSeatCategory = 'relationships' | 'confessions' | 'deep' | 'funny' | 'spicy' | 'daily';

export type PollCategory = 'love' | 'life' | 'money' | 'friendship' | 'fun' | 'chaos';

export type SentenceCategory = 'friends' | 'honesty' | 'funny' | 'future' | 'relationships';

export type DailyGameType =
  | 'confession'
  | 'truth_or_dare'
  | 'quiz'
  | 'rate_me'
  | 'hot_seat'
  | 'this_or_that'
  | 'complete_sentence';

export type GameAccentColor = 'violet' | 'rose' | 'amber' | 'emerald' | 'indigo' | 'fuchsia';

export type GameContentType =
  | 'hot_seat_session'
  | 'hot_seat_answer'
  | 'poll'
  | 'sentence_prompt'
  | 'sentence_response'
  | 'quiz'
  | 'rating_session'
  | 'rating_response'
  | 'daily_challenge';

export interface MessageGuess {
  id: string;
  messageId: string;
  guessCategory: GuessCategory;
  suspectNote: string;
  createdAt: Date;
}

export interface MessageRevealStatus {
  hasReveal: boolean;
  revealedName?: string;
  revealedHint?: string;
  revealedAt?: Date;
}

export interface HotSeatSession {
  id: string;
  ownerId: string;
  ownerUsername: string;
  shareCode: string;
  title: string;
  category: HotSeatCategory;
  questionText: string;
  isPublic: boolean;
  isActive: boolean;
  isDaily: boolean;
  answerCount: number;
  createdAt: Date;
}

export interface HotSeatAnswer {
  id: string;
  sessionId: string;
  answerText: string;
  isReported: boolean;
  status: 'active' | 'flagged' | 'removed';
  createdAt: Date;
}

export interface PollOption {
  id: string;
  pollId: string;
  label: string;
  emoji: string;
  sortOrder: number;
  voteCount: number;
  percentage?: number;
}

export interface ThisOrThatPoll {
  id: string;
  ownerId: string;
  ownerUsername: string;
  shareCode: string;
  question: string;
  category: PollCategory;
  isPublic: boolean;
  isActive: boolean;
  totalVotes: number;
  options: PollOption[];
  votedOptionId?: string | null;
  createdAt: Date;
}

export interface SentencePrompt {
  id: string;
  ownerId: string;
  ownerUsername: string;
  shareCode: string;
  promptText: string;
  category: SentenceCategory;
  isPublic: boolean;
  isActive: boolean;
  responseCount: number;
  createdAt: Date;
}

export interface SentenceResponse {
  id: string;
  promptId: string;
  completionText: string;
  isReported: boolean;
  status: 'active' | 'flagged' | 'removed';
  createdAt: Date;
}

export interface QuizOptionPublic {
  id: string;
  questionId: string;
  optionText: string;
  sortOrder: number;
  isCorrect?: boolean;
}

export interface QuizQuestionPublic {
  id: string;
  quizId: string;
  questionText: string;
  sortOrder: number;
  options: QuizOptionPublic[];
}

export interface PersonalityQuiz {
  id: string;
  ownerId: string;
  ownerUsername: string;
  shareCode: string;
  title: string;
  description: string;
  showParticipantNames: boolean;
  isPublic: boolean;
  isActive: boolean;
  attemptCount: number;
  questions: QuizQuestionPublic[];
  createdAt: Date;
}

export interface QuizAttempt {
  id: string;
  quizId: string;
  participantName: string;
  score: number;
  totalQuestions: number;
  percentage: number;
  createdAt: Date;
}

export interface RatingSession {
  id: string;
  ownerId: string;
  ownerUsername: string;
  shareCode: string;
  title: string;
  categories: string[];
  isPublic: boolean;
  isActive: boolean;
  responseCount: number;
  averageOverall?: number;
  categoryAverages?: Record<string, number>;
  createdAt: Date;
}

export interface RatingResponse {
  id: string;
  sessionId: string;
  scores: Record<string, number>;
  averageScore: number;
  complimentNote: string;
  isReported: boolean;
  status: 'active' | 'flagged' | 'removed';
  createdAt: Date;
}

export interface DailyChallenge {
  id: string;
  challengeDate: string;
  dayOfWeek: string;
  gameType: DailyGameType;
  title: string;
  description: string;
  promptText: string;
  accentColor: GameAccentColor;
  shareCode: string;
  isActive: boolean;
  participationCount: number;
  questions?: {
    id: string;
    questionText: string;
    category: string;
    optionA?: string | null;
    optionB?: string | null;
    sortOrder: number;
  }[];
  hasParticipated?: boolean;
}

export interface UserStreak {
  userId: string;
  currentStreak: number;
  longestStreak: number;
  lastActiveDate: string | null;
  totalChallengesCompleted: number;
  hotSeatCount: number;
  quizzesCreated: number;
  pollsCreated: number;
  sentencesCreated: number;
  ratingsCreated: number;
  guessesMade: number;
}

export interface UserAchievement {
  id: string;
  badgeKey: string;
  title: string;
  description: string;
  unlockedTheme: string | null;
  unlockedAt: Date;
}

export interface GameReport {
  id: string;
  contentType: GameContentType;
  contentId: string;
  reason: string;
  details: string;
  status: 'open' | 'reviewed' | 'resolved' | 'dismissed';
  createdAt: Date;
}

export type DiscoverFilterType = 'all' | 'hot_seat' | 'polls' | 'quizzes' | 'sentences' | 'ratings';

export interface DiscoverFeed {
  dailyDrop: DailyChallenge | null;
  hotSeats: HotSeatSession[];
  polls: ThisOrThatPoll[];
  sentences: SentencePrompt[];
  quizzes: PersonalityQuiz[];
  ratings: RatingSession[];
  activeType?: DiscoverFilterType;
  migrationRequired?: boolean;
}
