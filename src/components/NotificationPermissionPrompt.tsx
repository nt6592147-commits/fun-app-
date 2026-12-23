import { useEffect, useState } from 'react';
import { Bell, CheckCircle2, Loader2, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  dismissPushPrompt,
  getCurrentBrowserEndpoint,
  getPushSupportInfo,
  hasSeenNotificationOnboarding,
  subscribeCurrentDevice,
  wasPushPromptDismissed,
  type PushSupportInfo,
} from '../services/pushService';
import { shouldShowNotificationBanner } from '../utils/pushHelpers';
import { PUSH_STATE_CHANGED_EVENT, emitPushStateChanged } from './NotificationOnboardingModal';
import { PWAInstallButton } from './PWAInstallButton';

/**
 * Compact setup banner shown on Home for existing users who haven't enabled
 * push notifications on this device yet. Never forces a permission popup without
 * user tap and never loses the user's active session.
 */
export function NotificationPermissionPrompt() {
  const { user, profile } = useAuth();
  const [hidden, setHidden] = useState(() => wasPushPromptDismissed());
  const [support, setSupport] = useState<PushSupportInfo>(() => getPushSupportInfo());
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [enabledNow, setEnabledNow] = useState(false);
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    if (!user) return;
    let active = true;

    const refreshStatus = async () => {
      const nextSupport = getPushSupportInfo();
      const endpoint = await getCurrentBrowserEndpoint();
      if (!active) return;
      setSupport(nextSupport);
      setIsSubscribed(Boolean(endpoint));
      setChecked(true);
    };

    void refreshStatus();
    const onStateChange = () => {
      void refreshStatus();
    };
    window.addEventListener(PUSH_STATE_CHANGED_EVENT, onStateChange);
    return () => {
      active = false;
      window.removeEventListener(PUSH_STATE_CHANGED_EVENT, onStateChange);
    };
  }, [user]);

  if (!user || !checked) return null;

  if (enabledNow) {
    return (
      <div
        role="status"
        className="flex items-center gap-2.5 rounded-2xl bg-emerald-50 dark:bg-emerald-500/12 border border-emerald-200 dark:border-emerald-500/30 px-4 py-3 text-sm font-medium text-emerald-800 dark:text-emerald-200"
      >
        <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>Notifications turned on for this device!</span>
      </div>
    );
  }

  const onboardingPending = Boolean(profile?.username) && !hasSeenNotificationOnboarding(user.uid);
  const shouldShow = shouldShowNotificationBanner({
    isAuthenticated: true,
    onboardingOpen: onboardingPending,
    bannerDismissedThisSession: hidden,
    isThisDeviceSubscribed: isSubscribed,
    permission: support.permission,
    supported: support.supported,
    requiresIosInstall: support.requiresIosInstall,
  });

  if (!shouldShow) return null;

  const handleDismiss = () => {
    dismissPushPrompt();
    setHidden(true);
  };

  const handleEnable = async () => {
    setBusy(true);
    setFeedback('');
    try {
      await subscribeCurrentDevice(user.uid);
      setSupport(getPushSupportInfo());
      setIsSubscribed(true);
      setEnabledNow(true);
      emitPushStateChanged();
    } catch (err) {
      const nextSupport = getPushSupportInfo();
      setSupport(nextSupport);
      if (nextSupport.permission === 'denied') {
        dismissPushPrompt();
        setHidden(true);
        emitPushStateChanged();
      } else {
        setFeedback(err instanceof Error ? err.message : 'Could not enable notifications.');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      aria-label="Enable notifications"
      className="rounded-2xl bg-gradient-to-r from-violet-50 via-fuchsia-50/70 to-pink-50 dark:from-violet-950/45 dark:via-fuchsia-950/30 dark:to-pink-950/35 border border-violet-200/90 dark:border-violet-700/50 px-4 py-3.5 flex items-start gap-3"
    >
      <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-violet-600 to-pink-500 text-white flex items-center justify-center shrink-0 mt-0.5 shadow-xs">
        <Bell className="h-4 w-4" aria-hidden="true" />
      </div>
      <div className="flex-1 min-w-0 space-y-2">
        <div>
          <h2 className="font-display text-sm font-bold text-[#151326] dark:text-[#F5F3FF]">
            Never miss a Whisper or game invite
          </h2>
          <p className="text-xs text-[#5C5570] dark:text-[#B1A8CB] leading-relaxed">
            {support.requiresIosInstall
              ? 'Add Whisper to your Home Screen on iPhone or iPad to turn on push alerts.'
              : 'Get instant alerts for anonymous messages, replies, and Truth or Dare invites.'}
          </p>
        </div>

        {feedback && (
          <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
            {feedback}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2">
          {support.requiresIosInstall ? (
            <PWAInstallButton label="Add to Home Screen" />
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleEnable()}
              className="h-9 px-3.5 rounded-xl bg-violet-600 hover:bg-violet-700 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
            >
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : null}
              <span>{busy ? 'Enabling...' : 'Enable Notifications'}</span>
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={handleDismiss}
            className="h-9 px-3 rounded-xl text-xs font-semibold text-[#5C5570] dark:text-[#A69EC0] hover:bg-black/5 dark:hover:bg-white/8 transition-colors"
          >
            Maybe later
          </button>
        </div>
      </div>
      <button
        type="button"
        aria-label="Dismiss notification banner"
        onClick={handleDismiss}
        className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-[#6F6882] hover:bg-black/5 dark:hover:bg-white/8 shrink-0"
      >
        <X className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </section>
  );
}
