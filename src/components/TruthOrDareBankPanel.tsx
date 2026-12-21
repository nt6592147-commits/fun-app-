import { useMemo, useState } from 'react';
import { Check, Copy, Shuffle } from 'lucide-react';
import {
  BANK_CATEGORIES,
  countPromptsByType,
  CURATED_TOD_BANK,
  filterPromptBank,
  pickRandomPrompt,
  type CuratedPrompt,
  type PromptBankType,
} from '../utils/truthOrDareBank';
import type { CircleIntensity } from '../types/circles';

interface TruthOrDareBankPanelProps {
  compact?: boolean;
  onSelectPrompt?: (prompt: CuratedPrompt) => void;
}

const TYPE_TABS: { id: 'all' | PromptBankType; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'truth', label: 'Truth' },
  { id: 'dare', label: 'Dare' },
  { id: 'group', label: 'Group' },
];

const INTENSITY_OPTIONS: { id: 'all' | CircleIntensity; label: string }[] = [
  { id: 'all', label: 'Any level' },
  { id: 'mild', label: 'Easy (friendly)' },
  { id: 'spicy', label: 'Bold (funny)' },
  { id: 'extreme', label: 'Wild (still safe)' },
];

const LEVEL_SHORT: Record<CircleIntensity, string> = {
  mild: 'Easy',
  spicy: 'Bold',
  extreme: 'Wild',
};

