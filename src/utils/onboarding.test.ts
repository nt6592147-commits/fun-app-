import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getIntroStorageKey,
  hasSeenIntro,
  markIntroSeen,
  resetIntroSeen,
  shouldAutoStartSkipIntro,
  type IntroStorageLike,
} from './onboarding.ts';
import { GAME_GUIDES, PLATFORM_INTRO_SLIDES } from './gameGuides.ts';

function createMemoryStorage(): IntroStorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

test('hasSeenIntro returns false initially, true after markIntroSeen, and resets cleanly', () => {
  const store = createMemoryStorage();
  assert.equal(hasSeenIntro('platform_tour', store), false);
  assert.equal(hasSeenIntro('truth_or_dare', store), false);

  markIntroSeen('platform_tour', store);
  assert.equal(hasSeenIntro('platform_tour', store), true);
  assert.equal(hasSeenIntro('truth_or_dare', store), false);
  assert.equal(store.getItem(getIntroStorageKey('platform_tour')), '1');

  resetIntroSeen('platform_tour', store);
  assert.equal(hasSeenIntro('platform_tour', store), false);
});

test('hasSeenIntro, markIntroSeen, and resetIntroSeen handle missing storage safely', () => {
  assert.equal(hasSeenIntro('quiz', null), false);
  assert.doesNotThrow(() => markIntroSeen('quiz', null));
  assert.doesNotThrow(() => resetIntroSeen('quiz', null));
});

test('shouldAutoStartSkipIntro detects ?autostart=1', () => {
  assert.equal(shouldAutoStartSkipIntro('?autostart=1'), true);
  assert.equal(shouldAutoStartSkipIntro('?foo=bar&autostart=1'), true);
  assert.equal(shouldAutoStartSkipIntro('?autostart=0'), false);
  assert.equal(shouldAutoStartSkipIntro(''), false);
});

test('all game guides and platform intro slides are complete and free of AI branding', () => {
  const aiPattern = /\bAI\b|Game Master/i;
  assert.equal(PLATFORM_INTRO_SLIDES.length, 6);
  assert.ok(PLATFORM_INTRO_SLIDES[0].title.includes('Welcome to HushDrop'));
  for (const slide of PLATFORM_INTRO_SLIDES) {
    assert.ok(slide.title.length > 0);
    assert.ok(slide.description.length > 0);
    assert.equal(aiPattern.test(slide.title), false, `AI label found in ${slide.id}`);
    assert.equal(aiPattern.test(slide.description), false, `AI label found in ${slide.id}`);
  }

  const requiredKeys = [
    'circles',
    'truth_or_dare',
    'hot_seat',
    'this_or_that',
    'guess_who',
    'quiz',
    'complete_sentence',
    'rate_me',
  ] as const;

  for (const key of requiredKeys) {
    const guide = GAME_GUIDES[key];
    assert.ok(guide, `Missing guide for ${key}`);
    assert.ok(guide.players.length > 0);
    assert.ok(guide.steps.length >= 3);
    assert.ok(guide.buttons.length >= 2);
    assert.ok(guide.roundFlow.length > 0);
    assert.equal(aiPattern.test(JSON.stringify(guide)), false, `AI label found in guide ${key}`);
  }
});
