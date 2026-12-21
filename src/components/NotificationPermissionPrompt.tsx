import { useState } from 'react';
import { Bell, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  dismissPushPrompt,
  getPushSupportInfo,
  subscribeCurrentDevice,
  wasPushPromptDismissed,
} from '../services/pushService';

/**
 * Polite pre-permission prompt explaining the value of push alerts before
 * requesting browser permission. Never re-prompts once dismissed or denied.
 */
export function NotificationPermissionPrompt() {
  const { user } = useAuth();
  const [hidden, setHidden] = useState(() => wasPushPromptDismissed());
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');

  if (!user || hidden) return null;

  const support = getPushSupportInfo();
  if (!support.supported || support.permission !== 'default') {
    return null;
  }

  const handleDismiss = () => {
    dismissPushPrompt();
    setHidden(true);
  };

  const handleEnable = async () => {
    setBusy(true);
    setFeedback('');
    try {
      await subscribeCurrentDevice();
      setHidden(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not enable notifications.';
      setFeedback(msg);
      if (Notification.permission === 'denied') {
        dismissPushPrompt();
        setHidden(true);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      aria-label="Enable notifications"
      className="rounded-3xl bg-violet-50/70 dark:bg-violet-950/30 border border-violet-200 dark:border-violet-800/80 p-5 sm:p-6 flex items-start gap-4"
    >
      <div className="h-11 w-11 rounded-2xl bg-violet-600 text-white flex items-center justify-center shrink-0">
        <Bell className="h-5 w-5" />
      </div>
      <div className="flex-1 min-w-0">
        <h2 className="font-display text-base font-bold text-[#141122] dark:text-[#F4F2FA]">
          Get instant alerts for new anonymous messages
        </h2>
        <p className="mt-1 text-sm text-[#5C5570] dark:text-[#A69EC0] leading-relaxed">
          Know right away when a message, reaction, or account update arrives—even when Hushdrop is closed. Message text is never shown on your lock screen.
        </p>
        {feedback && (
          <p className="mt-2 text-xs font-medium text-rose-600 dark:text-rose-400">
            {feedback}
          </p>
        )}
        <div className="mt-3.5 flex flex-wrap gap-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleEnable()}
            className="h-10 px-4 rounded-xl bg-violet-600 hover:bg-violet-700 disabled:opacity-50 text-white text-sm font-semibold transition-colors"
          >
            {busy ? 'Enabling...' : 'Turn on notifications'}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handleDismiss}
            className="h-10 px-4 rounded-xl border border-[#E7E2F2] dark:border-[#2A2440] bg-white dark:bg-[#161321] text-sm font-medium text-[#5C5570] dark:text-[#A69EC0] hover:text-[#141122] dark:hover:text-[#F4F2FA] transition-colors"
          >
            Not now
          </button>
        </div>
      </div>
      <button
        type="button"
        aria-label="Dismiss notification prompt"
        onClick={handleDismiss}
        className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-[#5C5570] hover:text-[#141122] dark:hover:text-[#F4F2FA] shrink-0"
      >
        <X className="h-4 w-4" />
      </button>
    </section>
  );
}
