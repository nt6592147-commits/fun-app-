import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, KeyRound, Loader2 } from 'lucide-react';
import { PublicHeader } from '../components/PublicHeader';
import { completePasswordReset } from '../services/authService';
import { validatePasswordPair } from '../utils/authValidation';

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = (searchParams.get('token') || '').trim();

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!token) {
      setError('This reset link is missing its token. Request a new one from the login page.');
      return;
    }
    const check = validatePasswordPair(newPassword, confirmPassword);
    if (!check.ok) {
      setError(check.error);
      return;
    }
    setLoading(true);
    try {
      await completePasswordReset({ token, newPassword, confirmPassword });
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reset your password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF8FE] dark:bg-[#0D0B14] text-[#1B1628] dark:text-[#F5F2FB] flex flex-col">
      <PublicHeader />
      <main className="flex-1 flex items-center justify-center px-5 py-12">
        <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] shadow-[0_18px_50px_-24px_rgba(124,58,237,0.2)] p-7 sm:p-8 space-y-5">
          {done ? (
            <div className="text-center space-y-4">
              <div className="mx-auto h-14 w-14 rounded-2xl bg-emerald-100 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 flex items-center justify-center">
                <CheckCircle2 className="h-7 w-7" aria-hidden="true" />
              </div>
              <h1 className="font-display text-2xl font-bold tracking-tight">Password updated!</h1>
              <p className="text-sm text-[#5F5872] dark:text-[#A9A2BD]">
                You can log in now with your new password.
              </p>
              <Link
                to="/login"
                className="w-full h-12 rounded-2xl bg-gradient-to-r from-violet-600 to-pink-500 hover:from-violet-500 hover:to-pink-400 text-white font-semibold text-sm inline-flex items-center justify-center transition-all"
              >
                Go to Log In
              </Link>
            </div>
          ) : (
            <>
              <div className="text-center space-y-1.5">
                <div className="mx-auto mb-3 h-11 w-11 rounded-2xl bg-violet-100 dark:bg-violet-500/15 text-violet-600 dark:text-violet-300 flex items-center justify-center">
                  <KeyRound className="h-5 w-5" aria-hidden="true" />
                </div>
                <h1 className="font-display text-2xl font-bold tracking-tight">Choose a new password</h1>
                <p className="text-sm text-[#5F5872] dark:text-[#A9A2BD]">
                  Enter a fresh password for your Whisper account.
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
                <div>
                  <label htmlFor="reset-new" className="block text-sm font-semibold">
                    New password
                  </label>
                  <input
                    id="reset-new"
                    type="password"
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    className="mt-1.5 w-full h-12 rounded-2xl border border-[#DDD5EC] dark:border-[#2F2847] bg-[#F8F6FC] dark:bg-[#100D19] px-4 text-sm focus:border-violet-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="reset-confirm" className="block text-sm font-semibold">
                    Confirm new password
                  </label>
                  <input
                    id="reset-confirm"
                    type="password"
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter your new password"
                    className="mt-1.5 w-full h-12 rounded-2xl border border-[#DDD5EC] dark:border-[#2F2847] bg-[#F8F6FC] dark:bg-[#100D19] px-4 text-sm focus:border-violet-500 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-12 rounded-2xl bg-gradient-to-r from-violet-600 to-pink-500 hover:from-violet-500 hover:to-pink-400 disabled:opacity-60 text-white font-semibold text-sm inline-flex items-center justify-center gap-2"
                >
                  {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  <span>Save New Password</span>
                </button>
              </form>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
