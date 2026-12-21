import test from 'node:test';
import assert from 'node:assert/strict';
import {
  countPromptsByType,
  CURATED_TOD_BANK,
  filterPromptBank,
  pickRandomPrompt,
} from './truthOrDareBank.ts';
import { isChallengeTextSafe } from './circles.ts';

test('CURATED_TOD_BANK has truths, dares, and group prompts and every prompt passes safety checks', () => {
  const counts = countPromptsByType(CURATED_TOD_BANK);
  assert.ok(counts.truth >= 8);
  assert.ok(counts.dare >= 6);
  assert.ok(counts.group >= 3);
  assert.equal(counts.all, counts.truth + counts.dare + counts.group);

  for (const item of CURATED_TOD_BANK) {
    assert.equal(isChallengeTextSafe(item.text), true, `Unsafe prompt: ${item.id}`);
  }
});

test('filterPromptBank filters accurately by type, intensity, and category', () => {
  const spicyTruths = filterPromptBank(CURATED_TOD_BANK, { type: 'truth', intensity: 'spicy' });
  assert.ok(spicyTruths.length > 0);
  assert.ok(spicyTruths.every((i) => i.type === 'truth' && i.intensity === 'spicy'));

  const funnyOnly = filterPromptBank(CURATED_TOD_BANK, { category: 'Funny' });
  assert.ok(funnyOnly.length > 0);
  assert.ok(funnyOnly.every((i) => i.category === 'Funny'));
});

test('pickRandomPrompt avoids repeating excludeId when alternatives exist', () => {
  const pair = CURATED_TOD_BANK.slice(0, 2);
  const picked = pickRandomPrompt(pair, pair[0].id);
  assert.equal(picked?.id, pair[1].id);
  assert.equal(pickRandomPrompt([]), null);
});
