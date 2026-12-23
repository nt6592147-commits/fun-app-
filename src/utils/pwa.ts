export const INSTALL_BANNER_DISMISS_KEY = 'hushdrop_pwa_install_dismissed_at';
export const INSTALL_BANNER_COOLDOWN_MS = 1000 * 60 * 60 * 24 * 14; // 14 days

export type InstallButtonMode = 'hidden' | 'prompt' | 'ios';

/**
 * Determines whether the app is currently running in standalone (installed) mode.
 */
export function isStandaloneDisplay(
  displayModeStandalone: boolean,
  navigatorStandalone?: boolean
): boolean {
  return Boolean(displayModeStandalone || navigatorStandalone === true);
}

/**
 * Detects iPhone, iPad, iPod, and iPadOS 13+ desktop-mode Safari user agents.
 */
export function isIosDevice(
  userAgent: string,
  platform = '',
  maxTouchPoints = 0
): boolean {
  const ua = userAgent.toLowerCase();
  if (/iphone|ipad|ipod/.test(ua)) return true;
  // iPadOS 13+ reports Macintosh in userAgent while exposing multi-touch points
  return platform === 'MacIntel' && maxTouchPoints > 1;
}

/**
 * Returns true when running in Safari on iPhone/iPad (not Chrome/Firefox/Edge/in-app browsers).
 */
export function isIosSafari(
  userAgent: string,
  platform = '',
  maxTouchPoints = 0
): boolean {
  if (!isIosDevice(userAgent, platform, maxTouchPoints)) return false;
  const ua = userAgent.toLowerCase();
  if (/crios|fxios|edgios|opios|opt\/|fban|fbav|instagram|whatsapp|tiktok/.test(ua)) {
    return false;
  }
  return ua.includes('safari') && ua.includes('webkit');
}

export type InstallPlatform = 'android' | 'ios' | 'windows';

/**
 * Detects Android phones and tablets from userAgent.
 */
export function isAndroidDevice(userAgent: string): boolean {
  return /android/i.test(userAgent);
}

/**
 * Detects Windows desktops, laptops, and tablets from userAgent or platform.
 */
export function isWindowsDevice(userAgent: string, platform = ''): boolean {
  if (/windows|win32|win64|wow64/i.test(userAgent)) return true;
  return /^win/i.test(platform);
}

/**
 * Detects embedded in-app browsers (WhatsApp, Instagram, Facebook, TikTok, etc.)
 * where native install prompts or Safari's Add to Home Screen are unavailable.
 */
export function isInAppBrowser(userAgent: string): boolean {
  return /fban|fbav|instagram|whatsapp|tiktok|snapchat|line\/|wv\)|micromessenger/i.test(
    userAgent
  );
}

/**
 * Returns the best default platform for the install experience based on the current device.
 */
export function getDefaultInstallPlatform(
  userAgent: string,
  platform = '',
  maxTouchPoints = 0
): InstallPlatform {
  if (isIosDevice(userAgent, platform, maxTouchPoints)) return 'ios';
  if (isAndroidDevice(userAgent)) return 'android';
  if (isWindowsDevice(userAgent, platform)) return 'windows';
  return 'android';
}

export function getInstallPlatformLabel(platform: InstallPlatform): string {
  switch (platform) {
    case 'ios':
      return 'iOS';
    case 'windows':
      return 'Windows';
    case 'android':
    default:
      return 'Android';
  }
}

/**
 * Parses a stored dismissal timestamp safely.
 */
export function parseDismissedTimestamp(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const num = Number(raw);
  return Number.isFinite(num) && num > 0 ? num : null;
}

/**
 * Determines whether the subtle non-blocking install banner may be shown.
 */
export function shouldShowInstallBanner(input: {
  isInstalled: boolean;
  canPrompt: boolean;
  isIos: boolean;
  dismissedAtMs: number | null;
  nowMs?: number;
}): boolean {
  if (input.isInstalled) return false;
  if (!input.canPrompt && !input.isIos) return false;
  if (input.dismissedAtMs !== null) {
    const now = input.nowMs ?? Date.now();
    if (now - input.dismissedAtMs < INSTALL_BANNER_COOLDOWN_MS) {
      return false;
    }
  }
  return true;
}

/**
 * Chooses what the Install Whisper button should render.
 */
export function getInstallButtonMode(input: {
  isInstalled: boolean;
  canPrompt: boolean;
  isIos: boolean;
}): InstallButtonMode {
  if (input.isInstalled) return 'hidden';
  if (input.canPrompt) return 'prompt';
  if (input.isIos) return 'ios';
  return 'hidden';
}

/**
 * Returns true if a request must NEVER be cached by the service worker
 * (API routes, Supabase backend/auth/storage, non-GET requests, auth/token URLs).
 */
export function shouldBypassServiceWorkerCache(
  urlString: string,
  method = 'GET',
  origin?: string
): boolean {
  if (method.toUpperCase() !== 'GET') return true;
  let parsed: URL;
  try {
    parsed = new URL(urlString, origin || 'https://whisper.local');
  } catch {
    return true;
  }

  const host = parsed.hostname.toLowerCase();
  const path = parsed.pathname.toLowerCase();

  // Never cache backend APIs, Supabase auth/REST/realtime/storage, or Edge Functions
  if (path.startsWith('/api/')) return true;
  if (host.endsWith('.supabase.co') || host.endsWith('.supabase.in')) return true;
  if (path.startsWith('/auth/') || path.startsWith('/rest/') || path.startsWith('/realtime/')) {
    return true;
  }

  // Never cache URLs carrying sensitive auth/session query parameters
  for (const key of ['access_token', 'refresh_token', 'token', 'code', 'apikey']) {
    if (parsed.searchParams.has(key)) return true;
  }

  return false;
}
