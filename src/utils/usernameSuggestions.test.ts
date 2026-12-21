import test from 'node:test';
import assert from 'node:assert/strict';
import {
  generateUsernameSuggestions,
  generateRecoveryCode,
  looksLikeEmail,
  normalizeHandle,
  normalizeRecoveryCode,
  toInternalAuthIdentifier,
} from './usernameSuggestions';

test('generateUsernameSuggestions produces requested friendly variants for Nathan', () => {
  const list = generateUsernameSuggestions('Nathan', [], 2026);
  const displays = list.map((s) => s.display);
  assert.ok(displays.includes('Nathan01'));
  assert.ok(displays.includes('Nathan_21'));
  assert.ok(displays.includes('ItsNathan'));
  assert.ok(displays.includes('NathanX'));
  assert.ok(displays.includes('RealNathan'));
  assert.ok(displays.includes('NathanVibes'));
  assert.ok(displays.includes('NathanOfficial'));
  assert.ok(displays.includes('HeyNathan'));
  assert.ok(displays.includes('Nathan247'));
  assert.ok(displays.includes('Nathan_2026'));
  assert.equal(list.length, 10);
});

test('generateUsernameSuggestions skips already taken handles and duplicates', () => {
  const list = generateUsernameSuggestions('nathan', ['nathan01', 'itsnathan'], 2026);
  const handles = list.map((s) => s.handle);
  assert.equal(handles.includes('nathan01'), false);
  assert.equal(handles.includes('itsnathan'), false);
  assert.equal(new Set(handles).size, handles.length);
});

test('generateUsernameSuggestions enforces length limit and returns empty for 1 char', () => {
  assert.deepEqual(generateUsernameSuggestions('a'), []);
  const longList = generateUsernameSuggestions('VeryLongExampleUsernameHere');
  for (const s of longList) {
    assert.ok(s.handle.length >= 3 && s.handle.length <= 24);
  }
});

test('normalizeHandle strips spaces, symbols, and leading @', () => {
  assert.equal(normalizeHandle('  @Nathan_Cole! '), 'nathan_cole');
});

test('looksLikeEmail distinguishes email addresses from usernames and @handles', () => {
  assert.equal(looksLikeEmail('alice@gmail.com'), true);
  assert.equal(looksLikeEmail('  user.name@domain.co.uk  '), true);
  assert.equal(looksLikeEmail('@nathan'), false);
  assert.equal(looksLikeEmail('nathan_21'), false);
  assert.equal(looksLikeEmail(''), false);
});

test('generateRecoveryCode matches readable grouped format', () => {
  const code = generateRecoveryCode();
  assert.match(code, /^HD-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  assert.equal(normalizeRecoveryCode(code).length, 14);
});

test('toInternalAuthIdentifier produces deterministic lowercase internal email', () => {
  assert.equal(toInternalAuthIdentifier('@Nathan_21'), 'u.nathan_21@hushdrop.app');
});
