import { useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, CheckCircle2, Flag, ShieldCheck, Trophy } from 'lucide-react';
import { PublicHeader } from '../components/PublicHeader';
import { GameReportModal } from '../components/GameReportModal';
import {
  fetchPublicHotSeat,
  fetchPublicPoll,
  fetchPublicQuiz,
  fetchPublicRatingSession,
  fetchPublicSentencePrompt,
  submitHotSeatAnswer,
  submitQuizAttempt,
  submitRatingResponse,
  submitSentenceCompletion,
  voteOnPoll,
} from '../services/gamesService';
import type {
  GameContentType,
  HotSeatSession,
  PersonalityQuiz,
  QuizAttempt,
  RatingSession,
  SentencePrompt,
  ThisOrThatPoll,
} from '../types/games';
import { pickSuccessMessage } from '../utils/successMessages';

function PublicFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-[#FAF9FC] dark:bg-[#0D0B14] text-[#141122] dark:text-[#F4F2FA] flex flex-col">
      <PublicHeader />
      <main className="flex-1 flex items-start sm:items-center justify-center px-5 py-8 sm:py-12">
        <div className="w-full max-w-md space-y-5">{children}</div>
      </main>
    </div>
  );
}

function DoneCard({
  headline,
  subtitle,
  onAgain,
  againLabel,
}: {
  headline: string;
  subtitle: string;
  onAgain?: () => void;
  againLabel?: string;
}) {
  return (
    <div className="text-center py-4 space-y-5 animate-hd-pop-in">
      <div className="mx-auto h-16 w-16 rounded-full bg-emerald-100 dark:bg-emerald-950/55 flex items-center justify-center">
        <CheckCircle2 className="h-9 w-9 text-emerald-600 dark:text-emerald-400" />
      </div>
      <div>
        <h2 className="font-display text-2xl font-bold text-balance">{headline}</h2>
        <p className="mt-2 text-sm text-[#5C5570] dark:text-[#A69EC0]">{subtitle}</p>
      </div>
      <div className="rounded-2xl bg-violet-50 dark:bg-violet-950/40 border border-violet-200/80 dark:border-violet-800/70 p-4 space-y-3">
        <p className="text-sm font-semibold">Create your own challenge</p>
        <Link
          to="/signup"
          className="w-full h-13 rounded-2xl bg-violet-600 hover:bg-violet-700 text-white text-sm font-bold inline-flex items-center justify-center gap-2"
        >
          <span>Get My Link</span>
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
      {onAgain && (
        <button
          type="button"
          onClick={onAgain}
          className="w-full h-12 rounded-2xl border border-[#E7E2F2] dark:border-[#2A2440] text-sm font-semibold"
        >
          {againLabel || 'Send another'}
        </button>
      )}
    </div>
  );
}

