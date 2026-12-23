import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Check, Copy, Loader2, Share2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { UsernameSuggestionChips } from '../components/UsernameSuggestionChips';
import { ShareSheet } from '../components/ShareSheet';
import { claimUsername } from '../services/userService';
import {
  buildLocalSuggestionStatuses,
  checkUsernameWithSuggestions,
  getCachedHandleAvailability,
  invalidateUsernameCache,
  type UsernameSuggestionStatus,
} from '../services/usernameService';
import { buildPersonalLink, getShareOrigin } from '../utils/formatters';
import { validateUsername } from '../utils/moderation';
import { normalizeHandle } from '../utils/usernameSuggestions';

const TOTAL_STEPS = 2;

export function UsernamePage() {
  const { user, profile, refreshProfile } = useAuth();
  const navigate = useNavigate();

  const [step, setStep] = useState(() => (profile?.username ? 1 : 0));
  const [input, setInput] = useState(profile?.username || '');
  const [checking, setChecking] = useState(false);
  const [available, setAvailable] = useState<boolean | null>(() => (profile?.username ? true : null));
  const [feedback, setFeedback] = useState('');
  const [suggestionStatuses, setSuggestionStatuses] = useState<UsernameSuggestionStatus[]>([]);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);

  const normalized = normalizeHandle(input);
  const activeUsername = profile?.username || normalized;
  const personalUrl = activeUsername ? buildPersonalLink(activeUsername) : `${getShareOrigin()}/yourname`;

  useEffect(() => {
    const trimmed = input.trim();
    if (!trimmed) {
      setAvailable(null);
      setFeedback('');
      setSuggestionStatuses([]);
      setChecking(false);
      return;
    }

    if (profile?.username && normalizeHandle(trimmed) === profile.username) {
      setAvailable(true);
      setFeedback('');
      setChecking(false);
      return;
    }

    const instantSuggestions = buildLocalSuggestionStatuses(trimmed);
    setSuggestionStatuses(instantSuggestions);

    const validation = validateUsername(trimmed);
    if (validation.valid) {
      const cached = getCachedHandleAvailability(validation.normalized);
      const allResolved = instantSuggestions.every((s) => s.status !== 'checking');
      if (cached !== null && (cached === true || allResolved)) {
        setAvailable(cached);
        setFeedback(cached ? 'Available.' : `"${trimmed}" is taken.`);
        setChecking(false);
        return;
      }
    } else if (trimmed.length < 3 && instantSuggestions.length > 0) {
      setAvailable(null);
      setFeedback('');
      setChecking(false);
      return;
    }

    let cancelled = false;
    setChecking(true);
    const timer = window.setTimeout(async () => {
      const res = await checkUsernameWithSuggestions(trimmed);
      if (cancelled) return;
      setAvailable(res.available);
      setFeedback(res.error || (res.available ? 'Available.' : ''));
      setSuggestionStatuses(res.suggestionStatuses);
      setChecking(false);
    }, 260);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [input, profile?.username]);

  const handleClaimUsername = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !profile) return;
    setSaving(true);
    setFeedback('');
    try {
      const saved = await claimUsername(user.uid, input);
      invalidateUsernameCache(saved);
      await refreshProfile();
      setStep(1);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to save username.');
      setAvailable(false);
    } finally {
      setSaving(false);
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(personalUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  const progressPct = Math.round(((step + 1) / TOTAL_STEPS) * 100);

  return (
    <div className="min-h-screen bg-[#FAF8FF] dark:bg-[#07060B] text-[#120D21] dark:text-[#F6F3FF] flex items-center justify-center px-5 py-10">
      <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#110E1A] border border-[#E5DCF7] dark:border-[#28203C] p-7 sm:p-8 shadow-sm">
        <div className="flex items-center justify-between gap-3">
          <span className="font-display text-lg font-bold hd-gradient-text">Whisper</span>
          <span className="text-xs font-mono text-[#5D5375] dark:text-[#A89DC4] tabular-nums">
            {step + 1} / {TOTAL_STEPS}
          </span>
        </div>
        <div className="mt-3 h-1.5 rounded-full bg-[#EFEAF8] dark:bg-[#1E1730] overflow-hidden">
          <div
            className="h-full hd-gradient-bg transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* Step 1: Username */}
        {step === 0 && (
          <form onSubmit={(e) => void handleClaimUsername(e)} className="mt-6 space-y-4">
            <div>
              <h1 className="font-display text-2xl font-bold tracking-tight">Pick your username</h1>
              <p className="mt-1 text-sm text-[#5D5375] dark:text-[#A89DC4]">
                This creates your Whisper Link.
              </p>
            </div>

            <label className="block">
              <span className="sr-only">Username</span>
              <div className="flex items-center rounded-2xl border border-[#E5DCF7] dark:border-[#28203C] bg-[#FAF8FF] dark:bg-[#090710] px-4 focus-within:border-violet-500">
                <span className="text-[#5D5375] dark:text-[#A89DC4] font-mono mr-1">@</span>
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={24}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="yourname"
                  className="flex-1 h-12 bg-transparent text-base focus:outline-none"
                />
                {checking && <Loader2 className="h-5 w-5 animate-spin text-[#5D5375]" />}
                {!checking && available === true && <Check className="h-5 w-5 text-emerald-500" />}
              </div>
            </label>

            <p className="font-mono text-xs text-[#5D5375] dark:text-[#A89DC4] truncate px-1">
              {getShareOrigin()}/{normalized || 'yourname'}
            </p>

            {feedback && (
              <p className={`text-sm font-medium ${available ? 'text-emerald-500' : 'text-rose-500'}`}>
                {feedback}
              </p>
            )}

            {suggestionStatuses.length > 0 && available !== true && (
              <UsernameSuggestionChips
                items={suggestionStatuses}
                heading="Try:"
                onSelect={(item) => {
                  if (item.status === 'taken') return;
                  setInput(item.display);
                  if (item.status === 'available') {
                    setAvailable(true);
                    setFeedback('Available.');
                    setChecking(false);
                  }
                }}
                maxItems={6}
              />
            )}

            <button
              type="submit"
              disabled={saving || checking || !available}
              className="w-full h-12 rounded-2xl hd-gradient-bg text-white text-sm font-bold disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Get your link'}
            </button>
          </form>
        )}

        {/* Step 2: Link & Share */}
        {step === 1 && (
          <div className="mt-6 space-y-5">
            <div>
              <h1 className="font-display text-2xl font-bold tracking-tight">Your link is ready</h1>
              <p className="mt-1 text-sm text-[#5D5375] dark:text-[#A89DC4]">
                Share it anywhere to receive messages.
              </p>
            </div>

            <div className="rounded-2xl bg-[#F4F0FC] dark:bg-[#090710] border border-[#E5DCF7] dark:border-[#28203C] p-3.5 flex items-center justify-between gap-2">
              <span className="font-mono text-sm truncate">{personalUrl}</span>
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="h-10 px-3.5 rounded-xl bg-violet-600 text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShareOpen(true)}
              className="w-full h-12 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <Share2 className="h-4 w-4" aria-hidden="true" />
              <span>Share</span>
            </button>

            <div className="space-y-2.5 pt-1">
              <button
                type="button"
                onClick={() => navigate('/dashboard')}
                className="w-full h-12 rounded-2xl hd-gradient-bg text-white text-sm font-bold"
              >
                Enter Whisper
              </button>
              <Link
                to="/circles/new"
                className="w-full h-11 rounded-2xl border border-[#E5DCF7] dark:border-[#28203C] text-sm font-semibold inline-flex items-center justify-center hover:bg-[#F2ECFF] dark:hover:bg-[#191426] transition-colors"
              >
                Create a Circle
              </Link>
            </div>
          </div>
        )}
      </div>

      {activeUsername && (
        <ShareSheet
          open={shareOpen}
          username={activeUsername}
          shareUrl={personalUrl}
          onClose={() => setShareOpen(false)}
        />
      )}
    </div>
  );
}
