import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ChevronDown, ChevronUp, Loader2, Sparkles } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useAuth } from '../contexts/AuthContext';
import { createCircle } from '../services/circlesService';
import { buildDefaultRoomName, CIRCLE_EMOJIS } from '../utils/circles';
import type { CircleGameMode, CircleIntensity } from '../types/circles';

export function CreateCirclePage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { profile } = useAuth();

  const initialIntensity = (searchParams.get('intensity') || 'spicy') as CircleIntensity;
  const fallbackName = buildDefaultRoomName(profile?.displayName || profile?.username);

  const [name, setName] = useState('');
  const gameMode: CircleGameMode = 'truth_or_dare';
  const [showMore, setShowMore] = useState(false);

  // Sensible defaults — advanced options stay neatly collapsed
  const [description, setDescription] = useState('');
  const [avatarEmoji, setAvatarEmoji] = useState('🔥');
  const [isPublic, setIsPublic] = useState(false);
  const [password, setPassword] = useState('');
  const [minPlayers, setMinPlayers] = useState(4);
  const [maxPlayers, setMaxPlayers] = useState(8);
  const [maxRounds, setMaxRounds] = useState(10);
  const [turnDurationSec, setTurnDurationSec] = useState(60);
  const [intensity, setIntensity] = useState<CircleIntensity>(
    ['mild', 'spicy', 'extreme'].includes(initialIntensity) ? initialIntensity : 'spicy'
  );
  const [aiEnabled, setAiEnabled] = useState(true);
  const [allowLateJoin, setAllowLateJoin] = useState(true);
  const [allowSpectators, setAllowSpectators] = useState(false);
  const [requireApproval, setRequireApproval] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const snapshot = await createCircle({
        name: name.trim() || fallbackName,
        description: description.trim(),
        theme: 'electric',
        avatarEmoji,
        isPublic,
        password: password.trim(),
        minPlayers,
        maxPlayers,
        allowLateJoin,
        allowSpectators,
        requireApproval,
        maxRounds,
        turnDurationSec,
        intensity,
        gameMode,
        aiEnabled,
      });
      navigate(`/circles/${snapshot.circle.roomCode}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create your room.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell
      title="New Truth or Dare"
      actions={
        <Link
          to="/circles"
          className="h-9 px-3.5 rounded-xl border border-[#E7E2F2] dark:border-[#2A2440] bg-white dark:bg-[#161321] text-sm font-medium inline-flex items-center gap-1.5"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back</span>
        </Link>
      }
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="max-w-lg mx-auto rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] shadow-[0_18px_50px_-24px_rgba(124,58,237,0.22)] p-6 sm:p-7 space-y-5"
      >
        <div className="flex items-center gap-3.5">
          <div className="h-12 w-12 rounded-2xl bg-gradient-to-br from-violet-600 to-pink-500 text-white flex items-center justify-center text-2xl shrink-0 shadow-sm">
            {avatarEmoji}
          </div>
          <div>
            <h2 className="font-display text-lg font-bold leading-tight">Start a live table</h2>
            <p className="text-xs text-[#5F5872] dark:text-[#A9A2BD]">
              Create the room first, then invite friends by link or username.
            </p>
          </div>
        </div>

        <label className="block">
          <span className="text-sm font-semibold">Room name (optional)</span>
          <input
            type="text"
            maxLength={60}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={fallbackName}
            className="mt-1.5 w-full h-12 rounded-2xl border border-[#DDD5EC] dark:border-[#2F2847] bg-[#F8F6FC] dark:bg-[#100D19] px-4 text-sm focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 focus:outline-none"
          />
          <span className="mt-1 block text-xs text-[#6F6882] dark:text-[#9890AE]">
            Leave blank to use &ldquo;{fallbackName}&rdquo;.
          </span>
        </label>

        {/* Quick vibe selector */}
        <div className="space-y-2">
          <span className="text-sm font-semibold block">Vibe</span>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: 'mild', label: 'Easy', accent: 'bg-sky-50 border-sky-300 text-sky-700 dark:bg-sky-500/15 dark:border-sky-500/40 dark:text-sky-200' },
                { id: 'spicy', label: 'Bold', accent: 'bg-pink-50 border-pink-300 text-pink-700 dark:bg-pink-500/15 dark:border-pink-500/40 dark:text-pink-200' },
                { id: 'extreme', label: 'Wild', accent: 'bg-violet-50 border-violet-300 text-violet-700 dark:bg-violet-500/15 dark:border-violet-500/40 dark:text-violet-200' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setIntensity(opt.id)}
                className={`h-11 rounded-2xl border text-sm font-semibold transition-all ${
                  intensity === opt.id
                    ? opt.accent
                    : 'border-[#E7E2F2] dark:border-[#2A2440] text-[#5F5872] dark:text-[#A9A2BD] hover:border-violet-300'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <p
            role="alert"
            className="rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 px-4 py-3 text-sm font-medium text-rose-700 dark:text-rose-300"
          >
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="w-full h-12 rounded-2xl bg-gradient-to-r from-violet-600 to-pink-500 hover:from-violet-500 hover:to-pink-400 text-white text-base font-bold inline-flex items-center justify-center gap-2 transition-all shadow-sm disabled:opacity-60"
        >
          {submitting ? (
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
          ) : (
            <Sparkles className="h-5 w-5" aria-hidden="true" />
          )}
          <span>{submitting ? 'Creating room...' : 'Create Room'}</span>
        </button>

        {/* Optional collapsed advanced settings */}
        <div className="pt-2 border-t border-[#ECE7F6] dark:border-[#2A2440]">
          <button
            type="button"
            aria-expanded={showMore}
            onClick={() => setShowMore((v) => !v)}
            className="w-full h-10 flex items-center justify-between text-xs font-semibold text-[#5F5872] dark:text-[#A9A2BD] hover:text-violet-600 dark:hover:text-violet-300 transition-colors"
          >
            <span>Advanced settings</span>
            {showMore ? (
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          {showMore && (
            <div className="mt-4 space-y-4">
              <label className="block">
                <span className="text-xs font-semibold text-[#5F5872] dark:text-[#A9A2BD]">Description</span>
                <input
                  type="text"
                  maxLength={220}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Optional note for friends"
                  className="mt-1.5 w-full h-11 rounded-2xl border border-[#DDD5EC] dark:border-[#2F2847] bg-[#F8F6FC] dark:bg-[#100D19] px-4 text-sm focus:border-violet-500 focus:outline-none"
                />
              </label>

              <div>
                <span className="text-xs font-semibold text-[#5F5872] dark:text-[#A9A2BD]">Room icon</span>
                <div className="mt-2 flex flex-wrap gap-2">
                  {CIRCLE_EMOJIS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => setAvatarEmoji(emoji)}
                      className={`h-10 w-10 rounded-xl border text-lg transition-colors ${
                        avatarEmoji === emoji
                          ? 'border-violet-500 bg-violet-100 dark:bg-violet-500/20'
                          : 'border-[#E7E2F2] dark:border-[#2A2440]'
                      }`}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <label className="block">
                  <span className="text-xs font-semibold text-[#5F5872] dark:text-[#A9A2BD]">Min</span>
                  <input
                    type="number"
                    min={2}
                    max={20}
                    value={minPlayers}
                    onChange={(e) => setMinPlayers(Number(e.target.value))}
                    className="mt-1 w-full h-10 rounded-xl border border-[#DDD5EC] dark:border-[#2F2847] bg-[#F8F6FC] dark:bg-[#100D19] px-3 text-sm tabular-nums"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-semibold text-[#5F5872] dark:text-[#A9A2BD]">Max</span>
                  <input
                    type="number"
                    min={2}
                    max={20}
                    value={maxPlayers}
                    onChange={(e) => setMaxPlayers(Number(e.target.value))}
                    className="mt-1 w-full h-10 rounded-xl border border-[#DDD5EC] dark:border-[#2F2847] bg-[#F8F6FC] dark:bg-[#100D19] px-3 text-sm tabular-nums"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-semibold text-[#5F5872] dark:text-[#A9A2BD]">Rounds</span>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={maxRounds}
                    onChange={(e) => setMaxRounds(Number(e.target.value))}
                    className="mt-1 w-full h-10 rounded-xl border border-[#DDD5EC] dark:border-[#2F2847] bg-[#F8F6FC] dark:bg-[#100D19] px-3 text-sm tabular-nums"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-semibold text-[#5F5872] dark:text-[#A9A2BD]">Timer (s)</span>
                  <input
                    type="number"
                    min={15}
                    max={300}
                    step={15}
                    value={turnDurationSec}
                    onChange={(e) => setTurnDurationSec(Number(e.target.value))}
                    className="mt-1 w-full h-10 rounded-xl border border-[#DDD5EC] dark:border-[#2F2847] bg-[#F8F6FC] dark:bg-[#100D19] px-3 text-sm tabular-nums"
                  />
                </label>
              </div>

              <label className="block">
                <span className="text-xs font-semibold text-[#5F5872] dark:text-[#A9A2BD]">Room password (optional)</span>
                <input
                  type="password"
                  maxLength={64}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Leave blank for link-only access"
                  className="mt-1 w-full h-10 rounded-2xl border border-[#DDD5EC] dark:border-[#2F2847] bg-[#F8F6FC] dark:bg-[#100D19] px-4 text-sm focus:border-violet-500 focus:outline-none"
                />
              </label>

              <div className="space-y-2">
                {[
                  { label: 'List in public rooms', checked: isPublic, onChange: setIsPublic },
                  { label: 'Auto-picked questions', checked: aiEnabled, onChange: setAiEnabled },
                  { label: 'Allow late join', checked: allowLateJoin, onChange: setAllowLateJoin },
                  { label: 'Allow spectators', checked: allowSpectators, onChange: setAllowSpectators },
                  { label: 'Approve players before joining', checked: requireApproval, onChange: setRequireApproval },
                ].map((item) => (
                  <label
                    key={item.label}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-[#E7E2F2] dark:border-[#2A2440] bg-[#F8F6FC] dark:bg-[#100D19] px-4 py-2.5 cursor-pointer"
                  >
                    <span className="text-sm font-medium">{item.label}</span>
                    <input
                      type="checkbox"
                      checked={item.checked}
                      onChange={(e) => item.onChange(e.target.checked)}
                      className="h-4 w-4 accent-violet-600 rounded"
                    />
                  </label>
                ))}
              </div>
            </div>
          )}
        </div>
      </form>
    </AppShell>
  );
}
