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
import {
  DEFAULT_SHARE_MESSAGE,
  buildFacebookShareUrl,
  buildPlatformShareUrl,
  composeShareText,
} from './formatters';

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

test('SHARE_CARD_THEMES defaults to Whisper brand gradient and has safe fallback', () => {
  assert.ok(SHARE_CARD_THEMES.length >= 4);
  const ids = new Set(SHARE_CARD_THEMES.map((t) => t.id));
  assert.equal(ids.size, SHARE_CARD_THEMES.length);
  assert.equal(SHARE_CARD_THEMES[0].id, 'whisper-aurora');
  assert.equal(SHARE_CARD_THEMES[0].name, 'Whisper');
  assert.equal(getShareCardTheme('does-not-exist').id, SHARE_CARD_THEMES[0].id);
  assert.equal(getShareCardTheme('midnight-ink').name, 'Midnight');
});

test('STATUS_SHARE_TEMPLATES includes default copy and all requested variations', () => {
  const headlines = STATUS_SHARE_TEMPLATES.map((t) => t.headline);
  assert.equal(STATUS_SHARE_TEMPLATES[0].headline, 'Send me something on Whisper!');
  assert.equal(
    STATUS_SHARE_TEMPLATES[0].subtitle,
    "Anonymous messages, honest answers and good vibes. Let's see what you've got."
  );
  assert.ok(headlines.includes('Send me anonymous messages!'));
  assert.ok(headlines.includes('What have you always wanted to tell me?'));
  assert.ok(headlines.includes("Let's see what you really think about me."));
  assert.ok(headlines.includes("Send a whisper. I'm listening."));
  assert.ok(headlines.includes('Challenge me on Whisper!'));
  assert.equal(getStatusShareTemplate('missing').id, STATUS_SHARE_TEMPLATES[0].id);
});

test('wrapTextByWords preserves every word across wrapped lines', () => {
  const input = "Anonymous messages, honest answers and good vibes. Let's see what you've got.";
  const lines = wrapTextByWords(input, 26, (s) => s.length);
  assert.ok(lines.length >= 2);
  assert.equal(lines.join(' '), input);
});

test('buildWhatsAppDirectText matches requested playful copy and link', () => {
  const url = 'https://whisper.app/nathan';
  const text = buildWhatsAppDirectText(url);
  assert.equal(text, `Send me an anonymous message! Don't hold back \u{1F440}\n\n${url}`);
});

test('getShortShareUrl and getShareCardFilename format cleanly', () => {
  assert.equal(getShortShareUrl('https://whisper.app/nathan/'), 'whisper.app/nathan');
  assert.equal(getShareCardFilename('@Nathan_Cole!'), 'whisper-nathan_cole-status.png');
});

test('composeShareText appends link cleanly without duplicating it', () => {
  const url = 'https://whisper.app/maya';
  assert.equal(composeShareText('Say hi!', url), `Say hi!\n\n${url}`);
  assert.equal(composeShareText('', url), `${DEFAULT_SHARE_MESSAGE}\n\n${url}`);
  assert.equal(composeShareText(`Drop one at ${url}`, url), `Drop one at ${url}`);
});

test('buildPlatformShareUrl builds valid platform links for WhatsApp, X, Facebook, and Telegram', () => {
  const url = 'https://whisper.app/maya';
  const msg = 'Send me something on Whisper 👀';

  const wa = buildPlatformShareUrl('whatsapp', msg, url);
  assert.ok(wa.startsWith('https://wa.me/?text='));
  assert.ok(decodeURIComponent(wa).includes(msg));
  assert.ok(decodeURIComponent(wa).includes(url));

  const x = new URL(buildPlatformShareUrl('x', msg, url));
  assert.equal(x.origin + x.pathname, 'https://x.com/intent/tweet');
  assert.equal(x.searchParams.get('text'), msg);
  assert.equal(x.searchParams.get('url'), url);

  const fb = new URL(buildFacebookShareUrl(url, msg));
  assert.equal(fb.origin + fb.pathname, 'https://www.facebook.com/sharer/sharer.php');
  assert.equal(fb.searchParams.get('u'), url);
  assert.equal(fb.searchParams.get('quote'), msg);

  const tg = new URL(buildPlatformShareUrl('telegram', msg, url));
  assert.equal(tg.origin + tg.pathname, 'https://t.me/share/url');
  assert.equal(tg.searchParams.get('url'), url);
  assert.equal(tg.searchParams.get('text'), msg);
});

