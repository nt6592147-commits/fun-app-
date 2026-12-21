import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_RATING_CATEGORIES,
  DISCOVER_FILTER_CATEGORIES,
  GUESS_CATEGORIES,
  HOT_SEAT_STARTER_QUESTIONS,
  buildSentenceTemplates,
  clampRatingScore,
  computeNextStreak,
  computePollPercentages,
  computeRatingStats,
  countVisibleDiscoverItems,
  evaluateUnlockedAchievements,
  getDiscoverCategoryCount,
  getDiscoverCategoryOption,
  getShareCardCopy,
  getTimeUntilNextDrop,
  isDiscoverFilterType,
  pickRandomHotSeatQuestion,
  scoreQuizAttempt,
  sortLeaderboard,
} from './games';

test('GUESS_CATEGORIES includes all 6 playful privacy-safe categories', () => {
  assert.equal(GUESS_CATEGORIES.length, 6);
  const ids = GUESS_CATEGORIES.map((c) => c.id);
  assert.deepEqual(ids, [
    'school',
    'work',
    'close_friend',
    'secret_crush',
    'old_friend',
    'neighbourhood',
  ]);
});

test('pickRandomHotSeatQuestion filters by category and avoids repeating current question', () => {
  const first = HOT_SEAT_STARTER_QUESTIONS.find((q) => q.category === 'deep')!;
  const picked = pickRandomHotSeatQuestion('deep', first.text, () => 0);
  assert.equal(picked.category, 'deep');
  assert.notEqual(picked.text, first.text);
});

test('computePollPercentages handles zero votes and always sums to 100', () => {
  assert.deepEqual(computePollPercentages([0, 0]), { total: 0, percentages: [0, 0] });
  const two = computePollPercentages([1, 2]);
  assert.equal(two.total, 3);
  assert.equal(two.percentages[0] + two.percentages[1], 100);
  assert.deepEqual(two.percentages, [33, 67]);
  const even = computePollPercentages([5, 5]);
  assert.deepEqual(even.percentages, [50, 50]);
});

test('buildSentenceTemplates personalizes incomplete prompts cleanly', () => {
  const templates = buildSentenceTemplates('@Nathan');
  assert.ok(templates.length >= 5);
  assert.ok(templates.some((t) => t.text.includes('Nathan would be happier if they...')));
});

test('scoreQuizAttempt calculates exact score and percentage without duplicate gaming', () => {
  const key = new Map([
    ['q1', 'a1'],
    ['q2', 'b2'],
    ['q3', 'c3'],
  ]);
  const res = scoreQuizAttempt(key, [
    { questionId: 'q1', optionId: 'a1' },
    { questionId: 'q1', optionId: 'a1' }, // duplicate ignored
    { questionId: 'q2', optionId: 'wrong' },
    { questionId: 'q3', optionId: 'c3' },
  ]);
  assert.equal(res.score, 2);
  assert.equal(res.totalQuestions, 3);
  assert.equal(res.percentage, 67);
});

test('sortLeaderboard orders highest score first and breaks ties by earlier timestamp', () => {
  const sorted = sortLeaderboard([
    { name: 'B', score: 4, createdAt: '2026-12-19T10:05:00Z' },
    { name: 'A', score: 5, createdAt: '2026-12-19T10:10:00Z' },
    { name: 'C', score: 4, createdAt: '2026-12-19T10:00:00Z' },
  ]);
  assert.deepEqual(
    sorted.map((s) => s.name),
    ['A', 'C', 'B']
  );
});

