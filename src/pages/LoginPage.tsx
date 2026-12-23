import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Eye, EyeOff, KeyRound, Loader2, LogIn, Mail } from 'lucide-react';
import { PublicHeader } from '../components/PublicHeader';
import { useAuth } from '../contexts/AuthContext';
import {
  getRememberedUsername,
  loginWithUsername,
  requestPasswordResetEmail,
  resetPasswordWithRecoveryCode,
  setRememberedUsername,
} from '../services/authService';
import { isSupabaseConfigured, getSupabaseConfigMessage } from '../lib/supabase';
import { resolveSafeDestination } from '../utils/pushHelpers';

type LoginView = 'login' | 'forgot' | 'legacy_code';

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { refreshProfile } = useAuth();

  const stateFrom = (location.state as { from?: string } | null)?.from;
  const nextPath = resolveSafeDestination(searchParams.get('next') || stateFrom, '/dashboard');
  const signupHref =
    nextPath !== '/dashboard' ? `/signup?next=${encodeURIComponent(nextPath)}` : '/signup';

  const [view, setView] = useState<LoginView>('login');
  const [identifier, setIdentifier] = useState(() => getRememberedUsername());
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [resetIdentifier, setResetIdentifier] = useState('');
  const [resetMessage, setResetMessage] = useState('');

  // Legacy recovery-code fallback for unmigrated accounts only
  const [legacyUsername, setLegacyUsername] = useState('');
  const [legacyCode, setLegacyCode] = useState('');
  const [legacyNewPassword, setLegacyNewPassword] = useState('');
  const [legacySuccess, setLegacySuccess] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!isSupabaseConfigured) {
      setError(getSupabaseConfigMessage());
      return;
    }
    const clean = identifier.trim();
    if (!clean || !password) {
      setError('Enter your username or email and password.');
      return;
    }

    setLoading(true);
    try {
      const result = await loginWithUsername(clean, password);
      setRememberedUsername(result.username);
      await refreshProfile().catch(() => undefined);
      navigate(nextPath, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Username/email or password is incorrect.');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotEmail = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setResetMessage('');
    const clean = resetIdentifier.trim();
    if (!clean) {
      setError('Enter the email address or username for your account.');
      return;
    }
    setLoading(true);
    try {
      const res = await requestPasswordResetEmail(clean);
      setResetMessage(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send reset link right now.');
    } finally {
      setLoading(false);
    }
  };

  const handleLegacyReset = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setLegacySuccess('');
    setLoading(true);
    try {
      await resetPasswordWithRecoveryCode({
        username: legacyUsername.trim(),
        recoveryCode: legacyCode.trim(),
        newPassword: legacyNewPassword,
      });
      setLegacySuccess('Password updated! You can log in now and link your email in Settings.');
      setIdentifier(legacyUsername.trim().replace(/^@+/, ''));
      setLegacyCode('');
      setLegacyNewPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reset password with that code.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF8FE] dark:bg-[#0D0B14] text-[#1B1628] dark:text-[#F5F2FB] flex flex-col">
      <PublicHeader />

      <main className="flex-1 flex items-start sm:items-center justify-center px-5 py-8 sm:py-12">
        <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] shadow-[0_18px_50px_-24px_rgba(124,58,237,0.2)] p-6 sm:p-8 space-y-6">
          {view === 'login' && (
            <>
              <div className="text-center space-y-1.5">
                <div className="mx-auto mb-3 h-11 w-11 rounded-2xl bg-violet-100 dark:bg-violet-500/15 text-violet-600 dark:text-violet-300 flex items-center justify-center">
                  <LogIn className="h-5 w-5" aria-hidden="true" />
                </div>
                <h1 className="font-display text-2xl sm:text-[26px] font-bold tracking-tight">
                  Welcome back
                </h1>
                <p className="text-sm text-[#5F5872] dark:text-[#A9A2BD]">
                  Log in with your username or email.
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

              <form onSubmit={(e) => void handleLogin(e)} className="space-y-4">
                <div>
                  <label
                    htmlFor="login-identifier"
                    className="block text-sm font-semibold text-[#2E2740] dark:text-[#EAE5F5]"
                  >
                    Username or email
                  </label>
                  <input
                    id="login-identifier"
                    type="text"
                    required
                    autoComplete="username"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="@username or you@example.com"
                    className="mt-1.5 w-full h-12 rounded-2xl border border-[#DDD5EC] dark:border-[#2F2847] bg-[#F8F6FC] dark:bg-[#100D19] px-4 text-sm focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 focus:outline-none transition-shadow"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="login-password"
                      className="block text-sm font-semibold text-[#2E2740] dark:text-[#EAE5F5]"
                    >
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setError('');
                        setResetMessage('');
                        setResetIdentifier(identifier);
                        setView('forgot');
                      }}
                      className="text-xs font-semibold text-violet-600 dark:text-violet-400 hover:underline"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative mt-1.5">
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Your password"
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

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-12 rounded-2xl bg-gradient-to-r from-violet-600 to-pink-500 hover:from-violet-500 hover:to-pink-400 disabled:opacity-60 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition-all shadow-sm"
                >
                  {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  <span>{loading ? 'Logging in...' : 'Log In'}</span>
                </button>
              </form>

              <p className="text-center text-sm text-[#5F5872] dark:text-[#A9A2BD]">
                New here?{' '}
                <Link
                  to={signupHref}
                  className="font-semibold text-violet-600 dark:text-violet-400 hover:underline"
                >
                  Create an account
                </Link>
              </p>
            </>
          )}

          {view === 'forgot' && (
            <>
              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setView('login');
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5F5872] dark:text-[#A9A2BD] hover:text-violet-600 mb-2"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Back to log in</span>
                </button>
                <div className="h-11 w-11 rounded-2xl bg-sky-100 dark:bg-sky-500/15 text-sky-600 dark:text-sky-300 flex items-center justify-center mb-2">
                  <Mail className="h-5 w-5" aria-hidden="true" />
                </div>
                <h1 className="font-display text-2xl font-bold tracking-tight">Reset your password</h1>
                <p className="text-sm text-[#5F5872] dark:text-[#A9A2BD]">
                  Enter your email address or username and we&apos;ll send a reset link to your verified email.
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
              {resetMessage && (
                <p className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 px-4 py-3 text-sm font-medium text-emerald-700 dark:text-emerald-300">
                  {resetMessage}
                </p>
              )}

              <form onSubmit={(e) => void handleForgotEmail(e)} className="space-y-4">
                <div>
                  <label
                    htmlFor="forgot-identifier"
                    className="block text-sm font-semibold text-[#2E2740] dark:text-[#EAE5F5]"
                  >
                    Email or username
                  </label>
                  <input
                    id="forgot-identifier"
                    type="text"
                    required
                    value={resetIdentifier}
                    onChange={(e) => setResetIdentifier(e.target.value)}
                    placeholder="you@example.com or @username"
                    className="mt-1.5 w-full h-12 rounded-2xl border border-[#DDD5EC] dark:border-[#2F2847] bg-[#F8F6FC] dark:bg-[#100D19] px-4 text-sm focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-12 rounded-2xl bg-gradient-to-r from-violet-600 to-pink-500 hover:from-violet-500 hover:to-pink-400 disabled:opacity-60 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition-all"
                >
                  {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  <span>Send Reset Link</span>
                </button>
              </form>

              <div className="pt-2 border-t border-[#ECE7F6] dark:border-[#2A2440] text-center">
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setLegacySuccess('');
                    setView('legacy_code');
                  }}
                  className="text-xs font-medium text-[#6F6882] dark:text-[#9890AE] hover:text-violet-600 dark:hover:text-violet-400 underline-offset-2 hover:underline"
                >
                  Older account without an email? Use a recovery code
                </button>
              </div>
            </>
          )}

          {view === 'legacy_code' && (
            <>
              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setView('forgot');
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5F5872] dark:text-[#A9A2BD] hover:text-violet-600 mb-2"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Back to email reset</span>
                </button>
                <div className="h-11 w-11 rounded-2xl bg-amber-100 dark:bg-amber-500/15 text-amber-600 dark:text-amber-300 flex items-center justify-center mb-2">
                  <KeyRound className="h-5 w-5" aria-hidden="true" />
                </div>
                <h1 className="font-display text-xl font-bold tracking-tight">
                  Legacy recovery code
                </h1>
                <p className="text-sm text-[#5F5872] dark:text-[#A9A2BD]">
                  For older accounts that haven&apos;t added an email yet. After logging in, add your email in Settings.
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
              {legacySuccess && (
                <p className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 px-4 py-3 text-sm font-medium text-emerald-700 dark:text-emerald-300">
                  {legacySuccess}
                </p>
              )}

              <form onSubmit={(e) => void handleLegacyReset(e)} className="space-y-3.5">
                <input
                  type="text"
                  required
                  value={legacyUsername}
                  onChange={(e) => setLegacyUsername(e.target.value)}
                  placeholder="Username"
                  className="w-full h-11 rounded-2xl border border-[#DDD5EC] dark:border-[#2F2847] bg-[#F8F6FC] dark:bg-[#100D19] px-4 text-sm focus:border-violet-500 focus:outline-none"
                />
                <input
                  type="text"
                  required
                  value={legacyCode}
                  onChange={(e) => setLegacyCode(e.target.value)}
                  placeholder="Recovery code"
                  className="w-full h-11 rounded-2xl border border-[#DDD5EC] dark:border-[#2F2847] bg-[#F8F6FC] dark:bg-[#100D19] px-4 text-sm font-mono focus:border-violet-500 focus:outline-none"
                />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={legacyNewPassword}
                  onChange={(e) => setLegacyNewPassword(e.target.value)}
                  placeholder="New password (6+ characters)"
                  className="w-full h-11 rounded-2xl border border-[#DDD5EC] dark:border-[#2F2847] bg-[#F8F6FC] dark:bg-[#100D19] px-4 text-sm focus:border-violet-500 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-11 rounded-2xl bg-violet-600 hover:bg-violet-500 disabled:opacity-60 text-white font-semibold text-sm transition-colors"
                >
                  {loading ? 'Updating...' : 'Update Password'}
                </button>
              </form>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