function ReportTrigger({ type, id }: { type: GameContentType; id: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mx-auto flex items-center gap-1.5 text-xs text-[#5C5570] dark:text-[#A69EC0] hover:text-rose-600"
      >
        <Flag className="h-3.5 w-3.5" />
        <span>Report inappropriate content</span>
      </button>
      <GameReportModal open={open} contentType={type} contentId={id} onClose={() => setOpen(false)} />
    </>
  );
}

function UnavailableCard({ title, detail }: { title: string; detail?: string }) {
  return (
    <PublicFrame>
      <div className="rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] p-8 text-center space-y-3">
        <h1 className="font-display text-2xl font-bold">{detail ? 'Game unavailable right now' : title}</h1>
        <p className="text-sm text-[#5C5570] dark:text-[#A69EC0] leading-relaxed">
          {detail || 'This link may have expired or been removed.'}
        </p>
        <Link
          to="/signup"
          className="mt-2 inline-flex h-12 px-6 rounded-2xl bg-violet-600 hover:bg-violet-700 text-white text-sm font-bold items-center justify-center transition-colors"
        >
          Create your own
        </Link>
      </div>
    </PublicFrame>
  );
}

function getPublicLoadDetail(err: unknown): string {
  const msg = err instanceof Error ? err.message : '';
  if (/not set up|migration|temporarily unavailable|database/i.test(msg)) {
    return 'This game is still being set up. Please check back in a little while.';
  }
  return '';
}

export function PublicHotSeatPage() {
  const { code = '' } = useParams();
  const [session, setSession] = useState<HotSeatSession | null>(null);
  const [answer, setAnswer] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  const [loadDetail, setLoadDetail] = useState('');

  useEffect(() => {
    fetchPublicHotSeat(code)
      .then((res) => {
        setSession(res);
        setLoadDetail('');
      })
      .catch((err) => {
        setSession(null);
        setLoadDetail(getPublicLoadDetail(err));
      })
      .finally(() => setLoading(false));
  }, [code]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!answer.trim()) return;
    setBusy(true);
    setError('');
    try {
      await submitHotSeatAnswer(code, answer.trim());
      setAnswer('');
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send answer.');
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return <PublicFrame><div className="h-64 rounded-3xl bg-white dark:bg-[#161321] animate-pulse" /></PublicFrame>;
  }
  if (!session) {
    return <UnavailableCard title="Hot Seat not found" detail={loadDetail} />;
  }

  return (
    <PublicFrame>
      <section className="rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] overflow-hidden">
        <div className="bg-rose-600 text-white px-6 py-7 text-center">
          <p className="text-xs font-semibold text-white/85">The Hot Seat · @{session.ownerUsername}</p>
          <h1 className="mt-2 font-display text-2xl font-bold leading-snug">{session.questionText}</h1>
        </div>
        <div className="p-6">
          {done ? (
            <DoneCard
              headline={pickSuccessMessage()}
              subtitle={`Your anonymous answer landed in @${session.ownerUsername}'s Hot Seat.`}
              onAgain={() => setDone(false)}
              againLabel="Answer again"
            />
          ) : (
            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
              <textarea
                rows={4}
                required
                maxLength={500}
                value={answer}
                onChange={(e) => setAnswer(e.target.value)}
                placeholder="Be honest — your identity stays hidden..."
                className="w-full rounded-2xl border-2 border-[#E7E2F2] dark:border-[#2A2440] bg-[#FAF9FC] dark:bg-[#0F0C18] p-4 text-base focus:border-violet-600 focus:outline-none resize-none"
              />
              {error && <p role="alert" className="text-sm text-rose-600">{error}</p>}
              <button
                type="submit"
                disabled={busy}
                className="w-full h-14 rounded-2xl bg-violet-600 hover:bg-violet-700 disabled:opacity-55 text-white text-base font-bold"
              >
                {busy ? 'Sending...' : 'Send Anonymous Answer'}
              </button>
            </form>
          )}
        </div>
      </section>
      <ReportTrigger type="hot_seat_session" id={session.id} />
    </PublicFrame>
  );
}

export function PublicPollPage() {
  const { code = '' } = useParams();
  const [poll, setPoll] = useState<ThisOrThatPoll | null>(null);
  const [votedId, setVotedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [loadDetail, setLoadDetail] = useState('');

  useEffect(() => {
    fetchPublicPoll(code)
      .then((res) => {
        setPoll(res);
        setLoadDetail('');
      })
      .catch((err) => {
        setPoll(null);
        setLoadDetail(getPublicLoadDetail(err));
      })
      .finally(() => setLoading(false));
  }, [code]);

  const handleVote = async (optionId: string) => {
    if (!poll) return;
    setError('');
    try {
      const res = await voteOnPoll(code, optionId);
      setVotedId(res.votedOptionId);
      setPoll({ ...poll, totalVotes: res.totalVotes, options: res.options });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not vote.');
    }
  };

  if (loading) return <PublicFrame><div className="h-64 rounded-3xl bg-white dark:bg-[#161321] animate-pulse" /></PublicFrame>;
  if (!poll) {
    return <UnavailableCard title="Poll not found" detail={loadDetail} />;
  }

  return (
    <PublicFrame>
      <section className="rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] overflow-hidden">
        <div className="bg-fuchsia-600 text-white px-6 py-7 text-center">
          <p className="text-xs font-semibold text-white/85">This or That · @{poll.ownerUsername}</p>
          <h1 className="mt-2 font-display text-2xl font-bold">{poll.question}</h1>
        </div>
        <div className="p-6 space-y-3">
          {poll.options.map((opt) => {
            const pct = opt.percentage ?? 0;
            const active = votedId === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => void handleVote(opt.id)}
                className={`w-full relative overflow-hidden min-h-[68px] rounded-2xl border-2 p-4 text-left transition-colors ${
                  active ? 'border-violet-600' : 'border-[#E7E2F2] dark:border-[#2A2440] hover:border-violet-400'
                }`}
              >
                {votedId && (
                  <motion.div
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: pct / 100 }}
                    transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                    style={{ transformOrigin: 'left' }}
                    className={`absolute inset-0 ${active ? 'bg-violet-500/20' : 'bg-[#EAE4F5]/75 dark:bg-[#231D36]'}`}
                  />
                )}
                <div className="relative flex items-center justify-between gap-3">
                  <span className="font-display text-lg font-bold">
                    {opt.emoji ? `${opt.emoji} ` : ''}
                    {opt.label}
                  </span>
                  {votedId && <span className="font-mono text-base font-bold tabular-nums">{pct}%</span>}
                </div>
              </button>
            );
          })}
          {votedId && (
            <p className="pt-2 text-center text-xs text-[#5C5570] dark:text-[#A69EC0] tabular-nums">
              {poll.totalVotes} total {poll.totalVotes === 1 ? 'vote' : 'votes'} · Your vote is anonymous
            </p>
          )}
          {error && <p role="alert" className="text-sm text-rose-600 text-center">{error}</p>}
          <Link
            to="/signup"
            className="mt-2 w-full h-12 rounded-2xl bg-violet-600 text-white text-sm font-bold inline-flex items-center justify-center gap-2"
          >
            <span>Make your own poll</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>
      <ReportTrigger type="poll" id={poll.id} />
    </PublicFrame>
  );
}

