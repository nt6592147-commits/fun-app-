import test from 'node:test';
import assert from 'node:assert/strict';
import { PLAYFUL_SUCCESS_MESSAGES, pickSuccessMessage } from './successMessages';
import {
  SHARE_CARD_HEIGHT,
  SHARE_CARD_THEMES,
  SHARE_CARD_WIDTH,
  STATUS_SHARE_TEMPLATES,
  buildWhatsAppDirectText,
  getShareCardFilename,
  getShareCardTheme,
  getShortShareUrl,
  getStatusShareTemplate,
  wrapTextByWords,
} from './shareCardGenerator';

test('PLAYFUL_SUCCESS_MESSAGES contains engaging non-boring copy', () => {
  assert.ok(PLAYFUL_SUCCESS_MESSAGES.length >= 5);
  for (const msg of PLAYFUL_SUCCESS_MESSAGES) {
    assert.notEqual(msg, 'Your message has been sent.');
    assert.ok(msg.length > 10);
  }
});

test('pickSuccessMessage selects deterministically and avoids immediate repeats', () => {
  const first = pickSuccessMessage(undefined, () => 0);
  assert.equal(first, PLAYFUL_SUCCESS_MESSAGES[0]);
  const second = pickSuccessMessage(first, () => 0);
  assert.notEqual(second, first);
  assert.ok(PLAYFUL_SUCCESS_MESSAGES.includes(second));
});

test('SHARE_CARD dimensions are exact 9:16 vertical HD ratio', () => {
  assert.equal(SHARE_CARD_WIDTH, 1080);
  assert.equal(SHARE_CARD_HEIGHT, 1920);
  assert.equal(SHARE_CARD_WIDTH * 16, SHARE_CARD_HEIGHT * 9);
});

test('SHARE_CARD_THEMES defaults to HushDrop brand gradient and has safe fallback', () => {
  assert.ok(SHARE_CARD_THEMES.length >= 4);
  const ids = new Set(SHARE_CARD_THEMES.map((t) => t.id));
  assert.equal(ids.size, SHARE_CARD_THEMES.length);
  assert.equal(SHARE_CARD_THEMES[0].id, 'hushdrop-aurora');
  assert.equal(SHARE_CARD_THEMES[0].name, 'HushDrop');
  assert.equal(getShareCardTheme('does-not-exist').id, SHARE_CARD_THEMES[0].id);
  assert.equal(getShareCardTheme('midnight-ink').name, 'Midnight');
});

test('STATUS_SHARE_TEMPLATES includes default copy and all requested variations', () => {
  const headlines = STATUS_SHARE_TEMPLATES.map((t) => t.headline);
  assert.equal(STATUS_SHARE_TEMPLATES[0].headline, 'Send me something on HushDrop!');
  assert.equal(
    STATUS_SHARE_TEMPLATES[0].subtitle,
    "Anonymous messages, honest answers and good vibes. Let's see what you've got."
  );
  assert.ok(headlines.includes('Send me anonymous messages!'));
  assert.ok(headlines.includes('What have you always wanted to tell me?'));
  assert.ok(headlines.includes("Let's see what you really think about me."));
  assert.ok(headlines.includes("Drop a message. I'm listening."));
  assert.ok(headlines.includes('Challenge me on HushDrop!'));
  assert.equal(getStatusShareTemplate('missing').id, STATUS_SHARE_TEMPLATES[0].id);
});

test('wrapTextByWords preserves every word across wrapped lines', () => {
  const input = "Anonymous messages, honest answers and good vibes. Let's see what you've got.";
  const lines = wrapTextByWords(input, 26, (s) => s.length);
  assert.ok(lines.length >= 2);
  assert.equal(lines.join(' '), input);
});

test('buildWhatsAppDirectText matches requested playful copy and link', () => {
  const url = 'https://hushdrop.app/nathan';
  const text = buildWhatsAppDirectText(url);
  assert.equal(text, `Send me an anonymous message! Don't hold back \u{1F440}\n\n${url}`);
});

test('getShortShareUrl and getShareCardFilename format cleanly', () => {
  assert.equal(getShortShareUrl('https://hushdrop.app/nathan/'), 'hushdrop.app/nathan');
  assert.equal(getShareCardFilename('@Nathan_Cole!'), 'hushdrop-nathan_cole-status.png');
});
