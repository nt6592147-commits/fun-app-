import { RefreshCw, X } from 'lucide-react';
import { usePWAContext } from '../contexts/PWAContext';

/**
 * Quiet update prompt shown only when a new deployed service worker is waiting.
 */
export function PWAUpdateBanner() {
  const { needRefresh, applyUpdate, dismissUpdate } = usePWAContext();

  if (!needRefresh) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 md:bottom-5 left-4 right-4 md:left-auto md:right-5 md:w-[340px] z-50 rounded-2xl bg-[#141020] border border-violet-500/45 text-white p-3.5 shadow-2xl flex items-center gap-3 animate-hd-pop-in"
    >
      <RefreshCw className="h-4 w-4 text-violet-400 shrink-0" aria-hidden="true" />
      <p className="text-xs sm:text-sm font-medium flex-1 min-w-0">
        Update ready for Whisper.
      </p>
      <button
        type="button"
        onClick={() => void applyUpdate()}
        className="h-9 px-3 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold whitespace-nowrap shrink-0 transition-colors"
      >
        Refresh
      </button>
      <button
        type="button"
        onClick={dismissUpdate}
        aria-label="Dismiss update notice"
        className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-[#A89DC4] hover:text-white hover:bg-white/10 shrink-0"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}
