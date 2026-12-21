import { useEffect, useState, type FormEvent } from 'react';
import { Brain, CheckCircle2, Share2, Trophy } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { GameIntroCard } from '../components/GameIntroCard';
import { MigrationNotice } from '../components/MigrationNotice';
import { ShareSheet } from '../components/ShareSheet';
import { useAuth } from '../contexts/AuthContext';
import { createQuiz, listMyQuizzes } from '../services/gamesService';
import type { PersonalityQuiz, QuizAttempt } from '../types/games';
import { QUIZ_TEMPLATES } from '../utils/games';

interface EditableQuestion {
  questionText: string;
  options: string[];
  correctIndex: number;
}

export function PersonalityQuizPage() {
  const { profile } = useAuth();
  const [title, setTitle] = useState(
    `How well do you know ${profile?.displayName || profile?.username || 'me'}?`
  );
  const [showNames, setShowNames] = useState(true);
  const [questions, setQuestions] = useState<EditableQuestion[]>(() =>
    QUIZ_TEMPLATES[0].questions.map((q) => ({
      questionText: q.questionText,
      options: [...q.options],
      correctIndex: 0,
    }))
  );
  const [quizzes, setQuizzes] = useState<Array<PersonalityQuiz & { attempts?: QuizAttempt[] }>>([]);
  const [loading, setLoading] = useState(true);
  const [migrationRequired, setMigrationRequired] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [shareTarget, setShareTarget] = useState<PersonalityQuiz | null>(null);

  useEffect(() => {
    let active = true;
    listMyQuizzes()
      .then((res) => {
        if (active) setQuizzes(res);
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

  const applyTemplate = (templateId: string) => {
    const tpl = QUIZ_TEMPLATES.find((t) => t.id === templateId);
    if (!tpl) return;
    setQuestions(
      tpl.questions.map((q) => ({
        questionText: q.questionText,
        options: [...q.options],
        correctIndex: 0,
      }))
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await createQuiz({
        title: title.trim(),
        showParticipantNames: showNames,
        questions,
      });
      setQuizzes((prev) => [{ ...res.quiz, attempts: [] }, ...prev]);
      setShareTarget(res.quiz);
      setNotice(
        res.unlocked.length > 0
          ? `Quiz live! Badge unlocked: ${res.unlocked.join(', ')}`
          : 'Quiz created! Share the link to see who knows you best.'
      );
    } catch (err: unknown) {
      const e2 = err as Error & { migrationRequired?: boolean };
      if (e2.migrationRequired) setMigrationRequired(true);
      setError(e2.message || 'Could not create quiz.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppShell title="Who Knows Me Better?">
      <div className="space-y-6">
        <GameIntroCard
          introKey="quiz"
          icon={<Brain className="h-5 w-5" aria-hidden="true" />}
        />
        {migrationRequired && <MigrationNotice />}

        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] p-6 space-y-5"
        >
          <div>
            <h2 className="font-display text-xl font-bold inline-flex items-center gap-2">
              <Brain className="h-5 w-5 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
              <span>Build your quiz</span>
            </h2>
            <p className="mt-1 text-sm text-[#5C5570] dark:text-[#A69EC0]">
              Pick the right answer for each question. Answers stay hidden so friends cannot peek.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {QUIZ_TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => applyTemplate(tpl.id)}
                className="h-9 px-3.5 rounded-xl bg-[#F5F2FB] dark:bg-[#1D182C] text-xs font-semibold hover:bg-violet-100 dark:hover:bg-violet-950/40"
              >
                Use: {tpl.label}
              </button>
            ))}
          </div>

          <label className="block">
            <span className="text-sm font-semibold">Quiz title</span>
            <input
              type="text"
              required
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1.5 w-full h-12 rounded-2xl border border-[#E7E2F2] dark:border-[#2A2440] bg-[#FAF9FC] dark:bg-[#0F0C18] px-4 text-sm focus:border-violet-600 focus:outline-none"
            />
          </label>

          <label className="flex items-center justify-between gap-3 cursor-pointer">
            <span className="text-sm font-medium">Show participant names on leaderboard</span>
            <input
              type="checkbox"
              checked={showNames}
              onChange={(e) => setShowNames(e.target.checked)}
              className="accent-violet-600 h-5 w-5"
            />
          </label>

          <div className="space-y-4">
            {questions.map((q, qi) => (
              <div
                key={qi}
                className="rounded-2xl bg-[#FAF9FC] dark:bg-[#100D19] border border-[#E7E2F2] dark:border-[#2A2440] p-4 space-y-3"
              >
                <input
                  type="text"
                  required
                  value={q.questionText}
                  onChange={(e) =>
                    setQuestions((prev) =>
                      prev.map((item, idx) => (idx === qi ? { ...item, questionText: e.target.value } : item))
                    )
                  }
                  className="w-full h-11 rounded-xl border border-[#E7E2F2] dark:border-[#2A2440] bg-white dark:bg-[#161321] px-3.5 text-sm font-semibold focus:border-violet-600 focus:outline-none"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {q.options.map((opt, oi) => {
                    const isCorrect = q.correctIndex === oi;
                    return (
                      <div key={oi} className="flex items-center gap-2">
                        <button
                          type="button"
                          aria-label={`Mark option ${oi + 1} as correct`}
                          onClick={() =>
                            setQuestions((prev) =>
                              prev.map((item, idx) => (idx === qi ? { ...item, correctIndex: oi } : item))
                            )
                          }
                          className={`h-10 w-10 rounded-xl border inline-flex items-center justify-center shrink-0 transition-colors ${
                            isCorrect
                              ? 'border-emerald-600 bg-emerald-600 text-white'
                              : 'border-[#E7E2F2] dark:border-[#2A2440] text-[#8E86A3]'
                          }`}
                        >
                          <CheckCircle2 className="h-4 w-4" />
                        </button>
                        <input
                          type="text"
                          required
                          value={opt}
                          onChange={(e) =>
                            setQuestions((prev) =>
                              prev.map((item, idx) =>
                                idx === qi
                                  ? {
                                      ...item,
                                      options: item.options.map((o, oidx) => (oidx === oi ? e.target.value : o)),
                                    }
                                  : item
                              )
                            )
                          }
                          className="flex-1 min-w-0 h-10 rounded-xl border border-[#E7E2F2] dark:border-[#2A2440] bg-white dark:bg-[#161321] px-3 text-sm focus:border-violet-600 focus:outline-none"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          {error && <p role="alert" className="text-sm font-medium text-rose-600 dark:text-rose-400">{error}</p>}
          {notice && <p className="text-sm font-medium text-emerald-700 dark:text-emerald-400">{notice}</p>}

          <button
            type="submit"
            disabled={busy}
            className="w-full h-13 rounded-2xl bg-violet-600 hover:bg-violet-700 disabled:opacity-55 text-white text-base font-bold transition-colors"
          >
            {busy ? 'Creating quiz...' : 'Publish & Share Quiz'}
          </button>
        </form>

        {/* My Quizzes & Leaderboards */}
        <section className="space-y-4">
          <h2 className="font-display text-lg font-bold px-1">Your quizzes &amp; leaderboards</h2>
          {loading ? (
            <div className="h-28 rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] animate-pulse" />
          ) : quizzes.length === 0 ? (
            <p className="rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] p-8 text-center text-sm text-[#5C5570] dark:text-[#A69EC0]">
              No quizzes yet. Publish your first quiz above!
            </p>
          ) : (
            quizzes.map((qz) => (
              <article
                key={qz.id}
                className="rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] p-6 space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs text-[#5C5570] dark:text-[#A69EC0]">
                      {qz.attemptCount} {qz.attemptCount === 1 ? 'attempt' : 'attempts'}
                    </p>
                    <h3 className="mt-1 font-display text-lg font-bold">{qz.title}</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShareTarget(qz)}
                    className="h-10 px-4 rounded-xl bg-violet-600 text-white text-sm font-semibold inline-flex items-center gap-1.5 shrink-0"
                  >
                    <Share2 className="h-4 w-4" aria-hidden="true" />
                    <span>Share</span>
                  </button>
                </div>

                {(qz.attempts || []).length > 0 && (
                  <div className="space-y-2 pt-3 border-t border-[#F0ECF7] dark:border-[#231D36]">
                    <p className="text-xs font-semibold text-[#5C5570] dark:text-[#A69EC0] inline-flex items-center gap-1.5">
                      <Trophy className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                      <span>Leaderboard</span>
                    </p>
                    {(qz.attempts || [])
                      .slice()
                      .sort((a, b) => b.score - a.score)
                      .map((a, idx) => (
                        <div
                          key={a.id}
                          className="flex items-center justify-between px-4 py-2.5 rounded-xl bg-[#F6F3FB] dark:bg-[#1D182C] text-sm"
                        >
                          <span className="font-semibold">
                            {idx + 1}. {a.participantName}
                          </span>
                          <span className="font-mono font-bold tabular-nums text-violet-700 dark:text-violet-300">
                            {a.score}/{a.totalQuestions}
                          </span>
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
          shareUrl={`${window.location.origin}/quiz/${shareTarget.shareCode}`}
          cardKind="quiz"
          subtitle={shareTarget.title}
          onClose={() => setShareTarget(null)}
        />
      )}
    </AppShell>
  );
}
