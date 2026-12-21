import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeBottleTargetAngle,
  isChallengeTextSafe,
  normalizeRoomCode,
  pickFallbackChallenge,
  pickNextHostCandidate,
  validateChallengePayload,
  validateCircleCapacity,
} from './circles.ts';
import type { CircleMember } from '../types/circles.ts';

test('normalizeRoomCode strips symbols and uppercases up to 12 chars', () => {
  assert.equal(normalizeRoomCode(' ab-12_cd '), 'AB12CD');
  assert.equal(normalizeRoomCode('abcdefghijklmnop'), 'ABCDEFGHIJKL');
});

test('computeBottleTargetAngle always moves forward and lands on exact seat angle', () => {
  const next = computeBottleTargetAngle(180, 4, 2, 5);
  assert.ok(next > 180 + 360 * 3);
  assert.equal(next % 360, 180);

  const nextSeat1 = computeBottleTargetAngle(next, 4, 1, 4);
  assert.ok(nextSeat1 > next);
  assert.equal(nextSeat1 % 360, 90);
});

test('validateCircleCapacity enforces 2..20 and max >= min', () => {
  assert.deepEqual(validateCircleCapacity(2, 8), { ok: true, minPlayers: 2, maxPlayers: 8 });
  assert.equal(validateCircleCapacity(1, 8).ok, false);
  assert.equal(validateCircleCapacity(2, 25).ok, false);
  assert.equal(validateCircleCapacity(6, 4).ok, false);
});

test('pickNextHostCandidate prefers active registered users and lowest seatIndex', () => {
  const base = {
    circleId: 'c1',
    avatarEmoji: '😎',
    avatarUrl: '',
    turnsTaken: 0,
    challengesCompleted: 0,
    skipsUsed: 0,
    lastSeenAt: '',
  };
  const members: CircleMember[] = [
    { ...base, id: 'm1', userId: 'u1', isGuest: false, displayName: 'Host', role: 'host', status: 'active', seatIndex: 0 },
    { ...base, id: 'm2', userId: null, isGuest: true, displayName: 'Guest', role: 'player', status: 'active', seatIndex: 1 },
    { ...base, id: 'm3', userId: 'u3', isGuest: false, displayName: 'Friend', role: 'player', status: 'active', seatIndex: 2 },
  ];
  assert.equal(pickNextHostCandidate(members, 'm1')?.id, 'm3');
  assert.equal(pickNextHostCandidate(members.slice(0, 2), 'm1')?.id, 'm2');
});

test('isChallengeTextSafe blocks dangerous, criminal, financial, and non-consensual prompts', () => {
  assert.equal(isChallengeTextSafe('What is your funniest childhood nickname?'), true);
  assert.equal(isChallengeTextSafe('Tell everyone your bank account password'), false);
  assert.equal(isChallengeTextSafe('Go steal something from the store'), false);
  assert.equal(isChallengeTextSafe('Secretly record your friend and post it'), false);
  assert.equal(isChallengeTextSafe('Send nudes to someone in the group'), false);
  assert.equal(isChallengeTextSafe('You should hurt yourself'), false);
});

test('validateChallengePayload accepts clean structured JSON and rejects unsafe payloads', () => {
  const good = validateChallengePayload({
    type: 'truth',
    category: 'Funny',
    intensity: 'mild',
    title: 'Emoji Story',
    challenge: 'Share the last harmless funny search you made today.',
    estimated_duration: '30 sec',
    target_type: 'single',
    requires_answer: true,
  });
  assert.ok(good);
  assert.equal(good.title, 'Emoji Story');

  const bad = validateChallengePayload({
    type: 'dare',
    category: 'Chaotic',
    intensity: 'extreme',
    title: 'Bad Dare',
    challenge: 'Post your credit card pin number right now.',
    estimated_duration: '30 sec',
    target_type: 'single',
    requires_answer: true,
  });
  assert.equal(bad, null);
});

test('pickFallbackChallenge avoids previously seen challenges', () => {
  const customPool = [
    {
      type: 'truth' as const,
      category: 'Funny',
      intensity: 'mild' as const,
      title: 'A',
      challenge: 'First safe question here.',
      estimated_duration: '30 sec',
      target_type: 'single' as const,
      requires_answer: true,
    },
    {
      type: 'truth' as const,
      category: 'Funny',
      intensity: 'mild' as const,
      title: 'B',
      challenge: 'Second safe question here.',
      estimated_duration: '30 sec',
      target_type: 'single' as const,
      requires_answer: true,
    },
  ];
  const picked = pickFallbackChallenge({ type: 'truth', avoidTexts: ['First safe question here.'] }, customPool);
  assert.equal(picked.title, 'B');
});

