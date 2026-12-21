import { useEffect, useState, type FormEvent } from 'react';
import { Flag, PenLine, Share2, Trash2 } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { GameIntroCard } from '../components/GameIntroCard';
import { GameReportModal } from '../components/GameReportModal';
import { MigrationNotice } from '../components/MigrationNotice';
import { ShareSheet } from '../components/ShareSheet';
import { useAuth } from '../contexts/AuthContext';
import {
  createSentencePrompt,
  deleteSentenceResponse,
  listMySentencePrompts,
} from '../services/gamesService';
import type { SentenceCategory, SentencePrompt, SentenceResponse } from '../types/games';
import { buildSentenceTemplates, SENTENCE_CATEGORIES } from '../utils/games';

export function CompleteSentencePage() {
  const { profile } = useAuth();
  const templates = buildSentenceTemplates(profile?.displayName || profile?.username || 'Me');
  const [promptText, setPromptText] = useState(templates[0].text);
  const [category, setCategory] = useState<SentenceCategory>('honesty');
  const [prompts, setPrompts] = useState<Array<SentencePrompt & { responses?: SentenceResponse[] }>>([]);
  const [loading, setLoading] = useState(true);
  const [migrationRequired, setMigrationRequired] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [shareTarget, setShareTarget] = useState<SentencePrompt | null>(null);
  const [reportId, setReportId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    listMySentencePrompts()
      .then((res) => {
        if (active) setPrompts(res);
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
    if (!promptText.trim()) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await createSentencePrompt({
        promptText: promptText.trim(),
        category,
        isPublic: true,
      });
      setPrompts((prev) => [{ ...res.prompt, responses: [] }, ...prev]);
      setShareTarget(res.prompt);
      setNotice('Prompt created! Share it so friends can finish the sentence.');
    } catch (err: unknown) {
      const e2 = err as Error & { migrationRequired?: boolean };
      if (e2.migrationRequired) setMigrationRequired(true);
      setError(e2.message || 'Could not create sentence prompt.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (promptId: string, responseId: string) => {
    await deleteSentenceResponse(responseId);
    setPrompts((prev) =>
      prev.map((p) =>
        p.id === promptId
          ? {
              ...p,
              responseCount: Math.max(0, p.responseCount - 1),
              responses: (p.responses || []).filter((r) => r.id !== responseId),
            }
          : p
      )
    );
  };

  return (
    <AppShell title="Complete the Sentence">
      <div className="space-y-6">
        <GameIntroCard
          introKey="complete_sentence"
          icon={<PenLine className="h-5 w-5" aria-hidden="true" />}
        />
        {migrationRequired && <MigrationNotice />}

        <form
          onSubmit={(e) => void handleCreate(e)}
          className="rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] p-6 space-y-4"
        >
          <div>
            <h2 className="font-display text-xl font-bold inline-flex items-center gap-2">
              <PenLine className="h-5 w-5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              <span>Write an incomplete sentence</span>
            </h2>
            <p className="mt-1 text-sm text-[#5C5570] dark:text-[#A69EC0]">
              Pick a playful template or write your own. Friends fill in the blank anonymously.
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {templates.slice(0, 5).map((t) => (
              <button
                key={t.text}
                type="button"
                onClick={() => {
                  setPromptText(t.text);
                  setCategory(t.category);
                }}
                className="text-left text-xs font-medium px-3 py-2 rounded-xl bg-[#F5F2FB] dark:bg-[#1D182C] hover:bg-violet-100 dark:hover:bg-violet-950/40 transition-colors"
              >
                {t.text}
              </button>
            ))}
          </div>

          <textarea
            rows={2}
            required
            maxLength={180}
            value={promptText}
            onChange={(e) => setPromptText(e.target.value)}
            className="w-full rounded-2xl border border-[#E7E2F2] dark:border-[#2A2440] bg-[#FAF9FC] dark:bg-[#0F0C18] px-4 py-3 text-base focus:border-violet-600 focus:outline-none resize-none"
          />

          <div className="flex flex-wrap gap-1.5">
            {SENTENCE_CATEGORIES.map((c) => (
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
            {busy ? 'Creating...' : 'Create & Share Prompt'}
          </button>
        </form>

        <section className="space-y-4">
          <h2 className="font-display text-lg font-bold px-1">Your sentence collections</h2>
          {loading ? (
            <div className="h-28 rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] animate-pulse" />
          ) : prompts.length === 0 ? (
            <p className="rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] p-8 text-center text-sm text-[#5C5570] dark:text-[#A69EC0]">
              No prompts yet. Create one above to see what your friends say!
            </p>
          ) : (
            prompts.map((p) => (
              <article
                key={p.id}
                className="rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] p-6 space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs text-[#5C5570] dark:text-[#A69EC0]">
                      {p.category} · {p.responseCount} replies
                    </p>
                    <h3 className="mt-1 font-display text-lg font-bold">“{p.promptText}”</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShareTarget(p)}
                    className="h-10 px-4 rounded-xl bg-violet-600 text-white text-sm font-semibold inline-flex items-center gap-1.5 shrink-0"
                  >
                    <Share2 className="h-4 w-4" aria-hidden="true" />
                    <span>Share</span>
                  </button>
                </div>

                {(p.responses || []).length === 0 ? (
                  <p className="text-sm text-[#5C5570] dark:text-[#A69EC0]">
                    No completions yet — share your prompt link to collect answers!
                  </p>
                ) : (
                  <div className="space-y-2 pt-3 border-t border-[#F0ECF7] dark:border-[#231D36]">
                    {(p.responses || []).map((r) => (
                      <div
                        key={r.id}
                        className="rounded-2xl bg-[#F6F3FB] dark:bg-[#1D182C] p-4 flex items-center justify-between gap-3"
                      >
                        <p className="text-sm font-medium">{r.completionText}</p>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            aria-label="Report response"
                            onClick={() => setReportId(r.id)}
                            className="h-9 w-9 rounded-lg inline-flex items-center justify-center text-[#5C5570] hover:text-amber-600"
                          >
                            <Flag className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            aria-label="Delete response"
                            onClick={() => void handleDelete(p.id, r.id)}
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
          shareUrl={`${window.location.origin}/sentence/${shareTarget.shareCode}`}
          cardKind="sentence"
          subtitle={shareTarget.promptText}
          onClose={() => setShareTarget(null)}
        />
      )}

      {reportId && (
        <GameReportModal
          open
          contentType="sentence_response"
          contentId={reportId}
          onClose={() => setReportId(null)}
        />
      )}
    </AppShell>
  );
}
