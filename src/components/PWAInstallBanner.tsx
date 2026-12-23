import { Download, X } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { usePWAInstall } from '../hooks/usePWAInstall';

const HIDDEN_ROUTES = ['/login', '/signup', '/onboarding'];
const APP_NAV_PREFIXES = [
  '/dashboard',
  '/inbox',
  '/messages',
  '/play',
  '/games',
  '/circles',
  '/profile',
  '/settings',
  '/notifications',
  '/admin',
];

/**
 * Polite, non-blocking install prompt respecting a 14-day dismissal cooldown.
 * Hidden automatically when installed in standalone mode, on auth pages,
 * or on the Landing Page (which already displays the Install Whisper button).
 */
export function PWAInstallBanner() {
  const { pathname } = useLocation();
  const { canShowBanner, isInstallable, isIOS, install, openIOSGuide, dismissBanner } =
    usePWAInstall();

  if (!canShowBanner) return null;
  if (pathname === '/' || HIDDEN_ROUTES.some((r) => pathname.startsWith(r))) return null;

  const hasBottomNav = APP_NAV_PREFIXES.some((p) => pathname.startsWith(p));

  const handleAction = () => {
    if (isInstallable) {
      void install();
    } else if (isIOS) {
      openIOSGuide();
    }
  };

  return (
    <aside
      aria-label="Install Whisper"
      className={`fixed ${
        hasBottomNav ? 'bottom-20 md:bottom-5' : 'bottom-5 pb-safe'
      } left-4 right-4 md:left-auto md:right-5 md:w-[360px] z-40 rounded-2xl bg-[#141020]/95 backdrop-blur-md border border-violet-500/35 text-white p-3.5 shadow-2xl animate-hd-pop-in`}
    >
      <div className="flex items-center gap-3">
        <span className="h-10 w-10 rounded-xl hd-gradient-bg flex items-center justify-center font-display font-bold text-base shrink-0">
          H
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold leading-tight">Install Whisper</p>
          <p className="text-xs text-[#C0B6DA] leading-snug">
            {isIOS ? 'Safari · Add to Home Screen' : 'Add to your home screen'}
          </p>
        </div>
        <button
          type="button"
          onClick={handleAction}
          className="h-10 px-3.5 rounded-xl bg-white text-[#120D21] hover:bg-violet-50 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
        >
          <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Install</span>
        </button>
        <button
          type="button"
          onClick={dismissBanner}
          aria-label="Dismiss install suggestion"
          className="h-9 w-9 -mr-1 rounded-xl inline-flex items-center justify-center text-[#A89DC4] hover:text-white hover:bg-white/10 shrink-0"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </aside>
  );
}
