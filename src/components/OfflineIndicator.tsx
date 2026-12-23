import { RefreshCw, WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 md:bottom-5 left-4 right-4 sm:right-auto z-50 inline-flex items-center justify-between sm:justify-start gap-3 rounded-2xl bg-[#1A1328] border border-amber-500/45 text-amber-100 px-4 py-2.5 text-xs sm:text-sm font-medium shadow-xl"
    >
      <span className="inline-flex items-center gap-2 min-w-0">
        <WifiOff className="h-4 w-4 text-amber-400 shrink-0" aria-hidden="true" />
        <span className="truncate">You&rsquo;re offline &mdash; some live features are paused</span>
      </span>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="h-8 px-2.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 text-xs font-semibold inline-flex items-center gap-1 shrink-0 transition-colors"
      >
        <RefreshCw className="h-3 w-3" aria-hidden="true" />
        <span>Retry</span>
      </button>
    </div>
  );
}
