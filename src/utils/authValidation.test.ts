import assert from 'node:assert/strict';
import test from 'node:test';
import {
  looksLikeEmail,
  maskEmailAddress,
  normalizeEmail,
  validateEmailAddress,
  validatePasswordPair,
} from './authValidation.ts';
import {
  buildCircleInviteUrl,
  buildDefaultRoomName,
  buildWhatsAppInviteUrl,
} from './circles.ts';

test('validateEmailAddress accepts valid emails and normalizes case', () => {
  const res = validateEmailAddress('  Player@Example.COM ');
  assert.equal(res.ok, true);
  if (res.ok) assert.equal(res.email, 'player@example.com');
});

test('validateEmailAddress rejects invalid emails', () => {
  assert.equal(validateEmailAddress('').ok, false);
  assert.equal(validateEmailAddress('not-an-email').ok, false);
  assert.equal(validateEmailAddress('user@domain').ok, false);
  assert.equal(validateEmailAddress('user@domain.c').ok, false);
  assert.equal(validateEmailAddress('bad email@test.com').ok, false);
});

test('validatePasswordPair checks length and confirmation match', () => {
  assert.equal(validatePasswordPair('12345').ok, false);
  assert.equal(validatePasswordPair('secret1', 'secret2').ok, false);
  assert.equal(validatePasswordPair('secret1', 'secret1').ok, true);
  assert.equal(validatePasswordPair('secret1').ok, true);
});

test('looksLikeEmail distinguishes @handle from email address', () => {
  assert.equal(looksLikeEmail('@nathan'), false);
  assert.equal(looksLikeEmail('nathan'), false);
  assert.equal(looksLikeEmail('nathan@example.com'), true);
});

test('maskEmailAddress hides local part safely', () => {
  assert.equal(maskEmailAddress('alex@example.com'), 'al**@example.com');
  assert.equal(maskEmailAddress('a@example.com'), 'a***@example.com');
  assert.equal(maskEmailAddress(''), '');
});

test('normalizeEmail trims and lowercases', () => {
  assert.equal(normalizeEmail('  Hello@Test.IO '), 'hello@test.io');
});

test('buildDefaultRoomName creates friendly fallback', () => {
  assert.equal(buildDefaultRoomName(''), 'Truth or Dare Room');
  assert.equal(buildDefaultRoomName('@maya'), "maya's Room");
  assert.equal(buildDefaultRoomName('  Devon  '), "Devon's Room");
});

test('buildCircleInviteUrl appends invite token when provided', () => {
  assert.equal(
    buildCircleInviteUrl('ab12cd', 'tok_xyz', 'https://whisper.app/'),
    'https://whisper.app/join/AB12CD?t=tok_xyz'
  );
  assert.equal(
    buildCircleInviteUrl('ab12cd', null, 'https://whisper.app'),
    'https://whisper.app/join/AB12CD'
  );
});

test('buildWhatsAppInviteUrl encodes message and invite link safely', () => {
  const url = buildWhatsAppInviteUrl('Friday Night', 'https://whisper.app/join/AB12CD?t=tok');
  assert.ok(url.startsWith('https://wa.me/?text='));
  assert.ok(decodeURIComponent(url).includes('Friday Night'));
  assert.ok(decodeURIComponent(url).includes('https://whisper.app/join/AB12CD?t=tok'));
});
