import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, CheckCircle2, Flame, Share2 } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { MigrationNotice } from '../components/MigrationNotice';
import { ShareSheet } from '../components/ShareSheet';
import { useAuth } from '../contexts/AuthContext';
import { fetchDailyDrop, joinDailyDrop } from '../services/gamesService';
import type { DailyChallenge } from '../types/games';
import { getTimeUntilNextDrop, WEEKLY_DAILY_DROPS } from '../utils/games';

export function DailyDropPage() {
  const { profile } = useAuth();
  const [today, setToday] = useState<DailyChallenge | null>(null);
  const [history, setHistory] = useState<DailyChallenge[]>([]);
  const [migrationRequired, setMigrationRequired] = useState(false);
  const [loading, setLoading] = useState(true);
  const [responseText, setResponseText] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [shareOpen, setShareOpen] = useState(false);
  const [countdown, setCountdown] = useState(() => getTimeUntilNextDrop());

  useEffect(() => {
    const id = window.setInterval(() => setCountdown(getTimeUntilNextDrop()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    let active = true;
    fetchDailyDrop()
      .then((res) => {
        if (!active) return;
        setToday(res.today);
        setHistory(res.history);
        setMigrationRequired(Boolean(res.migrationRequired));
      })
      .catch(() => {
        if (active) setMigrationRequired(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleJoin = async (e: FormEvent) => {
    e.preventDefault();
    if (!today) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await joinDailyDrop(today.id, responseText.trim());
      setToday({ ...today, hasParticipated: true, participationCount: today.participationCount + (res.alreadyJoined ? 0 : 1) });
      setResponseText('');
      setNotice(
        res.unlocked?.length
          ? `Checked in! New badge unlocked: ${res.unlocked.join(', ')}`
          : 'You joined today’s Daily Whisper! Streak updated.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit your Daily Whisper entry.');
    } finally {
      setBusy(false);
    }
  };

  const fallbackMeta = WEEKLY_DAILY_DROPS[new Date().getUTCDay()];
  const scheduleList = [1, 2, 3, 4, 5, 6, 0].map((d) => WEEKLY_DAILY_DROPS[d]);

  return (
    <AppShell
      title="Daily Whisper"
      actions={
        <button
          type="button"
          onClick={() => setShareOpen(true)}
          className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-sm font-semibold whitespace-nowrap"
        >
          <Share2 className="h-4 w-4" aria-hidden="true" />
          <span>Share</span>
        </button>
      }
    >
      <div className="space-y-6">
        {migrationRequired && <MigrationNotice />}

        {/* Active Daily Challenge */}
        <section className="rounded-3xl bg-violet-600 text-white p-6 sm:p-8 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-2 max-w-lg">
              <p className="text-xs font-semibold text-white/85 inline-flex items-center gap-1.5">
                <Flame className="h-4 w-4" aria-hidden="true" />
                <span>{today?.dayOfWeek ? `${today.dayOfWeek} Drop` : `${fallbackMeta.day} Drop`}</span>
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
                {today?.title || fallbackMeta.title}
              </h2>
              <p className="text-sm sm:text-base text-white/90 leading-relaxed">
                {today?.description || 'A fresh Whisper social challenge unlocks every single day.'}
              </p>
            </div>
            <div className="sm:text-right">
              <p className="text-xs text-white/80">Next drop in</p>
              <p className="font-mono text-2xl font-bold tabular-nums">{countdown.formatted}</p>
            </div>
          </div>

          <div className="rounded-2xl bg-white/14 border border-white/20 p-5">
            <p className="font-display text-lg font-bold">
              “{today?.promptText || 'Step into today’s featured game and invite friends to play.'}”
            </p>
            {today && (
              <p className="mt-2 text-xs text-white/80 tabular-nums">
                {today.participationCount} {today.participationCount === 1 ? 'player' : 'players'} joined today
              </p>
            )}
          </div>

          {!loading && today ? (
            today.hasParticipated ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white/18 px-4 py-3.5">
                <p className="text-sm font-semibold inline-flex items-center gap-2">
                  <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                  <span>You completed today&apos;s Drop!</span>
                </p>
                <Link
                  to={fallbackMeta.route}
                  className="h-10 px-4 rounded-xl bg-white text-violet-700 text-sm font-bold inline-flex items-center"
                >
                  Open full game
                </Link>
              </div>
            ) : (
              <form onSubmit={(e) => void handleJoin(e)} className="space-y-3">
                <textarea
                  rows={2}
                  maxLength={500}
                  value={responseText}
                  onChange={(e) => setResponseText(e.target.value)}
                  placeholder="Write your take for today’s drop (optional)..."
                  className="w-full rounded-2xl bg-white/95 text-[#141122] placeholder:text-[#78708B] px-4 py-3 text-sm focus:outline-none resize-none"
                />
                {error && <p role="alert" className="text-sm font-medium text-rose-200">{error}</p>}
                {notice && <p className="text-sm font-medium text-emerald-200">{notice}</p>}
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full sm:w-auto h-12 px-6 rounded-2xl bg-white text-violet-700 hover:bg-violet-50 disabled:opacity-60 text-sm font-bold transition-colors"
                >
                  {busy ? 'Checking in...' : 'Join Today’s Drop'}
                </button>
              </form>
            )
          ) : (
            <Link
              to={fallbackMeta.route}
              className="inline-flex h-12 px-6 rounded-2xl bg-white text-violet-700 text-sm font-bold items-center"
            >
              Play {fallbackMeta.title}
            </Link>
          )}
        </section>

        {/* Weekly Rotation */}
        <section className="rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] p-6 space-y-4">
          <h3 className="font-display text-lg font-bold inline-flex items-center gap-2">
            <Calendar className="h-5 w-5 text-violet-600 dark:text-violet-400" aria-hidden="true" />
            <span>Weekly rotation</span>
          </h3>
          <div className="divide-y divide-[#F0ECF7] dark:divide-[#231D36]">
            {scheduleList.map((item) => {
              const isToday = item.day === fallbackMeta.day;
              return (
                <div key={item.day} className="py-3 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-[#141122] dark:text-[#F4F2FA]">
                      {item.day}
                      {isToday && <span className="ml-2 text-xs font-medium text-violet-600 dark:text-violet-400">· Today</span>}
                    </p>
                    <p className="text-xs text-[#5C5570] dark:text-[#A69EC0]">{item.title}</p>
                  </div>
                  <Link
                    to={item.route}
                    className="h-9 px-3.5 rounded-xl border border-[#E7E2F2] dark:border-[#2A2440] text-xs font-semibold inline-flex items-center hover:bg-[#F3EFF9] dark:hover:bg-[#1F1A2F]"
                  >
                    Open
                  </Link>
                </div>
              );
            })}
          </div>
        </section>

        {/* Challenge History from Supabase */}
        {history.length > 0 && (
          <section className="rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] p-6 space-y-3">
            <h3 className="font-display text-lg font-bold">Recent &amp; upcoming drops</h3>
            <div className="divide-y divide-[#F0ECF7] dark:divide-[#231D36]">
              {history.map((h) => (
                <div key={h.id} className="py-3 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold truncate">{h.title}</p>
                    <p className="text-xs text-[#5C5570] dark:text-[#A69EC0] truncate">
                      {h.challengeDate} · {h.participationCount} joined
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      <ShareSheet
        open={shareOpen}
        username={profile?.username || 'whisper'}
        shareUrl={`${window.location.origin}/daily-drop`}
        cardKind="daily_drop"
        headline={today?.title || fallbackMeta.title}
        subtitle={today?.promptText}
        onClose={() => setShareOpen(false)}
      />
    </AppShell>
  );
}
