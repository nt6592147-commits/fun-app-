import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  Bell,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Inbox,
  Loader2,
  MessageCircle,
  Orbit,
  Settings,
  XCircle,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { Avatar } from '../components/Avatar';
import { AchievementsPanel } from '../components/AchievementsPanel';
import { ShareSheet } from '../components/ShareSheet';
import { useAuth } from '../contexts/AuthContext';
import {
  claimUsername,
  updateProfileSettings,
  uploadUserAvatar,
} from '../services/userService';
import { UsernameSuggestionChips } from '../components/UsernameSuggestionChips';
import {
  buildLocalSuggestionStatuses,
  checkUsernameWithSuggestions,
  getCachedHandleAvailability,
  invalidateUsernameCache,
  type UsernameSuggestionStatus,
} from '../services/usernameService';
import type { ProfileThemeId } from '../types';
import { buildPersonalLink } from '../utils/formatters';
import { validateUsername } from '../utils/moderation';
import { THEME_LIST } from '../utils/themes';
import { normalizeHandle } from '../utils/usernameSuggestions';

export function ProfilePage() {
  const { user, profile, messages, refreshProfile } = useAuth();
  const fileRef = useRef<HTMLInputElement>(null);

  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [username, setUsername] = useState(profile?.username || '');
  const [bio, setBio] = useState(profile?.bio || '');
  const [avatarUrl, setAvatarUrl] = useState(profile?.avatarUrl || '');
  const [promptText, setPromptText] = useState(profile?.promptText || 'Send an anonymous message.');
  const [themeId, setThemeId] = useState<ProfileThemeId>(profile?.theme || 'violet');

  const [checking, setChecking] = useState(false);
  const [availability, setAvailability] = useState<{
    available: boolean | null;
    error?: string;
    suggestionStatuses: UsernameSuggestionStatus[];
  } | null>(null);

  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!profile) return;
    setDisplayName(profile.displayName);
    setUsername(profile.username);
    setBio(profile.bio);
    setAvatarUrl(profile.avatarUrl);
    setPromptText(profile.promptText || 'Send an anonymous message.');
    setThemeId(profile.theme);
  }, [profile]);

  useEffect(() => {
    if (!profile) return;
    const trimmed = username.trim();
    const normalized = normalizeHandle(trimmed);
    if (!normalized || normalized === profile.username) {
      setAvailability(null);
      setChecking(false);
      return;
    }

    const instantSuggestions = buildLocalSuggestionStatuses(trimmed);
    const validation = validateUsername(trimmed);
    if (validation.valid) {
      const cached = getCachedHandleAvailability(validation.normalized);
      const allResolved = instantSuggestions.every((s) => s.status !== 'checking');
      if (cached !== null && (cached === true || allResolved)) {
        setAvailability({
          available: cached,
          error: cached ? undefined : `"${trimmed}" is already taken.`,
          suggestionStatuses: instantSuggestions,
        });
        setChecking(false);
        return;
      }
    }

    setAvailability({
      available: null,
      suggestionStatuses: instantSuggestions,
    });

    let cancelled = false;
    setChecking(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await checkUsernameWithSuggestions(trimmed);
        if (cancelled) return;
        setAvailability({
          available: res.available,
          error: res.error,
          suggestionStatuses: res.suggestionStatuses,
        });
      } finally {
        if (!cancelled) setChecking(false);
      }
    }, 260);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [username, profile]);

  const personalUrl = profile?.username ? buildPersonalLink(profile.username) : '';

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

  const handleAvatarUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    setUploading(true);
    setError('');
    setNotice('');
    try {
      const url = await uploadUserAvatar(user.uid, file);
      setAvatarUrl(url);
      setNotice('Photo ready. Press Save profile to update.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not upload photo.');
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !profile) return;
    setSaving(true);
    setNotice('');
    setError('');
    try {
      let activeUsername = profile.username;
      const desired = normalizeHandle(username);
      if (desired && desired !== profile.username) {
        activeUsername = await claimUsername(user.uid, username);
        invalidateUsernameCache(activeUsername);
        invalidateUsernameCache(profile.username);
      }
      await updateProfileSettings(user.uid, {
        displayName: displayName.trim() || activeUsername,
        bio,
        avatarUrl,
        theme: themeId,
        promptText,
        acceptingMessages: profile.acceptingMessages,
      });
      await refreshProfile();
      setNotice('Your profile has been saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save your profile.');
    } finally {
      setSaving(false);
    }
  };

  const isUsernameChanged = Boolean(profile && normalizeHandle(username) !== profile.username);
  const blockSave = saving || (isUsernameChanged && (checking || availability?.available === false));
  const repliedCount = messages.filter((m) => Boolean(m.responseText)).length;

  return (
    <AppShell
      title="Profile"
      actions={
        <div className="flex items-center gap-2">
          <Link
            to="/settings#notifications"
            aria-label="Notification settings"
            className="h-10 w-10 rounded-xl border border-[#E5DCF7] dark:border-[#28203C] bg-white dark:bg-[#110E1A] flex items-center justify-center text-[#5D5375] dark:text-[#A89DC4] hover:text-violet-600 dark:hover:text-pink-400"
          >
            <Bell className="h-[18px] w-[18px]" aria-hidden="true" />
          </Link>
          <Link
            to="/settings"
            className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl hd-gradient-bg text-white text-sm font-semibold whitespace-nowrap"
          >
            <Settings className="h-4 w-4" aria-hidden="true" />
            <span>Settings</span>
          </Link>
        </div>
      }
    >
      <div className="max-w-2xl mx-auto space-y-6">
        {/* Identity Header */}
        <section className="rounded-3xl hd-gradient-bg text-white p-6 sm:p-7">
          <div className="flex flex-col sm:flex-row sm:items-center gap-5">
            <Avatar
              src={avatarUrl}
              name={displayName || profile?.username || 'Me'}
              size="lg"
              className="ring-4 ring-white/25 shrink-0"
            />
            <div className="min-w-0 flex-1 space-y-1">
              <h2 className="font-display text-2xl font-bold truncate">
                {displayName || profile?.username || 'Your profile'}
              </h2>
              {profile?.username && (
                <p className="font-mono text-sm text-white/85">@{profile.username}</p>
              )}
              <p className="text-xs text-white/80 pt-1">
                {bio ? `${messages.length} drops · ${repliedCount} replied` : 'Make your profile yours.'}
              </p>
            </div>
          </div>

          {personalUrl && (
            <div className="mt-5 space-y-3">
              <div className="rounded-2xl bg-black/25 backdrop-blur-xs px-4 py-3 flex items-center justify-between gap-2">
                <span className="font-mono text-xs sm:text-sm truncate">{personalUrl}</span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleCopy()}
                    className="h-9 px-3 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copied ? 'Copied' : 'Copy'}</span>
                  </button>
                  <Link
                    to={`/${profile?.username}`}
                    className="h-9 w-9 rounded-xl bg-white/15 hover:bg-white/25 inline-flex items-center justify-center"
                    aria-label="Open public profile"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShareOpen(true)}
                className="w-full h-12 px-5 rounded-2xl bg-white text-[#120D21] hover:bg-violet-50 text-sm font-bold inline-flex items-center justify-center gap-2 shadow-sm transition-colors whitespace-nowrap"
              >
                <MessageCircle className="h-4 w-4 text-emerald-600 shrink-0" aria-hidden="true" />
                <span>Share to WhatsApp Status</span>
              </button>
            </div>
          )}
        </section>

        {/* Quick Shortcuts */}
        <section className="grid grid-cols-2 gap-3">
          <Link
            to="/inbox"
            className="rounded-2xl bg-white dark:bg-[#110E1A] border border-[#E5DCF7] dark:border-[#28203C] p-4 flex items-center gap-3 hover:border-violet-500/50 transition-colors"
          >
            <div className="h-10 w-10 rounded-xl bg-violet-500/12 text-violet-600 dark:text-violet-300 flex items-center justify-center shrink-0">
              <Inbox className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold truncate">Inbox</p>
              <p className="text-xs text-[#5D5375] dark:text-[#A89DC4] tabular-nums">{messages.length} total</p>
            </div>
          </Link>
          <Link
            to="/circles"
            className="rounded-2xl bg-white dark:bg-[#110E1A] border border-[#E5DCF7] dark:border-[#28203C] p-4 flex items-center gap-3 hover:border-pink-500/50 transition-colors"
          >
            <div className="h-10 w-10 rounded-xl bg-pink-500/12 text-pink-600 dark:text-pink-400 flex items-center justify-center shrink-0">
              <Orbit className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold truncate">Circles</p>
              <p className="text-xs text-[#5D5375] dark:text-[#A89DC4]">Your rooms</p>
            </div>
          </Link>
        </section>

        <AchievementsPanel />

        {/* Edit Profile Form */}
        <form
          onSubmit={(e) => void handleSave(e)}
          className="rounded-3xl bg-white dark:bg-[#110E1A] border border-[#E5DCF7] dark:border-[#28203C] p-6 sm:p-8 space-y-6"
        >
          <div className="flex flex-wrap items-center gap-4">
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => void handleAvatarUpload(e)}
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileRef.current?.click()}
              className="h-11 px-4 rounded-xl border border-[#E5DCF7] dark:border-[#28203C] text-sm font-semibold inline-flex items-center gap-2 hover:bg-[#F2ECFF] dark:hover:bg-[#191426] transition-colors disabled:opacity-50"
            >
              <Camera className="h-4 w-4" />
              <span>{uploading ? 'Uploading...' : 'Change photo'}</span>
            </button>
            <span className="text-xs text-[#5D5375] dark:text-[#A89DC4]">PNG, JPG, or WebP</span>
          </div>

          <label className="block">
            <span className="text-sm font-semibold">Display name</span>
            <input
              type="text"
              required
              maxLength={50}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Your name"
              className="mt-2 w-full h-12 rounded-2xl border border-[#E5DCF7] dark:border-[#28203C] bg-[#FAF8FF] dark:bg-[#090710] px-4 text-base focus:border-violet-500 focus:outline-none"
            />
          </label>

          <div>
            <label className="block">
              <span className="text-sm font-semibold">Username</span>
              <input
                type="text"
                required
                minLength={3}
                maxLength={24}
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value);
                  setNotice('');
                  setError('');
                }}
                placeholder="Choose a username"
                className="mt-2 w-full h-12 rounded-2xl border border-[#E5DCF7] dark:border-[#28203C] bg-[#FAF8FF] dark:bg-[#090710] px-4 text-base focus:border-violet-500 focus:outline-none"
              />
            </label>

            {isUsernameChanged && (
              <div className="mt-2.5 space-y-2.5">
                {checking ? (
                  <p className="text-sm text-[#5D5375] dark:text-[#A89DC4] inline-flex items-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Checking availability...</span>
                  </p>
                ) : availability?.available ? (
                  <p className="text-sm font-medium text-emerald-500 inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4" />
                    <span>This username is available!</span>
                  </p>
                ) : availability ? (
                  <p className="text-sm font-medium text-rose-500 inline-flex items-center gap-1.5">
                    <XCircle className="h-4 w-4 shrink-0" />
                    <span>{availability.error || 'That username is already taken.'}</span>
                  </p>
                ) : null}

                {availability && availability.available !== true && availability.suggestionStatuses.length > 0 && (
                  <UsernameSuggestionChips
                    items={availability.suggestionStatuses}
                    heading={
                      availability.available === false
                        ? 'Pick an available username:'
                        : 'Suggested usernames:'
                    }
                    onSelect={(item) => {
                      if (item.status === 'taken') return;
                      setUsername(item.display);
                      setNotice('');
                      setError('');
                      if (item.status === 'available') {
                        setAvailability({
                          available: true,
                          suggestionStatuses: availability.suggestionStatuses,
                        });
                        setChecking(false);
                      }
                    }}
                    maxItems={6}
                  />
                )}
              </div>
            )}
          </div>

          <label className="block">
            <span className="text-sm font-semibold">Short bio (optional)</span>
            <textarea
              rows={2}
              maxLength={200}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Say hello to your friends"
              className="mt-2 w-full rounded-2xl border border-[#E5DCF7] dark:border-[#28203C] bg-[#FAF8FF] dark:bg-[#090710] px-4 py-3 text-base focus:border-violet-500 focus:outline-none resize-none"
            />
          </label>

          <label className="block">
            <span className="text-sm font-semibold">Message prompt</span>
            <input
              type="text"
              maxLength={140}
              value={promptText}
              onChange={(e) => setPromptText(e.target.value)}
              className="mt-2 w-full h-12 rounded-2xl border border-[#E5DCF7] dark:border-[#28203C] bg-[#FAF8FF] dark:bg-[#090710] px-4 text-base focus:border-violet-500 focus:outline-none"
            />
          </label>

          <div>
            <span className="text-sm font-semibold">Reply card color</span>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {THEME_LIST.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setThemeId(t.id)}
                  className={`h-10 px-3.5 rounded-xl border text-sm font-medium inline-flex items-center gap-2 transition-colors ${
                    themeId === t.id
                      ? 'border-violet-500 bg-violet-500/15 text-violet-700 dark:text-white'
                      : 'border-[#E5DCF7] dark:border-[#28203C] text-[#5D5375] dark:text-[#A89DC4]'
                  }`}
                >
                  <span className={`h-3 w-3 rounded-full bg-gradient-to-br ${t.gradientClass}`} />
                  <span>{t.name.split(' ')[0]}</span>
                  {themeId === t.id && <Check className="h-3.5 w-3.5" />}
                </button>
              ))}
            </div>
          </div>

          {error && <p role="alert" className="text-sm font-medium text-rose-500">{error}</p>}
          {notice && <p className="text-sm font-medium text-emerald-500">{notice}</p>}

          <button
            type="submit"
            disabled={blockSave}
            className="w-full h-13 rounded-2xl hd-gradient-bg hover:opacity-95 disabled:opacity-55 text-white text-base font-bold transition-opacity"
          >
            {saving ? 'Saving...' : 'Save profile'}
          </button>
        </form>
      </div>

      {profile?.username && (
        <ShareSheet
          open={shareOpen}
          username={profile.username}
          shareUrl={personalUrl}
          onClose={() => setShareOpen(false)}
        />
      )}
    </AppShell>
  );
}