export function PublicSentencePage() {
  const { code = '' } = useParams();
  const [prompt, setPrompt] = useState<SentencePrompt | null>(null);
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  const [loadDetail, setLoadDetail] = useState('');

  useEffect(() => {
    fetchPublicSentencePrompt(code)
      .then((res) => {
        setPrompt(res);
        setLoadDetail('');
      })
      .catch((err) => {
        setPrompt(null);
        setLoadDetail(getPublicLoadDetail(err));
      })
      .finally(() => setLoading(false));
  }, [code]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    setError('');
    try {
      await submitSentenceCompletion(code, text.trim());
      setText('');
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send completion.');
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <PublicFrame><div className="h-64 rounded-3xl bg-white dark:bg-[#161321] animate-pulse" /></PublicFrame>;
  if (!prompt) {
    return <UnavailableCard title="Prompt not found" detail={loadDetail} />;
  }

  return (
    <PublicFrame>
      <section className="rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] overflow-hidden">
        <div className="bg-amber-600 text-white px-6 py-7 text-center">
          <p className="text-xs font-semibold text-white/90">Complete the Sentence · @{prompt.ownerUsername}</p>
          <h1 className="mt-2 font-display text-2xl font-bold">“{prompt.promptText}”</h1>
        </div>
        <div className="p-6">
          {done ? (
            <DoneCard
              headline={pickSuccessMessage()}
              subtitle={`Your completion was delivered anonymously to @${prompt.ownerUsername}.`}
              onAgain={() => setDone(false)}
            />
          ) : (
            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
              <textarea
                rows={3}
                required
                maxLength={300}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Finish the sentence..."
                className="w-full rounded-2xl border-2 border-[#E7E2F2] dark:border-[#2A2440] bg-[#FAF9FC] dark:bg-[#0F0C18] p-4 text-base focus:border-violet-600 focus:outline-none resize-none"
              />
              {error && <p role="alert" className="text-sm text-rose-600">{error}</p>}
              <button
                type="submit"
                disabled={busy}
                className="w-full h-14 rounded-2xl bg-violet-600 text-white text-base font-bold"
              >
                {busy ? 'Sending...' : 'Submit Completion'}
              </button>
            </form>
          )}
        </div>
      </section>
      <ReportTrigger type="sentence_prompt" id={prompt.id} />
    </PublicFrame>
  );
}

export function PublicQuizPage() {
  const { code = '' } = useParams();
  const [quiz, setQuiz] = useState<PersonalityQuiz | null>(null);
  const [leaderboard, setLeaderboard] = useState<QuizAttempt[]>([]);
  const [name, setName] = useState('');
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [result, setResult] = useState<{ score: number; totalQuestions: number; percentage: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [loadDetail, setLoadDetail] = useState('');

  useEffect(() => {
    fetchPublicQuiz(code)
      .then((res) => {
        setQuiz(res.quiz);
        setLeaderboard(res.leaderboard);
        setLoadDetail('');
      })
      .catch((err) => {
        setQuiz(null);
        setLoadDetail(getPublicLoadDetail(err));
      })
      .finally(() => setLoading(false));
  }, [code]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!quiz) return;
    setBusy(true);
    setError('');
    try {
      const payload = quiz.questions
        .filter((q) => answers[q.id])
        .map((q) => ({ questionId: q.id, optionId: answers[q.id] }));
      const attempt = await submitQuizAttempt(code, name.trim() || 'Anonymous Friend', payload);
      setResult(attempt);
      setLeaderboard((prev) =>
        [...prev, { ...attempt, quizId: quiz.id }].sort((a, b) => b.score - a.score)
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not score quiz.');
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <PublicFrame><div className="h-64 rounded-3xl bg-white dark:bg-[#161321] animate-pulse" /></PublicFrame>;
  if (!quiz) {
    return <UnavailableCard title="Quiz not found" detail={loadDetail} />;
  }

  return (
    <PublicFrame>
      <section className="rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] overflow-hidden">
        <div className="bg-indigo-600 text-white px-6 py-7 text-center">
          <p className="text-xs font-semibold text-white/85">Who Knows Me Better? · @{quiz.ownerUsername}</p>
          <h1 className="mt-2 font-display text-2xl font-bold">{quiz.title}</h1>
        </div>
        <div className="p-6 space-y-5">
          {result ? (
            <DoneCard
              headline={`You scored ${result.score}/${result.totalQuestions} (${result.percentage}%)`}
              subtitle={
                result.percentage >= 80
                  ? `You really know @${quiz.ownerUsername}!`
                  : `Nice try! See where you landed on the leaderboard below.`
              }
            />
          ) : (
            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
              {quiz.showParticipantNames && (
                <label className="block">
                  <span className="text-sm font-semibold">Your name (shown on leaderboard)</span>
                  <input
                    type="text"
                    maxLength={40}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your nickname..."
                    className="mt-1.5 w-full h-12 rounded-2xl border border-[#E7E2F2] dark:border-[#2A2440] bg-[#FAF9FC] dark:bg-[#0F0C18] px-4 text-sm focus:border-violet-600 focus:outline-none"
                  />
                </label>
              )}
              {quiz.questions.map((q, qi) => (
                <div key={q.id} className="space-y-2">
                  <p className="text-sm font-bold">
                    {qi + 1}. {q.questionText}
                  </p>
                  <div className="grid grid-cols-1 gap-2">
                    {q.options.map((opt) => {
                      const picked = answers[q.id] === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: opt.id }))}
                          className={`min-h-[48px] px-4 py-2.5 rounded-xl border text-left text-sm font-medium transition-colors ${
                            picked
                              ? 'border-violet-600 bg-violet-50 dark:bg-violet-950/45 text-violet-900 dark:text-violet-200'
                              : 'border-[#E7E2F2] dark:border-[#2A2440]'
                          }`}
                        >
                          {opt.optionText}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
              {error && <p role="alert" className="text-sm text-rose-600">{error}</p>}
              <button
                type="submit"
                disabled={busy || Object.keys(answers).length < quiz.questions.length}
                className="w-full h-14 rounded-2xl bg-violet-600 disabled:opacity-55 text-white text-base font-bold"
              >
                {busy ? 'Scoring...' : 'See My Score'}
              </button>
            </form>
          )}

          {leaderboard.length > 0 && (
            <div className="pt-4 border-t border-[#F0ECF7] dark:border-[#231D36] space-y-2">
              <p className="text-xs font-semibold text-[#5C5570] dark:text-[#A69EC0] inline-flex items-center gap-1.5">
                <Trophy className="h-3.5 w-3.5 text-amber-500" />
                <span>Leaderboard</span>
              </p>
              {leaderboard.slice(0, 8).map((a, idx) => (
                <div key={a.id} className="flex justify-between text-sm px-3.5 py-2 rounded-xl bg-[#F5F2FB] dark:bg-[#1D182C]">
                  <span className="font-medium">{idx + 1}. {a.participantName}</span>
                  <span className="font-mono font-bold tabular-nums">{a.score}/{a.totalQuestions}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
      <ReportTrigger type="quiz" id={quiz.id} />
    </PublicFrame>
  );
}

export function PublicRateMePage() {
  const { code = '' } = useParams();
  const [session, setSession] = useState<RatingSession | null>(null);
  const [scores, setScores] = useState<Record<string, number>>({});
  const [note, setNote] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [avg, setAvg] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [loadDetail, setLoadDetail] = useState('');

  useEffect(() => {
    fetchPublicRatingSession(code)
      .then((res) => {
        setSession(res);
        setLoadDetail('');
        const initial: Record<string, number> = {};
        res.categories.forEach((c) => {
          initial[c] = 8;
        });
        setScores(initial);
      })
      .catch((err) => {
        setSession(null);
        setLoadDetail(getPublicLoadDetail(err));
      })
      .finally(() => setLoading(false));
  }, [code]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await submitRatingResponse(code, scores, note.trim());
      setAvg(res.averageScore);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit rating.');
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <PublicFrame><div className="h-64 rounded-3xl bg-white dark:bg-[#161321] animate-pulse" /></PublicFrame>;
  if (!session) {
    return <UnavailableCard title="Rating link not found" detail={loadDetail} />;
  }

  return (
    <PublicFrame>
      <section className="rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] overflow-hidden">
        <div className="bg-emerald-600 text-white px-6 py-7 text-center">
          <p className="text-xs font-semibold text-white/90">Rate Me · @{session.ownerUsername}</p>
          <h1 className="mt-2 font-display text-2xl font-bold">{session.title}</h1>
        </div>
        <div className="p-6">
          {avg !== null ? (
            <DoneCard
              headline={`Rating sent! (${avg}/10 avg)`}
              subtitle={`Your anonymous rating for @${session.ownerUsername} has been recorded.`}
            />
          ) : (
            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
              {session.categories.map((cat) => (
                <div key={cat} className="space-y-1.5">
                  <div className="flex justify-between text-sm font-semibold">
                    <span>{cat}</span>
                    <span className="font-mono tabular-nums text-violet-700 dark:text-violet-300">
                      {scores[cat] || 8}/10
                    </span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={10}
                    value={scores[cat] || 8}
                    onChange={(e) => setScores((prev) => ({ ...prev, [cat]: Number(e.target.value) }))}
                    className="w-full accent-violet-600"
                  />
                </div>
              ))}
              <textarea
                rows={2}
                maxLength={240}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Optional kind note or tip..."
                className="w-full rounded-2xl border border-[#E7E2F2] dark:border-[#2A2440] bg-[#FAF9FC] dark:bg-[#0F0C18] p-3.5 text-sm focus:border-violet-600 focus:outline-none resize-none"
              />
              <p className="text-xs text-[#5C5570] dark:text-[#A69EC0] inline-flex items-start gap-2">
                <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
                <span>Keep feedback respectful — harassment is blocked.</span>
              </p>
              {error && <p role="alert" className="text-sm text-rose-600">{error}</p>}
              <button
                type="submit"
                disabled={busy}
                className="w-full h-14 rounded-2xl bg-violet-600 text-white text-base font-bold"
              >
                {busy ? 'Submitting...' : 'Submit Anonymous Rating'}
              </button>
            </form>
          )}
        </div>
      </section>
      <ReportTrigger type="rating_session" id={session.id} />
    </PublicFrame>
  );
}
