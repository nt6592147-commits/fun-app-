import { type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { Gamepad2, Home, Inbox, MessageSquareHeart, User } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useFeedbackModal } from '../contexts/FeedbackModalContext';

interface AppShellProps {
  title: string;
  children: ReactNode;
  actions?: ReactNode;
  wide?: boolean;
  fullBleed?: boolean;
}

export function AppShell({ title, children, actions, wide = false, fullBleed = false }: AppShellProps) {
  const { unreadMessagesCount } = useAuth();
  const { openFeedbackModal } = useFeedbackModal();
  const { pathname } = useLocation();

  const isPlayActive =
    pathname.startsWith('/play') ||
    pathname.startsWith('/games') ||
    pathname.startsWith('/circles') ||
    pathname.startsWith('/join');

  const navItems = [
    { to: '/dashboard', label: 'Home', icon: Home, count: 0, activeOverride: pathname === '/dashboard' },
    { to: '/inbox', label: 'Inbox', icon: Inbox, count: unreadMessagesCount, activeOverride: pathname.startsWith('/messages') || pathname === '/inbox' },
    { to: '/play', label: 'Play', icon: Gamepad2, count: 0, activeOverride: isPlayActive },
    { to: '/profile', label: 'Profile', icon: User, count: 0, activeOverride: pathname === '/profile' || pathname === '/settings' || pathname === '/notifications' },
  ];

  const containerClass = fullBleed ? 'max-w-5xl' : wide ? 'max-w-4xl' : 'max-w-2xl';

  return (
    <div className="min-h-screen bg-[#F7F6FC] dark:bg-[#0F0E17] text-[#151326] dark:text-[#F5F3FF] flex">
      {/* Desktop Sidebar — strictly 4 primary destinations */}
      <aside className="hidden md:flex md:flex-col w-56 shrink-0 bg-white dark:bg-[#141220] border-r border-[#E6E3F0] dark:border-[#2C2842] sticky top-0 h-screen">
        <div className="h-16 px-5 flex items-center">
          <Link to="/dashboard" className="flex items-center gap-2.5 whitespace-nowrap">
            <img
              src="/icon.svg"
              alt=""
              width={28}
              height={28}
              className="h-7 w-7 rounded-lg shrink-0 shadow-xs"
            />
            <span className="font-display text-lg font-bold tracking-tight text-[#151326] dark:text-[#F5F3FF]">
              Whisper
            </span>
          </Link>
        </div>

        <nav aria-label="Main menu" className="flex-1 px-3 py-2 space-y-1">
          {navItems.map(({ to, label, icon: Icon, count, activeOverride }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) => {
                const active = activeOverride !== undefined ? activeOverride : isActive;
                return `h-10 px-3 rounded-xl flex items-center justify-between text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-violet-100/90 dark:bg-violet-500/18 text-violet-700 dark:text-violet-300 font-semibold'
                    : 'text-[#5B5672] dark:text-[#A6A0C2] hover:bg-[#F0EEF8] dark:hover:bg-[#201D31] hover:text-[#151326] dark:hover:text-[#F5F3FF]'
                }`;
              }}
            >
              {({ isActive }) => {
                const active = activeOverride !== undefined ? activeOverride : isActive;
                return (
                  <>
                    <span className="flex items-center gap-3">
                      <Icon className={`h-[18px] w-[18px] shrink-0 ${active ? 'text-violet-600 dark:text-violet-400' : ''}`} aria-hidden="true" />
                      <span>{label}</span>
                    </span>
                    {count > 0 && (
                      <span className="font-mono text-xs font-semibold tabular-nums text-pink-600 dark:text-pink-400">
                        {count > 99 ? '99+' : count}
                      </span>
                    )}
                  </>
                );
              }}
            </NavLink>
          ))}
        </nav>

        <div className="p-3 border-t border-[#E6E3F0] dark:border-[#2C2842]">
          <button
            type="button"
            onClick={() => openFeedbackModal('bug_report')}
            className="w-full h-9 px-3 rounded-xl flex items-center gap-2.5 text-xs font-medium text-[#5B5672] dark:text-[#A6A0C2] hover:bg-[#F0EEF8] dark:hover:bg-[#201D31] hover:text-[#151326] dark:hover:text-[#F5F3FF] transition-colors whitespace-nowrap"
          >
            <MessageSquareHeart className="h-4 w-4 text-pink-600 dark:text-pink-400 shrink-0" aria-hidden="true" />
            <span>Send feedback</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 pt-safe bg-[#F7F6FC]/92 dark:bg-[#0F0E17]/92 backdrop-blur-md border-b border-[#E6E3F0] dark:border-[#2C2842]">
          <div className={`${containerClass} mx-auto h-14 px-4 sm:px-6 flex items-center justify-between gap-4`}>
            <h1 className="font-display text-lg font-bold tracking-tight truncate">
              {title}
            </h1>
            {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
          </div>
        </header>

        <main className={`flex-1 ${containerClass} w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 pb-24 md:pb-12`}>
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar: Home, Inbox, Play, Profile */}
      <nav
        aria-label="Mobile menu"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 min-h-16 pt-1 pb-safe bg-white/95 dark:bg-[#141220]/95 backdrop-blur-md border-t border-[#E6E3F0] dark:border-[#2C2842] grid grid-cols-4 items-center"
      >
        {navItems.map(({ to, label, icon: Icon, count, activeOverride }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) => {
              const active = activeOverride !== undefined ? activeOverride : isActive;
              return `relative flex flex-col items-center justify-center min-h-[50px] text-[11px] font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'text-violet-600 dark:text-violet-400 font-semibold'
                  : 'text-[#5B5672] dark:text-[#A6A0C2]'
              }`;
            }}
          >
            {({ isActive }) => {
              const active = activeOverride !== undefined ? activeOverride : isActive;
              return (
                <>
                  <Icon className="h-5 w-5" aria-hidden="true" strokeWidth={active ? 2.25 : 1.75} />
                  <span className="mt-1 leading-none">{label}</span>
                  {count > 0 && (
                    <span className="absolute top-1.5 right-[24%] h-2 w-2 rounded-full bg-pink-500" aria-label={`${count} unread`} />
                  )}
                </>
              );
            }}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