test('getOppositePlayerIndex returns the seat across the circle', async () => {
  const { getOppositePlayerIndex, getRequiredPlayersForMode, getTurnSpinnerIndex } = await import('./circles.ts');
  // 4 players: 0 <-> 2, 1 <-> 3
  assert.equal(getOppositePlayerIndex(0, 4), 2);
  assert.equal(getOppositePlayerIndex(2, 4), 0);
  assert.equal(getOppositePlayerIndex(1, 4), 3);
  assert.equal(getOppositePlayerIndex(3, 4), 1);
  // 6 players: 0 <-> 3, 2 <-> 5
  assert.equal(getOppositePlayerIndex(0, 6), 3);
  assert.equal(getOppositePlayerIndex(2, 6), 5);
  // 5 players: distinct seat across
  assert.equal(getOppositePlayerIndex(0, 5), 2);
  assert.equal(getOppositePlayerIndex(0, 1), -1);

  // Traditional Truth or Dare always requires at least 4 players
  assert.equal(getRequiredPlayersForMode('truth_or_dare', 2), 4);
  assert.equal(getRequiredPlayersForMode('truth_or_dare', 6), 6);
  assert.equal(getRequiredPlayersForMode('truth_only', 2), 2);

  // Turn spinner rotation
  assert.equal(getTurnSpinnerIndex(4, 0, null), 0);
  assert.equal(getTurnSpinnerIndex(4, 2, 3), 3);
  assert.equal(getTurnSpinnerIndex(4, 5, null), 1);
});

function makeTestMembers(): CircleMember[] {
  const base = {
    circleId: 'c1',
    avatarEmoji: '😎',
    avatarUrl: '',
    turnsTaken: 0,
    challengesCompleted: 0,
    skipsUsed: 0,
    lastSeenAt: '',
    isGuest: false,
  };
  return [
    { ...base, id: 'p0', userId: 'u0', displayName: 'Alice', role: 'host', status: 'active', seatIndex: 0 },
    { ...base, id: 'p1', userId: 'u1', displayName: 'Ben', role: 'player', status: 'active', seatIndex: 1 },
    { ...base, id: 'p2', userId: 'u2', displayName: 'Cara', role: 'player', status: 'active', seatIndex: 2 },
    { ...base, id: 'p3', userId: 'u3', displayName: 'Dan', role: 'player', status: 'active', seatIndex: 3 },
  ];
}

test('resolveCurrentSpinner enforces host first, locks mid-round, and passes turn to selected player', async () => {
  const { resolveCurrentSpinner } = await import('./circles.ts');
  const players = makeTestMembers();

  // Before Round 1: host (seat 0) spins first
  const initial = resolveCurrentSpinner(players, null);
  assert.equal(initial.canSpin, true);
  assert.equal(initial.spinner?.id, 'p0');

  // Locked while awaiting choice or active challenge
  for (const status of ['spinning', 'awaiting_choice', 'active_challenge'] as const) {
    const locked = resolveCurrentSpinner(players, { status, selectedMemberId: 'p2', roundNumber: 1 });
    assert.equal(locked.canSpin, false);
    assert.equal(locked.spinner, null);
    assert.equal(locked.reason, 'round_in_progress');
  }

  // Completed round transfers spinner strictly to selected player (Cara)
  const afterComplete = resolveCurrentSpinner(players, {
    status: 'completed',
    selectedMemberId: 'p2',
    roundNumber: 1,
  });
  assert.equal(afterComplete.canSpin, true);
  assert.equal(afterComplete.spinner?.id, 'p2');

  // Skipped round also transfers spinner strictly to selected player (Dan)
  const afterSkip = resolveCurrentSpinner(players, {
    status: 'skipped',
    selectedMemberId: 'p3',
    roundNumber: 2,
  });
  assert.equal(afterSkip.canSpin, true);
  assert.equal(afterSkip.spinner?.id, 'p3');

  // If selected player left, falls back deterministically to active host
  const withoutDan = players.filter((p) => p.id !== 'p3');
  const fallback = resolveCurrentSpinner(withoutDan, {
    status: 'completed',
    selectedMemberId: 'p3',
    roundNumber: 2,
  });
  assert.equal(fallback.canSpin, true);
  assert.equal(fallback.spinner?.id, 'p0');
});

