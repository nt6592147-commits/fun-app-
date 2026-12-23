import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Loader2, MailWarning } from 'lucide-react';
import { PublicHeader } from '../components/PublicHeader';
import { verifyEmailToken } from '../services/authService';

export function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const token = (searchParams.get('token') || '').trim();

  const [state, setState] = useState<'loading' | 'ok' | 'error'>(token ? 'loading' : 'error');
  const [message, setMessage] = useState(
    token ? 'Verifying your email address...' : 'This verification link is missing its token.'
  );
  const [verifiedEmail, setVerifiedEmail] = useState('');

  useEffect(() => {
    if (!token) return;
    let active = true;
    verifyEmailToken(token)
      .then((res) => {
        if (!active) return;
        setVerifiedEmail(res.email);
        setState('ok');
        setMessage('Your email is verified! You can now reset your password anytime and get game invites.');
      })
      .catch((err) => {
        if (!active) return;
        setState('error');
        setMessage(err instanceof Error ? err.message : 'This verification link is invalid or expired.');
      });
    return () => {
      active = false;
    };
  }, [token]);

  return (
    <div className="min-h-screen bg-[#FAF8FE] dark:bg-[#0D0B14] text-[#1B1628] dark:text-[#F5F2FB] flex flex-col">
      <PublicHeader />
      <main className="flex-1 flex items-center justify-center px-5 py-12">
        <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] shadow-[0_18px_50px_-24px_rgba(124,58,237,0.2)] p-8 text-center space-y-5">
          {state === 'loading' && (
            <div className="mx-auto h-14 w-14 rounded-2xl bg-violet-100 dark:bg-violet-500/15 text-violet-600 dark:text-violet-300 flex items-center justify-center">
              <Loader2 className="h-7 w-7 animate-spin" aria-hidden="true" />
            </div>
          )}
          {state === 'ok' && (
            <div className="mx-auto h-14 w-14 rounded-2xl bg-emerald-100 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 flex items-center justify-center">
              <CheckCircle2 className="h-7 w-7" aria-hidden="true" />
            </div>
          )}
          {state === 'error' && (
            <div className="mx-auto h-14 w-14 rounded-2xl bg-rose-100 dark:bg-rose-500/15 text-rose-600 dark:text-rose-300 flex items-center justify-center">
              <MailWarning className="h-7 w-7" aria-hidden="true" />
            </div>
          )}

          <div className="space-y-1.5">
            <h1 className="font-display text-2xl font-bold tracking-tight">
              {state === 'loading'
                ? 'Verifying email'
                : state === 'ok'
                  ? 'Email verified!'
                  : 'Link expired or invalid'}
            </h1>
            {verifiedEmail && (
              <p className="text-sm font-mono text-violet-600 dark:text-violet-400">{verifiedEmail}</p>
            )}
            <p className="text-sm text-[#5F5872] dark:text-[#A9A2BD]">{message}</p>
          </div>

          <div className="flex flex-col gap-2.5">
            <Link
              to="/dashboard"
              className="h-12 rounded-2xl bg-gradient-to-r from-violet-600 to-pink-500 hover:from-violet-500 hover:to-pink-400 text-white font-semibold text-sm inline-flex items-center justify-center transition-all"
            >
              Go to Whisper
            </Link>
            {state === 'error' && (
              <Link
                to="/settings"
                className="text-xs font-semibold text-violet-600 dark:text-violet-400 hover:underline"
              >
                Request a new verification link in Settings
              </Link>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
