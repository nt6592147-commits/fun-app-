import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Bell,
  Check,
  CheckCircle2,
  Copy,
  KeyRound,
  LogOut,
  Mail,
  MessageSquareHeart,
  Plus,
  ShieldCheck,
  Shield,
  X,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { ThemeToggle } from '../components/ThemeToggle';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { NotificationSettingsSection } from '../components/NotificationSettingsSection';
import { useAuth } from '../contexts/AuthContext';
import { useFeedbackModal } from '../contexts/FeedbackModalContext';
import {
  fetchEmailPreferences,
  getEmailStatus,
  logoutUser,
  resendVerificationEmail,
  rotateRecoveryCode,
  updateAccountEmail,
  updateEmailPreferences,
  type EmailPreferencesPayload,
} from '../services/authService';
import { updateProfileSettings } from '../services/userService';
import {
  addBlockedRule,
  listBlockedRules,
  removeBlockedRule,
} from '../services/moderationService';
import { DEFAULT_EMAIL_PREFERENCES, validateEmailAddress } from '../utils/authValidation';
import type { BlockedRule } from '../types';

export function SettingsPage() {
  const navigate = useNavigate();
  const { user, profile, isAdmin, refreshProfile } = useAuth();
  const { openFeedbackModal } = useFeedbackModal();

  const [accepting, setAccepting] = useState(profile?.acceptingMessages ?? true);
  const [accountEmail, setAccountEmail] = useState('');
  const [savedEmail, setSavedEmail] = useState('');
  const [emailVerified, setEmailVerified] = useState(false);
  const [emailPrefs, setEmailPrefs] = useState<EmailPreferencesPayload>(DEFAULT_EMAIL_PREFERENCES);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [resendingVerify, setResendingVerify] = useState(false);
  const [newRecoveryCode, setNewRecoveryCode] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);

  const [blockedRules, setBlockedRules] = useState<BlockedRule[]>([]);
  const [blockInput, setBlockInput] = useState('');

  const [savingToggle, setSavingToggle] = useState(false);
  const [savingEmail, setSavingEmail] = useState(false);
  const [savingCode, setSavingCode] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!profile) return;
    setAccepting(profile.acceptingMessages);
  }, [profile]);

  useEffect(() => {
    if (!user) return;
    listBlockedRules(user.uid)
      .then(setBlockedRules)
      .catch(() => setBlockedRules([]));
    getEmailStatus()
      .then((status) => {
        const current = status.email || status.backupEmail || '';
        setAccountEmail(current);
        setSavedEmail(current);
        setEmailVerified(status.verified);
      })
      .catch(() => {
        // Non-fatal
      });
    fetchEmailPreferences()
      .then(setEmailPrefs)
      .catch(() => {
        // Non-fatal
      });
  }, [user]);

  const handleToggleAccepting = async (next: boolean) => {
    if (!user || !profile) return;
    setAccepting(next);
    setSavingToggle(true);
    setError('');
    setNotice('');
    try {
      await updateProfileSettings(user.uid, {
        displayName: profile.displayName,
        bio: profile.bio,
        avatarUrl: profile.avatarUrl,
        theme: profile.theme,
        promptText: profile.promptText,
        acceptingMessages: next,
      });
      await refreshProfile();
      setNotice(next ? 'Your link is open for messages.' : 'Your link is paused.');
    } catch (err) {
      setAccepting(!next);
      setError(err instanceof Error ? err.message : 'Could not update setting.');
    } finally {
      setSavingToggle(false);
    }
  };

  const handleRotateRecoveryCode = async () => {
    if (!user) return;
    setSavingCode(true);
    setError('');
    setNotice('');
    try {
      const code = await rotateRecoveryCode();
      setNewRecoveryCode(code);
      setCopiedCode(false);
      setNotice('New recovery code created. Write it down in a safe place.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create recovery code.');
    } finally {
      setSavingCode(false);
    }
  };

  const handleCopyCode = async () => {
    if (!newRecoveryCode) return;
    try {
      await navigator.clipboard.writeText(newRecoveryCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleSaveAccountEmail = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const check = validateEmailAddress(accountEmail);
    if (!check.ok) {
      setError(check.error);
      return;
    }
    setSavingEmail(true);
    setError('');
    setNotice('');
    try {
      const res = await updateAccountEmail(check.email);
      setAccountEmail(res.email);
      setSavedEmail(res.email);
      setEmailVerified(res.verified);
      setNotice(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update your email address.');
    } finally {
      setSavingEmail(false);
    }
  };

  const handleResendVerification = async () => {
    setResendingVerify(true);
    setError('');
    setNotice('');
    try {
      const res = await resendVerificationEmail();
      if (res.alreadyVerified) setEmailVerified(true);
      setNotice(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not resend verification email.');
    } finally {
      setResendingVerify(false);
    }
  };

  const handlePrefToggle = async (
    key: 'accountAlerts' | 'gameInvites' | 'productUpdates' | 'releaseAnnouncements',
    value: boolean
  ) => {
    const prev = emailPrefs;
    setEmailPrefs({ ...prev, [key]: value });
    setSavingPrefs(true);
    setError('');
    try {
      const updated = await updateEmailPreferences({ [key]: value });
      setEmailPrefs(updated);
    } catch (err) {
      setEmailPrefs(prev);
      setError(err instanceof Error ? err.message : 'Could not save email preference.');
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleAddBlock = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !blockInput.trim()) return;
    setError('');
    try {
      const added = await addBlockedRule(user.uid, blockInput, 'User filter');
      setBlockedRules((prev) => [added, ...prev]);
      setBlockInput('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add word.');
    }
  };

  const handleRemoveBlock = async (id: string) => {
    await removeBlockedRule(id);
    setBlockedRules((prev) => prev.filter((r) => r.id !== id));
  };

  const handleLogout = async () => {
    await logoutUser();
    navigate('/');
  };

  return (
    <AppShell title="Settings">
      <div className="max-w-2xl mx-auto space-y-5">
        {error && (
          <p role="alert" className="rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 px-4 py-3 text-sm font-medium text-rose-700 dark:text-rose-300">
            {error}
          </p>
        )}
        {notice && (
          <p className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 px-4 py-3 text-sm font-medium text-emerald-700 dark:text-emerald-300">
            {notice}
          </p>
        )}

        {/* Messages On / Off */}
        <section className="rounded-2xl bg-white dark:bg-[#141417] border border-[#E5E5EC] dark:border-[#26262C] p-5">
          <label className="flex items-center justify-between gap-4 cursor-pointer">
            <div>
              <h2 className="font-display text-base font-semibold">Accept messages</h2>
              <p className="mt-0.5 text-sm text-[#64646F] dark:text-[#9CA3AF]">
                Turn off to pause your Whisper Link anytime.
              </p>
            </div>
            <input
              type="checkbox"
              disabled={savingToggle}
              checked={accepting}
              onChange={(e) => void handleToggleAccepting(e.target.checked)}
              className="accent-violet-600 h-5 w-5 shrink-0"
            />
          </label>
        </section>

        {/* Push Notifications & Devices */}
        <NotificationSettingsSection />

        {/* Appearance & App */}
        <section className="rounded-2xl bg-white dark:bg-[#141417] border border-[#E5E5EC] dark:border-[#26262C] p-5 space-y-3">
          <h2 className="font-display text-base font-semibold">Display &amp; app</h2>
          <div className="flex flex-wrap items-center gap-3">
            <ThemeToggle />
            <PWAInstallButton showInstalledState />
          </div>
        </section>

        {/* Email & Verification */}
        <section className="rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-bold inline-flex items-center gap-2">
                <Mail className="h-4 w-4 text-violet-600 dark:text-violet-400" aria-hidden="true" />
                <span>Email &amp; recovery</span>
              </h2>
              <p className="mt-1 text-sm text-[#5F5872] dark:text-[#A9A2BD]">
                Link and verify your email to reset your password anytime and receive game invites.
              </p>
            </div>
            {savedEmail && (
              <span
                className={`shrink-0 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                  emailVerified
                    ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30'
                    : 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30'
                }`}
              >
                {emailVerified && <CheckCircle2 className="h-3 w-3" aria-hidden="true" />}
                <span>{emailVerified ? 'Verified' : 'Unverified'}</span>
              </span>
            )}
          </div>

          <form onSubmit={(e) => void handleSaveAccountEmail(e)} className="space-y-3">
            <label className="block">
              <span className="text-sm font-medium">Account email</span>
              <input
                type="email"
                required
                value={accountEmail}
                onChange={(e) => setAccountEmail(e.target.value)}
                placeholder="you@example.com"
                className="mt-1.5 w-full h-11 rounded-2xl border border-[#DDD5EC] dark:border-[#2F2847] bg-[#F8F6FC] dark:bg-[#100D19] px-3.5 text-sm focus:border-violet-500 focus:outline-none"
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                disabled={savingEmail}
                className="h-10 px-4 rounded-xl bg-gradient-to-r from-violet-600 to-pink-500 hover:from-violet-500 hover:to-pink-400 text-white text-sm font-semibold transition-all disabled:opacity-50"
              >
                {savingEmail ? 'Saving...' : savedEmail ? 'Update email' : 'Link email'}
              </button>
              {savedEmail && !emailVerified && (
                <button
                  type="button"
                  disabled={resendingVerify}
                  onClick={() => void handleResendVerification()}
                  className="h-10 px-4 rounded-xl border border-violet-200 dark:border-violet-500/30 bg-violet-50 dark:bg-violet-500/10 text-violet-700 dark:text-violet-300 text-sm font-semibold hover:bg-violet-100 dark:hover:bg-violet-500/20 disabled:opacity-50 transition-colors"
                >
                  {resendingVerify ? 'Sending...' : 'Resend verification'}
                </button>
              )}
            </div>
          </form>

          {/* Email Preferences (explicit opt-in for product updates/releases) */}
          <div className="pt-4 border-t border-[#ECE7F6] dark:border-[#2A2440] space-y-3">
            <h3 className="text-sm font-semibold">Email preferences</h3>
            {[
              {
                key: 'accountAlerts' as const,
                title: 'Account & security alerts',
                desc: 'Password resets and important account notices.',
              },
              {
                key: 'gameInvites' as const,
                title: 'Truth or Dare room invites',
                desc: 'Get notified when friends save you a seat.',
              },
              {
                key: 'productUpdates' as const,
                title: 'Product updates (optional)',
                desc: 'Occasional tips and improvements.',
              },
              {
                key: 'releaseAnnouncements' as const,
                title: 'New game launches (optional)',
                desc: 'Hear when new monthly games unlock.',
              },
            ].map((item) => (
              <label key={item.key} className="flex items-start justify-between gap-3 cursor-pointer">
                <div>
                  <p className="text-sm font-medium">{item.title}</p>
                  <p className="text-xs text-[#6F6882] dark:text-[#9890AE]">{item.desc}</p>
                </div>
                <input
                  type="checkbox"
                  disabled={savingPrefs}
                  checked={emailPrefs[item.key]}
                  onChange={(e) => void handlePrefToggle(item.key, e.target.checked)}
                  className="mt-1 h-4 w-4 accent-violet-600 shrink-0"
                />
              </label>
            ))}
          </div>

          {/* Legacy Recovery Code (collapsed optional fallback for older accounts) */}
          <details className="pt-3 border-t border-[#ECE7F6] dark:border-[#2A2440] group">
            <summary className="cursor-pointer text-xs font-semibold text-[#6F6882] dark:text-[#9890AE] hover:text-violet-600 dark:hover:text-violet-400 inline-flex items-center gap-1.5 list-none">
              <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Optional backup recovery code (legacy)</span>
            </summary>
            <div className="mt-3 space-y-3">
              <p className="text-xs text-[#6F6882] dark:text-[#9890AE]">
                We recommend using a verified email for recovery. You can still generate a one-time backup code if you prefer.
              </p>
              <button
                type="button"
                disabled={savingCode}
                onClick={() => void handleRotateRecoveryCode()}
                className="h-9 px-3.5 rounded-xl border border-[#DDD5EC] dark:border-[#2F2847] text-xs font-semibold hover:bg-[#F5F1FC] dark:hover:bg-[#1E1930] disabled:opacity-50 transition-colors"
              >
                {savingCode ? 'Creating code...' : 'Generate backup code'}
              </button>

              {newRecoveryCode && (
                <div className="rounded-2xl bg-[#F6F3FC] dark:bg-[#100D19] border border-[#DDD5EC] dark:border-[#2F2847] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium text-violet-600 dark:text-violet-400">
                      Save this code — shown once
                    </p>
                    <p className="mt-1 font-mono text-sm font-bold tracking-wider">
                      {newRecoveryCode}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopyCode()}
                    className="h-9 px-3 rounded-xl bg-white dark:bg-[#1C172C] border border-[#DDD5EC] dark:border-[#2F2847] text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0"
                  >
                    {copiedCode ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copiedCode ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              )}
            </div>
          </details>
        </section>

        {/* Blocked Words */}
        <section className="rounded-2xl bg-white dark:bg-[#141417] border border-[#E5E5EC] dark:border-[#26262C] p-5 space-y-4">
          <div>
            <h2 className="font-display text-base font-semibold">Blocked words</h2>
            <p className="mt-0.5 text-sm text-[#64646F] dark:text-[#9CA3AF]">
              Filter unwanted words from incoming messages.
            </p>
          </div>

          <form onSubmit={(e) => void handleAddBlock(e)} className="flex gap-2">
            <input
              type="text"
              value={blockInput}
              onChange={(e) => setBlockInput(e.target.value)}
              placeholder="Add a word..."
              maxLength={80}
              className="flex-1 h-11 rounded-xl border border-[#E5E5EC] dark:border-[#26262C] bg-[#F8F8FA] dark:bg-[#0C0C0E] px-3.5 text-sm focus:border-violet-500 focus:outline-none"
            />
            <button
              type="submit"
              aria-label="Add blocked word"
              className="h-11 w-11 rounded-xl bg-violet-600 hover:bg-violet-500 text-white inline-flex items-center justify-center shrink-0 transition-colors"
            >
              <Plus className="h-4 w-4" />
            </button>
          </form>

          {blockedRules.length === 0 ? (
            <p className="text-sm text-[#64646F] dark:text-[#9CA3AF]">No blocked words yet.</p>
          ) : (
            <ul className="space-y-1.5">
              {blockedRules.map((rule) => (
                <li
                  key={rule.id}
                  className="flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-[#F2F2F6] dark:bg-[#1C1C21] text-sm"
                >
                  <span className="truncate font-medium">{rule.blockedTag}</span>
                  <button
                    type="button"
                    aria-label={`Remove ${rule.blockedTag}`}
                    onClick={() => void handleRemoveBlock(rule.id)}
                    className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-[#64646F] dark:text-[#9CA3AF] hover:text-rose-500"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Helpful Links */}
        <section className="rounded-2xl bg-white dark:bg-[#141417] border border-[#E5E5EC] dark:border-[#26262C] divide-y divide-[#E5E5EC] dark:divide-[#26262C] overflow-hidden">
          <Link
            to="/notifications"
            className="flex items-center gap-3 px-5 py-3.5 text-sm font-medium hover:bg-[#F2F2F6] dark:hover:bg-[#1C1C21] transition-colors"
          >
            <Bell className="h-4 w-4 text-violet-600 dark:text-violet-400" />
            <span>Notifications</span>
          </Link>
          <button
            type="button"
            onClick={() => openFeedbackModal('bug_report')}
            className="w-full flex items-center gap-3 px-5 py-3.5 text-sm font-medium text-left hover:bg-[#F2F2F6] dark:hover:bg-[#1C1C21] transition-colors"
          >
            <MessageSquareHeart className="h-4 w-4 text-pink-600 dark:text-pink-400" aria-hidden="true" />
            <span>Send feedback</span>
          </button>
          <Link
            to="/safety"
            className="flex items-center gap-3 px-5 py-3.5 text-sm font-medium hover:bg-[#F2F2F6] dark:hover:bg-[#1C1C21] transition-colors"
          >
            <ShieldCheck className="h-4 w-4 text-violet-600 dark:text-violet-400" />
            <span>Privacy &amp; Safety</span>
          </Link>
          {isAdmin && (
            <Link
              to="/admin"
              className="flex items-center gap-3 px-5 py-3.5 text-sm font-medium hover:bg-[#F2F2F6] dark:hover:bg-[#1C1C21] transition-colors"
            >
              <Shield className="h-4 w-4 text-violet-600 dark:text-violet-400" />
              <span>Admin Console</span>
            </Link>
          )}
        </section>

        {/* Sign Out */}
        <button
          type="button"
          onClick={() => void handleLogout()}
          className="w-full h-12 rounded-2xl border border-[#E5E5EC] dark:border-[#26262C] bg-white dark:bg-[#141417] text-sm font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/25 inline-flex items-center justify-center gap-2 transition-colors"
        >
          <LogOut className="h-4 w-4" />
          <span>Sign out</span>
        </button>
      </div>
    </AppShell>
  );
}
