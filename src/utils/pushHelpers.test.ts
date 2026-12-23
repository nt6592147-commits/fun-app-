import assert from 'node:assert/strict';
import test from 'node:test';
import * as webpush from 'web-push';
import {
  buildPushPayload,
  detectDeviceLabel,
  getNotificationSettingsInstructions,
  isIosSafariWithoutStandalone,
  isValidPushEndpoint,
  resolveSafeDestination,
  shouldShowNotificationBanner,
  shouldShowNotificationOnboarding,
  shouldSuppressDuplicatePush,
  urlBase64ToUint8Array,
  validatePushSubscriptionInput,
} from './pushHelpers.ts';

test('urlBase64ToUint8Array decodes a real VAPID public key to 65-byte uncompressed P-256 point', () => {
  const keys = webpush.generateVAPIDKeys();
  const decoded = urlBase64ToUint8Array(keys.publicKey);
  assert.equal(decoded.length, 65);
  assert.equal(decoded[0], 0x04);
});

test('resolveSafeDestination allows relative app paths including query/hash and blocks open redirects', () => {
  assert.equal(resolveSafeDestination('/inbox'), '/inbox');
  assert.equal(resolveSafeDestination('/messages/123e4567-e89b-12d3-a456-426614174000'), '/messages/123e4567-e89b-12d3-a456-426614174000');
  assert.equal(resolveSafeDestination('/circles/AB12CD?t=token_123'), '/circles/AB12CD?t=token_123');
  assert.equal(resolveSafeDestination('/settings#notifications'), '/settings#notifications');
  assert.equal(resolveSafeDestination('https://evil.example/phish'), '/inbox');
  assert.equal(resolveSafeDestination('//evil.example'), '/inbox');
  assert.equal(resolveSafeDestination('javascript:alert(1)'), '/inbox');
  assert.equal(resolveSafeDestination('/inbox\r\nSet-Cookie: a=b'), '/inbox');
  assert.equal(resolveSafeDestination('/\\evil.example'), '/inbox');
});

test('isValidPushEndpoint enforces HTTPS and bounded URLs', () => {
  assert.equal(isValidPushEndpoint('https://fcm.googleapis.com/fcm/send/abc123456'), true);
  assert.equal(isValidPushEndpoint('http://insecure.example/push/abc123456'), false);
  assert.equal(isValidPushEndpoint('javascript:void(0)'), false);
  assert.equal(isValidPushEndpoint('https://a.co/' + 'x'.repeat(2100)), false);
});

test('validatePushSubscriptionInput accepts valid subscriptions and rejects malformed keys', () => {
  const valid = validatePushSubscriptionInput({
    endpoint: 'https://fcm.googleapis.com/fcm/send/example-endpoint-id',
    keys: {
      p256dh: 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM',
      auth: 'tBHItJI5svbpez7KI4CCXg',
    },
    deviceLabel: 'Chrome on Android',
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.deviceLabel, 'Chrome on Android');
  }

  const badEndpoint = validatePushSubscriptionInput({
    endpoint: 'http://bad.example/push',
    keys: { p256dh: 'a'.repeat(30), auth: 'b'.repeat(16) },
  });
  assert.equal(badEndpoint.ok, false);

  const badKey = validatePushSubscriptionInput({
    endpoint: 'https://fcm.googleapis.com/fcm/send/example-endpoint-id',
    keys: { p256dh: 'short', auth: 'b'.repeat(16) },
  });
  assert.equal(badKey.ok, false);
});

test('buildPushPayload returns branded privacy-safe copy and exact deep links', () => {
  const uuid = '123e4567-e89b-12d3-a456-426614174000';
  const msg = buildPushPayload('new_message', uuid);
  assert.equal(msg.title, 'New Whisper! \u{1F440}');
  assert.equal(msg.body, 'Someone just sent you an anonymous message.');
  assert.equal(msg.url, '/inbox');
  assert.equal(msg.tag, `hushdrop-new-message-${uuid}`);

  const react = buildPushPayload('reaction', uuid);
  assert.equal(react.title, 'New Reaction \u2728');
  assert.equal(react.url, `/messages/${uuid}`);

  const invalidIdReact = buildPushPayload('reaction', '../../admin');
  assert.equal(invalidIdReact.url, '/inbox');

  const resp = buildPushPayload('response', uuid);
  assert.equal(resp.title, 'New Reply \u{1F4AC}');
  assert.equal(resp.body, 'You have received a new reply.');
  assert.equal(resp.url, `/messages/${uuid}`);

  const invite = buildPushPayload('circle_invite', 'ab7k9m');
  assert.equal(invite.title, 'Game Invitation \u{1F3AE}');
  assert.equal(invite.body, 'Someone invited you to play Truth or Dare.');
  assert.equal(invite.url, '/circles/AB7K9M');

  const accepted = buildPushPayload('circle_invite_accepted', 'AB7K9M');
  assert.equal(accepted.title, 'Invite Accepted! \u{1F389}');
  assert.equal(accepted.url, '/circles/AB7K9M');

  const turn = buildPushPayload('circle_turn', 'AB7K9M');
  assert.equal(turn.title, 'Your Turn! \u{1F525}');
  assert.equal(turn.url, '/circles/AB7K9M');

  const badCode = buildPushPayload('circle_invite', '../../evil');
  assert.equal(badCode.url, '/notifications');

  const acct = buildPushPayload('account');
  assert.equal(acct.title, 'Account Alert \u{1F512}');
  assert.equal(acct.url, '/settings');
});

