import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Bell,
  Check,
  Copy,
  KeyRound,
  LogOut,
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
import {
  getRecoveryStatus,
  logoutUser,
  rotateRecoveryCode,
  updateBackupEmail,
} from '../services/authService';
import { updateProfileSettings } from '../services/userService';
import {
  addBlockedRule,
  listBlockedRules,
  removeBlockedRule,
} from '../services/moderationService';
import type { BlockedRule } from '../types';

export function SettingsPage() {
  const navigate = useNavigate();
  const { user, profile, isAdmin, refreshProfile } = useAuth();

  const [accepting, setAccepting] = useState(profile?.acceptingMessages ?? true);
  const [backupEmail, setBackupEmail] = useState('');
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
    getRecoveryStatus()
      .then((status) => {
        if (status.backupEmail) setBackupEmail(status.backupEmail);
      })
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

  const handleSaveBackupEmail = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSavingEmail(true);
    setError('');
    setNotice('');
    try {
      const saved = await updateBackupEmail(backupEmail);
      setBackupEmail(saved);
      setNotice(saved ? 'Backup email saved.' : 'Backup email removed.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save backup email.');
    } finally {
      setSavingEmail(false);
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
        <section className="rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] p-6">
          <label className="flex items-center justify-between gap-4 cursor-pointer">
            <div>
              <h2 className="font-display text-lg font-bold">Accept messages</h2>
              <p className="mt-1 text-sm text-[#5C5570] dark:text-[#A69EC0]">
                Turn this off to pause your anonymous link anytime.
              </p>
            </div>
            <input
              type="checkbox"
              disabled={savingToggle}
              checked={accepting}
              onChange={(e) => void handleToggleAccepting(e.target.checked)}
              className="accent-violet-600 h-6 w-6 shrink-0"
            />
          </label>
        </section>

        {/* Push Notifications & Devices */}
        <NotificationSettingsSection />

        {/* Appearance & App */}
        <section className="rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] p-6 space-y-3">
          <h2 className="font-display text-lg font-bold">Display &amp; app</h2>
          <div className="flex flex-wrap gap-3">
            <ThemeToggle />
            <PWAInstallButton />
          </div>
        </section>

        {/* Account Recovery */}
        <section className="rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] p-6 space-y-5">
          <div>
            <h2 className="font-display text-lg font-bold inline-flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-violet-600 dark:text-violet-400" />
              <span>Account recovery</span>
            </h2>
            <p className="mt-1.5 text-sm text-[#5C5570] dark:text-[#A69EC0] leading-relaxed">
              Because signup does not require an email or phone number, save a recovery code or add an optional backup email to avoid losing your account.
            </p>
          </div>

          <div className="space-y-3">
            <button
              type="button"
              disabled={savingCode}
              onClick={() => void handleRotateRecoveryCode()}
              className="h-12 px-5 rounded-2xl bg-violet-600 hover:bg-violet-700 disabled:opacity-50 text-white text-sm font-bold transition-colors"
            >
              {savingCode ? 'Creating code...' : 'Create new recovery code'}
            </button>

            {newRecoveryCode && (
              <div className="rounded-2xl bg-violet-50 dark:bg-violet-950/40 border border-violet-200 dark:border-violet-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-violet-700 dark:text-violet-300">
                    Save this code — it is only shown once
                  </p>
                  <p className="mt-1 font-mono text-base font-bold tracking-wider text-[#141122] dark:text-[#F4F2FA]">
                    {newRecoveryCode}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyCode()}
                  className="h-10 px-4 rounded-xl bg-white dark:bg-[#161321] border border-violet-200 dark:border-violet-800 text-sm font-semibold inline-flex items-center justify-center gap-1.5 shrink-0"
                >
                  {copiedCode ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
                  <span>{copiedCode ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            )}
          </div>

          <form onSubmit={(e) => void handleSaveBackupEmail(e)} className="pt-4 border-t border-[#EFEAF8] dark:border-[#241E38] space-y-3">
            <label className="block">
              <span className="text-sm font-semibold">Optional backup email</span>
              <input
                type="email"
                value={backupEmail}
                onChange={(e) => setBackupEmail(e.target.value)}
                placeholder="you@example.com"
                className="mt-2 w-full h-12 rounded-2xl border border-[#E7E2F2] dark:border-[#2A2440] bg-[#FAF9FC] dark:bg-[#0F0C18] px-4 text-base focus:border-violet-600 focus:outline-none"
              />
            </label>
            <button
              type="submit"
              disabled={savingEmail}
              className="h-11 px-5 rounded-xl border border-[#E7E2F2] dark:border-[#2A2440] text-sm font-semibold hover:bg-[#F3EFF9] dark:hover:bg-[#1F1A2F] transition-colors disabled:opacity-50"
            >
              {savingEmail ? 'Saving...' : 'Save backup email'}
            </button>
          </form>
        </section>

        {/* Blocked Words */}
        <section className="rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] p-6 space-y-4">
          <div>
            <h2 className="font-display text-lg font-bold">Blocked words</h2>
            <p className="mt-1 text-sm text-[#5C5570] dark:text-[#A69EC0]">
              Block unwanted words from messages sent to your link.
            </p>
          </div>

          <form onSubmit={(e) => void handleAddBlock(e)} className="flex gap-2">
            <input
              type="text"
              value={blockInput}
              onChange={(e) => setBlockInput(e.target.value)}
              placeholder="Add a word..."
              maxLength={80}
              className="flex-1 h-12 rounded-2xl border border-[#E7E2F2] dark:border-[#2A2440] bg-[#FAF9FC] dark:bg-[#0F0C18] px-4 text-base focus:border-violet-600 focus:outline-none"
            />
            <button
              type="submit"
              aria-label="Add blocked word"
              className="h-12 w-12 rounded-2xl bg-violet-600 hover:bg-violet-700 text-white inline-flex items-center justify-center shrink-0"
            >
              <Plus className="h-5 w-5" />
            </button>
          </form>

          {blockedRules.length === 0 ? (
            <p className="text-sm text-[#5C5570] dark:text-[#A69EC0]">No blocked words yet.</p>
          ) : (
            <ul className="space-y-2">
              {blockedRules.map((rule) => (
                <li
                  key={rule.id}
                  className="flex items-center justify-between gap-2 px-4 py-2.5 rounded-xl bg-[#F5F2FB] dark:bg-[#1D182C] text-sm"
                >
                  <span className="truncate font-medium">{rule.blockedTag}</span>
                  <button
                    type="button"
                    aria-label={`Remove ${rule.blockedTag}`}
                    onClick={() => void handleRemoveBlock(rule.id)}
                    className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-[#5C5570] hover:text-rose-600"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Helpful Links */}
        <section className="rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] divide-y divide-[#EFEAF8] dark:divide-[#241E38] overflow-hidden">
          <Link
            to="/notifications"
            className="flex items-center gap-3 px-6 py-4 text-base font-medium hover:bg-[#FAF8FD] dark:hover:bg-[#1B162A] transition-colors"
          >
            <Bell className="h-5 w-5 text-violet-600 dark:text-violet-400" />
            <span>Notifications</span>
          </Link>
          <Link
            to="/safety"
            className="flex items-center gap-3 px-6 py-4 text-base font-medium hover:bg-[#FAF8FD] dark:hover:bg-[#1B162A] transition-colors"
          >
            <ShieldCheck className="h-5 w-5 text-violet-600 dark:text-violet-400" />
            <span>Privacy &amp; Safety</span>
          </Link>
          {isAdmin && (
            <Link
              to="/admin"
              className="flex items-center gap-3 px-6 py-4 text-base font-medium hover:bg-[#FAF8FD] dark:hover:bg-[#1B162A] transition-colors"
            >
              <Shield className="h-5 w-5 text-violet-600 dark:text-violet-400" />
              <span>Admin Console</span>
            </Link>
          )}
        </section>

        {/* Sign Out */}
        <button
          type="button"
          onClick={() => void handleLogout()}
          className="w-full h-14 rounded-2xl border border-[#E7E2F2] dark:border-[#2A2440] bg-white dark:bg-[#161321] text-base font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 inline-flex items-center justify-center gap-2 transition-colors"
        >
          <LogOut className="h-5 w-5" />
          <span>Sign out</span>
        </button>
      </div>
    </AppShell>
  );
}
