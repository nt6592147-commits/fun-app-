import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  ExternalLink,
  Loader2,
  Mail,
  MessageSquareHeart,
  Settings,
  Share2,
  XCircle,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { Avatar } from '../components/Avatar';
import { AchievementsPanel } from '../components/AchievementsPanel';
import { ShareSheet } from '../components/ShareSheet';
import { useAuth } from '../contexts/AuthContext';
import { useFeedbackModal } from '../contexts/FeedbackModalContext';
import { getEmailStatus } from '../services/authService';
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
import { buildPersonalLink } from '../utils/formatters';
import { validateUsername } from '../utils/moderation';
import { normalizeHandle } from '../utils/usernameSuggestions';

export function ProfilePage() {
  const { user, profile, refreshProfile } = useAuth();
  const { openFeedbackModal } = useFeedbackModal();
  const fileRef = useRef<HTMLInputElement>(null);

  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [username, setUsername] = useState(profile?.username || '');
  const [bio, setBio] = useState(profile?.bio || '');
  const [avatarUrl, setAvatarUrl] = useState(profile?.avatarUrl || '');
  const [promptText, setPromptText] = useState(profile?.promptText || 'Send an anonymous message.');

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
  const [showAchievements, setShowAchievements] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [emailState, setEmailState] = useState<'loading' | 'verified' | 'unverified' | 'missing'>('loading');

  useEffect(() => {
    if (!profile) return;
    setDisplayName(profile.displayName);
    setUsername(profile.username);
    setBio(profile.bio);
    setAvatarUrl(profile.avatarUrl);
    setPromptText(profile.promptText || 'Send an anonymous message.');
  }, [profile]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    getEmailStatus()
      .then((st) => {
        if (!active) return;
        if (st.verified) setEmailState('verified');
        else if (st.email || st.backupEmail) setEmailState('unverified');
        else setEmailState('missing');
      })
      .catch(() => {
        if (active) setEmailState('missing');
      });
    return () => {
      active = false;
    };
  }, [user]);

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
        theme: profile.theme,
        promptText,
        acceptingMessages: profile.acceptingMessages,
      });
      await refreshProfile();
      setNotice('Profile saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save your profile.');
    } finally {
      setSaving(false);
    }
  };

  const isUsernameChanged = Boolean(profile && normalizeHandle(username) !== profile.username);
  const blockSave = saving || (isUsernameChanged && (checking || availability?.available === false));

  return (
    <AppShell
      title="Profile"
      actions={
        <Link
          to="/settings"
          className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl border border-[#E5E5EC] dark:border-[#26262C] bg-white dark:bg-[#141417] text-sm font-medium text-[#111113] dark:text-[#F4F4F5] hover:bg-[#F2F2F6] dark:hover:bg-[#1C1C21] transition-colors whitespace-nowrap"
        >
          <Settings className="h-4 w-4 text-[#64646F] dark:text-[#9CA3AF]" aria-hidden="true" />
          <span>Settings</span>
        </Link>
      }
    >
      <div className="space-y-5">
        {/* Identity & Personal Link Card */}
        <section className="rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] shadow-[0_14px_40px_-24px_rgba(124,58,237,0.24)] p-5 sm:p-6 space-y-5">
          <div className="flex items-center gap-4">
            <Avatar
              src={avatarUrl}
              name={displayName || profile?.username || 'Me'}
              size="lg"
              className="shrink-0 ring-2 ring-violet-200 dark:ring-violet-500/30"
            />
            <div className="min-w-0 flex-1">
              <h2 className="font-display text-xl font-bold truncate">
                {displayName || profile?.username || 'Your profile'}
              </h2>
              {profile?.username && (
                <p className="font-mono text-sm text-violet-600 dark:text-violet-400 font-semibold">
                  @{profile.username}
                </p>
              )}
              {emailState !== 'loading' && (
                <Link
                  to="/settings"
                  className={`mt-1.5 inline-flex items-center gap-1 text-xs font-semibold ${
                    emailState === 'verified'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-sky-600 dark:text-sky-400 hover:underline'
                  }`}
                >
                  {emailState === 'verified' ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Email verified</span>
                    </>
                  ) : (
                    <>
                      <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{emailState === 'missing' ? 'Link your email' : 'Verify your email'}</span>
                    </>
                  )}
                </Link>
              )}
            </div>
          </div>

          {personalUrl && (
            <div className="space-y-2.5">
              <div className="rounded-2xl bg-[#F6F3FC] dark:bg-[#100D19] border border-[#E2DAF0] dark:border-[#2F2847] px-3.5 py-2.5 flex items-center justify-between gap-2">
                <span className="font-mono text-xs sm:text-sm truncate text-[#151326] dark:text-[#F5F2FB]">
                  {personalUrl}
                </span>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleCopy()}
                    className="h-8 px-2.5 rounded-xl hover:bg-violet-500/10 text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap"
                  >
                    {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400" />}
                    <span>{copied ? 'Copied' : 'Copy'}</span>
                  </button>
                  <Link
                    to={`/${profile?.username}`}
                    className="h-8 w-8 rounded-xl hover:bg-violet-500/10 inline-flex items-center justify-center"
                    aria-label="Open public profile"
                  >
                    <ExternalLink className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400" />
                  </Link>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShareOpen(true)}
                className="w-full h-11 px-4 rounded-2xl bg-gradient-to-r from-violet-600 to-pink-500 hover:from-violet-500 hover:to-pink-400 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all shadow-sm active:scale-[0.99] whitespace-nowrap"
              >
                <Share2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Share Whisper Link</span>
              </button>
            </div>
          )}
        </section>

        {/* Edit Profile Form */}
        <form
          onSubmit={(e) => void handleSave(e)}
          className="rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] p-5 sm:p-6 space-y-5"
        >
          <div className="flex items-center justify-between gap-2 pb-1 border-b border-[#EFEAF8] dark:border-[#2A2440]">
            <div>
              <h3 className="font-display text-base font-bold">Public profile</h3>
              <p className="text-xs text-[#6F6882] dark:text-[#9890AE]">
                Customize how friends see your link. Reply card colors are picked per reply.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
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
              className="h-10 px-3.5 rounded-xl border border-[#E5E5EC] dark:border-[#26262C] text-sm font-medium inline-flex items-center gap-2 hover:bg-[#F2F2F6] dark:hover:bg-[#1C1C21] transition-colors disabled:opacity-50"
            >
              <Camera className="h-4 w-4" />
              <span>{uploading ? 'Uploading...' : 'Change photo'}</span>
            </button>
            <span className="text-xs text-[#64646F] dark:text-[#9CA3AF]">PNG, JPG, or WebP</span>
          </div>

          <label className="block">
            <span className="text-sm font-medium">Display name</span>
            <input
              type="text"
              required
              maxLength={50}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Your name"
              className="mt-1.5 w-full h-11 rounded-xl border border-[#E5E5EC] dark:border-[#26262C] bg-[#F8F8FA] dark:bg-[#0C0C0E] px-3.5 text-sm focus:border-violet-500 focus:outline-none"
            />
          </label>

          <div>
            <label className="block">
              <span className="text-sm font-medium">Username</span>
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
                className="mt-1.5 w-full h-11 rounded-xl border border-[#E5E5EC] dark:border-[#26262C] bg-[#F8F8FA] dark:bg-[#0C0C0E] px-3.5 text-sm focus:border-violet-500 focus:outline-none"
              />
            </label>

            {isUsernameChanged && (
              <div className="mt-2.5 space-y-2">
                {checking ? (
                  <p className="text-xs text-[#64646F] dark:text-[#9CA3AF] inline-flex items-center gap-1.5">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Checking availability...</span>
                  </p>
                ) : availability?.available ? (
                  <p className="text-xs font-medium text-emerald-500 inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>This username is available.</span>
                  </p>
                ) : availability ? (
                  <p className="text-xs font-medium text-rose-500 inline-flex items-center gap-1.5">
                    <XCircle className="h-3.5 w-3.5 shrink-0" />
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
            <span className="text-sm font-medium">Bio</span>
            <textarea
              rows={2}
              maxLength={200}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Say hello to your friends"
              className="mt-1.5 w-full rounded-xl border border-[#E5E5EC] dark:border-[#26262C] bg-[#F8F8FA] dark:bg-[#0C0C0E] px-3.5 py-2.5 text-sm focus:border-violet-500 focus:outline-none resize-none"
            />
          </label>

          <label className="block">
            <span className="text-sm font-medium">Message prompt</span>
            <input
              type="text"
              maxLength={140}
              value={promptText}
              onChange={(e) => setPromptText(e.target.value)}
              className="mt-1.5 w-full h-11 rounded-xl border border-[#E5E5EC] dark:border-[#26262C] bg-[#F8F8FA] dark:bg-[#0C0C0E] px-3.5 text-sm focus:border-violet-500 focus:outline-none"
            />
          </label>

          {error && <p role="alert" className="text-sm font-medium text-rose-500">{error}</p>}
          {notice && <p className="text-sm font-medium text-emerald-500">{notice}</p>}

          <button
            type="submit"
            disabled={blockSave}
            className="w-full h-11 rounded-2xl bg-gradient-to-r from-violet-600 to-pink-500 hover:from-violet-500 hover:to-pink-400 disabled:opacity-55 text-white text-sm font-semibold transition-all shadow-sm"
          >
            {saving ? 'Saving...' : 'Save profile'}
          </button>
        </form>

        {/* Secondary Achievements kept tidy & collapsible */}
        <div>
          <button
            type="button"
            onClick={() => setShowAchievements((v) => !v)}
            aria-expanded={showAchievements}
            className="w-full h-12 px-5 rounded-2xl bg-white dark:bg-[#141417] border border-[#E5E5EC] dark:border-[#26262C] flex items-center justify-between text-sm font-medium hover:bg-[#F2F2F6] dark:hover:bg-[#1C1C21] transition-colors"
          >
            <span>Streaks &amp; achievements</span>
            <ChevronDown
              className={`h-4 w-4 text-[#64646F] dark:text-[#9CA3AF] transition-transform ${
                showAchievements ? 'rotate-180' : ''
              }`}
              aria-hidden="true"
            />
          </button>
          {showAchievements && (
            <div className="mt-3">
              <AchievementsPanel />
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => openFeedbackModal('bug_report')}
          className="w-full h-12 px-5 rounded-2xl bg-white dark:bg-[#141417] border border-[#E6E3F0] dark:border-[#26262C] flex items-center justify-between text-sm font-medium text-[#151326] dark:text-[#F4F4F5] hover:bg-[#EFECF7] dark:hover:bg-[#1C1C21] transition-colors"
        >
          <span className="inline-flex items-center gap-2.5">
            <MessageSquareHeart className="h-4 w-4 text-pink-600 dark:text-pink-400" aria-hidden="true" />
            <span>Send feedback</span>
          </span>
          <ExternalLink className="h-3.5 w-3.5 text-[#5B5672] dark:text-[#9CA3AF]" aria-hidden="true" />
        </button>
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
