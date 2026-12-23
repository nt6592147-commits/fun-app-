import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFeedbackEmailContent,
  buildFeedbackMailtoUrl,
  FEEDBACK_OFFICIAL_EMAIL,
  sanitizeHeaderEmail,
  validateFeedbackInput,
} from './feedback.ts';

test('FEEDBACK_OFFICIAL_EMAIL targets the configured owner inbox', () => {
  assert.equal(FEEDBACK_OFFICIAL_EMAIL, 'bignate09129607331@gmail.com');
});

test('sanitizeHeaderEmail rejects invalid emails and CRLF header injection', () => {
  assert.equal(sanitizeHeaderEmail('user@example.com'), 'user@example.com');
  assert.equal(sanitizeHeaderEmail('  alex@domain.co  '), 'alex@domain.co');
  assert.equal(sanitizeHeaderEmail('user@example.com\r\nBcc: evil@test.com'), null);
  assert.equal(sanitizeHeaderEmail('not-an-email'), null);
  assert.equal(sanitizeHeaderEmail(''), null);
});

test('validateFeedbackInput supports optional validated guest contactEmail', () => {
  const ok = validateFeedbackInput({
    category: 'bug_report',
    message: 'The share sheet closes too quickly on mobile Chrome.',
    details: 'Android 14',
    contactEmail: 'visitor@example.com',
    senderName: 'Sam\r\nExtra',
  });
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.contactEmail, 'visitor@example.com');
    assert.equal(ok.senderName, 'Sam Extra');
  }

  const badEmail = validateFeedbackInput({
    category: 'general',
    message: 'This is a valid length message for testing.',
    contactEmail: 'bad-email',
  });
  assert.equal(badEmail.ok, false);
});

test('buildFeedbackMailtoUrl safely encodes category, message, and owner recipient', () => {
  const url = buildFeedbackMailtoUrl({
    category: 'feature_request',
    message: 'Please add dark theme themes & stickers!',
    details: 'Would love more colors',
  });
  assert.ok(url.startsWith('mailto:bignate09129607331@gmail.com?'));
  assert.ok(url.includes('Feature%20Request'));
  assert.ok(url.includes('stickers'));
});

test('buildFeedbackEmailContent escapes HTML in user-submitted feedback', () => {
  const content = buildFeedbackEmailContent({
    id: 'fb-1',
    category: 'bug_report',
    message: '<script>alert(1)</script> broken button',
    displayName: '<b>Alex</b>',
    userEmail: 'alex@example.com',
    createdAt: '2026-12-23T06:00:00Z',
  });
  assert.equal(content.subject, 'New Whisper User Feedback');
  assert.ok(!content.html.includes('<script>'));
  assert.ok(content.html.includes('&lt;script&gt;'));
  assert.ok(content.html.includes('alex@example.com'));
});
