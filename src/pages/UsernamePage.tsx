import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Loader2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { claimUsername } from '../services/userService';
import { checkUsernameWithSuggestions } from '../services/usernameService';
import { getShareOrigin } from '../utils/formatters';
import { normalizeHandle, type UsernameSuggestion } from '../utils/usernameSuggestions';

export function UsernamePage() {
  const { user, profile, refreshProfile } = useAuth();
  const navigate = useNavigate();

  const [input, setInput] = useState(profile?.username || '');
  const [checking, setChecking] = useState(false);
  const [available, setAvailable] = useState<boolean | null>(null);
  const [feedback, setFeedback] = useState('');
  const [suggestions, setSuggestions] = useState<UsernameSuggestion[]>([]);
  const [saving, setSaving] = useState(false);

  const normalized = normalizeHandle(input);

  useEffect(() => {
    if (!input.trim()) {
      setAvailable(null);
      setFeedback('');
      setSuggestions([]);
      return;
    }

    const timer = setTimeout(async () => {
      setChecking(true);
      const res = await checkUsernameWithSuggestions(input);
      setAvailable(res.available);
      setFeedback(res.error || (res.available ? 'This username is available!' : ''));
      setSuggestions(res.suggestions);
      setChecking(false);
    }, 320);

    return () => clearTimeout(timer);
  }, [input]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !profile) return;
    setSaving(true);
    setFeedback('');
    try {
      await claimUsername(user.uid, input);
      await refreshProfile();
      navigate('/dashboard');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to save username.');
      setAvailable(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF9FC] dark:bg-[#0D0B14] text-[#141122] dark:text-[#F4F2FA] flex items-center justify-center px-5 py-12">
      <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] p-7 sm:p-8">
        <p className="font-display text-xl font-bold text-violet-700 dark:text-violet-300">
          Hushdrop
        </p>
        <h1 className="mt-4 font-display text-2xl sm:text-3xl font-bold tracking-tight">
          Choose your username
        </h1>
        <p className="mt-2 text-base text-[#5C5570] dark:text-[#A69EC0]">
          This becomes your anonymous messaging link.
        </p>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-6 space-y-4">
          <label className="block">
            <span className="text-sm font-semibold">Username</span>
            <div className="mt-2 flex items-center rounded-2xl border border-[#E7E2F2] dark:border-[#2A2440] bg-[#FAF9FC] dark:bg-[#0F0C18] px-4 focus-within:border-violet-600">
              <input
                type="text"
                required
                minLength={3}
                maxLength={24}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Choose a username"
                className="flex-1 h-13 bg-transparent text-base text-[#141122] dark:text-[#F4F2FA] focus:outline-none"
              />
              {checking && <Loader2 className="h-5 w-5 animate-spin text-[#5C5570]" />}
              {!checking && available === true && <Check className="h-5 w-5 text-emerald-600" />}
            </div>
          </label>

          <div className="rounded-2xl bg-[#F6F3FB] dark:bg-[#1D182C] px-4 py-3">
            <p className="text-xs font-medium text-[#5C5570] dark:text-[#A69EC0]">Your link</p>
            <p className="mt-0.5 font-mono text-sm text-[#141122] dark:text-[#F4F2FA] truncate">
              {getShareOrigin()}/{normalized || 'yourname'}
            </p>
          </div>

          {feedback && (
            <p
              className={`text-sm font-medium ${
                available ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {feedback}
            </p>
          )}

          {suggestions.length > 0 && !available && (
            <div className="flex flex-wrap gap-2">
              {suggestions.slice(0, 6).map((s) => (
                <button
                  key={s.handle}
                  type="button"
                  onClick={() => setInput(s.display)}
                  className="h-10 px-3.5 rounded-xl bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-violet-300 border border-violet-200 dark:border-violet-800 text-sm font-medium hover:bg-violet-100 dark:hover:bg-violet-900/50 transition-colors"
                >
                  {s.display}
                </button>
              ))}
            </div>
          )}

          <button
            type="submit"
            disabled={saving || checking || !available}
            className="w-full h-14 rounded-2xl bg-violet-600 hover:bg-violet-700 text-white text-base font-bold transition-colors disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save username'}
          </button>
        </form>
      </div>
    </div>
  );
}
