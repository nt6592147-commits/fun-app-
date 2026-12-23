import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, Brain, Flame, PenLine, Search, Star, Zap } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { MigrationNotice } from '../components/MigrationNotice';
import { fetchDiscoverFeed } from '../services/gamesService';
import type { DiscoverFeed, DiscoverFilterType } from '../types/games';
import {
  DISCOVER_FILTER_CATEGORIES,
  countVisibleDiscoverItems,
  getDiscoverCategoryCount,
  getDiscoverCategoryOption,
  isDiscoverFilterType,
} from '../utils/games';

export function DiscoverPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawType = searchParams.get('type');
  const tab: DiscoverFilterType = isDiscoverFilterType(rawType) ? rawType : 'all';

  const [query, setQuery] = useState('');
  const [feed, setFeed] = useState<DiscoverFeed | null>(null);
  const [knownCounts, setKnownCounts] = useState<Partial<Record<DiscoverFilterType, number>>>({});
  const [loading, setLoading] = useState(true);

  const handleSelectTab = (next: DiscoverFilterType) => {
    const params = new URLSearchParams(searchParams);
    if (next === 'all') {
      params.delete('type');
    } else {
      params.set('type', next);
    }
    setSearchParams(params, { replace: true });
  };

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      setLoading(true);
      fetchDiscoverFeed(query, tab)
        .then((res) => {
          if (!active) return;
          setFeed(res);
          if (!query.trim()) {
            if (tab === 'all') {
              setKnownCounts({
                all: getDiscoverCategoryCount(res, 'all'),
                hot_seat: getDiscoverCategoryCount(res, 'hot_seat'),
                polls: getDiscoverCategoryCount(res, 'polls'),
                quizzes: getDiscoverCategoryCount(res, 'quizzes'),
                sentences: getDiscoverCategoryCount(res, 'sentences'),
                ratings: getDiscoverCategoryCount(res, 'ratings'),
              });
            } else {
              setKnownCounts((prev) => ({
                ...prev,
                [tab]: getDiscoverCategoryCount(res, tab),
              }));
            }
          }
        })
        .catch(() => {
          if (active) {
            setFeed({
              dailyDrop: null,
              hotSeats: [],
              polls: [],
              sentences: [],
              quizzes: [],
              ratings: [],
              activeType: tab,
              migrationRequired: true,
            });
          }
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 180);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [query, tab]);

  const showPolls = tab === 'all' || tab === 'polls';
  const showHotSeats = tab === 'all' || tab === 'hot_seat';
  const showQuizzes = tab === 'all' || tab === 'quizzes';
  const showSentences = tab === 'all' || tab === 'sentences';
  const showRatings = tab === 'all' || tab === 'ratings';

  const activeCategory = getDiscoverCategoryOption(tab);
  const visibleCount = countVisibleDiscoverItems(feed, tab);
  const hasVisibleGames = visibleCount > 0;
  const hasActiveFilter = tab !== 'all' || query.trim().length > 0;

  return (
    <AppShell title="Discover" wide>
      <div className="space-y-6">
        {/* Search & Category Tabs */}
        <section className="space-y-3">
          <div className="relative">
            <Search className="h-5 w-5 text-[#7A718E] absolute left-4 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search polls, Hot Seat questions, quizzes..."
              aria-label="Search public games"
              className="w-full h-13 pl-12 pr-4 rounded-2xl border border-[#E7E2F2] dark:border-[#2A2440] bg-white dark:bg-[#161321] text-base focus:border-violet-600 focus:outline-none"
            />
          </div>

          <div
            role="tablist"
            aria-label="Filter trending games by type"
            className="flex items-center gap-2 overflow-x-auto pb-1"
          >
            {DISCOVER_FILTER_CATEGORIES.map((category) => {
              const selected = tab === category.id;
              const count = !query.trim() ? knownCounts[category.id] : undefined;
              return (
                <button
                  key={category.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => handleSelectTab(category.id)}
                  className={`min-h-[44px] px-4 rounded-xl text-sm font-semibold whitespace-nowrap shrink-0 inline-flex items-center gap-2 transition-colors ${
                    selected
                      ? 'bg-violet-600 text-white'
                      : 'bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] text-[#5C5570] dark:text-[#A69EC0] hover:bg-[#F3EFF9] dark:hover:bg-[#1F1A2F]'
                  }`}
                >
                  <span>{category.label}</span>
                  {typeof count === 'number' && count > 0 && (
                    <span
                      className={`font-mono text-xs tabular-nums ${
                        selected ? 'text-white/85' : 'text-[#7A718E] dark:text-[#968DB3]'
                      }`}
                    >
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </section>

        {feed?.migrationRequired && <MigrationNotice />}

        {/* Daily Whisper Spotlight */}
        {feed?.dailyDrop && tab === 'all' && (
          <Link
            to="/daily-drop"
            className="block rounded-3xl bg-violet-600 text-white p-6 hover:bg-violet-700 transition-colors"
          >
            <p className="text-xs font-semibold text-white/85">Daily Whisper · Today</p>
            <h2 className="mt-1 font-display text-2xl font-bold">{feed.dailyDrop.title}</h2>
            <p className="mt-1 text-sm text-white/90">{feed.dailyDrop.promptText}</p>
          </Link>
        )}

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-36 rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] animate-pulse"
              />
            ))}
          </div>
        ) : !hasVisibleGames ? (
          <div className="rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] p-10 text-center space-y-4">
            <h2 className="font-display text-xl font-bold">
              {query.trim() ? 'No matching games found' : activeCategory.emptyTitle}
            </h2>
            <p className="text-sm text-[#5C5570] dark:text-[#A69EC0] max-w-md mx-auto">
              {query.trim()
                ? `No public ${tab === 'all' ? 'games' : activeCategory.label} matched “${query.trim()}”.`
                : activeCategory.emptyDescription}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <Link
                to={activeCategory.createRoute}
                className="inline-flex items-center gap-2 h-12 px-6 rounded-2xl bg-violet-600 hover:bg-violet-700 text-white text-sm font-bold transition-colors"
              >
                <span>{activeCategory.createLabel}</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              {hasActiveFilter && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    handleSelectTab('all');
                  }}
                  className="inline-flex items-center justify-center h-12 px-5 rounded-2xl border border-[#E7E2F2] dark:border-[#2A2440] text-sm font-semibold hover:bg-[#F3EFF9] dark:hover:bg-[#1F1A2F] transition-colors"
                >
                  Show all games
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-8">
            {showPolls && (feed?.polls.length || 0) > 0 && (
              <section className="space-y-3">
                <h2 className="font-display text-lg font-bold inline-flex items-center gap-2">
                  <Zap className="h-5 w-5 text-fuchsia-600 dark:text-fuchsia-400" />
                  <span>Popular This or That</span>
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {feed!.polls.map((poll) => (
                    <Link
                      key={poll.id}
                      to={`/poll/${poll.shareCode}`}
                      className="rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] hover:border-violet-400 p-5 space-y-3 transition-colors"
                    >
                      <p className="text-xs text-[#5C5570] dark:text-[#A69EC0]">
                        @{poll.ownerUsername} · {poll.totalVotes} votes
                      </p>
                      <h3 className="font-display text-lg font-bold">{poll.question}</h3>
                      <div className="grid grid-cols-2 gap-2 text-xs font-semibold">
                        {poll.options.map((opt) => (
                          <div key={opt.id} className="rounded-xl bg-[#F5F2FB] dark:bg-[#1D182C] px-3 py-2.5 truncate">
                            {opt.emoji} {opt.label}
                          </div>
                        ))}
                      </div>
                    </Link>
                  ))}
                </div>
              </section>
            )}

            {showHotSeats && (feed?.hotSeats.length || 0) > 0 && (
              <section className="space-y-3">
                <h2 className="font-display text-lg font-bold inline-flex items-center gap-2">
                  <Flame className="h-5 w-5 text-rose-600 dark:text-rose-400" />
                  <span>Hot Seat Questions</span>
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {feed!.hotSeats.map((hs) => (
                    <Link
                      key={hs.id}
                      to={`/hot-seat/${hs.shareCode}`}
                      className="rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] hover:border-violet-400 p-5 space-y-2 transition-colors"
                    >
                      <p className="text-xs text-[#5C5570] dark:text-[#A69EC0]">
                        @{hs.ownerUsername} · {hs.category} · {hs.answerCount} answers
                      </p>
                      <h3 className="font-display text-lg font-bold">{hs.questionText}</h3>
                    </Link>
                  ))}
                </div>
              </section>
            )}

            {showQuizzes && (feed?.quizzes.length || 0) > 0 && (
              <section className="space-y-3">
                <h2 className="font-display text-lg font-bold inline-flex items-center gap-2">
                  <Brain className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
                  <span>Featured Quizzes</span>
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {feed!.quizzes.map((qz) => (
                    <Link
                      key={qz.id}
                      to={`/quiz/${qz.shareCode}`}
                      className="rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] hover:border-violet-400 p-5 space-y-2 transition-colors"
                    >
                      <p className="text-xs text-[#5C5570] dark:text-[#A69EC0]">
                        @{qz.ownerUsername} · {qz.attemptCount} attempts
                      </p>
                      <h3 className="font-display text-lg font-bold">{qz.title}</h3>
                    </Link>
                  ))}
                </div>
              </section>
            )}

            {showSentences && (feed?.sentences.length || 0) > 0 && (
              <section className="space-y-3">
                <h2 className="font-display text-lg font-bold inline-flex items-center gap-2">
                  <PenLine className="h-5 w-5 text-amber-600 dark:text-amber-400" />
                  <span>Complete the Sentence</span>
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {feed!.sentences.map((s) => (
                    <Link
                      key={s.id}
                      to={`/sentence/${s.shareCode}`}
                      className="rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] hover:border-violet-400 p-5 space-y-2 transition-colors"
                    >
                      <p className="text-xs text-[#5C5570] dark:text-[#A69EC0]">
                        @{s.ownerUsername} · {s.responseCount} replies
                      </p>
                      <h3 className="font-display text-lg font-bold">{s.promptText}</h3>
                    </Link>
                  ))}
                </div>
              </section>
            )}

            {showRatings && (feed?.ratings.length || 0) > 0 && (
              <section className="space-y-3">
                <h2 className="font-display text-lg font-bold inline-flex items-center gap-2">
                  <Star className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                  <span>Rate Me</span>
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {feed!.ratings.map((rt) => (
                    <Link
                      key={rt.id}
                      to={`/rate/${rt.shareCode}`}
                      className="rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] hover:border-violet-400 p-5 space-y-2 transition-colors"
                    >
                      <p className="text-xs text-[#5C5570] dark:text-[#A69EC0]">
                        @{rt.ownerUsername} · {rt.responseCount} ratings
                      </p>
                      <h3 className="font-display text-lg font-bold">{rt.title}</h3>
                    </Link>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}
