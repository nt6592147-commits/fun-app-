import { Check, X } from 'lucide-react';
import type { UsernameSuggestionStatus } from '../services/usernameService';

interface UsernameSuggestionChipsProps {
  items: UsernameSuggestionStatus[];
  heading?: string;
  onSelect: (item: UsernameSuggestionStatus) => void;
  maxItems?: number;
}

export function UsernameSuggestionChips({
  items,
  heading = 'Quick picks (tap to use):',
  onSelect,
  maxItems = 8,
}: UsernameSuggestionChipsProps) {
  if (items.length === 0) return null;

  // Put available suggestions first, then checking, then unavailable
  const sorted = [...items]
    .sort((a, b) => {
      const rank = (s: UsernameSuggestionStatus['status']) =>
        s === 'available' ? 0 : s === 'checking' ? 1 : 2;
      return rank(a.status) - rank(b.status);
    })
    .slice(0, maxItems);

  return (
    <div className="mt-3">
      <p className="text-xs font-medium text-[#5C5570] dark:text-[#A69EC0] mb-2">
        {heading}
      </p>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Username suggestions">
        {sorted.map((item) => {
          const isTaken = item.status === 'taken';
          const isAvailable = item.status === 'available';

          return (
            <button
              key={item.handle}
              type="button"
              disabled={isTaken}
              onClick={() => onSelect(item)}
              aria-label={
                isTaken
                  ? `${item.display} is unavailable`
                  : isAvailable
                    ? `Use ${item.display} (available)`
                    : `Try ${item.display}`
              }
              className={`min-h-[40px] px-3.5 rounded-xl border text-sm font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                isAvailable
                  ? 'border-emerald-300 dark:border-emerald-700/80 bg-emerald-50/80 dark:bg-emerald-950/35 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/45'
                  : isTaken
                    ? 'border-[#E7E2F2] dark:border-[#2A2440] bg-[#F6F4FA] dark:bg-[#191624] text-[#9A92AF] dark:text-[#6C6482] line-through cursor-not-allowed opacity-75'
                    : 'border-[#E7E2F2] dark:border-[#2A2440] bg-[#F4F3F8] dark:bg-[#1E1D29] text-[#2A243C] dark:text-[#E5E0F2] hover:border-violet-600 hover:text-violet-700 dark:hover:text-violet-300'
              }`}
            >
              <span>{item.display}</span>
              {isAvailable && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
              {isTaken && <X className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}
