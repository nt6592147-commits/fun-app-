import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  Loader2,
  Mail,
  MailCheck,
  Sparkles,
  UserPlus,
  X,
} from 'lucide-react';
import { PublicHeader } from '../components/PublicHeader';
import { useAuth } from '../contexts/AuthContext';
import { setRememberedUsername, signUpWithUsername } from '../services/authService';
import { checkUsernameWithSuggestions } from '../services/usernameService';
import type { UsernameSuggestion } from '../utils/usernameSuggestions';
import { isSupabaseConfigured, getSupabaseConfigMessage } from '../lib/supabase';
import { validateEmailAddress, validatePasswordPair } from '../utils/authValidation';
import { resolveSafeDestination } from '../utils/pushHelpers';

export function SignUpPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { refreshProfile } = useAuth();

  const stateFrom = (location.state as { from?: string } | null)?.from;
  const nextPath = resolveSafeDestination(searchParams.get('next') || stateFrom, '/dashboard');
  const loginHref =
    nextPath !== '/dashboard' ? `/login?next=${encodeURIComponent(nextPath)}` : '/login';

  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [marketingOptIn, setMarketingOptIn] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const [checking, setChecking] = useState(false);
  const [available, setAvailable] = useState<boolean | null>(null);
  const [availabilityMessage, setAvailabilityMessage] = useState('');
  const [suggestions, setSuggestions] = useState<UsernameSuggestion[]>([]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [createdInfo, setCreatedInfo] = useState<{
    username: string;
    email: string;
    emailStatus: 'sent' | 'not_configured' | 'failed';
  } | null>(null);

  useEffect(() => {
    const trimmed = username.trim().replace(/^@+/, '');
    if (trimmed.length < 3) {
      setChecking(false);
      setAvailable(null);
      setAvailabilityMessage('');
      setSuggestions([]);
      return;
    }

    let cancelled = false;
    setChecking(true);
    const timer = setTimeout(() => {
      checkUsernameWithSuggestions(trimmed)
        .then((res) => {
          if (cancelled) return;
          setAvailable(res.available);
          setAvailabilityMessage(
            res.available ? `@${res.normalized} is available` : res.error || 'Try another username.'
          );
          setSuggestions(res.suggestions.slice(0, 4));
        })
        .catch(() => {
          if (cancelled) return;
          setAvailable(null);
          setAvailabilityMessage('');
        })
        .finally(() => {
          if (!cancelled) setChecking(false);
        });
    }, 320);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [username]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!isSupabaseConfigured) {
      setError(getSupabaseConfigMessage());
      return;
    }
    const cleanUser = username.trim().replace(/^@+/, '');
    if (cleanUser.length < 3) {
      setError('Pick a username with at least 3 letters or numbers.');
      return;
    }
    const emailCheck = validateEmailAddress(email);
    if (!emailCheck.ok) {
      setError(emailCheck.error);
      return;
    }
    const pwCheck = validatePasswordPair(password, confirmPassword);
    if (!pwCheck.ok) {
      setError(pwCheck.error);
      return;
    }

    setLoading(true);
    try {
      const result = await signUpWithUsername(cleanUser, password, {
        email: emailCheck.email,
        confirmPassword,
        marketingOptIn,
      });
      setRememberedUsername(result.username);
      if (result.hasSession) {
        await refreshProfile().catch(() => undefined);
      }
      setCreatedInfo({
        username: result.username,
        email: result.email || emailCheck.email,
        emailStatus: result.emailStatus,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create your account right now.');
    } finally {
      setLoading(false);
    }
  };

  if (createdInfo) {
    return (
      <div className="min-h-screen bg-[#FAF8FE] dark:bg-[#0D0B14] text-[#1B1628] dark:text-[#F5F2FB] flex flex-col">
        <PublicHeader />
        <main className="flex-1 flex items-center justify-center px-5 py-12">
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] shadow-[0_18px_50px_-24px_rgba(124,58,237,0.22)] p-7 sm:p-8 text-center space-y-5">
            <div className="mx-auto h-14 w-14 rounded-2xl bg-gradient-to-br from-violet-500 to-pink-500 text-white flex items-center justify-center shadow-sm">
              <MailCheck className="h-7 w-7" aria-hidden="true" />
            </div>

            <div className="space-y-1.5">
              <h1 className="font-display text-2xl font-bold tracking-tight">
                Welcome, @{createdInfo.username}!
              </h1>
              <p className="text-sm text-[#5F5872] dark:text-[#A9A2BD]">
                {createdInfo.emailStatus === 'sent'
                  ? `We sent a verification link to ${createdInfo.email}. Open it anytime to unlock password reset by email and game invites.`
                  : `Your account is ready and ${createdInfo.email} is saved. You can verify your email anytime in Settings once email sending is turned on.`}
              </p>
            </div>

            <button
              type="button"
              onClick={() => navigate(nextPath, { replace: true })}
              className="w-full h-12 rounded-2xl bg-gradient-to-r from-violet-600 to-pink-500 hover:from-violet-500 hover:to-pink-400 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition-all shadow-sm"
            >
              <span>{nextPath.startsWith('/join/') ? 'Join the Game Room' : 'Continue to Whisper'}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>

            <Link
              to="/settings"
              className="inline-block text-xs font-medium text-violet-600 dark:text-violet-400 hover:underline"
            >
              Manage email &amp; notification preferences
            </Link>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF8FE] dark:bg-[#0D0B14] text-[#1B1628] dark:text-[#F5F2FB] flex flex-col">
      <PublicHeader />

      <main className="flex-1 flex items-start sm:items-center justify-center px-5 py-8 sm:py-12">
        <div className="w-full max-w-md space-y-5">
          <div className="rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] shadow-[0_18px_50px_-24px_rgba(124,58,237,0.2)] p-6 sm:p-8 space-y-6">
            <div className="text-center space-y-1.5">
              <div className="mx-auto mb-3 h-11 w-11 rounded-2xl bg-violet-100 dark:bg-violet-500/15 text-violet-600 dark:text-violet-300 flex items-center justify-center">
                <UserPlus className="h-5 w-5" aria-hidden="true" />
              </div>
              <h1 className="font-display text-2xl sm:text-[26px] font-bold tracking-tight">
                Create your account
              </h1>
              <p className="text-sm text-[#5F5872] dark:text-[#A9A2BD]">
                Get your Whisper Link &amp; join Truth or Dare rooms in seconds.
              </p>
            </div>

            {error && (
              <p
                role="alert"
                className="rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 px-4 py-3 text-sm font-medium text-rose-700 dark:text-rose-300"
              >
                {error}
              </p>
            )}

            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
              {/* Username */}
              <div>
                <label
                  htmlFor="signup-username"
                  className="block text-sm font-semibold text-[#2E2740] dark:text-[#EAE5F5]"
                >
                  Username
                </label>
                <div className="relative mt-1.5">
                  <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-mono text-sm text-[#7A728F]">
                    @
                  </span>
                  <input
                    id="signup-username"
                    type="text"
                    required
                    autoComplete="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value.replace(/\s+/g, ''))}
                    placeholder="yourname"
                    maxLength={24}
                    className="w-full h-12 rounded-2xl border border-[#DDD5EC] dark:border-[#2F2847] bg-[#F8F6FC] dark:bg-[#100D19] pl-8 pr-10 text-sm focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 focus:outline-none transition-shadow"
                  />
                  <span className="absolute right-3.5 top-1/2 -translate-y-1/2">
                    {checking ? (
                      <Loader2 className="h-4 w-4 animate-spin text-violet-500" aria-hidden="true" />
                    ) : available === true ? (
                      <Check className="h-4 w-4 text-emerald-500" aria-hidden="true" />
                    ) : available === false ? (
                      <X className="h-4 w-4 text-rose-500" aria-hidden="true" />
                    ) : null}
                  </span>
                </div>
                {availabilityMessage && (
                  <p
                    className={`mt-1.5 text-xs font-medium ${
                      available ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {availabilityMessage}
                  </p>
                )}
                {available === false && suggestions.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {suggestions.map((s) => (
                      <button
                        key={s.handle}
                        type="button"
                        onClick={() => setUsername(s.handle)}
                        className="rounded-xl bg-violet-50 dark:bg-violet-500/15 border border-violet-200 dark:border-violet-500/30 px-2.5 py-1 text-xs font-medium text-violet-700 dark:text-violet-300 hover:bg-violet-100 dark:hover:bg-violet-500/25 transition-colors"
                      >
                        @{s.handle}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Email */}
              <div>
                <label
                  htmlFor="signup-email"
                  className="block text-sm font-semibold text-[#2E2740] dark:text-[#EAE5F5]"
                >
                  Email address
                </label>
                <div className="relative mt-1.5">
                  <Mail
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#7A728F]"
                    aria-hidden="true"
                  />
                  <input
                    id="signup-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    maxLength={254}
                    className="w-full h-12 rounded-2xl border border-[#DDD5EC] dark:border-[#2F2847] bg-[#F8F6FC] dark:bg-[#100D19] pl-10 pr-4 text-sm focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 focus:outline-none transition-shadow"
                  />
                </div>
                <p className="mt-1 text-xs text-[#6F6882] dark:text-[#9890AE]">
                  Used for account verification &amp; password reset. Never shown publicly.
                </p>
              </div>

              {/* Password */}
              <div>
                <label
                  htmlFor="signup-password"
                  className="block text-sm font-semibold text-[#2E2740] dark:text-[#EAE5F5]"
                >
                  Password
                </label>
                <div className="relative mt-1.5">
                  <input
                    id="signup-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    className="w-full h-12 rounded-2xl border border-[#DDD5EC] dark:border-[#2F2847] bg-[#F8F6FC] dark:bg-[#100D19] pl-4 pr-11 text-sm focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 focus:outline-none transition-shadow"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 h-8 w-8 rounded-lg flex items-center justify-center text-[#6F6882] hover:text-violet-600"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {/* Confirm Password */}
              <div>
                <label
                  htmlFor="signup-confirm"
                  className="block text-sm font-semibold text-[#2E2740] dark:text-[#EAE5F5]"
                >
                  Confirm password
                </label>
                <input
                  id="signup-confirm"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter your password"
                  className="mt-1.5 w-full h-12 rounded-2xl border border-[#DDD5EC] dark:border-[#2F2847] bg-[#F8F6FC] dark:bg-[#100D19] px-4 text-sm focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 focus:outline-none transition-shadow"
                />
              </div>

              {/* Optional marketing opt-in (unchecked by default) */}
              <label className="flex items-start gap-2.5 pt-1 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={marketingOptIn}
                  onChange={(e) => setMarketingOptIn(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded accent-violet-600 shrink-0"
                />
                <span className="text-xs leading-relaxed text-[#5F5872] dark:text-[#A9A2BD]">
                  Email me when new games drop or big updates launch (optional, unsubscribe anytime).
                </span>
              </label>

              <button
                type="submit"
                disabled={loading}
                className="w-full h-12 rounded-2xl bg-gradient-to-r from-violet-600 to-pink-500 hover:from-violet-500 hover:to-pink-400 disabled:opacity-60 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition-all shadow-sm"
              >
                {loading ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                )}
                <span>{loading ? 'Creating account...' : 'Create Account'}</span>
              </button>
            </form>

            <p className="text-center text-sm text-[#5F5872] dark:text-[#A9A2BD]">
              Already have an account?{' '}
              <Link
                to={loginHref}
                className="font-semibold text-violet-600 dark:text-violet-400 hover:underline"
              >
                Log in
              </Link>
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
