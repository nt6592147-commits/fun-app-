import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  Bell,
  CheckCircle2,
  Gamepad2,
  Loader2,
  Lock,
  MessageCircle,
  MessageSquareReply,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  getCurrentBrowserEndpoint,
  getPushSupportInfo,
  hasSeenNotificationOnboarding,
  markNotificationOnboardingSeen,
  subscribeCurrentDevice,
  type PushSupportInfo,
} from '../services/pushService';
import {
  getNotificationSettingsInstructions,
  shouldShowNotificationOnboarding,
} from '../utils/pushHelpers';
import { PWAInstallButton } from './PWAInstallButton';

const AUTH_EXEMPT_PATHS = new Set(['/', '/login', '/signup', '/onboarding', '/verify-email', '/reset-password', '/unsubscribe', '/safety']);

export const PUSH_STATE_CHANGED_EVENT = 'hushdrop:push-state-changed';

export function emitPushStateChanged() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(PUSH_STATE_CHANGED_EVENT));
  }
}

/**
 * First-time post-sign-in notification onboarding screen ("Never Miss a Whisper!").
 * Never triggers the browser permission prompt automatically on page load —
 * only requests permission after the user explicitly taps Enable Notifications.
 * Keeps the user's active session intact throughout.
 */
export function NotificationOnboardingModal() {
  const { user, profile, authReady } = useAuth();
  const { pathname } = useLocation();

  const [open, setOpen] = useState(false);
  const [support, setSupport] = useState<PushSupportInfo>(() => getPushSupportInfo());
  const [busy, setBusy] = useState(false);
  const [phase, setPhase] = useState<'prompt' | 'success' | 'denied'>('prompt');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!authReady || !user || !profile?.username) {
      setOpen(false);
      return;
    }
    if (AUTH_EXEMPT_PATHS.has(pathname)) {
      return;
    }

    let cancelled = false;
    const currentSupport = getPushSupportInfo();
    setSupport(currentSupport);

    const seen = hasSeenNotificationOnboarding(user.uid);
    if (seen) {
      return;
    }

    void (async () => {
      const endpoint = await getCurrentBrowserEndpoint();
      if (cancelled) return;
      const shouldShow = shouldShowNotificationOnboarding({
        isAuthenticated: true,
        hasUsername: Boolean(profile.username),
        onboardingSeen: seen,
        permission: currentSupport.permission,
        isThisDeviceSubscribed: Boolean(endpoint),
        requiresIosInstall: currentSupport.requiresIosInstall,
        supported: currentSupport.supported,
      });
      if (shouldShow) {
        setPhase('prompt');
        setError('');
        setOpen(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authReady, user, profile?.username, pathname]);

  if (!open || !user) return null;

  const finishAndClose = () => {
    markNotificationOnboardingSeen(user.uid);
    setOpen(false);
    emitPushStateChanged();
  };

  const handleEnable = async () => {
    setBusy(true);
    setError('');
    try {
      await subscribeCurrentDevice(user.uid);
      setSupport(getPushSupportInfo());
      setPhase('success');
      emitPushStateChanged();
    } catch (err) {
      const nextSupport = getPushSupportInfo();
      setSupport(nextSupport);
      if (nextSupport.permission === 'denied') {
        markNotificationOnboardingSeen(user.uid);
        setPhase('denied');
        emitPushStateChanged();
      } else {
        setError(err instanceof Error ? err.message : 'Could not enable notifications right now.');
      }
    } finally {
      setBusy(false);
    }
  };

  const instructions = getNotificationSettingsInstructions(
    typeof navigator !== 'undefined' ? navigator.userAgent : ''
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="hd-push-onboarding-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0E091E]/65 backdrop-blur-xs p-0 sm:p-4"
    >
      <div className="w-full sm:max-w-md max-h-[92dvh] overflow-y-auto rounded-t-[30px] sm:rounded-[30px] bg-white dark:bg-[#141022] border border-[#E5DCF7] dark:border-[#2C2345] shadow-2xl p-6 sm:p-7 pb-safe space-y-5">
        <div className="flex justify-end -mb-3">
          <button
            type="button"
            onClick={finishAndClose}
            aria-label="Close notification setup"
            className="h-8 w-8 rounded-full inline-flex items-center justify-center text-[#6F6882] dark:text-[#A69EC0] hover:bg-[#F3EFF9] dark:hover:bg-[#231B38] transition-colors"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {phase === 'success' ? (
          <div className="text-center space-y-4 py-2">
            <div className="mx-auto h-16 w-16 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-500 text-white flex items-center justify-center shadow-lg shadow-emerald-500/25">
              <CheckCircle2 className="h-8 w-8" aria-hidden="true" />
            </div>
            <div className="space-y-1.5">
              <h2
                id="hd-push-onboarding-title"
                className="font-display text-2xl font-bold tracking-tight text-[#151326] dark:text-[#F5F3FF]"
              >
                You&apos;re all set!
              </h2>
              <p className="text-sm text-[#5C5570] dark:text-[#A69EC0] leading-relaxed">
                This device is now connected for Whisper alerts. You can manage alert types or add more devices anytime in Settings.
              </p>
            </div>
            <button
              type="button"
              onClick={finishAndClose}
              className="w-full h-12 rounded-2xl bg-gradient-to-r from-violet-600 via-fuchsia-600 to-pink-600 hover:brightness-105 text-white text-sm font-bold transition-all shadow-md"
            >
              Done
            </button>
          </div>
        ) : phase === 'denied' ? (
          <div className="space-y-4">
            <div className="text-center space-y-1.5">
              <div className="mx-auto mb-3 h-14 w-14 rounded-2xl bg-amber-100 dark:bg-amber-500/15 text-amber-600 dark:text-amber-300 flex items-center justify-center">
                <Bell className="h-7 w-7" aria-hidden="true" />
              </div>
              <h2
                id="hd-push-onboarding-title"
                className="font-display text-xl font-bold text-[#151326] dark:text-[#F5F3FF]"
              >
                Notifications are blocked
              </h2>
              <p className="text-sm text-[#5C5570] dark:text-[#A69EC0]">
                No problem &mdash; we won&apos;t ask again. To turn alerts on later ({instructions.platform}):
              </p>
            </div>

            <ol className="space-y-2 rounded-2xl bg-[#F7F4FC] dark:bg-[#1C162E] border border-[#E7DFF6] dark:border-[#2C2345] p-4 text-xs sm:text-sm text-[#2D2640] dark:text-[#DCD4EE] list-decimal list-inside">
              {instructions.steps.map((step) => (
                <li key={step} className="leading-relaxed">
                  {step}
                </li>
              ))}
            </ol>

            <button
              type="button"
              onClick={finishAndClose}
              className="w-full h-12 rounded-2xl bg-violet-600 hover:bg-violet-700 text-white text-sm font-bold transition-colors"
            >
              Got it
            </button>
          </div>
        ) : (
          <>
            <div className="text-center space-y-2">
              <div className="mx-auto h-16 w-16 rounded-2xl bg-gradient-to-br from-violet-600 via-fuchsia-500 to-pink-500 text-white flex items-center justify-center shadow-lg shadow-violet-600/25">
                <Bell className="h-8 w-8" aria-hidden="true" />
              </div>
              <h2
                id="hd-push-onboarding-title"
                className="font-display text-2xl font-bold tracking-tight text-[#151326] dark:text-[#F5F3FF]"
              >
                Never Miss a Whisper!
              </h2>
              <p className="text-sm text-[#5C5570] dark:text-[#A69EC0]">
                Stay updated whenever someone:
              </p>
            </div>

            <ul className="space-y-2.5 text-sm text-[#241E38] dark:text-[#EAE5F5]">
              <li className="flex items-center gap-3 rounded-2xl bg-[#F7F4FC] dark:bg-[#1C162E] px-3.5 py-2.5">
                <span className="h-8 w-8 rounded-xl bg-violet-500/15 text-violet-600 dark:text-violet-300 inline-flex items-center justify-center shrink-0">
                  <MessageCircle className="h-4 w-4" aria-hidden="true" />
                </span>
                <span>Sends you an anonymous message</span>
              </li>
              <li className="flex items-center gap-3 rounded-2xl bg-[#F7F4FC] dark:bg-[#1C162E] px-3.5 py-2.5">
                <span className="h-8 w-8 rounded-xl bg-pink-500/15 text-pink-600 dark:text-pink-300 inline-flex items-center justify-center shrink-0">
                  <MessageSquareReply className="h-4 w-4" aria-hidden="true" />
                </span>
                <span>Replies to your message</span>
              </li>
              <li className="flex items-center gap-3 rounded-2xl bg-[#F7F4FC] dark:bg-[#1C162E] px-3.5 py-2.5">
                <span className="h-8 w-8 rounded-xl bg-sky-500/15 text-sky-600 dark:text-sky-300 inline-flex items-center justify-center shrink-0">
                  <Gamepad2 className="h-4 w-4" aria-hidden="true" />
                </span>
                <span>Invites you to a Truth or Dare game</span>
              </li>
              <li className="flex items-center gap-3 rounded-2xl bg-[#F7F4FC] dark:bg-[#1C162E] px-3.5 py-2.5">
                <span className="h-8 w-8 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-300 inline-flex items-center justify-center shrink-0">
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                </span>
                <span>Sends you an important game notification</span>
              </li>
            </ul>

            <p className="flex items-center justify-center gap-1.5 text-xs text-[#6F6882] dark:text-[#9D95B5]">
              <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Private message text is never shown on your lock screen.</span>
            </p>

            {error && (
              <p
                role="alert"
                className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300"
              >
                {error}
              </p>
            )}

            {support.requiresIosInstall ? (
              <div className="space-y-3">
                <div className="rounded-2xl bg-violet-50 dark:bg-violet-950/40 border border-violet-200 dark:border-violet-800/70 p-3.5 text-xs text-violet-950 dark:text-violet-100 leading-relaxed flex items-start gap-2.5">
                  <Smartphone className="h-4 w-4 mt-0.5 text-violet-600 dark:text-violet-300 shrink-0" aria-hidden="true" />
                  <span>
                    On iPhone and iPad, install Whisper on your Home Screen first so web push alerts can work.
                  </span>
                </div>
                <div className="flex justify-center">
                  <PWAInstallButton label="Add to Home Screen" />
                </div>
                <button
                  type="button"
                  onClick={finishAndClose}
                  className="w-full h-11 rounded-2xl border border-[#E5DCF7] dark:border-[#2C2345] text-sm font-semibold text-[#5C5570] dark:text-[#A69EC0] hover:bg-[#F3EFF9] dark:hover:bg-[#231B38] transition-colors"
                >
                  Maybe Later
                </button>
              </div>
            ) : !support.supported ? (
              <div className="space-y-3">
                <p className="rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 p-3.5 text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
                  {support.reason || 'This browser does not support Web Push notifications.'}
                </p>
                <button
                  type="button"
                  onClick={finishAndClose}
                  className="w-full h-12 rounded-2xl bg-violet-600 hover:bg-violet-700 text-white text-sm font-bold transition-colors"
                >
                  Maybe Later
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleEnable()}
                  className="w-full h-12 rounded-2xl bg-gradient-to-r from-violet-600 via-fuchsia-600 to-pink-600 hover:brightness-105 disabled:opacity-60 text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-lg shadow-violet-600/25 transition-all"
                >
                  {busy ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Bell className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>{busy ? 'Enabling...' : 'Enable Notifications'}</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={finishAndClose}
                  className="w-full h-11 rounded-2xl border border-[#E5DCF7] dark:border-[#2C2345] text-sm font-semibold text-[#5C5570] dark:text-[#A69EC0] hover:bg-[#F3EFF9] dark:hover:bg-[#231B38] transition-colors"
                >
                  Maybe Later
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
