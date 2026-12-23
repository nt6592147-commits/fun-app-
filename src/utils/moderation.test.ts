import test from 'node:test';
import assert from 'node:assert/strict';
import {
  moderateMessageInput,
  validateUsername,
  sanitizeText,
  isValidHttpUrl,
} from './moderation';
import { computeMessageStats, formatRelativeTime } from './formatters';
import type { AnonymousMessage } from '../types';

test('moderateMessageInput accepts normal respectful messages', () => {
  const res = moderateMessageInput('What is one book that changed your perspective this year?');
  assert.equal(res.allowed, true);
  assert.equal(res.flagged, false);
});

test('moderateMessageInput rejects empty or oversized messages', () => {
  assert.equal(moderateMessageInput('   ').allowed, false);
  assert.equal(moderateMessageInput('a'.repeat(501)).allowed, false);
});

test('moderateMessageInput blocks profanity, severe abuse, and spam', () => {
  assert.equal(moderateMessageInput('kys right now').allowed, false);
  assert.equal(moderateMessageInput('You are a total bastard').allowed, false);
  assert.equal(
    moderateMessageInput('Check https://a.com https://b.com https://c.com').allowed,
    false
  );
  assert.equal(moderateMessageInput('aaaaaaaaaaaaa').allowed, false);
});

test('moderateMessageInput enforces recipient blocked keyword rules', () => {
  const res = moderateMessageInput('Hey talk about crypto please', ['crypto']);
  assert.equal(res.allowed, false);
  assert.equal(res.flagged, true);
});

test('sanitizeText strips HTML angle brackets and control chars', () => {
  assert.equal(sanitizeText('<script>alert(1)</script> hello'), 'scriptalert(1)/script hello');
});

test('validateUsername checks format, length, emails, and reserved names', () => {
  assert.equal(validateUsername('Nathan_99').valid, true);
  assert.equal(validateUsername('Nathan_99').normalized, 'nathan_99');
  assert.equal(validateUsername('ab').valid, false);
  assert.equal(validateUsername('admin').valid, false);
  assert.equal(validateUsername('bad name!').valid, false);
  assert.equal(validateUsername('bad name!').error, 'Use only letters, numbers, and underscores.');
  assert.equal(validateUsername('alice@gmail.com').valid, false);
  assert.equal(validateUsername('alice@gmail.com').error, 'Use a username, not an email address.');
});

test('isValidHttpUrl permits safe schemes and relative paths only', () => {
  assert.equal(isValidHttpUrl('https://example.com/a.jpg'), true);
  assert.equal(isValidHttpUrl('/src/assets/images/test.jpg'), true);
  assert.equal(isValidHttpUrl('javascript:alert(1)'), false);
});

test('computeMessageStats aggregates unread, favorites, responded, and 7-day trend', () => {
  const now = new Date('2026-12-19T12:00:00Z');
  const msgs: AnonymousMessage[] = [
    {
      id: '1',
      recipientId: 'u1',
      recipientUsername: 'nathan',
      content: 'Nice work!',
      category: 'compliment',
      promptText: 'Prompt',
      status: 'active',
      isRead: false,
      isFavorite: true,
      isReported: false,
      responseText: 'Thank you!',
      createdAt: new Date('2026-12-19T10:00:00Z'),
      updatedAt: new Date('2026-12-19T10:00:00Z'),
    },
    {
      id: '2',
      recipientId: 'u1',
      recipientUsername: 'nathan',
      content: 'Coffee or tea?',
      category: 'question',
      promptText: 'Prompt',
      status: 'active',
      isRead: true,
      isFavorite: false,
      isReported: false,
      createdAt: new Date('2026-12-18T10:00:00Z'),
      updatedAt: new Date('2026-12-18T10:00:00Z'),
    },
  ];
  const stats = computeMessageStats(msgs, now);
  assert.equal(stats.total, 2);
  assert.equal(stats.unread, 1);
  assert.equal(stats.favorites, 1);
  assert.equal(stats.responded, 1);
  assert.equal(stats.last7Days.length, 7);
  assert.equal(stats.last7Days[6].count, 1);
  assert.equal(stats.last7Days[5].count, 1);
});

test('formatRelativeTime formats minutes, hours, and days cleanly', () => {
  const now = new Date('2026-12-19T12:00:00Z');
  assert.equal(formatRelativeTime(new Date('2026-12-19T11:59:40Z'), now), 'Just now');
  assert.equal(formatRelativeTime(new Date('2026-12-19T11:59:10Z'), now), 'Just now');
  assert.equal(formatRelativeTime(new Date('2026-12-19T11:45:00Z'), now), '15m ago');
  assert.equal(formatRelativeTime(new Date('2026-12-19T09:00:00Z'), now), '3h ago');
  assert.equal(formatRelativeTime(new Date('2026-12-17T12:00:00Z'), now), '2d ago');
});
