import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INSTALL_BANNER_COOLDOWN_MS,
  getDefaultInstallPlatform,
  getInstallButtonMode,
  getInstallPlatformLabel,
  isAndroidDevice,
  isInAppBrowser,
  isIosDevice,
  isIosSafari,
  isStandaloneDisplay,
  isWindowsDevice,
  parseDismissedTimestamp,
  shouldBypassServiceWorkerCache,
  shouldShowInstallBanner,
} from './pwa';

test('isStandaloneDisplay detects both matchMedia and iOS navigator.standalone', () => {
  assert.equal(isStandaloneDisplay(true, false), true);
  assert.equal(isStandaloneDisplay(false, true), true);
  assert.equal(isStandaloneDisplay(true, true), true);
  assert.equal(isStandaloneDisplay(false, false), false);
  assert.equal(isStandaloneDisplay(false, undefined), false);
});

test('isIosDevice detects iPhone, iPad, iPod, and iPadOS desktop-mode Safari', () => {
  assert.equal(
    isIosDevice('Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15'),
    true
  );
  assert.equal(
    isIosDevice('Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15'),
    true
  );
  assert.equal(
    isIosDevice('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 'MacIntel', 5),
    true
  );
  assert.equal(
    isIosDevice('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 'MacIntel', 0),
    false
  );
  assert.equal(
    isIosDevice('Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/125.0.0.0 Mobile Safari/537.36'),
    false
  );
  assert.equal(
    isIosSafari('Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1'),
    true
  );
  assert.equal(
    isIosSafari('Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/125.0.0.0 Mobile/15E148 Safari/604.1'),
    false
  );
  assert.equal(
    isIosSafari('Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 WhatsApp/2.24'),
    false
  );
});

test('shouldShowInstallBanner respects standalone state, capability, and 14-day cooldown', () => {
  const now = 1_700_000_000_000;
  assert.equal(
    shouldShowInstallBanner({
      isInstalled: true,
      canPrompt: true,
      isIos: false,
      dismissedAtMs: null,
      nowMs: now,
    }),
    false
  );
  assert.equal(
    shouldShowInstallBanner({
      isInstalled: false,
      canPrompt: false,
      isIos: false,
      dismissedAtMs: null,
      nowMs: now,
    }),
    false
  );
  assert.equal(
    shouldShowInstallBanner({
      isInstalled: false,
      canPrompt: true,
      isIos: false,
      dismissedAtMs: null,
      nowMs: now,
    }),
    true
  );
  assert.equal(
    shouldShowInstallBanner({
      isInstalled: false,
      canPrompt: true,
      isIos: false,
      dismissedAtMs: now - (INSTALL_BANNER_COOLDOWN_MS - 1000),
      nowMs: now,
    }),
    false
  );
  assert.equal(
    shouldShowInstallBanner({
      isInstalled: false,
      canPrompt: false,
      isIos: true,
      dismissedAtMs: now - (INSTALL_BANNER_COOLDOWN_MS + 1000),
      nowMs: now,
    }),
    true
  );
  assert.equal(parseDismissedTimestamp('not-a-number'), null);
  assert.equal(parseDismissedTimestamp('0'), null);
  assert.equal(parseDismissedTimestamp(String(now)), now);
});

test('getInstallButtonMode hides button when installed and differentiates prompt vs iOS', () => {
  assert.equal(getInstallButtonMode({ isInstalled: true, canPrompt: true, isIos: true }), 'hidden');
  assert.equal(getInstallButtonMode({ isInstalled: false, canPrompt: true, isIos: false }), 'prompt');
  assert.equal(getInstallButtonMode({ isInstalled: false, canPrompt: false, isIos: true }), 'ios');
  assert.equal(getInstallButtonMode({ isInstalled: false, canPrompt: false, isIos: false }), 'hidden');
});

test('shouldBypassServiceWorkerCache blocks API, Supabase, auth tokens, and mutations', () => {
  assert.equal(shouldBypassServiceWorkerCache('https://whisper.app/api/messages', 'GET'), true);
  assert.equal(shouldBypassServiceWorkerCache('https://whisper.app/api/auth/login', 'POST'), true);
  assert.equal(shouldBypassServiceWorkerCache('https://abc.supabase.co/rest/v1/messages', 'GET'), true);
  assert.equal(shouldBypassServiceWorkerCache('https://abc.supabase.co/auth/v1/token', 'POST'), true);
  assert.equal(shouldBypassServiceWorkerCache('https://whisper.app/callback?access_token=secret', 'GET'), true);
  assert.equal(shouldBypassServiceWorkerCache('https://whisper.app/callback?code=1234', 'GET'), true);
  assert.equal(shouldBypassServiceWorkerCache('https://whisper.app/assets/app.js', 'POST'), true);
  assert.equal(shouldBypassServiceWorkerCache('https://whisper.app/assets/app.js', 'GET'), false);
  assert.equal(shouldBypassServiceWorkerCache('https://whisper.app/pwa-512x512.png', 'GET'), false);
  assert.equal(shouldBypassServiceWorkerCache('https://whisper.app/offline.html', 'GET'), false);
});

test('isAndroidDevice, isInAppBrowser, and getDefaultInstallPlatform identify platforms accurately', () => {
  const androidChrome =
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Mobile Safari/537.36';
  const iosSafari =
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1';
  const androidWhatsApp =
    'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 WhatsApp/2.24.10';
  const iosInstagram =
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Instagram 330.0';
  const desktopChrome =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/125.0.0.0 Safari/537.36';

  assert.equal(isAndroidDevice(androidChrome), true);
  assert.equal(isAndroidDevice(iosSafari), false);
  assert.equal(isAndroidDevice(desktopChrome), false);

  assert.equal(isWindowsDevice(desktopChrome), true);
  assert.equal(isWindowsDevice('', 'Win32'), true);
  assert.equal(isWindowsDevice(androidChrome), false);
  assert.equal(isWindowsDevice(iosSafari), false);

  assert.equal(isInAppBrowser(androidChrome), false);
  assert.equal(isInAppBrowser(iosSafari), false);
  assert.equal(isInAppBrowser(androidWhatsApp), true);
  assert.equal(isInAppBrowser(iosInstagram), true);

  assert.equal(getDefaultInstallPlatform(iosSafari), 'ios');
  assert.equal(getDefaultInstallPlatform(androidChrome), 'android');
  assert.equal(getDefaultInstallPlatform(desktopChrome), 'windows');

  assert.equal(getInstallPlatformLabel('android'), 'Android');
  assert.equal(getInstallPlatformLabel('ios'), 'iOS');
  assert.equal(getInstallPlatformLabel('windows'), 'Windows');
});

