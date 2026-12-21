import test from 'node:test';
import assert from 'node:assert/strict';
import { toFriendlyAuthError } from '../lib/errors';

test('toFriendlyAuthError preserves clear username and password validation messages', () => {
  assert.equal(
    toFriendlyAuthError(new Error('Use a username, not an email address.')),
    'Use your username, not your email address.'
  );
  assert.equal(
    toFriendlyAuthError(new Error('That username is reserved. Please pick another.')),
    'That username is reserved. Please pick another.'
  );
  assert.equal(
    toFriendlyAuthError(new Error('Username must be at least 3 characters.')),
    'Username must be at least 3 characters.'
  );
  assert.equal(
    toFriendlyAuthError(new Error('Use only letters, numbers, and underscores.')),
    'Use only letters, numbers, and underscores.'
  );
  assert.equal(
    toFriendlyAuthError(new Error('Password must be at least 6 characters.')),
    'Please choose a password with at least 6 characters.'
  );
});

test('toFriendlyAuthError keeps login errors generic and handles setup/network errors', () => {
  assert.equal(
    toFriendlyAuthError(new Error('Username or password is incorrect.')),
    'That username or password does not match. Please try again.'
  );
  assert.equal(
    toFriendlyAuthError(new Error('Sign-ups are not ready yet. Please try again in a little while.')),
    'Sign-in is still being set up. Please try again in a little while.'
  );
  assert.equal(
    toFriendlyAuthError(new Error('Failed to fetch')),
    'Could not connect. Check your internet and try again.'
  );
  assert.equal(
    toFriendlyAuthError(new Error('Too many requests. Please wait a moment.')),
    'You tried too many times in a row. Please wait a minute and try again.'
  );
});
