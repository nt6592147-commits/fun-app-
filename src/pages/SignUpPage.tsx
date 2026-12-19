import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Check, Copy, Eye, EyeOff, Loader2, X } from 'lucide-react';
import { PublicHeader } from '../components/PublicHeader';
import { useAuth } from '../contexts/AuthContext';
import { setRememberedUsername, signUpWithUsername } from '../services/authService';
import { checkUsernameWithSuggestions } from '../services/usernameService';
import { toFriendlyAuthError } from '../lib/errors';
import type { UsernameSuggestion } from '../utils/usernameSuggestions';

export function SignUpPage() {
  const navigate = useNavigate();
  const { refreshProfile } = useAuth();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [checking, setChecking] = useState(false);
  const [available, setAvailable] = useState<boolean | null>(null);
  const [availabilityMessage, setAvailabilityMessage] = useState('');
  const [suggestions, setSuggestions] = useState<UsernameSuggestion[]>([]);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // One-time recovery code shown cleanly after account creation
  const [createdInfo, setCreatedInfo] = useState<{
    username: string;
    recoveryCode: string;
  } | null>(null);
  const [codeCopied, setCodeCopied] = useState(false);

  useEffect(() => {
    const trimmed = username.trim();
    if (!trimmed) {
      setAvailable(null);
      setAvailabilityMessage('');
      setSuggestions([]);
      setChecking(false);
      return;
    }

    setChecking(true);
    const timer = setTimeout(async () => {
      const res = await checkUsernameWithSuggestions(trimmed);
      setAvailable(res.available);
      setSuggestions(res.suggestions);
      if (res.available) {
        setAvailabilityMessage(`"${trimmed}" is available!`);
      } else {
        setAvailabilityMessage(res.error || `"${trimmed}" is already taken.`);
      }
      setChecking(false);
    }, 350);

    return () => clearTimeout(timer);
  }, [username]);

  const handleSelectSuggestion = (item: UsernameSuggestion) => {
    setUsername(item.display);
    setError('');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const clean = username.trim();
    if (clean.length < 3) {
      setError('Username must be at least 3 characters.');
      return;
    }
    if (available === false) {
      setError('That username is taken. Tap one of the suggestions below.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setBusy(true);
    setError('');
    try {
      const { username: handle, recoveryCode } = await signUpWithUsername(clean, password);
      await refreshProfile();
      setRememberedUsername(handle);
      setCreatedInfo({ username: handle, recoveryCode });
    } catch (err) {
      setError(toFriendlyAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleCopyCode = async () => {
    if (!createdInfo) return;
    try {
      await navigator.clipboard.writeText(createdInfo.recoveryCode);
      setCodeCopied(true);
      setTimeout(() => setCodeCopied(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  if (createdInfo) {
    return (
      <div className="min-h-screen bg-[#F7F7F9] dark:bg-[#0E0D13] text-neutral-900 dark:text-neutral-100 flex flex-col">
        <PublicHeader />
        <main className="flex-1 flex items-center justify-center px-5 py-10">
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#15141C] border border-neutral-200 dark:border-neutral-800 p-7 sm:p-8 text-center">
            <h1 className="font-display text-2xl font-bold">Account created!</h1>
            <p className="mt-2 text-base text-neutral-600 dark:text-neutral-300">
              Your username is <strong className="text-neutral-900 dark:text-white">@{createdInfo.username}</strong>.
            </p>

            <div className="mt-6 rounded-2xl bg-[#F4F3F8] dark:bg-[#1E1D29] p-5 text-left">
              <p className="text-sm font-semibold">Save your recovery code</p>
              <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
                Since we do not ask for your email or phone number, write this code somewhere safe in case you forget your password.
              </p>
              <div className="mt-4 flex items-center justify-between gap-2 rounded-xl bg-white dark:bg-[#121118] border border-neutral-200 dark:border-neutral-700 px-3.5 py-3">
                <span className="font-mono text-sm font-semibold tracking-wide">
                  {createdInfo.recoveryCode}
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyCode()}
                  className="h-9 px-3 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
                >
                  {codeCopied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{codeCopied ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => navigate('/dashboard')}
              className="mt-6 w-full h-14 rounded-full bg-violet-600 hover:bg-violet-700 text-white text-base font-semibold transition-colors"
            >
              Go to my anonymous link
            </button>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F7F7F9] dark:bg-[#0E0D13] text-neutral-900 dark:text-neutral-100 flex flex-col">
      <PublicHeader />
      <main className="flex-1 flex items-center justify-center px-5 py-10">
        <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#15141C] border border-neutral-200 dark:border-neutral-800 p-7 sm:p-8">
          <div className="text-center">
            <h1 className="font-display text-3xl font-bold tracking-tight">
              WELCOME!
            </h1>
            <p className="mt-2 text-base text-neutral-600 dark:text-neutral-300">
              Create your anonymous messaging account.
            </p>
          </div>

          <form onSubmit={(e) => void handleSubmit(e)} className="mt-7 space-y-5">
            <div>
              <label htmlFor="signup-username" className="block text-sm font-semibold mb-1.5">
                Username
              </label>
              <div
                className={`flex items-center rounded-2xl border bg-[#FAFAFC] dark:bg-[#0F0E15] px-4 transition-colors ${
                  available === true
                    ? 'border-emerald-500'
                    : available === false
                      ? 'border-rose-500'
                      : 'border-neutral-300 dark:border-neutral-700 focus-within:border-violet-600'
                }`}
              >
                <input
                  id="signup-username"
                  type="text"
                  autoComplete="username"
                  required
                  minLength={3}
                  maxLength={24}
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value);
                    setError('');
                  }}
                  placeholder="Choose a username"
                  className="flex-1 h-14 bg-transparent text-base focus:outline-none"
                />
                {checking && <Loader2 className="h-5 w-5 animate-spin text-neutral-500 shrink-0" />}
                {!checking && available === true && (
                  <Check className="h-5 w-5 text-emerald-600 shrink-0" aria-label="Available" />
                )}
                {!checking && available === false && (
                  <X className="h-5 w-5 text-rose-600 shrink-0" aria-label="Unavailable" />
                )}
              </div>

              {availabilityMessage && (
                <p
                  role="status"
                  className={`mt-2 text-sm font-medium ${
                    available
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {availabilityMessage}
                </p>
              )}

              {/* Smart Username Suggestions (shown when taken, invalid, or still typing) */}
              {suggestions.length > 0 && available !== true && (
                <div className="mt-3">
                  <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400 mb-2">
                    {available === false
                      ? 'Available suggestions (tap one to use):'
                      : 'Suggested usernames (tap to use):'}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {suggestions.map((item) => (
                      <button
                        key={item.handle}
                        type="button"
                        onClick={() => handleSelectSuggestion(item)}
                        className="h-10 px-3.5 rounded-full border border-neutral-200 dark:border-neutral-700 bg-[#F4F3F8] dark:bg-[#1E1D29] hover:border-violet-600 hover:text-violet-700 dark:hover:text-violet-300 text-sm font-medium transition-colors"
                      >
                        {item.display}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div>
              <label htmlFor="signup-password" className="block text-sm font-semibold mb-1.5">
                Password
              </label>
              <div className="flex items-center rounded-2xl border border-neutral-300 dark:border-neutral-700 bg-[#FAFAFC] dark:bg-[#0F0E15] px-4 focus-within:border-violet-600">
                <input
                  id="signup-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setError('');
                  }}
                  placeholder="Create a password"
                  className="flex-1 h-14 bg-transparent text-base focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="h-10 w-10 -mr-2 rounded-full inline-flex items-center justify-center text-neutral-500 hover:text-neutral-900 dark:hover:text-white"
                >
                  {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </button>
              </div>
              <p className="mt-1.5 text-xs text-neutral-500 dark:text-neutral-400">
                At least 6 characters.
              </p>
            </div>

            {error && (
              <p role="alert" className="text-sm font-medium text-rose-600 dark:text-rose-400">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={busy || checking || available === false}
              className="w-full h-14 rounded-full bg-violet-600 hover:bg-violet-700 text-white text-base font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {busy ? 'Creating account...' : 'Create Account'}
            </button>
          </form>

          <p className="mt-6 text-center text-base text-neutral-600 dark:text-neutral-400">
            Already have an account?{' '}
            <Link to="/login" className="font-semibold text-violet-700 dark:text-violet-400 hover:underline">
              Log in.
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