export function TruthOrDareBankPanel({ compact = false, onSelectPrompt }: TruthOrDareBankPanelProps) {
  const [typeFilter, setTypeFilter] = useState<'all' | PromptBankType>('all');
  const [intensityFilter, setIntensityFilter] = useState<'all' | CircleIntensity>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [spotlightId, setSpotlightId] = useState<string>(CURATED_TOD_BANK[0]?.id || '');
  const [copiedId, setCopiedId] = useState<string>('');

  const typeCounts = useMemo(() => countPromptsByType(CURATED_TOD_BANK), []);

  const filtered = useMemo(
    () =>
      filterPromptBank(CURATED_TOD_BANK, {
        type: typeFilter,
        intensity: intensityFilter,
        category: categoryFilter,
      }),
    [typeFilter, intensityFilter, categoryFilter]
  );

  const spotlight = useMemo(() => {
    const match = filtered.find((p) => p.id === spotlightId);
    return match || filtered[0] || null;
  }, [filtered, spotlightId]);

  const handleShuffle = () => {
    const next = pickRandomPrompt(filtered, spotlight?.id);
    if (next) setSpotlightId(next.id);
  };

  const handleCopy = async (prompt: CuratedPrompt) => {
    try {
      await navigator.clipboard.writeText(prompt.text);
      setCopiedId(prompt.id);
      window.setTimeout(() => setCopiedId(''), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const visibleList = compact ? filtered.slice(0, 6) : filtered;

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold tracking-tight">
            Ready-to-play questions
          </h2>
          <p className="text-sm text-[#5D5375] dark:text-[#A89DC4]">
            Browse Truths, Dares, and Group questions you can use right now with friends.
          </p>
        </div>

        <button
          type="button"
          onClick={handleShuffle}
          disabled={filtered.length === 0}
          className="h-11 px-4 rounded-xl border border-violet-500/40 bg-violet-500/10 hover:bg-violet-500/20 text-violet-700 dark:text-pink-300 text-sm font-semibold inline-flex items-center gap-2 transition-colors disabled:opacity-50"
        >
          <Shuffle className="h-4 w-4" aria-hidden="true" />
          <span>Pick a random one</span>
        </button>
      </div>

      {/* Filters Row */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Filter prompt type"
          className="flex items-center gap-1 p-1 rounded-2xl bg-[#EFEAF8] dark:bg-[#141020] border border-transparent dark:border-[#28203C] self-start overflow-x-auto max-w-full"
        >
          {TYPE_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={typeFilter === tab.id}
              onClick={() => setTypeFilter(tab.id)}
              className={`h-10 px-3.5 rounded-xl text-sm font-semibold whitespace-nowrap tabular-nums transition-colors ${
                typeFilter === tab.id
                  ? 'bg-white dark:bg-[#241B3B] text-[#120D21] dark:text-white shadow-xs'
                  : 'text-[#5D5375] dark:text-[#A89DC4] hover:text-[#120D21] dark:hover:text-white'
              }`}
            >
              {tab.label} ({typeCounts[tab.id]})
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter intensity"
            value={intensityFilter}
            onChange={(e) => setIntensityFilter(e.target.value as 'all' | CircleIntensity)}
            className="h-11 px-3.5 rounded-xl border border-[#E5DCF7] dark:border-[#28203C] bg-white dark:bg-[#110E1A] text-sm"
          >
            {INTENSITY_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="h-11 px-3.5 rounded-xl border border-[#E5DCF7] dark:border-[#28203C] bg-white dark:bg-[#110E1A] text-sm"
          >
            <option value="all">All categories</option>
            {BANK_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Spotlight Card */}
      {spotlight && (
        <div className="rounded-3xl bg-white dark:bg-[#110E1A] border border-violet-500/40 dark:border-pink-500/40 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="space-y-1.5 min-w-0">
            <p className="text-xs font-semibold text-violet-600 dark:text-pink-300 uppercase tracking-wider">
              {spotlight.type} · {spotlight.category} · {LEVEL_SHORT[spotlight.intensity]}
            </p>
            <h3 className="font-display text-xl sm:text-2xl font-bold leading-snug">
              {spotlight.title}
            </h3>
            <p className="text-base text-[#3D3554] dark:text-[#E5DEF5] leading-relaxed">
              {spotlight.text}
            </p>
          </div>

          <div className="flex sm:flex-col gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleCopy(spotlight)}
              className="h-11 px-4 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              {copiedId === spotlight.id ? (
                <>
                  <Check className="h-4 w-4" aria-hidden="true" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" aria-hidden="true" />
                  <span>Copy</span>
                </>
              )}
            </button>
            {onSelectPrompt && (
              <button
                type="button"
                onClick={() => onSelectPrompt(spotlight)}
                className="h-11 px-4 rounded-xl border border-[#E5DCF7] dark:border-[#28203C] text-sm font-semibold whitespace-nowrap hover:bg-[#F2ECFF] dark:hover:bg-[#191426]"
              >
                Use prompt
              </button>
            )}
          </div>
        </div>
      )}

      {/* Curated Prompt Grid */}
      {visibleList.length === 0 ? (
        <div className="rounded-3xl bg-white dark:bg-[#110E1A] border border-[#E5DCF7] dark:border-[#28203C] p-8 text-center space-y-3">
          <p className="text-sm text-[#5D5375] dark:text-[#A89DC4]">
            No prompts match those filters.
          </p>
          <button
            type="button"
            onClick={() => {
              setTypeFilter('all');
              setIntensityFilter('all');
              setCategoryFilter('all');
            }}
            className="h-10 px-4 rounded-xl bg-violet-600 text-white text-sm font-semibold"
          >
            Reset filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {visibleList.map((item) => {
            const isActive = spotlight?.id === item.id;
            return (
              <article
                key={item.id}
                className={`rounded-2xl bg-white dark:bg-[#110E1A] border p-4 sm:p-5 flex flex-col justify-between gap-3 transition-colors ${
                  isActive
                    ? 'border-violet-500/70 dark:border-pink-500/60'
                    : 'border-[#E5DCF7] dark:border-[#28203C]'
                }`}
              >
                <div className="space-y-1.5">
                  <p className="text-[11px] font-medium text-[#5D5375] dark:text-[#A89DC4] capitalize">
                    {item.type} · {item.category} · {LEVEL_SHORT[item.intensity]}
                  </p>
                  <h4 className="font-display text-base font-bold leading-snug">{item.title}</h4>
                  <p className="text-sm text-[#4F4668] dark:text-[#C5BCDD] leading-relaxed">
                    {item.text}
                  </p>
                </div>

                <div className="pt-2.5 border-t border-[#EFEAF8] dark:border-[#211A33] flex items-center justify-between gap-2 text-xs">
                  <span className="text-[#5D5375] dark:text-[#A89DC4] tabular-nums">
                    {item.duration}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSpotlightId(item.id);
                        onSelectPrompt?.(item);
                      }}
                      className="font-semibold text-violet-600 dark:text-pink-400 hover:underline"
                    >
                      {onSelectPrompt ? 'Use this' : 'Preview'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopy(item)}
                      aria-label={`Copy ${item.title}`}
                      className="h-8 px-2.5 rounded-lg border border-[#E5DCF7] dark:border-[#28203C] text-[#5D5375] dark:text-[#A89DC4] hover:text-[#120D21] dark:hover:text-white inline-flex items-center gap-1"
                    >
                      {copiedId === item.id ? (
                        <Check className="h-3.5 w-3.5 text-emerald-500" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {compact && filtered.length > visibleList.length && (
        <p className="text-xs text-[#5D5375] dark:text-[#A89DC4] text-center">
          Showing {visibleList.length} of {filtered.length} questions · Use the filters or tap Pick a random one to see more.
        </p>
      )}
    </section>
  );
}
