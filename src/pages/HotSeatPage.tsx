import { useEffect, useState, type FormEvent } from 'react';
import { Flag, Flame, Share2, Shuffle, Trash2 } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { GameIntroCard } from '../components/GameIntroCard';
import { GameReportModal } from '../components/GameReportModal';
import { MigrationNotice } from '../components/MigrationNotice';
import { ShareSheet } from '../components/ShareSheet';
import { useAuth } from '../contexts/AuthContext';
import {
  createHotSeat,
  deleteHotSeatAnswer,
  listMyHotSeats,
} from '../services/gamesService';
import type { HotSeatAnswer, HotSeatCategory, HotSeatSession } from '../types/games';
import { formatRelativeTime } from '../utils/formatters';
import { HOT_SEAT_CATEGORIES, pickRandomHotSeatQuestion } from '../utils/games';

export function HotSeatPage() {
  const { profile } = useAuth();
  const [category, setCategory] = useState<HotSeatCategory>('spicy');
  const [question, setQuestion] = useState(() => pickRandomHotSeatQuestion('spicy').text);
  const [title, setTitle] = useState('');
  const [sessions, setSessions] = useState<Array<HotSeatSession & { answers?: HotSeatAnswer[] }>>([]);
  const [loading, setLoading] = useState(true);
  const [migrationRequired, setMigrationRequired] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [shareTarget, setShareTarget] = useState<HotSeatSession | null>(null);
  const [reportTarget, setReportTarget] = useState<{ id: string } | null>(null);

  useEffect(() => {
    let active = true;
    listMyHotSeats()
      .then((res) => {
        if (active) setSessions(res);
      })
      .catch((err: Error & { migrationRequired?: boolean }) => {
        if (active && err.migrationRequired) setMigrationRequired(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleShuffle = (cat: HotSeatCategory = category) => {
    const picked = pickRandomHotSeatQuestion(cat, question);
    setQuestion(picked.text);
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!question.trim()) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await createHotSeat({
        title: title.trim() || `${profile?.displayName || 'My'} Hot Seat`,
        questionText: question.trim(),
        category,
        isPublic: true,
      });
      setSessions((prev) => [{ ...res.session, answers: [] }, ...prev]);
      setTitle('');
      setShareTarget(res.session);
      setNotice(
        res.unlocked.length > 0
          ? `Hot Seat live! Badge unlocked: ${res.unlocked.join(', ')}`
          : 'Hot Seat created! Share the link to collect anonymous answers.'
      );
    } catch (err: unknown) {
      const e2 = err as Error & { migrationRequired?: boolean };
      if (e2.migrationRequired) setMigrationRequired(true);
      setError(e2.message || 'Could not create Hot Seat session.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteAnswer = async (sessionId: string, answerId: string) => {
    try {
      await deleteHotSeatAnswer(answerId);
      setSessions((prev) =>
        prev.map((s) =>
          s.id === sessionId
            ? {
                ...s,
                answerCount: Math.max(0, s.answerCount - 1),
                answers: (s.answers || []).filter((a) => a.id !== answerId),
              }
            : s
        )
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete answer.');
    }
  };

  return (
    <AppShell title="The Hot Seat">
      <div className="space-y-6">
        <GameIntroCard
          introKey="hot_seat"
          icon={<Flame className="h-5 w-5" aria-hidden="true" />}
        />
        {migrationRequired && <MigrationNotice />}

        {/* Creator Card */}
        <form
          onSubmit={(e) => void handleCreate(e)}
          className="rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] p-6 space-y-5"
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="font-display text-xl font-bold inline-flex items-center gap-2">
                <Flame className="h-5 w-5 text-rose-500" aria-hidden="true" />
                <span>Start a Hot Seat</span>
              </h2>
              <p className="mt-1 text-sm text-[#5C5570] dark:text-[#A69EC0]">
                Generate a bold question or write your own. Friends answer without signing up.
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleShuffle()}
              className="h-10 px-4 rounded-xl border border-[#E7E2F2] dark:border-[#2A2440] text-sm font-semibold inline-flex items-center gap-1.5 hover:bg-[#F3EFF9] dark:hover:bg-[#1F1A2F] whitespace-nowrap shrink-0"
            >
              <Shuffle className="h-4 w-4" aria-hidden="true" />
              <span>Skip / Next</span>
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {HOT_SEAT_CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  setCategory(c.id);
                  handleShuffle(c.id);
                }}
                className={`h-9 px-3.5 rounded-xl text-xs font-semibold transition-colors ${
                  category === c.id
                    ? 'bg-rose-600 text-white'
                    : 'bg-[#F5F2FB] dark:bg-[#1D182C] text-[#5C5570] dark:text-[#A69EC0]'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>

          <label className="block">
            <span className="text-sm font-semibold">Hot Seat question</span>
            <textarea
              rows={3}
              required
              maxLength={240}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              className="mt-1.5 w-full rounded-2xl border border-[#E7E2F2] dark:border-[#2A2440] bg-[#FAF9FC] dark:bg-[#0F0C18] px-4 py-3 text-base focus:border-violet-600 focus:outline-none resize-none"
            />
          </label>

          <label className="block">
            <span className="text-sm font-semibold">Session title (optional)</span>
            <input
              type="text"
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Friday Night Hot Seat"
              className="mt-1.5 w-full h-12 rounded-2xl border border-[#E7E2F2] dark:border-[#2A2440] bg-[#FAF9FC] dark:bg-[#0F0C18] px-4 text-sm focus:border-violet-600 focus:outline-none"
            />
          </label>

          {error && <p role="alert" className="text-sm font-medium text-rose-600 dark:text-rose-400">{error}</p>}
          {notice && <p className="text-sm font-medium text-emerald-700 dark:text-emerald-400">{notice}</p>}

          <button
            type="submit"
            disabled={busy}
            className="w-full h-13 rounded-2xl bg-violet-600 hover:bg-violet-700 disabled:opacity-55 text-white text-base font-bold transition-colors"
          >
            {busy ? 'Creating...' : 'Create & Share Hot Seat'}
          </button>
        </form>

        {/* My Sessions */}
        <section className="space-y-4">
          <h2 className="font-display text-lg font-bold px-1">Your Hot Seat sessions</h2>
          {loading ? (
            <div className="h-28 rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] animate-pulse" />
          ) : sessions.length === 0 ? (
            <p className="rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] p-8 text-center text-sm text-[#5C5570] dark:text-[#A69EC0]">
              No Hot Seat sessions yet. Launch your first one above!
            </p>
          ) : (
            sessions.map((s) => (
              <article
                key={s.id}
                className="rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] p-6 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-[#5C5570] dark:text-[#A69EC0]">
                      {s.category} · {s.answerCount} {s.answerCount === 1 ? 'answer' : 'answers'}
                    </p>
                    <h3 className="mt-1 font-display text-lg font-bold">“{s.questionText}”</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShareTarget(s)}
                    className="h-10 px-4 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-sm font-semibold inline-flex items-center gap-1.5 shrink-0"
                  >
                    <Share2 className="h-4 w-4" aria-hidden="true" />
                    <span>Share</span>
                  </button>
                </div>

                {(s.answers || []).length === 0 ? (
                  <p className="text-sm text-[#5C5570] dark:text-[#A69EC0]">
                    No anonymous answers yet — share your card to get replies rolling!
                  </p>
                ) : (
                  <div className="space-y-2 pt-3 border-t border-[#F0ECF7] dark:border-[#231D36]">
                    {(s.answers || []).map((a) => (
                      <div
                        key={a.id}
                        className="rounded-2xl bg-[#F6F3FB] dark:bg-[#1D182C] p-4 flex items-start justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-sm leading-relaxed">{a.answerText}</p>
                          <p className="mt-1 text-xs text-[#5C5570] dark:text-[#A69EC0]">
                            {formatRelativeTime(a.createdAt)}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            aria-label="Report answer"
                            onClick={() => setReportTarget({ id: a.id })}
                            className="h-9 w-9 rounded-lg inline-flex items-center justify-center text-[#5C5570] hover:text-amber-600"
                          >
                            <Flag className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            aria-label="Delete answer"
                            onClick={() => void handleDeleteAnswer(s.id, a.id)}
                            className="h-9 w-9 rounded-lg inline-flex items-center justify-center text-[#5C5570] hover:text-rose-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </article>
            ))
          )}
        </section>
      </div>

      {shareTarget && (
        <ShareSheet
          open
          username={profile?.username || shareTarget.ownerUsername}
          shareUrl={`${window.location.origin}/hot-seat/${shareTarget.shareCode}`}
          cardKind="hot_seat"
          subtitle={shareTarget.questionText}
          onClose={() => setShareTarget(null)}
        />
      )}

      {reportTarget && (
        <GameReportModal
          open
          contentType="hot_seat_answer"
          contentId={reportTarget.id}
          onClose={() => setReportTarget(null)}
        />
      )}
    </AppShell>
  );
}
