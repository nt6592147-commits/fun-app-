import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import {
  Check,
  Copy,
  Download,
  Monitor,
  MoreVertical,
  PlusSquare,
  Share,
  Smartphone,
  X,
} from 'lucide-react';
import {
  INSTALL_BANNER_DISMISS_KEY,
  getDefaultInstallPlatform,
  isAndroidDevice,
  isInAppBrowser,
  isIosDevice,
  isIosSafari,
  isStandaloneDisplay,
  isWindowsDevice,
  parseDismissedTimestamp,
  shouldShowInstallBanner,
  type InstallPlatform,
} from '../utils/pwa';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

declare global {
  interface Window {
    __hdBeforeInstallPrompt?: BeforeInstallPromptEvent | null;
  }
}

interface PWAContextValue {
  isInstalled: boolean;
  isInstallable: boolean;
  isIOS: boolean;
  isAndroid: boolean;
  isWindows: boolean;
  isInApp: boolean;
  isIosSafariBrowser: boolean;
  defaultPlatform: InstallPlatform;
  canShowBanner: boolean;
  needRefresh: boolean;
  install: () => Promise<boolean>;
  installOrGuide: (platform?: InstallPlatform) => Promise<void>;
  openInstallGuide: (platform?: InstallPlatform) => void;
  openIOSGuide: () => void;
  dismissBanner: () => void;
  applyUpdate: () => Promise<void>;
  dismissUpdate: () => void;
}

const PWAContext = createContext<PWAContextValue | null>(null);

const SW_UPDATE_INTERVAL_MS = 60 * 60 * 1000; // Check every hour when app stays open

function readDismissedAt(): number | null {
  try {
    return parseDismissedTimestamp(localStorage.getItem(INSTALL_BANNER_DISMISS_KEY));
  } catch {
    return null;
  }
}

export function AndroidIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M17.523 15.341a.75.75 0 1 1 0-1.5.75.75 0 0 1 0 1.5Zm-11.046 0a.75.75 0 1 1 0-1.5.75.75 0 0 1 0 1.5Zm11.405-6.02 1.997-3.459a.416.416 0 0 0-.152-.567.416.416 0 0 0-.568.152l-2.022 3.503A12.163 12.163 0 0 0 12 7.81a12.16 12.16 0 0 0-5.137 1.14L4.84 5.447a.416.416 0 0 0-.568-.152.416.416 0 0 0-.152.567l1.997 3.459C2.688 11.186.343 14.659 0 18.761h24c-.343-4.102-2.688-7.575-6.118-9.44Z" />
    </svg>
  );
}

export function AppleIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43Zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45Z" />
    </svg>
  );
}

export function WindowsIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M2 3.5 11.2 2.2v9H2v-7.7Zm10.5-1.45L22 .75V11.2h-9.5V2.05ZM2 12.8h9.2v9L2 20.5v-7.7Zm10.5 0H22v10.45l-9.5-1.3V12.8Z" />
    </svg>
  );
}

