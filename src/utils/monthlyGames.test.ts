import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getDefaultFeatureFlags,
  getEnabledMonthlyGames,
  getSavedMonthlyGames,
  isMonthlyGameEnabled,
  isMonthlyGameId,
  MONTHLY_GAMES,
} from '../config/monthlyGames.ts';

test('all non-core games are paused by default for scheduled 5-month release waves', () => {
  const saved = getSavedMonthlyGames();
  const enabled = getEnabledMonthlyGames();

  assert.equal(enabled.length, 0);
  assert.equal(saved.length, Object.keys(MONTHLY_GAMES).length);
  assert.equal(isMonthlyGameEnabled('hot_seat'), false);
  assert.equal(isMonthlyGameEnabled('this_or_that'), false);
  assert.equal(isMonthlyGameEnabled('quiz'), false);
  assert.equal(isMonthlyGameEnabled('complete_sentence'), false);
  assert.equal(isMonthlyGameEnabled('rate_me'), false);
  assert.equal(isMonthlyGameEnabled('guess_who'), false);
  assert.equal(isMonthlyGameEnabled('daily_drop'), false);
  assert.equal(isMonthlyGameEnabled('discover'), false);
});

test('admin feature flag overrides control game visibility without timer auto-release', () => {
  const defaults = getDefaultFeatureFlags();
  assert.equal(Object.values(defaults).every((v) => v === false), true);
  assert.equal(isMonthlyGameId('hot_seat'), true);
  assert.equal(isMonthlyGameId('not_a_game'), false);

  const overrides = { hot_seat: true, guess_who: true };
  assert.equal(isMonthlyGameEnabled('hot_seat', overrides), true);
  assert.equal(isMonthlyGameEnabled('guess_who', overrides), true);
  assert.equal(isMonthlyGameEnabled('quiz', overrides), false);
  assert.equal(getEnabledMonthlyGames(overrides).length, 2);
  assert.equal(getSavedMonthlyGames(overrides).length, Object.keys(MONTHLY_GAMES).length - 2);
});

test('every preserved game has a wave target, route, and source file', () => {
  for (const entry of getSavedMonthlyGames()) {
    assert.ok(entry.title.trim().length > 0);
    assert.ok(entry.description.trim().length > 0);
    assert.match(entry.releaseWindow, /^Wave \d+ · Target \+\d+ months$/);
    assert.ok(entry.appRoute.startsWith('/'));
    assert.ok(entry.pageFile.startsWith('src/'));
  }
});
