import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Bell,
  Check,
  Copy,
  Gamepad2,
  Link2,
  Mail,
  MessageCircle,
  Share2,
  Sparkles,
  X,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { NotificationPermissionPrompt } from '../components/NotificationPermissionPrompt';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { ShareSheet } from '../components/ShareSheet';
import { useAuth } from '../contexts/AuthContext';
import { getEmailStatus } from '../services/authService';
import { listCircles } from '../services/circlesService';
import { buildPersonalLink } from '../utils/formatters';
import type { CircleRoom } from '../types/circles';

const DISMISS_EMAIL_KEY = 'hushdrop_email_reminder_dismissed';

export function DashboardPage() {
  const { profile, unreadMessagesCount } = useAuth();
  const [copied, setCopied] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [activeCircle, setActiveCircle] = useState<CircleRoom | null>(null);
  const [emailReminder, setEmailReminder] = useState<'none' | 'missing' | 'unverified'>('none');
  const [reminderDismissed, setReminderDismissed] = useState(() => {
    try {
      return sessionStorage.getItem(DISMISS_EMAIL_KEY) === '1';
    } catch {
      return false;
    }
  });

  const username = profile?.username || '';
  const displayName = profile?.displayName || username || 'there';
  const personalUrl = username ? buildPersonalLink(username) : '';

  useEffect(() => {
    let mounted = true;
    listCircles()
      .then((res) => {
        if (!mounted) return;
        const live = res.myCircles.find((c) => c.status !== 'ended') || null;
        setActiveCircle(live);
      })
      .catch(() => {
        // Silent fallback — Home still works without active circle data
      });
    getEmailStatus()
      .then((st) => {
        if (!mounted) return;
        if (st.verified) {
          setEmailReminder('none');
        } else if (!st.email && !st.backupEmail) {
          setEmailReminder('missing');
        } else if (!st.migrationRequired) {
          setEmailReminder('unverified');
        }
      })
      .catch(() => undefined);
    return () => {
      mounted = false;
    };
  }, []);

  const handleCopy = async () => {
    if (!personalUrl) return;
    try {
      await navigator.clipboard.writeText(personalUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleDismissReminder = () => {
    setReminderDismissed(true);
    try {
      sessionStorage.setItem(DISMISS_EMAIL_KEY, '1');
    } catch {
      // Ignore storage errors
    }
  };

  return (
    <AppShell
      title="Home"
      actions={
        <div className="flex items-center gap-2">
          <PWAInstallButton variant="header" />
          <Link
            to="/notifications"
            aria-label="Notifications"
            className="h-9 w-9 rounded-xl border border-[#E7E2F2] dark:border-[#2A2440] bg-white dark:bg-[#161321] flex items-center justify-center text-[#5F5872] dark:text-[#A9A2BD] hover:text-violet-600 dark:hover:text-violet-300 hover:border-violet-300 dark:hover:border-violet-500/40 transition-colors"
          >
            <Bell className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      }
    >
      <div className="space-y-5">
        {/* Welcome Header */}
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-violet-600 dark:text-violet-400">
              Welcome back
            </p>
            <h2 className="font-display text-2xl font-bold tracking-tight text-[#151326] dark:text-[#F5F3FF]">
              Hi, {displayName}
            </h2>
          </div>
          {unreadMessagesCount > 0 && (
            <Link
              to="/inbox"
              className="h-9 px-3.5 rounded-xl bg-pink-500/12 dark:bg-pink-500/18 border border-pink-300/60 dark:border-pink-500/30 text-pink-700 dark:text-pink-300 text-xs font-bold inline-flex items-center gap-1.5 hover:bg-pink-500/18 transition-colors shrink-0 tabular-nums"
            >
              <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{unreadMessagesCount} new</span>
            </Link>
          )}
        </div>

        {/* Dismissible non-blocking email reminder (hidden once verified) */}
        {emailReminder !== 'none' && !reminderDismissed && (
          <div className="flex items-center justify-between gap-2.5 rounded-2xl bg-sky-50 dark:bg-sky-500/10 border border-sky-200 dark:border-sky-500/25 px-3.5 py-2.5">
            <Link to="/settings" className="flex items-center gap-2.5 min-w-0 flex-1 group">
              <div className="h-8 w-8 rounded-xl bg-sky-100 dark:bg-sky-500/20 text-sky-600 dark:text-sky-300 flex items-center justify-center shrink-0">
                <Mail className="h-4 w-4" aria-hidden="true" />
              </div>
              <span className="text-xs sm:text-sm font-medium text-sky-900 dark:text-sky-100 truncate">
                {emailReminder === 'missing'
                  ? 'Add your email for easy password reset.'
                  : 'Verify your email to unlock recovery & invites.'}
              </span>
              <span className="text-xs font-bold text-sky-700 dark:text-sky-300 group-hover:underline shrink-0 ml-auto">
                {emailReminder === 'missing' ? 'Add' : 'Verify'}
              </span>
            </Link>
            <button
              type="button"
              onClick={handleDismissReminder}
              aria-label="Dismiss reminder"
              className="h-7 w-7 rounded-lg text-sky-700/70 dark:text-sky-300/70 hover:bg-sky-200/60 dark:hover:bg-sky-500/20 inline-flex items-center justify-center shrink-0 transition-colors"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Existing-user notification setup banner */}
        <NotificationPermissionPrompt />

        {/* Personal Whisper Link Card */}
        <section className="rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] shadow-[0_14px_40px_-24px_rgba(124,58,237,0.28)] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-violet-600 via-fuchsia-500 to-pink-500 text-white flex items-center justify-center shrink-0 shadow-xs">
                <Link2 className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <h3 className="font-display text-base font-bold leading-tight">Your Whisper Link</h3>
                <p className="text-xs text-[#6F6882] dark:text-[#9890AE]">
                  Share it to get honest anonymous whispers
                </p>
              </div>
            </div>
            {username && (
              <span className="font-mono text-xs text-violet-600 dark:text-violet-400 font-semibold truncate">
                @{username}
              </span>
            )}
          </div>

          <div className="rounded-2xl bg-[#F6F3FC] dark:bg-[#100D19] border border-[#E2DAF0] dark:border-[#2F2847] px-3.5 py-3">
            <span className="font-mono text-xs sm:text-sm truncate block text-[#151326] dark:text-[#F5F2FB] select-all">
              {personalUrl || 'Loading...'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={!personalUrl}
              onClick={() => void handleCopy()}
              className="h-11 px-4 rounded-2xl border border-[#DDD5EC] dark:border-[#2F2847] bg-white dark:bg-[#1C172C] hover:border-violet-400 hover:bg-[#F6F3FC] dark:hover:bg-[#231D36] disabled:opacity-50 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
            >
              {copied ? (
                <Check className="h-4 w-4 text-emerald-500" aria-hidden="true" />
              ) : (
                <Copy className="h-4 w-4 text-violet-600 dark:text-violet-400" aria-hidden="true" />
              )}
              <span>{copied ? 'Copied!' : 'Copy link'}</span>
            </button>
            <button
              type="button"
              disabled={!personalUrl}
              onClick={() => setShareOpen(true)}
              className="h-11 px-4 rounded-2xl bg-gradient-to-r from-violet-600 to-pink-500 hover:from-violet-500 hover:to-pink-400 disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all shadow-sm active:scale-[0.98] whitespace-nowrap"
            >
              <Share2 className="h-4 w-4" aria-hidden="true" />
              <span>Share</span>
            </button>
          </div>
        </section>

        {/* Truth or Dare Featured Shortcut */}
        <Link
          to="/play"
          className="group rounded-3xl bg-gradient-to-br from-violet-600 via-fuchsia-600 to-pink-500 text-white p-5 flex items-center justify-between gap-4 shadow-[0_14px_34px_-18px_rgba(219,39,119,0.55)] hover:shadow-[0_16px_38px_-16px_rgba(124,58,237,0.65)] transition-all active:scale-[0.99]"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="h-12 w-12 rounded-2xl bg-white/18 border border-white/25 text-white flex items-center justify-center shrink-0">
              <Gamepad2 className="h-6 w-6" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-white/85">
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                <span>Live multiplayer</span>
              </div>
              <h3 className="font-display text-lg font-bold leading-tight">Truth or Dare</h3>
              <p className="text-xs sm:text-sm text-white/85 truncate">
                Create a room &amp; spin the bottle with friends.
              </p>
            </div>
          </div>
          <span className="h-9 px-3.5 rounded-xl bg-white text-violet-700 text-xs sm:text-sm font-bold inline-flex items-center gap-1 shrink-0 group-hover:translate-x-0.5 transition-transform">
            <span>Play</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
        </Link>

        {/* Active Circle (only shown when relevant) */}
        {activeCircle && (
          <Link
            to={`/circles/${activeCircle.roomCode}`}
            className="rounded-3xl bg-white dark:bg-[#161321] border border-sky-200 dark:border-sky-500/30 hover:border-sky-400 px-5 py-4 flex items-center justify-between gap-3 transition-colors shadow-[0_8px_24px_-20px_rgba(14,165,233,0.45)]"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span
                className="h-11 w-11 rounded-2xl bg-sky-50 dark:bg-sky-500/15 flex items-center justify-center text-xl shrink-0"
                aria-hidden="true"
              >
                {activeCircle.avatarEmoji}
              </span>
              <div className="min-w-0">
                <p className="font-display text-sm font-bold truncate">{activeCircle.name}</p>
                <p className="text-xs font-mono text-sky-700 dark:text-sky-300">
                  Live room · {activeCircle.roomCode}
                </p>
              </div>
            </div>
            <span className="h-9 px-3.5 rounded-xl bg-sky-500 hover:bg-sky-600 text-white text-xs font-bold inline-flex items-center shrink-0 transition-colors">
              Rejoin
            </span>
          </Link>
        )}
      </div>

      {username && (
        <ShareSheet
          open={shareOpen}
          username={username}
          promptText={profile?.promptText || 'Send me an anonymous message.'}
          onClose={() => setShareOpen(false)}
        />
      )}
    </AppShell>
  );
}
