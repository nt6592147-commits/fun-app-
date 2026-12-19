import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Camera, Check, CheckCircle2, ExternalLink, Loader2, XCircle } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { Avatar } from '../components/Avatar';
import { useAuth } from '../contexts/AuthContext';
import {
  claimUsername,
  updateProfileSettings,
  uploadUserAvatar,
} from '../services/userService';
import { checkUsernameWithSuggestions } from '../services/usernameService';
import type { ProfileThemeId } from '../types';
import { THEME_LIST } from '../utils/themes';
import { normalizeHandle, type UsernameSuggestion } from '../utils/usernameSuggestions';

export function ProfilePage() {
  const { user, profile, refreshProfile } = useAuth();
  const fileRef = useRef<HTMLInputElement>(null);

  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [username, setUsername] = useState(profile?.username || '');
  const [bio, setBio] = useState(profile?.bio || '');
  const [avatarUrl, setAvatarUrl] = useState(profile?.avatarUrl || '');
  const [promptText, setPromptText] = useState(profile?.promptText || 'Send an anonymous message.');
  const [themeId, setThemeId] = useState<ProfileThemeId>(profile?.theme || 'violet');

  const [checking, setChecking] = useState(false);
  const [availability, setAvailability] = useState<{
    available: boolean;
    error?: string;
    suggestions: UsernameSuggestion[];
  } | null>(null);

  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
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

  // Debounced availability check when user edits their username
  useEffect(() => {
    if (!profile) return;
    const normalized = normalizeHandle(username);
    if (!normalized || normalized === profile.username) {
      setAvailability(null);
      setChecking(false);
      return;
    }

    setChecking(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await checkUsernameWithSuggestions(username);
        setAvailability({
          available: res.available,
          error: res.error,
          suggestions: res.suggestions,
        });
      } finally {
        setChecking(false);
      }
    }, 350);

    return () => window.clearTimeout(timer);
  }, [username, profile]);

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

  return (
    <AppShell
      title="Profile"
      actions={
        profile?.username ? (
          <Link
            to={`/${profile.username}`}
            className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl border border-[#E7E2F2] dark:border-[#2A2440] bg-white dark:bg-[#161321] text-sm font-medium hover:bg-[#F3EFF9] dark:hover:bg-[#1F1A2F] whitespace-nowrap"
          >
            <span>View link</span>
            <ExternalLink className="h-4 w-4" />
          </Link>
        ) : null
      }
    >
      <div className="max-w-2xl mx-auto space-y-6">
        {/* Simple Live Preview */}
        <section className="rounded-3xl bg-violet-600 text-white p-6 text-center">
          <div className="flex justify-center">
            <Avatar
              src={avatarUrl}
              name={displayName || profile?.username || 'Me'}
              size="lg"
              className="ring-4 ring-white/30"
            />
          </div>
          <h2 className="mt-3 font-display text-2xl font-bold">
            {(displayName || profile?.username || 'Your')}&apos;s profile
          </h2>
          <p className="mt-1 text-base text-white/90">Send an anonymous message.</p>
        </section>

        {/* Edit Form */}
        <form
          onSubmit={(e) => void handleSave(e)}
          className="rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] p-6 sm:p-8 space-y-6"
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
              className="h-12 px-5 rounded-2xl border border-[#E7E2F2] dark:border-[#2A2440] text-sm font-semibold inline-flex items-center gap-2 hover:bg-[#F3EFF9] dark:hover:bg-[#1F1A2F] transition-colors disabled:opacity-50"
            >
              <Camera className="h-4 w-4" />
              <span>{uploading ? 'Uploading...' : 'Change photo'}</span>
            </button>
            <span className="text-sm text-[#5C5570] dark:text-[#A69EC0]">Optional</span>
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
              className="mt-2 w-full h-13 rounded-2xl border border-[#E7E2F2] dark:border-[#2A2440] bg-[#FAF9FC] dark:bg-[#0F0C18] px-4 text-base focus:border-violet-600 focus:outline-none"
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
                className="mt-2 w-full h-13 rounded-2xl border border-[#E7E2F2] dark:border-[#2A2440] bg-[#FAF9FC] dark:bg-[#0F0C18] px-4 text-base focus:border-violet-600 focus:outline-none"
              />
            </label>

            {isUsernameChanged && (
              <div className="mt-2.5 space-y-2.5">
                {checking ? (
                  <p className="text-sm text-[#5C5570] dark:text-[#A69EC0] inline-flex items-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Checking availability...</span>
                  </p>
                ) : availability?.available ? (
                  <p className="text-sm font-medium text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4" />
                    <span>This username is available!</span>
                  </p>
                ) : availability ? (
                  <p className="text-sm font-medium text-rose-600 dark:text-rose-400 inline-flex items-center gap-1.5">
                    <XCircle className="h-4 w-4 shrink-0" />
                    <span>{availability.error || 'That username is already taken.'}</span>
                  </p>
                ) : null}

                {availability && !availability.available && availability.suggestions.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {availability.suggestions.slice(0, 6).map((s) => (
                      <button
                        key={s.handle}
                        type="button"
                        onClick={() => setUsername(s.display)}
                        className="h-10 px-3.5 rounded-xl bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-violet-300 border border-violet-200 dark:border-violet-800 text-sm font-medium hover:bg-violet-100 dark:hover:bg-violet-900/50 transition-colors"
                      >
                        {s.display}
                      </button>
                    ))}
                  </div>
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
              className="mt-2 w-full rounded-2xl border border-[#E7E2F2] dark:border-[#2A2440] bg-[#FAF9FC] dark:bg-[#0F0C18] px-4 py-3 text-base focus:border-violet-600 focus:outline-none resize-none"
            />
          </label>

          <label className="block">
            <span className="text-sm font-semibold">Message prompt</span>
            <input
              type="text"
              maxLength={140}
              value={promptText}
              onChange={(e) => setPromptText(e.target.value)}
              className="mt-2 w-full h-13 rounded-2xl border border-[#E7E2F2] dark:border-[#2A2440] bg-[#FAF9FC] dark:bg-[#0F0C18] px-4 text-base focus:border-violet-600 focus:outline-none"
            />
          </label>

          <div>
            <span className="text-sm font-semibold">Reply card color</span>
            <div className="mt-2.5 flex flex-wrap gap-2.5">
              {THEME_LIST.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setThemeId(t.id)}
                  className={`h-11 px-4 rounded-xl border text-sm font-medium inline-flex items-center gap-2 transition-colors ${
                    themeId === t.id
                      ? 'border-violet-600 bg-violet-50 dark:bg-violet-950/35 text-violet-700 dark:text-violet-300'
                      : 'border-[#E7E2F2] dark:border-[#2A2440] text-[#5C5570] dark:text-[#A69EC0]'
                  }`}
                >
                  <span className={`h-3.5 w-3.5 rounded-full bg-gradient-to-br ${t.gradientClass}`} />
                  <span>{t.name.split(' ')[0]}</span>
                  {themeId === t.id && <Check className="h-3.5 w-3.5" />}
                </button>
              ))}
            </div>
          </div>

          {error && <p role="alert" className="text-sm font-medium text-rose-600 dark:text-rose-400">{error}</p>}
          {notice && <p className="text-sm font-medium text-emerald-700 dark:text-emerald-400">{notice}</p>}

          <button
            type="submit"
            disabled={blockSave}
            className="w-full h-14 rounded-2xl bg-violet-600 hover:bg-violet-700 disabled:opacity-55 text-white text-base font-bold transition-colors"
          >
            {saving ? 'Saving...' : 'Save profile'}
          </button>
        </form>
      </div>
    </AppShell>
  );
}
