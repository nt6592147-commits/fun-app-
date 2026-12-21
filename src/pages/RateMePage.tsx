import { useEffect, useState, type FormEvent } from 'react';
import { Plus, Share2, ShieldCheck, Star, X } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { GameIntroCard } from '../components/GameIntroCard';
import { MigrationNotice } from '../components/MigrationNotice';
import { ShareSheet } from '../components/ShareSheet';
import { useAuth } from '../contexts/AuthContext';
import { createRatingSession, listMyRatingSessions } from '../services/gamesService';
import type { RatingResponse, RatingSession } from '../types/games';
import { DEFAULT_RATING_CATEGORIES } from '../utils/games';

export function RateMePage() {
  const { profile } = useAuth();
  const [title, setTitle] = useState(`Rate ${profile?.displayName || 'my'} personality`);
  const [categories, setCategories] = useState<string[]>([...DEFAULT_RATING_CATEGORIES]);
  const [customCat, setCustomCat] = useState('');
  const [sessions, setSessions] = useState<Array<RatingSession & { responses?: RatingResponse[] }>>([]);
  const [loading, setLoading] = useState(true);
  const [migrationRequired, setMigrationRequired] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [shareTarget, setShareTarget] = useState<RatingSession | null>(null);

  useEffect(() => {
    let active = true;
    listMyRatingSessions()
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

  const addCategory = () => {
    const clean = customCat.trim().slice(0, 40);
    if (clean.length < 2 || categories.includes(clean) || categories.length >= 8) return;
    setCategories((prev) => [...prev, clean]);
    setCustomCat('');
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (categories.length === 0) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await createRatingSession({
        title: title.trim() || 'Rate my personality',
        categories,
      });
      setSessions((prev) => [{ ...res.session, responses: [] }, ...prev]);
      setShareTarget(res.session);
      setNotice('Rate Me link created! Share it to collect positive 1–10 ratings.');
    } catch (err: unknown) {
      const e2 = err as Error & { migrationRequired?: boolean };
      if (e2.migrationRequired) setMigrationRequired(true);
      setError(e2.message || 'Could not create Rate Me session.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppShell title="Rate Me">
      <div className="space-y-6">
        <GameIntroCard
          introKey="rate_me"
          icon={<Star className="h-5 w-5" aria-hidden="true" />}
        />
        {migrationRequired && <MigrationNotice />}

        <form
          onSubmit={(e) => void handleCreate(e)}
          className="rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] p-6 space-y-4"
        >
          <div>
            <h2 className="font-display text-xl font-bold inline-flex items-center gap-2">
              <Star className="h-5 w-5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              <span>Create a Rate Me challenge</span>
            </h2>
            <p className="mt-1 text-sm text-[#5C5570] dark:text-[#A69EC0]">
              Invite honest 1–10 personality ratings from friends.
            </p>
          </div>

          <label className="block">
            <span className="text-sm font-semibold">Title</span>
            <input
              type="text"
              required
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1.5 w-full h-12 rounded-2xl border border-[#E7E2F2] dark:border-[#2A2440] bg-[#FAF9FC] dark:bg-[#0F0C18] px-4 text-sm focus:border-violet-600 focus:outline-none"
            />
          </label>

          <div className="space-y-2">
            <span className="text-sm font-semibold">Rating categories (1–10 scale)</span>
            <div className="flex flex-wrap gap-2">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategories((prev) => prev.filter((c) => c !== cat))}
                  className="h-9 px-3 rounded-xl bg-[#F5F2FB] dark:bg-[#1D182C] text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <span>{cat}</span>
                  <X className="h-3.5 w-3.5 text-[#5C5570]" />
                </button>
              ))}
            </div>

            {categories.length < 8 && (
              <div className="flex gap-2 pt-1">
                <input
                  type="text"
                  maxLength={40}
                  value={customCat}
                  onChange={(e) => setCustomCat(e.target.value)}
                  placeholder="Add custom trait (e.g. Creativity)"
                  className="flex-1 h-11 rounded-xl border border-[#E7E2F2] dark:border-[#2A2440] bg-[#FAF9FC] dark:bg-[#0F0C18] px-3.5 text-sm focus:border-violet-600 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={addCategory}
                  aria-label="Add category"
                  className="h-11 w-11 rounded-xl border border-[#E7E2F2] dark:border-[#2A2440] inline-flex items-center justify-center hover:bg-[#F3EFF9] dark:hover:bg-[#1F1A2F]"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>

          <p className="text-xs text-[#5C5570] dark:text-[#A69EC0] inline-flex items-start gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" aria-hidden="true" />
            <span>Keep ratings focused on personality, style, and positive vibes — bullying and body-shaming are blocked.</span>
          </p>

          {error && <p role="alert" className="text-sm font-medium text-rose-600 dark:text-rose-400">{error}</p>}
          {notice && <p className="text-sm font-medium text-emerald-700 dark:text-emerald-400">{notice}</p>}

          <button
            type="submit"
            disabled={busy || categories.length === 0}
            className="w-full h-13 rounded-2xl bg-violet-600 hover:bg-violet-700 disabled:opacity-55 text-white text-base font-bold transition-colors"
          >
            {busy ? 'Creating...' : 'Create & Share Rate Me'}
          </button>
        </form>

        <section className="space-y-4">
          <h2 className="font-display text-lg font-bold px-1">Your rating stats</h2>
          {loading ? (
            <div className="h-28 rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] animate-pulse" />
          ) : sessions.length === 0 ? (
            <p className="rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] p-8 text-center text-sm text-[#5C5570] dark:text-[#A69EC0]">
              No Rate Me challenges yet. Launch one above!
            </p>
          ) : (
            sessions.map((s) => (
              <article
                key={s.id}
                className="rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] p-6 space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs text-[#5C5570] dark:text-[#A69EC0]">
                      {s.responseCount} ratings {s.averageOverall ? `· ${s.averageOverall}/10 avg` : ''}
                    </p>
                    <h3 className="mt-1 font-display text-lg font-bold">{s.title}</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShareTarget(s)}
                    className="h-10 px-4 rounded-xl bg-violet-600 text-white text-sm font-semibold inline-flex items-center gap-1.5 shrink-0"
                  >
                    <Share2 className="h-4 w-4" aria-hidden="true" />
                    <span>Share</span>
                  </button>
                </div>

                {s.categoryAverages && Object.keys(s.categoryAverages).length > 0 && (
                  <div className="space-y-2.5 pt-3 border-t border-[#F0ECF7] dark:border-[#231D36]">
                    {Object.entries(s.categoryAverages).map(([cat, avg]) => (
                      <div key={cat} className="space-y-1">
                        <div className="flex justify-between text-xs font-semibold">
                          <span>{cat}</span>
                          <span className="font-mono tabular-nums">{avg}/10</span>
                        </div>
                        <div className="h-2 rounded-full bg-[#EFEAF8] dark:bg-[#231D36] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-emerald-500"
                            style={{ width: `${Math.min(100, (avg / 10) * 100)}%` }}
                          />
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
          shareUrl={`${window.location.origin}/rate/${shareTarget.shareCode}`}
          cardKind="rate_me"
          subtitle={shareTarget.title}
          onClose={() => setShareTarget(null)}
        />
      )}
    </AppShell>
  );
}