test('computeRatingStats averages 1-10 scores safely and clamps bounds', () => {
  assert.equal(clampRatingScore(0), null);
  assert.equal(clampRatingScore(11), null);
  assert.equal(clampRatingScore(8.4), 8);

  const cats = DEFAULT_RATING_CATEGORIES.slice(0, 2);
  const stats = computeRatingStats(
    [
      { scores: { [cats[0]]: 8, [cats[1]]: 6 } },
      { scores: { [cats[0]]: 10, [cats[1]]: 8 } },
    ],
    cats
  );
  assert.equal(stats.count, 2);
  assert.equal(stats.categoryAverages[cats[0]], 9);
  assert.equal(stats.categoryAverages[cats[1]], 7);
  assert.equal(stats.averageOverall, 8);
});

test('getTimeUntilNextDrop returns positive formatted HH:MM:SS countdown', () => {
  const noonUtc = Date.UTC(2026, 11, 19, 12, 30, 15);
  const cd = getTimeUntilNextDrop(noonUtc);
  assert.equal(cd.formatted, '11:29:45');
});

test('computeNextStreak tracks consecutive days, preserves same-day, and resets after gap', () => {
  const sameDay = computeNextStreak('2026-12-19', 3, 5, '2026-12-19');
  assert.equal(sameDay.currentStreak, 3);
  assert.equal(sameDay.longestStreak, 5);

  const nextDay = computeNextStreak('2026-12-18', 3, 3, '2026-12-19');
  assert.equal(nextDay.currentStreak, 4);
  assert.equal(nextDay.longestStreak, 4);

  const reset = computeNextStreak('2026-12-15', 4, 4, '2026-12-19');
  assert.equal(reset.currentStreak, 1);
  assert.equal(reset.longestStreak, 4);
});

test('evaluateUnlockedAchievements awards meaningful game milestones', () => {
  const unlocked = evaluateUnlockedAchievements({
    totalChallengesCompleted: 5,
    hotSeatCount: 2,
    quizzesCreated: 1,
    currentStreak: 3,
    guessesMade: 3,
  });
  const keys = unlocked.map((a) => a.badgeKey);
  assert.ok(keys.includes('first_drop'));
  assert.ok(keys.includes('social_butterfly'));
  assert.ok(keys.includes('quiz_master'));
  assert.ok(keys.includes('daily_player'));
  assert.ok(keys.includes('mystery_hunter'));
  assert.ok(!keys.includes('hot_seat_regular'));
});

test('getShareCardCopy returns specific inviting copy for every game kind', () => {
  assert.equal(getShareCardCopy('quiz').headline, 'Think you know me? Prove it!');
  assert.equal(getShareCardCopy('hot_seat').headline, 'Ask me anything. I dare you.');
  assert.equal(getShareCardCopy('poll').headline, 'Choose one. No cheating!');
  assert.equal(getShareCardCopy('sentence').headline, 'Complete this sentence about me.');
  assert.equal(getShareCardCopy('rate_me').headline, 'Rate my personality anonymously.');
});

test('Discover category filter helpers validate types, counts, and empty states', () => {
  const ids = DISCOVER_FILTER_CATEGORIES.map((c) => c.id);
  assert.deepEqual(ids.slice(0, 4), ['all', 'hot_seat', 'polls', 'quizzes']);
  assert.equal(isDiscoverFilterType('hot_seat'), true);
  assert.equal(isDiscoverFilterType('polls'), true);
  assert.equal(isDiscoverFilterType('quizzes'), true);
  assert.equal(isDiscoverFilterType('invalid_type'), false);
  assert.equal(isDiscoverFilterType(null), false);

  const mockFeed = {
    hotSeats: [{}, {}],
    polls: [{}],
    quizzes: [],
    sentences: [{}, {}, {}],
    ratings: [],
  };
  assert.equal(getDiscoverCategoryCount(mockFeed, 'all'), 6);
  assert.equal(getDiscoverCategoryCount(mockFeed, 'hot_seat'), 2);
  assert.equal(getDiscoverCategoryCount(mockFeed, 'polls'), 1);
  assert.equal(countVisibleDiscoverItems(mockFeed, 'quizzes'), 0);
  assert.equal(getDiscoverCategoryOption('quizzes').createRoute, '/games/quiz');
});