export function PWAProvider({ children }: { children: ReactNode }) {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return isStandaloneDisplay(
      window.matchMedia?.('(display-mode: standalone)').matches ?? false,
      (window.navigator as unknown as { standalone?: boolean }).standalone
    );
  });
  const [isIOS, setIsIOS] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return isIosDevice(
      window.navigator.userAgent || '',
      window.navigator.platform || '',
      window.navigator.maxTouchPoints || 0
    );
  });
  const [isAndroid, setIsAndroid] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return isAndroidDevice(window.navigator.userAgent || '');
  });
  const [isWindows, setIsWindows] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return isWindowsDevice(window.navigator.userAgent || '', window.navigator.platform || '');
  });
  const [isInApp, setIsInApp] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return isInAppBrowser(window.navigator.userAgent || '');
  });
  const [isIosSafariBrowser, setIsIosSafariBrowser] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return isIosSafari(
      window.navigator.userAgent || '',
      window.navigator.platform || '',
      window.navigator.maxTouchPoints || 0
    );
  });
  const [dismissedAtMs, setDismissedAtMs] = useState<number | null>(() => readDismissedAt());
  const [guideOpen, setGuideOpen] = useState(false);
  const [guidePlatform, setGuidePlatform] = useState<InstallPlatform>(() => {
    if (typeof window === 'undefined') return 'android';
    return getDefaultInstallPlatform(
      window.navigator.userAgent || '',
      window.navigator.platform || '',
      window.navigator.maxTouchPoints || 0
    );
  });
  const [copiedLink, setCopiedLink] = useState(false);

  const defaultPlatform = useMemo<InstallPlatform>(() => {
    if (isIOS) return 'ios';
    if (isAndroid) return 'android';
    if (isWindows) return 'windows';
    return 'android';
  }, [isIOS, isAndroid, isWindows]);

  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    immediate: true,
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;
      const win = window as unknown as { __hdSwPollAttached?: boolean };
      if (win.__hdSwPollAttached) return;
      win.__hdSwPollAttached = true;

      const checkForUpdate = () => {
        if (navigator.onLine) {
          void registration.update().catch(() => {});
        }
      };
      window.setInterval(checkForUpdate, SW_UPDATE_INTERVAL_MS);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          checkForUpdate();
        }
      });
    },
    onRegisterError() {
      // Service worker registration gracefully skipped on unsupported/non-HTTPS contexts
    },
  });

  // In Vite dev mode, dev-sw.js re-evaluates on reload; suppress false-positive update prompt
  const effectiveNeedRefresh = import.meta.env.DEV ? false : needRefresh;

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const ua = window.navigator.userAgent || '';
    const platform = window.navigator.platform || '';
    const maxTouchPoints = window.navigator.maxTouchPoints || 0;

    const mql = window.matchMedia?.('(display-mode: standalone)');
    const syncStandalone = () => {
      setIsInstalled(
        isStandaloneDisplay(
          mql?.matches ?? false,
          (window.navigator as unknown as { standalone?: boolean }).standalone
        )
      );
    };
    syncStandalone();
    setIsIOS(isIosDevice(ua, platform, maxTouchPoints));
    setIsAndroid(isAndroidDevice(ua));
    setIsWindows(isWindowsDevice(ua, platform));
    setIsInApp(isInAppBrowser(ua));
    setIsIosSafariBrowser(isIosSafari(ua, platform, maxTouchPoints));
    setGuidePlatform(getDefaultInstallPlatform(ua, platform, maxTouchPoints));

    // Adopt any early beforeinstallprompt captured before React mounted
    if (window.__hdBeforeInstallPrompt) {
      setDeferredPrompt(window.__hdBeforeInstallPrompt);
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      window.__hdBeforeInstallPrompt = e as BeforeInstallPromptEvent;
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const onAppInstalled = () => {
      setIsInstalled(true);
      window.__hdBeforeInstallPrompt = null;
      setDeferredPrompt(null);
      setGuideOpen(false);
    };

    mql?.addEventListener?.('change', syncStandalone);
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);

    return () => {
      mql?.removeEventListener?.('change', syncStandalone);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  useEffect(() => {
    if (!guideOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setGuideOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [guideOpen]);

  const install = useCallback(async () => {
    const promptEvent = deferredPrompt || window.__hdBeforeInstallPrompt || null;
    if (!promptEvent) return false;
    window.__hdBeforeInstallPrompt = null;
    setDeferredPrompt(null);
    try {
      await promptEvent.prompt();
      const { outcome } = await promptEvent.userChoice;
      if (outcome === 'accepted') {
        setIsInstalled(true);
        setGuideOpen(false);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }, [deferredPrompt]);

  const openInstallGuide = useCallback(
    (platform?: InstallPlatform) => {
      setGuidePlatform(platform ?? defaultPlatform);
      setCopiedLink(false);
      setGuideOpen(true);
    },
    [defaultPlatform]
  );

  const openIOSGuide = useCallback(() => {
    openInstallGuide('ios');
  }, [openInstallGuide]);

  const installOrGuide = useCallback(
    async (platform?: InstallPlatform) => {
      const target = platform ?? defaultPlatform;
      if (
        (target === 'android' || target === 'windows') &&
        (deferredPrompt || window.__hdBeforeInstallPrompt)
      ) {
        const installed = await install();
        if (installed) return;
      }
      openInstallGuide(target);
    },
    [defaultPlatform, deferredPrompt, install, openInstallGuide]
  );

  const handleCopySiteUrl = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      // Clipboard unavailable
    }
  }, []);

  const dismissBanner = useCallback(() => {
    const now = Date.now();
    setDismissedAtMs(now);
    try {
      localStorage.setItem(INSTALL_BANNER_DISMISS_KEY, String(now));
    } catch {
      // Ignore storage errors
    }
  }, []);

  const applyUpdate = useCallback(async () => {
    await updateServiceWorker(true);
  }, [updateServiceWorker]);

  const dismissUpdate = useCallback(() => {
    setNeedRefresh(false);
  }, [setNeedRefresh]);

  const canShowBanner = useMemo(
    () =>
      shouldShowInstallBanner({
        isInstalled,
        canPrompt: Boolean(deferredPrompt),
        isIos: isIOS,
        dismissedAtMs,
      }),
    [isInstalled, deferredPrompt, isIOS, dismissedAtMs]
  );

  const value = useMemo<PWAContextValue>(
    () => ({
      isInstalled,
      isInstallable: Boolean(deferredPrompt),
      isIOS,
      isAndroid,
      isWindows,
      isInApp,
      isIosSafariBrowser,
      defaultPlatform,
      canShowBanner,
      needRefresh: effectiveNeedRefresh,
      install,
      installOrGuide,
      openInstallGuide,
      openIOSGuide,
      dismissBanner,
      applyUpdate,
      dismissUpdate,
    }),
    [
      isInstalled,
      deferredPrompt,
      isIOS,
      isAndroid,
      isWindows,
      isInApp,
      isIosSafariBrowser,
      defaultPlatform,
      canShowBanner,
      effectiveNeedRefresh,
      install,
      installOrGuide,
      openInstallGuide,
      openIOSGuide,
      dismissBanner,
      applyUpdate,
      dismissUpdate,
    ]
  );

  const showNativeInstallButton =
    (guidePlatform === 'android' || guidePlatform === 'windows') &&
    Boolean(deferredPrompt) &&
    !isInstalled;

  return (
    <PWAContext.Provider value={value}>
      {children}

      {guideOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="hd-install-dialog-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-xs p-0 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setGuideOpen(false);
          }}
        >
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#120E1D] border-t sm:border border-[#E5DCF7] dark:border-white/12 p-6 pb-safe shadow-2xl animate-hd-pop-in">
            <div className="w-10 h-1 rounded-full bg-[#DED8EC] dark:bg-[#322B4B] mx-auto mb-3 sm:hidden" />

            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <img
                  src="/pwa-192x192.png"
                  alt=""
                  width={44}
                  height={44}
                  className="h-11 w-11 rounded-2xl shrink-0 ring-1 ring-black/5 dark:ring-white/10"
                />
                <div className="min-w-0">
                  <h2
                    id="hd-install-dialog-title"
                    className="font-display text-lg font-bold text-[#120D21] dark:text-[#F6F3FF]"
                  >
                    Install Whisper
                  </h2>
                  <p className="text-xs text-[#5D5375] dark:text-[#A89DC4]">
                    Add to your home screen — no app store needed
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                aria-label="Close installation instructions"
                className="h-10 w-10 -mr-2 -mt-1 inline-flex items-center justify-center rounded-xl text-[#5D5375] dark:text-[#A89DC4] hover:bg-[#F3EFF9] dark:hover:bg-white/8 shrink-0"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Platform Switcher */}
            <div
              role="tablist"
              aria-label="Choose device type"
              className="mt-5 grid grid-cols-3 gap-1 rounded-2xl bg-[#F3EFF9] dark:bg-white/6 p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={guidePlatform === 'android'}
                onClick={() => {
                  setGuidePlatform('android');
                  setCopiedLink(false);
                }}
                className={`h-9 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                  guidePlatform === 'android'
                    ? 'bg-white dark:bg-[#231B38] text-[#120D21] dark:text-white shadow-xs'
                    : 'text-[#5D5375] dark:text-[#A89DC4] hover:text-[#120D21] dark:hover:text-white'
                }`}
              >
                <AndroidIcon className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>Android</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={guidePlatform === 'ios'}
                onClick={() => {
                  setGuidePlatform('ios');
                  setCopiedLink(false);
                }}
                className={`h-9 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                  guidePlatform === 'ios'
                    ? 'bg-white dark:bg-[#231B38] text-[#120D21] dark:text-white shadow-xs'
                    : 'text-[#5D5375] dark:text-[#A89DC4] hover:text-[#120D21] dark:hover:text-white'
                }`}
              >
                <AppleIcon className="h-3.5 w-3.5 text-[#120D21] dark:text-white shrink-0" />
                <span>iOS</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={guidePlatform === 'windows'}
                onClick={() => {
                  setGuidePlatform('windows');
                  setCopiedLink(false);
                }}
                className={`h-9 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                  guidePlatform === 'windows'
                    ? 'bg-white dark:bg-[#231B38] text-[#120D21] dark:text-white shadow-xs'
                    : 'text-[#5D5375] dark:text-[#A89DC4] hover:text-[#120D21] dark:hover:text-white'
                }`}
              >
                <WindowsIcon className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                <span>Windows</span>
              </button>
            </div>

            {guidePlatform === 'android' ? (
              <div className="mt-5 space-y-4">
                {showNativeInstallButton && (
                  <button
                    type="button"
                    onClick={() => void install()}
                    className="w-full h-12 rounded-2xl bg-gradient-to-r from-violet-600 via-blue-600 to-pink-500 hover:opacity-95 text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-opacity"
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    <span>Install Whisper now</span>
                  </button>
                )}

                {isInApp && isAndroid && (
                  <div className="rounded-2xl bg-violet-500/12 border border-violet-500/30 px-3.5 py-3 text-xs sm:text-sm text-violet-950 dark:text-violet-100 leading-relaxed flex flex-col gap-2">
                    <p>
                      Open Whisper in <strong className="font-semibold">Chrome</strong> or your main browser to install the app.
                    </p>
                    <button
                      type="button"
                      onClick={() => void handleCopySiteUrl()}
                      className="self-start h-9 px-3 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      {copiedLink ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      <span>{copiedLink ? 'Link copied' : 'Copy site link'}</span>
                    </button>
                  </div>
                )}

                <ol className="space-y-3 text-sm text-[#322B4B] dark:text-[#DCD4EE]">
                  <li className="flex items-start gap-3">
                    <span className="h-7 w-7 rounded-lg bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 inline-flex items-center justify-center shrink-0 mt-0.5">
                      <Smartphone className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span>
                      Open Whisper in <strong className="font-semibold text-[#120D21] dark:text-white">Chrome</strong> or Edge on your Android phone.
                    </span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="h-7 w-7 rounded-lg bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 inline-flex items-center justify-center shrink-0 mt-0.5">
                      <MoreVertical className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span>
                      Tap the <strong className="font-semibold text-[#120D21] dark:text-white">three-dot menu (⋮)</strong> in the top-right corner.
                    </span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="h-7 w-7 rounded-lg bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 inline-flex items-center justify-center shrink-0 mt-0.5">
                      <Download className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span>
                      Tap <strong className="font-semibold text-[#120D21] dark:text-white">Install app</strong> or <strong className="font-semibold text-[#120D21] dark:text-white">Add to Home screen</strong>, then confirm.
                    </span>
                  </li>
                </ol>
              </div>
            ) : guidePlatform === 'windows' ? (
              <div className="mt-5 space-y-4">
                {showNativeInstallButton && (
                  <button
                    type="button"
                    onClick={() => void install()}
                    className="w-full h-12 rounded-2xl bg-gradient-to-r from-violet-600 via-blue-600 to-pink-500 hover:opacity-95 text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-opacity"
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    <span>Install Whisper on Windows</span>
                  </button>
                )}

                <ol className="space-y-3 text-sm text-[#322B4B] dark:text-[#DCD4EE]">
                  <li className="flex items-start gap-3">
                    <span className="h-7 w-7 rounded-lg bg-sky-500/12 text-sky-700 dark:text-sky-300 inline-flex items-center justify-center shrink-0 mt-0.5">
                      <Monitor className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span>
                      Open Whisper in <strong className="font-semibold text-[#120D21] dark:text-white">Chrome</strong> or <strong className="font-semibold text-[#120D21] dark:text-white">Microsoft Edge</strong> on Windows.
                    </span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="h-7 w-7 rounded-lg bg-sky-500/12 text-sky-700 dark:text-sky-300 inline-flex items-center justify-center shrink-0 mt-0.5">
                      <Download className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span>
                      Click the <strong className="font-semibold text-[#120D21] dark:text-white">Install</strong> icon in the address bar (or open the browser menu).
                    </span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="h-7 w-7 rounded-lg bg-sky-500/12 text-sky-700 dark:text-sky-300 inline-flex items-center justify-center font-bold text-xs shrink-0 mt-0.5">
                      3
                    </span>
                    <span>
                      Confirm <strong className="font-semibold text-[#120D21] dark:text-white">Install</strong> to pin Whisper to your taskbar and Start menu.
                    </span>
                  </li>
                </ol>
              </div>
            ) : (
              <div className="mt-5 space-y-4">
                {((isIOS && !isIosSafariBrowser) || (isInApp && isIOS)) && (
                  <div className="rounded-2xl bg-violet-500/12 border border-violet-500/30 px-3.5 py-3 text-xs sm:text-sm text-violet-950 dark:text-violet-100 leading-relaxed flex flex-col gap-2">
                    <p>
                      Open Whisper in <strong className="font-semibold">Safari</strong> to add it to your Home Screen.
                    </p>
                    <button
                      type="button"
                      onClick={() => void handleCopySiteUrl()}
                      className="self-start h-9 px-3 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      {copiedLink ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      <span>{copiedLink ? 'Link copied' : 'Copy site link'}</span>
                    </button>
                  </div>
                )}

                <ol className="space-y-3 text-sm text-[#322B4B] dark:text-[#DCD4EE]">
                  <li className="flex items-start gap-3">
                    <span className="h-7 w-7 rounded-lg bg-violet-500/12 text-violet-600 dark:text-violet-300 inline-flex items-center justify-center shrink-0 mt-0.5">
                      <Share className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span>
                      In <strong className="font-semibold text-[#120D21] dark:text-white">Safari</strong>, tap the <strong className="font-semibold text-[#120D21] dark:text-white">Share</strong> button.
                    </span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="h-7 w-7 rounded-lg bg-violet-500/12 text-violet-600 dark:text-violet-300 inline-flex items-center justify-center shrink-0 mt-0.5">
                      <PlusSquare className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span>
                      Scroll down and select <strong className="font-semibold text-[#120D21] dark:text-white">Add to Home Screen</strong>.
                    </span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="h-7 w-7 rounded-lg bg-violet-500/12 text-violet-600 dark:text-violet-300 inline-flex items-center justify-center font-bold text-xs shrink-0 mt-0.5">
                      3
                    </span>
                    <span>
                      Tap <strong className="font-semibold text-[#120D21] dark:text-white">Add</strong> to launch Whisper straight from your home screen.
                    </span>
                  </li>
                </ol>
              </div>
            )}

            <button
              type="button"
              onClick={() => setGuideOpen(false)}
              className={`mt-6 w-full h-12 rounded-2xl text-sm font-bold transition-colors ${
                showNativeInstallButton
                  ? 'border border-[#E5DCF7] dark:border-white/15 text-[#322B4B] dark:text-[#DCD4EE] hover:bg-[#F3EFF9] dark:hover:bg-white/8'
                  : 'hd-gradient-bg hover:opacity-95 text-white'
              }`}
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </PWAContext.Provider>
  );
}

export function usePWAContext(): PWAContextValue {
  const ctx = useContext(PWAContext);
  if (!ctx) {
    throw new Error('usePWAContext must be used inside PWAProvider');
  }
  return ctx;
}
