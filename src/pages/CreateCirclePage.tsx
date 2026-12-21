import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ChevronDown, ChevronUp, Loader2, Sparkles } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { createCircle } from '../services/circlesService';
import { CIRCLE_EMOJIS, CIRCLE_THEMES } from '../utils/circles';
import type { CircleGameMode, CircleIntensity, CircleTheme } from '../types/circles';

const GAME_OPTIONS: { id: CircleGameMode; label: string }[] = [
  { id: 'truth_or_dare', label: 'Truth or Dare' },
  { id: 'ai_surprise', label: 'Surprise Mix' },
  { id: 'truth_only', label: 'Truth Only' },
  { id: 'dare_only', label: 'Dare Only' },
];

export function CreateCirclePage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const initialMode = (searchParams.get('mode') || 'truth_or_dare') as CircleGameMode;
  const initialIntensity = (searchParams.get('intensity') || 'spicy') as CircleIntensity;

  const [name, setName] = useState('');
  const [gameMode, setGameMode] = useState<CircleGameMode>(
    ['truth_only', 'dare_only', 'truth_or_dare', 'ai_surprise'].includes(initialMode)
      ? initialMode
      : 'truth_or_dare'
  );
  const [showMore, setShowMore] = useState(false);

  // Optional advanced settings with sensible defaults
  const [description, setDescription] = useState('');
  const [avatarEmoji, setAvatarEmoji] = useState('🔥');
  const [theme, setTheme] = useState<CircleTheme>('electric');
  const [isPublic, setIsPublic] = useState(false);
  const [password, setPassword] = useState('');
  const [minPlayers, setMinPlayers] = useState(
    initialMode === 'truth_only' || initialMode === 'dare_only' ? 2 : 4
  );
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
        name: name.trim(),
        description: description.trim(),
        theme,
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
      setError(err instanceof Error ? err.message : 'Could not create Circle.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell
      title="Create a Circle"
      actions={
        <Link
          to="/circles"
          className="h-10 px-3.5 rounded-xl border border-[#E5DCF7] dark:border-[#28203C] bg-white dark:bg-[#110E1A] text-sm font-medium inline-flex items-center gap-1.5"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back</span>
        </Link>
      }
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="max-w-xl mx-auto rounded-3xl bg-white dark:bg-[#110E1A] border border-[#E5DCF7] dark:border-[#28203C] p-6 sm:p-7 space-y-5"
      >
        <label className="block">
          <span className="text-sm font-semibold">Circle name</span>
          <input
            type="text"
            required
            minLength={2}
            maxLength={60}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Friday Night"
            className="mt-2 w-full h-12 rounded-2xl border border-[#E5DCF7] dark:border-[#28203C] bg-[#FAF8FF] dark:bg-[#090710] px-4 text-base focus:border-violet-500 focus:outline-none"
          />
        </label>

        <div>
          <span className="text-sm font-semibold">Game</span>
          <div className="mt-2 grid grid-cols-2 gap-2.5">
            {GAME_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setGameMode(opt.id);
                  if (opt.id === 'truth_or_dare' && minPlayers < 4) setMinPlayers(4);
                }}
                className={`h-12 px-4 rounded-2xl border text-sm font-semibold transition-colors ${
                  gameMode === opt.id
                    ? 'border-violet-500 bg-violet-500/15 text-violet-700 dark:text-white'
                    : 'border-[#E5DCF7] dark:border-[#28203C] text-[#5D5375] dark:text-[#A89DC4] hover:bg-[#F2ECFF] dark:hover:bg-[#191426]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          {gameMode === 'truth_or_dare' && (
            <p className="mt-2 text-xs text-[#5D5375] dark:text-[#A89DC4]">
              Traditional bottle spin uses at least 4 players around the circle.
            </p>
          )}
        </div>

        {/* Optional collapsed advanced settings */}
        <div className="pt-1 border-t border-[#EFEAF8] dark:border-[#211A33]">
          <button
            type="button"
            aria-expanded={showMore}
            onClick={() => setShowMore((v) => !v)}
            className="w-full h-11 flex items-center justify-between text-sm font-semibold text-[#5D5375] dark:text-[#A89DC4] hover:text-[#120D21] dark:hover:text-white transition-colors"
          >
            <span>More settings</span>
            {showMore ? (
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          {showMore && (
            <div className="mt-4 space-y-5">
              <label className="block">
                <span className="text-sm font-semibold">Description</span>
                <input
                  type="text"
                  maxLength={220}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Optional"
                  className="mt-1.5 w-full h-11 rounded-2xl border border-[#E5DCF7] dark:border-[#28203C] bg-[#FAF8FF] dark:bg-[#090710] px-4 text-sm focus:border-violet-500 focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="text-sm font-semibold">Question level</span>
                <select
                  value={intensity}
                  onChange={(e) => setIntensity(e.target.value as CircleIntensity)}
                  className="mt-1.5 w-full h-11 rounded-2xl border border-[#E5DCF7] dark:border-[#28203C] bg-[#FAF8FF] dark:bg-[#090710] px-4 text-sm"
                >
                  <option value="mild">Easy</option>
                  <option value="spicy">Bold</option>
                  <option value="extreme">Wild</option>
                </select>
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <span className="text-xs font-semibold text-[#5D5375] dark:text-[#A89DC4]">Icon</span>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {CIRCLE_EMOJIS.map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => setAvatarEmoji(emoji)}
                        className={`h-11 w-11 rounded-xl border text-xl transition-colors ${
                          avatarEmoji === emoji
                            ? 'border-violet-500 bg-violet-500/20'
                            : 'border-[#E5DCF7] dark:border-[#28203C]'
                        }`}
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="text-xs font-semibold text-[#5D5375] dark:text-[#A89DC4]">Theme</span>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {CIRCLE_THEMES.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setTheme(t.id)}
                        className={`h-10 px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-2 ${
                          theme === t.id
                            ? 'border-violet-500 bg-violet-500/15 text-violet-700 dark:text-white'
                            : 'border-[#E5DCF7] dark:border-[#28203C] text-[#5D5375] dark:text-[#A89DC4]'
                        }`}
                      >
                        <span className={`h-3 w-3 rounded-full bg-gradient-to-br ${t.gradient}`} />
                        <span>{t.label.split(' ')[0]}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <label className="block">
                  <span className="text-xs font-semibold text-[#5D5375] dark:text-[#A89DC4]">Min</span>
                  <input
                    type="number"
                    min={2}
                    max={20}
                    value={minPlayers}
                    onChange={(e) => setMinPlayers(Number(e.target.value))}
                    className="mt-1 w-full h-11 rounded-xl border border-[#E5DCF7] dark:border-[#28203C] bg-[#FAF8FF] dark:bg-[#090710] px-3 text-sm tabular-nums"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-semibold text-[#5D5375] dark:text-[#A89DC4]">Max</span>
                  <input
                    type="number"
                    min={2}
                    max={20}
                    value={maxPlayers}
                    onChange={(e) => setMaxPlayers(Number(e.target.value))}
                    className="mt-1 w-full h-11 rounded-xl border border-[#E5DCF7] dark:border-[#28203C] bg-[#FAF8FF] dark:bg-[#090710] px-3 text-sm tabular-nums"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-semibold text-[#5D5375] dark:text-[#A89DC4]">Rounds</span>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={maxRounds}
                    onChange={(e) => setMaxRounds(Number(e.target.value))}
                    className="mt-1 w-full h-11 rounded-xl border border-[#E5DCF7] dark:border-[#28203C] bg-[#FAF8FF] dark:bg-[#090710] px-3 text-sm tabular-nums"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-semibold text-[#5D5375] dark:text-[#A89DC4]">Timer (s)</span>
                  <input
                    type="number"
                    min={15}
                    max={300}
                    step={15}
                    value={turnDurationSec}
                    onChange={(e) => setTurnDurationSec(Number(e.target.value))}
                    className="mt-1 w-full h-11 rounded-xl border border-[#E5DCF7] dark:border-[#28203C] bg-[#FAF8FF] dark:bg-[#090710] px-3 text-sm tabular-nums"
                  />
                </label>
              </div>

              <label className="block">
                <span className="text-xs font-semibold text-[#5D5375] dark:text-[#A89DC4]">Password (optional)</span>
                <input
                  type="password"
                  maxLength={64}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Leave blank for open link"
                  className="mt-1 w-full h-11 rounded-2xl border border-[#E5DCF7] dark:border-[#28203C] bg-[#FAF8FF] dark:bg-[#090710] px-4 text-sm focus:border-violet-500 focus:outline-none"
                />
              </label>

              <div className="space-y-2">
                {[
                  { label: 'Public Circle', checked: isPublic, onChange: setIsPublic },
                  { label: 'Auto-picked questions', checked: aiEnabled, onChange: setAiEnabled },
                  { label: 'Allow late join', checked: allowLateJoin, onChange: setAllowLateJoin },
                  { label: 'Allow spectators', checked: allowSpectators, onChange: setAllowSpectators },
                  { label: 'Approve before joining', checked: requireApproval, onChange: setRequireApproval },
                ].map((item) => (
                  <label
                    key={item.label}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-[#E5DCF7] dark:border-[#28203C] bg-[#FAF8FF] dark:bg-[#090710] px-4 py-3 cursor-pointer"
                  >
                    <span className="text-sm font-medium">{item.label}</span>
                    <input
                      type="checkbox"
                      checked={item.checked}
                      onChange={(e) => item.onChange(e.target.checked)}
                      className="h-5 w-5 accent-violet-600 rounded"
                    />
                  </label>
                ))}
              </div>
            </div>
          )}
        </div>

        {error && (
          <p role="alert" className="text-sm font-medium text-rose-500">{error}</p>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="w-full h-13 rounded-2xl hd-gradient-bg hover:opacity-95 text-white text-base font-bold inline-flex items-center justify-center gap-2 transition-opacity disabled:opacity-60"
        >
          {submitting ? (
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
          ) : (
            <Sparkles className="h-5 w-5" aria-hidden="true" />
          )}
          <span>{submitting ? 'Creating...' : 'Create Circle'}</span>
        </button>
      </form>
    </AppShell>
  );
}