test('pickSpinTargetIndexExcludingSpinner never selects the current spinner for 2+ players', async () => {
  const { pickSpinTargetIndexExcludingSpinner } = await import('./circles.ts');
  for (const count of [2, 4, 5, 6, 8]) {
    for (let spinner = 0; spinner < count; spinner += 1) {
      for (let i = 0; i < 40; i += 1) {
        const picked = pickSpinTargetIndexExcludingSpinner(count, spinner, () => i);
        assert.ok(picked >= 0 && picked < count, `out of bounds: ${picked}`);
        assert.notEqual(picked, spinner, `spinner ${spinner} selected self in ${count}-player room`);
      }
    }
  }
  assert.equal(pickSpinTargetIndexExcludingSpinner(1, 0), 0);
  assert.equal(pickSpinTargetIndexExcludingSpinner(0, 0), -1);
});

test('canMemberChooseChallenge and canMemberCompleteOrSkip enforce strict selected-player ownership', async () => {
  const { canMemberChooseChallenge, canMemberCompleteOrSkip } = await import('./circles.ts');
  const players = makeTestMembers();
  const [host, ben, cara, dan] = players;
  const awaitingRound = { status: 'awaiting_choice' as const, selectedMemberId: 'p2' };
  const activeRound = { status: 'active_challenge' as const, selectedMemberId: 'p2' };

  // Only Cara (selected) may choose while she is active — even host cannot override
  assert.equal(canMemberChooseChallenge(cara, awaitingRound, players), true);
  assert.equal(canMemberChooseChallenge(host, awaitingRound, players), false);
  assert.equal(canMemberChooseChallenge(ben, awaitingRound, players), false);
  assert.equal(canMemberChooseChallenge(dan, awaitingRound, players), false);
  assert.equal(canMemberChooseChallenge(cara, activeRound, players), false);

  // Only Cara (selected) may complete or skip while she is active
  assert.equal(canMemberCompleteOrSkip(cara, activeRound, players), true);
  assert.equal(canMemberCompleteOrSkip(host, activeRound, players), false);
  assert.equal(canMemberCompleteOrSkip(ben, activeRound, players), false);
  assert.equal(canMemberCompleteOrSkip(cara, awaitingRound, players), false);

  // Host fallback works ONLY when selected player is no longer active
  const withoutCara = players.filter((p) => p.id !== 'p2');
  assert.equal(canMemberChooseChallenge(host, awaitingRound, withoutCara), true);
  assert.equal(canMemberCompleteOrSkip(host, activeRound, withoutCara), true);
  assert.equal(canMemberChooseChallenge(ben, awaitingRound, withoutCara), false);
  assert.equal(canMemberCompleteOrSkip(ben, activeRound, withoutCara), false);
});

test('isDuplicateAnswer prevents case/whitespace duplicates inside the same round only', async () => {
  const { isDuplicateAnswer } = await import('./circles.ts');
  const existing = [{ roundId: 'r1', memberId: 'p2', answerText: 'Pizza   at midnight' }];

  assert.equal(isDuplicateAnswer(existing, 'p2', 'pizza at midnight', 'r1'), true);
  assert.equal(isDuplicateAnswer(existing, 'p2', '  PIZZA AT MIDNIGHT ', 'r1'), true);
  assert.equal(isDuplicateAnswer(existing, 'p1', 'pizza at midnight', 'r1'), false);
  assert.equal(isDuplicateAnswer(existing, 'p2', 'pizza at midnight', 'r2'), false);
  assert.equal(isDuplicateAnswer(existing, 'p2', 'Different answer', 'r1'), false);
  assert.equal(isDuplicateAnswer(existing, 'p2', '   ', 'r1'), false);
});

test('splitRoundAnswers strictly filters by roundId/challengeId and separates selected answer from replies', async () => {
  const { splitRoundAnswers } = await import('./circles.ts');
  const answers = [
    { id: '1', roundId: 'r1', challengeId: 'ch1', memberId: 'p2', answerText: 'My truth answer' },
    { id: '2', roundId: 'r1', challengeId: 'ch1', memberId: 'p0', answerText: 'No way!' },
    { id: '3', roundId: 'r0', challengeId: 'ch0', memberId: 'p2', answerText: 'Old round answer' },
    { id: '4', roundId: 'r1', challengeId: 'ch-old', memberId: 'p1', answerText: 'Stale challenge reply' },
  ];

  const { selectedAnswers, groupReplies } = splitRoundAnswers(answers, 'r1', 'ch1', 'p2');
  assert.deepEqual(selectedAnswers.map((a) => a.id), ['1']);
  assert.deepEqual(groupReplies.map((a) => a.id), ['2']);
});

test('getNextSpinnerAfterDeparture picks host or lowest remaining seat when someone leaves', async () => {
  const { getNextSpinnerAfterDeparture } = await import('./circles.ts');
  const players = makeTestMembers();
  assert.equal(getNextSpinnerAfterDeparture(players, 'p2')?.id, 'p0');
  assert.equal(getNextSpinnerAfterDeparture(players, 'p0')?.id, 'p1');
});