test('shouldSuppressDuplicatePush collapses retries within window and expires cleanly', () => {
  const cache = new Map<string, number>();
  assert.equal(shouldSuppressDuplicatePush(cache, 'u1:new_message:t1', 1000, 10_000), false);
  assert.equal(shouldSuppressDuplicatePush(cache, 'u1:new_message:t1', 4000, 10_000), true);
  assert.equal(shouldSuppressDuplicatePush(cache, 'u1:new_message:t2', 5000, 10_000), false);
  assert.equal(shouldSuppressDuplicatePush(cache, 'u1:new_message:t1', 11_500, 10_000), false);
});

test('getNotificationSettingsInstructions gives platform-specific steps', () => {
  assert.equal(getNotificationSettingsInstructions('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)').platform, 'iPhone & iPad');
  assert.equal(getNotificationSettingsInstructions('Mozilla/5.0 (Linux; Android 14; Pixel 8)').platform, 'Android');
  assert.equal(getNotificationSettingsInstructions('Mozilla/5.0 (Macintosh; Intel Mac OS X) Safari/605.1.15').platform, 'Safari');
  assert.equal(getNotificationSettingsInstructions('Mozilla/5.0 (Windows NT 10.0) Chrome/128.0.0.0').platform, 'Browser settings');
});

test('shouldShowNotificationOnboarding and shouldShowNotificationBanner respect user decisions', () => {
  assert.equal(
    shouldShowNotificationOnboarding({
      isAuthenticated: true,
      hasUsername: true,
      onboardingSeen: false,
      permission: 'default',
      isThisDeviceSubscribed: false,
      requiresIosInstall: false,
      supported: true,
    }),
    true
  );
  // Never repeat after seen, granted, denied, or subscribed
  assert.equal(
    shouldShowNotificationOnboarding({
      isAuthenticated: true,
      hasUsername: true,
      onboardingSeen: true,
      permission: 'default',
      isThisDeviceSubscribed: false,
      requiresIosInstall: false,
      supported: true,
    }),
    false
  );
  assert.equal(
    shouldShowNotificationOnboarding({
      isAuthenticated: true,
      hasUsername: true,
      onboardingSeen: false,
      permission: 'denied',
      isThisDeviceSubscribed: false,
      requiresIosInstall: false,
      supported: true,
    }),
    false
  );
  assert.equal(
    shouldShowNotificationOnboarding({
      isAuthenticated: true,
      hasUsername: true,
      onboardingSeen: false,
      permission: 'granted',
      isThisDeviceSubscribed: false,
      requiresIosInstall: false,
      supported: true,
    }),
    false
  );
  // Existing-user banner shows after onboarding seen if not yet subscribed, never when denied or dismissed
  assert.equal(
    shouldShowNotificationBanner({
      isAuthenticated: true,
      onboardingOpen: false,
      bannerDismissedThisSession: false,
      isThisDeviceSubscribed: false,
      permission: 'default',
      supported: true,
      requiresIosInstall: false,
    }),
    true
  );
  assert.equal(
    shouldShowNotificationBanner({
      isAuthenticated: true,
      onboardingOpen: false,
      bannerDismissedThisSession: false,
      isThisDeviceSubscribed: false,
      permission: 'denied',
      supported: true,
      requiresIosInstall: false,
    }),
    false
  );
  assert.equal(
    shouldShowNotificationBanner({
      isAuthenticated: true,
      onboardingOpen: false,
      bannerDismissedThisSession: true,
      isThisDeviceSubscribed: false,
      permission: 'default',
      supported: true,
      requiresIosInstall: false,
    }),
    false
  );
});

test('detectDeviceLabel and isIosSafariWithoutStandalone return clean browser labels', () => {
  assert.equal(
    detectDeviceLabel('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/128.0.0.0 Mobile Safari/537.36'),
    'Chrome on Android'
  );
  assert.equal(
    detectDeviceLabel('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1'),
    'Safari on iPhone'
  );
  assert.equal(isIosSafariWithoutStandalone('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)', false), true);
  assert.equal(isIosSafariWithoutStandalone('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)', true), false);
  assert.equal(isIosSafariWithoutStandalone('Mozilla/5.0 (Linux; Android 14)', false), false);
});

test('VAPID base64url keys round-trip cleanly into Web Crypto ECDSA P-256 JWK for Edge Runtime', async () => {
  const keys = webpush.generateVAPIDKeys();
  const pub = urlBase64ToUint8Array(keys.publicKey);
  const priv = urlBase64ToUint8Array(keys.privateKey);
  const toB64Url = (u8: Uint8Array) =>
    Buffer.from(u8).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

  const pubJwk = { kty: 'EC', crv: 'P-256', x: toB64Url(pub.slice(1, 33)), y: toB64Url(pub.slice(33, 65)), ext: true };
  const privJwk = { ...pubJwk, d: toB64Url(priv) };

  const cryptoPub = await crypto.subtle.importKey('jwk', pubJwk, { name: 'ECDSA', namedCurve: 'P-256' }, true, ['verify']);
  const cryptoPriv = await crypto.subtle.importKey('jwk', privJwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);

  const sample = new TextEncoder().encode('hushdrop-vapid-check');
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, cryptoPriv, sample);
  const verified = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, cryptoPub, sig, sample);
  assert.equal(verified, true);
});
