import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Check, Copy, Eye, EyeOff } from 'lucide-react';
import { PublicHeader } from '../components/PublicHeader';
import {
  getRememberedUsername,
  loginWithUsername,
  resetPasswordWithRecoveryCode,
  setRememberedUsername,
} from '../services/authService';
import { toFriendlyAuthError } from '../lib/errors';
import { useAuth } from '../contexts/AuthContext';
import { looksLikeEmail } from '../utils/usernameSuggestions';

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { applyAuthenticatedUser } = useAuth();
  const from = (location.state as { from?: string } | null)?.from || '/dashboard';

  const savedUser = getRememberedUsername();
  const [username, setUsername] = useState(savedUser);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(Boolean(savedUser));

  const [forgotMode, setForgotMode] = useState(false);
  const [recoveryCode, setRecoveryCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [nextRecoveryCode, setNextRecoveryCode] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const emailEntered = looksLikeEmail(username);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    if (!username.trim()) {
      setError('Enter your username.');
      return;
    }
    if (emailEntered) {
      setError('Use your username, not your email address.');
      return;
    }
    if (!password) {
      setError('Enter your password.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const { username: normalized, user: authedUser } = await loginWithUsername(username, password);
      if (authedUser) {
        await applyAuthenticatedUser(authedUser);
      }
      setRememberedUsername(rememberMe ? normalized : '');
      navigate(from, { replace: true });
    } catch (err) {
      setError(toFriendlyAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleRecoveryReset = async (e: FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !recoveryCode.trim()) {
      setError('Enter your username and saved recovery code.');
      return;
    }
    if (looksLikeEmail(username)) {
      setError('Use your username, not your email address.');
      return;
    }
    if (newPassword.length < 6) {
      setError('New password must be at least 6 characters.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await resetPasswordWithRecoveryCode({
        username,
        recoveryCode,
        newPassword,
      });
      setNextRecoveryCode(res.recoveryCode);
      setPassword('');
      setNotice('Your password has been updated. Save your new recovery code below.');
    } catch (err) {
      setError(toFriendlyAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleCopyNextCode = async () => {
    if (!nextRecoveryCode) return;
    try {
      await navigator.clipboard.writeText(nextRecoveryCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F7F9] dark:bg-[#0E0D13] text-neutral-900 dark:text-neutral-100 flex flex-col">
      <PublicHeader />
      <main className="flex-1 flex items-center justify-center px-5 py-10">
        <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#15141C] border border-neutral-200 dark:border-neutral-800 p-7 sm:p-8">
          <div className="text-center">
            <h1 className="font-display text-3xl font-bold tracking-tight">
              {forgotMode ? 'Account recovery' : 'Welcome back'}
            </h1>
            <p className="mt-2 text-base text-neutral-600 dark:text-neutral-300">
              {forgotMode
                ? 'Reset your password using your saved one-time recovery code.'
                : 'Log in to connect, play games, and join Circles.'}
            </p>
          </div>

          {forgotMode ? (
            <div className="mt-6 space-y-5">
              {nextRecoveryCode ? (
                <div className="space-y-4">
                  <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-800 p-4 text-sm text-emerald-800 dark:text-emerald-200">
                    {notice}
                  </div>
                  <div className="rounded-2xl bg-[#F4F3F8] dark:bg-[#1E1D29] p-4 flex items-center justify-between gap-2">
                    <span className="font-mono text-sm font-semibold tracking-wide">
                      {nextRecoveryCode}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopyNextCode()}
                      className="h-9 px-3 rounded-lg bg-violet-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
                    >
                      {copiedCode ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      <span>{copiedCode ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setForgotMode(false);
                      setNextRecoveryCode('');
                      setRecoveryCode('');
                      setNewPassword('');
                      setNotice('');
                    }}
                    className="w-full h-14 rounded-full bg-violet-600 hover:bg-violet-700 text-white text-base font-semibold"
                  >
                    Back to log in
                  </button>
                </div>
              ) : (
                <>
                  <div className="rounded-2xl bg-[#F4F3F8] dark:bg-[#1E1D29] p-4 text-sm text-neutral-700 dark:text-neutral-300 leading-relaxed">
                    Because Hushdrop does not ask for your email or phone number during signup, account recovery requires the one-time recovery code shown when you created your account.
                  </div>

                  <form onSubmit={(e) => void handleRecoveryReset(e)} className="space-y-4">
                    <div>
                      <label htmlFor="recovery-username" className="block text-sm font-semibold mb-1.5">
                        Username
                      </label>
                      <input
                        id="recovery-username"
                        type="text"
                        required
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="Your username"
                        className="w-full h-13 rounded-2xl border border-neutral-300 dark:border-neutral-700 bg-[#FAFAFC] dark:bg-[#0F0E15] px-4 text-base focus:border-violet-600 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="recovery-code" className="block text-sm font-semibold mb-1.5">
                        Recovery code
                      </label>
                      <input
                        id="recovery-code"
                        type="text"
                        required
                        value={recoveryCode}
                        onChange={(e) => setRecoveryCode(e.target.value)}
                        placeholder="HD-XXXX-XXXX-XXXX"
                        className="w-full h-13 rounded-2xl border border-neutral-300 dark:border-neutral-700 bg-[#FAFAFC] dark:bg-[#0F0E15] px-4 font-mono text-base focus:border-violet-600 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="recovery-new-password" className="block text-sm font-semibold mb-1.5">
                        New password
                      </label>
                      <input
                        id="recovery-new-password"
                        type="password"
                        required
                        minLength={6}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="At least 6 characters"
                        className="w-full h-13 rounded-2xl border border-neutral-300 dark:border-neutral-700 bg-[#FAFAFC] dark:bg-[#0F0E15] px-4 text-base focus:border-violet-600 focus:outline-none"
                      />
                    </div>

                    {error && (
                      <p role="alert" className="text-sm font-medium text-rose-600 dark:text-rose-400">
                        {error}
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full h-14 rounded-full bg-violet-600 hover:bg-violet-700 text-white text-base font-semibold transition-colors disabled:opacity-50"
                    >
                      {busy ? 'Resetting...' : 'Reset password'}
                    </button>
                  </form>

                  <button
                    type="button"
                    onClick={() => {
                      setForgotMode(false);
                      setError('');
                      setNotice('');
                    }}
                    className="w-full h-12 rounded-full border border-neutral-300 dark:border-neutral-700 text-sm font-semibold"
                  >
                    Back to log in
                  </button>
                </>
              )}
            </div>
          ) : (
            <form onSubmit={(e) => void handleLogin(e)} className="mt-7 space-y-5">
              <div>
                <label htmlFor="login-username" className="block text-sm font-semibold mb-1.5">
                  Username
                </label>
                <input
                  id="login-username"
                  type="text"
                  autoComplete="username"
                  required
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value);
                    setError('');
                  }}
                  placeholder="Enter username"
                  className="w-full h-14 rounded-2xl border border-neutral-300 dark:border-neutral-700 bg-[#FAFAFC] dark:bg-[#0F0E15] px-4 text-base focus:border-violet-600 focus:outline-none"
                />
                {emailEntered && (
                  <p role="status" className="mt-1.5 text-xs font-medium text-amber-700 dark:text-amber-400">
                    Use your username, not your email address.
                  </p>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="login-password" className="text-sm font-semibold">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setForgotMode(true);
                      setError('');
                    }}
                    className="text-sm font-medium text-violet-700 dark:text-violet-400 hover:underline"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="flex items-center rounded-2xl border border-neutral-300 dark:border-neutral-700 bg-[#FAFAFC] dark:bg-[#0F0E15] px-4 focus-within:border-violet-600">
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      setError('');
                    }}
                    placeholder="Enter password"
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
              </div>

              <label className="flex items-center gap-3 text-sm text-neutral-700 dark:text-neutral-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="h-4 w-4 accent-violet-600"
                />
                <span>Remember my username on this device</span>
              </label>

              {error && (
                <p role="alert" className="text-sm font-medium text-rose-600 dark:text-rose-400">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full h-14 rounded-full bg-violet-600 hover:bg-violet-700 text-white text-base font-semibold transition-colors disabled:opacity-50"
              >
                {busy ? 'Logging in...' : 'Log In'}
              </button>

              <p className="pt-1 text-center text-base text-neutral-600 dark:text-neutral-400">
                New here?{' '}
                <Link to="/signup" className="font-semibold text-violet-700 dark:text-violet-400 hover:underline">
                  Create an account
                </Link>
              </p>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
