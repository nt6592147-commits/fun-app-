import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { BellOff, CheckCircle2, Loader2 } from 'lucide-react';
import { PublicHeader } from '../components/PublicHeader';
import { unsubscribeByToken } from '../services/authService';

export function UnsubscribePage() {
  const [searchParams] = useSearchParams();
  const token = (searchParams.get('token') || '').trim();

  const [state, setState] = useState<'loading' | 'ok' | 'error'>(token ? 'loading' : 'error');
  const [message, setMessage] = useState(
    token ? 'Updating your email preferences...' : 'This unsubscribe link is missing its token.'
  );

  useEffect(() => {
    if (!token) return;
    let active = true;
    unsubscribeByToken(token)
      .then(() => {
        if (!active) return;
        setState('ok');
        setMessage('You have been unsubscribed from Whisper game invites and update emails.');
      })
      .catch((err) => {
        if (!active) return;
        setState('error');
        setMessage(err instanceof Error ? err.message : 'This unsubscribe link is invalid.');
      });
    return () => {
      active = false;
    };
  }, [token]);

  return (
    <div className="min-h-screen bg-[#FAF8FE] dark:bg-[#0D0B14] text-[#1B1628] dark:text-[#F5F2FB] flex flex-col">
      <PublicHeader />
      <main className="flex-1 flex items-center justify-center px-5 py-12">
        <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] p-8 text-center space-y-5">
          <div
            className={`mx-auto h-14 w-14 rounded-2xl flex items-center justify-center ${
              state === 'ok'
                ? 'bg-emerald-100 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                : 'bg-violet-100 dark:bg-violet-500/15 text-violet-600 dark:text-violet-300'
            }`}
          >
            {state === 'loading' ? (
              <Loader2 className="h-7 w-7 animate-spin" aria-hidden="true" />
            ) : state === 'ok' ? (
              <CheckCircle2 className="h-7 w-7" aria-hidden="true" />
            ) : (
              <BellOff className="h-7 w-7" aria-hidden="true" />
            )}
          </div>
          <div className="space-y-1.5">
            <h1 className="font-display text-2xl font-bold tracking-tight">
              {state === 'ok' ? 'Unsubscribed' : 'Email Preferences'}
            </h1>
            <p className="text-sm text-[#5F5872] dark:text-[#A9A2BD]">{message}</p>
          </div>
          <Link
            to="/settings"
            className="h-11 px-5 rounded-2xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-semibold inline-flex items-center justify-center transition-colors"
          >
            Manage in Settings
          </Link>
        </div>
      </main>
    </div>
  );
}
