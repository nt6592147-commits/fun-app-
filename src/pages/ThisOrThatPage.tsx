import { useEffect, useState, type FormEvent } from 'react';
import { motion } from 'framer-motion';
import { Share2, Zap } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { GameIntroCard } from '../components/GameIntroCard';
import { MigrationNotice } from '../components/MigrationNotice';
import { ShareSheet } from '../components/ShareSheet';
import { useAuth } from '../contexts/AuthContext';
import { createPoll, listPolls, voteOnPoll } from '../services/gamesService';
import type { PollCategory, ThisOrThatPoll } from '../types/games';
import { POLL_CATEGORIES, THIS_OR_THAT_STARTERS } from '../utils/games';

export function ThisOrThatPage() {
  const { profile } = useAuth();
  const [polls, setPolls] = useState<ThisOrThatPoll[]>([]);
  const [loading, setLoading] = useState(true);
  const [migrationRequired, setMigrationRequired] = useState(false);

  const [optionA, setOptionA] = useState('Love');
  const [emojiA, setEmojiA] = useState('❤️');
  const [optionB, setOptionB] = useState('Money');
  const [emojiB, setEmojiB] = useState('💰');
  const [category, setCategory] = useState<PollCategory>('love');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [shareTarget, setShareTarget] = useState<ThisOrThatPoll | null>(null);
  const [votedMap, setVotedMap] = useState<Record<string, string>>({});

  useEffect(() => {
    let active = true;
    listPolls(false)
      .then((res) => {
        if (active) setPolls(res);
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

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!optionA.trim() || !optionB.trim()) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await createPoll({
        question: `${optionA.trim()} vs ${optionB.trim()}`,
        optionA: optionA.trim(),
        emojiA: emojiA.trim(),
        optionB: optionB.trim(),
        emojiB: emojiB.trim(),
        category,
        isPublic: true,
      });
      setPolls((prev) => [res.poll, ...prev]);
      setShareTarget(res.poll);
      setNotice(
        res.unlocked.length > 0
          ? `Poll live! Badge unlocked: ${res.unlocked.join(', ')}`
          : 'Poll created! Share it with friends to watch votes roll in.'
      );
    } catch (err: unknown) {
      const e2 = err as Error & { migrationRequired?: boolean };
      if (e2.migrationRequired) setMigrationRequired(true);
      setError(e2.message || 'Could not create poll.');
    } finally {
      setBusy(false);
    }
  };

  const handleVote = async (poll: ThisOrThatPoll, optionId: string) => {
    try {
      const res = await voteOnPoll(poll.shareCode, optionId);
      setVotedMap((prev) => ({ ...prev, [poll.id]: res.votedOptionId }));
      setPolls((prev) =>
        prev.map((p) =>
          p.id === poll.id
            ? { ...p, totalVotes: res.totalVotes, options: res.options }
            : p
        )
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit vote.');
    }
  };

  return (
    <AppShell title="This or That">
      <div className="space-y-6">
        <GameIntroCard
          introKey="this_or_that"
          icon={<Zap className="h-5 w-5" aria-hidden="true" />}
        />
        {migrationRequired && <MigrationNotice />}

        {/* Create Poll Form */}
        <form
          onSubmit={(e) => void handleCreate(e)}
          className="rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] p-6 space-y-4"
        >
          <div>
            <h2 className="font-display text-xl font-bold inline-flex items-center gap-2">
              <Zap className="h-5 w-5 text-fuchsia-600 dark:text-fuchsia-400" aria-hidden="true" />
              <span>Create a Poll</span>
            </h2>
            <p className="mt-1 text-sm text-[#5C5570] dark:text-[#A69EC0]">
              Pick a quick starter or invent your own showdown.
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {THIS_OR_THAT_STARTERS.slice(0, 5).map((s) => (
              <button
                key={s.question}
                type="button"
                onClick={() => {
                  setOptionA(s.optionA);
                  setEmojiA(s.emojiA);
                  setOptionB(s.optionB);
                  setEmojiB(s.emojiB);
                  setCategory(s.category);
                }}
                className="h-9 px-3 rounded-xl bg-[#F5F2FB] dark:bg-[#1D182C] text-xs font-semibold hover:bg-violet-100 dark:hover:bg-violet-950/40 transition-colors"
              >
                {s.optionA} vs {s.optionB}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-semibold">Choice 1</span>
              <input
                type="text"
                required
                maxLength={80}
                value={optionA}
                onChange={(e) => setOptionA(e.target.value)}
                className="mt-1 w-full h-12 rounded-2xl border border-[#E7E2F2] dark:border-[#2A2440] bg-[#FAF9FC] dark:bg-[#0F0C18] px-4 text-sm focus:border-violet-600 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold">Choice 2</span>
              <input
                type="text"
                required
                maxLength={80}
                value={optionB}
                onChange={(e) => setOptionB(e.target.value)}
                className="mt-1 w-full h-12 rounded-2xl border border-[#E7E2F2] dark:border-[#2A2440] bg-[#FAF9FC] dark:bg-[#0F0C18] px-4 text-sm focus:border-violet-600 focus:outline-none"
              />
            </label>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {POLL_CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setCategory(c.id)}
                className={`h-8 px-3 rounded-lg text-xs font-semibold ${
                  category === c.id
                    ? 'bg-violet-600 text-white'
                    : 'bg-[#F5F2FB] dark:bg-[#1D182C] text-[#5C5570] dark:text-[#A69EC0]'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>

          {error && <p role="alert" className="text-sm font-medium text-rose-600 dark:text-rose-400">{error}</p>}
          {notice && <p className="text-sm font-medium text-emerald-700 dark:text-emerald-400">{notice}</p>}

          <button
            type="submit"
            disabled={busy}
            className="w-full h-13 rounded-2xl bg-violet-600 hover:bg-violet-700 disabled:opacity-55 text-white text-base font-bold transition-colors"
          >
            {busy ? 'Creating poll...' : 'Launch & Share Poll'}
          </button>
        </form>

        {/* Trending Polls */}
        <section className="space-y-4">
          <h2 className="font-display text-lg font-bold px-1">Trending polls</h2>
          {loading ? (
            <div className="h-32 rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] animate-pulse" />
          ) : polls.length === 0 ? (
            <p className="rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] p-8 text-center text-sm text-[#5C5570] dark:text-[#A69EC0]">
              No live polls yet. Create the very first This or That above!
            </p>
          ) : (
            polls.map((poll) => {
              const hasVoted = Boolean(votedMap[poll.id]);
              return (
                <article
                  key={poll.id}
                  className="rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] p-6 space-y-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs text-[#5C5570] dark:text-[#A69EC0]">
                        @{poll.ownerUsername} · {poll.totalVotes} {poll.totalVotes === 1 ? 'vote' : 'votes'}
                      </p>
                      <h3 className="mt-1 font-display text-lg font-bold">{poll.question}</h3>
                    </div>
                    <button
                      type="button"
                      aria-label={`Share ${poll.question}`}
                      onClick={() => setShareTarget(poll)}
                      className="h-10 px-3.5 rounded-xl border border-[#E7E2F2] dark:border-[#2A2440] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#F3EFF9] dark:hover:bg-[#1F1A2F] shrink-0"
                    >
                      <Share2 className="h-4 w-4" aria-hidden="true" />
                      <span>Share</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {poll.options.map((opt) => {
                      const pct = opt.percentage ?? 0;
                      const picked = votedMap[poll.id] === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => void handleVote(poll, opt.id)}
                          className={`relative overflow-hidden min-h-[60px] rounded-2xl border p-4 text-left transition-colors ${
                            picked
                              ? 'border-violet-600 bg-violet-50 dark:bg-violet-950/40'
                              : 'border-[#E7E2F2] dark:border-[#2A2440] hover:border-violet-400'
                          }`}
                        >
                          {hasVoted && (
                            <motion.div
                              initial={{ scaleX: 0 }}
                              animate={{ scaleX: pct / 100 }}
                              transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                              style={{ transformOrigin: 'left' }}
                              className={`absolute inset-0 ${picked ? 'bg-violet-500/20' : 'bg-[#EAE4F5]/70 dark:bg-[#231D36]'}`}
                            />
                          )}
                          <div className="relative flex items-center justify-between gap-2">
                            <span className="font-semibold text-sm">
                              {opt.emoji ? `${opt.emoji} ` : ''}
                              {opt.label}
                            </span>
                            {hasVoted && (
                              <span className="font-mono text-sm font-bold tabular-nums">{pct}%</span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </article>
              );
            })
          )}
        </section>
      </div>

      {shareTarget && (
        <ShareSheet
          open
          username={profile?.username || shareTarget.ownerUsername}
          shareUrl={`${window.location.origin}/poll/${shareTarget.shareCode}`}
          cardKind="poll"
          subtitle={shareTarget.question}
          onClose={() => setShareTarget(null)}
        />
      )}
    </AppShell>
  );
}
