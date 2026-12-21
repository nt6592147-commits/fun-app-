import { type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { Gamepad2, Home, Inbox, Orbit, User } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

interface AppShellProps {
  title: string;
  children: ReactNode;
  actions?: ReactNode;
  wide?: boolean;
  fullBleed?: boolean;
}

export function AppShell({ title, children, actions, wide = false, fullBleed = false }: AppShellProps) {
  const { unreadMessagesCount, profile } = useAuth();
  const { pathname } = useLocation();

  const isPlayActive =
    pathname.startsWith('/play') ||
    pathname.startsWith('/games') ||
    pathname.startsWith('/daily-drop') ||
    pathname.startsWith('/discover') ||
    pathname.startsWith('/circles') ||
    pathname.startsWith('/join');

  const navItems = [
    { to: '/dashboard', label: 'Home', icon: Home, count: 0, activeOverride: pathname === '/dashboard' },
    { to: '/inbox', label: 'Inbox', icon: Inbox, count: unreadMessagesCount, activeOverride: pathname.startsWith('/messages') || pathname === '/inbox' },
    { to: '/play', label: 'Play', icon: Gamepad2, count: 0, activeOverride: isPlayActive },
    { to: '/profile', label: 'Profile', icon: User, count: 0, activeOverride: pathname === '/profile' || pathname === '/settings' },
  ];

  const containerClass = fullBleed ? 'max-w-6xl' : wide ? 'max-w-5xl' : 'max-w-3xl';

  return (
    <div className="min-h-screen bg-[#FAF8FF] dark:bg-[#07060B] text-[#120D21] dark:text-[#F6F3FF] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:flex-col w-60 shrink-0 bg-white dark:bg-[#0D0A14] border-r border-[#E5DCF7] dark:border-[#241D36] sticky top-0 h-screen">
        <div className="h-16 px-5 flex items-center justify-between border-b border-[#E5DCF7] dark:border-[#241D36]">
          <Link to="/dashboard" className="flex items-center gap-2.5 whitespace-nowrap">
            <span className="h-8 w-8 rounded-xl hd-gradient-bg flex items-center justify-center text-white font-display font-bold text-sm shadow-sm">
              H
            </span>
            <span className="font-display text-xl font-bold tracking-tight text-[#120D21] dark:text-[#F6F3FF]">
              HushDrop
            </span>
          </Link>
        </div>

        <nav aria-label="Main menu" className="flex-1 p-3 space-y-1 overflow-y-auto">
          {navItems.map(({ to, label, icon: Icon, count, activeOverride }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) => {
                const active = activeOverride !== undefined ? activeOverride : isActive;
                return `h-11 px-3.5 rounded-2xl flex items-center justify-between text-sm font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'hd-gradient-bg text-white shadow-sm shadow-violet-600/20'
                    : 'text-[#4F4668] dark:text-[#B9AFD4] hover:bg-[#F2ECFF] dark:hover:bg-[#191426] hover:text-[#120D21] dark:hover:text-[#F6F3FF]'
                }`;
              }}
            >
              {({ isActive }) => {
                const active = activeOverride !== undefined ? activeOverride : isActive;
                return (
                  <>
                    <span className="flex items-center gap-3">
                      <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                      <span>{label}</span>
                    </span>
                    {count > 0 && (
                      <span
                        className={`font-mono text-xs font-bold tabular-nums ${
                          active ? 'text-white' : 'text-pink-500 dark:text-pink-400'
                        }`}
                      >
                        {count > 99 ? '99+' : count}
                      </span>
                    )}
                  </>
                );
              }}
            </NavLink>
          ))}
        </nav>

        <div className="p-3 border-t border-[#E5DCF7] dark:border-[#241D36]">
          <Link
            to="/circles/new"
            className="h-11 w-full rounded-2xl border border-violet-500/35 dark:border-violet-500/40 bg-violet-500/10 hover:bg-violet-500/20 text-violet-700 dark:text-violet-300 text-sm font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
          >
            <Orbit className="h-4 w-4" aria-hidden="true" />
            <span>Create a Circle</span>
          </Link>
          {profile?.username && (
            <p className="mt-2.5 px-2 text-xs text-[#5D5375] dark:text-[#A89DC4] truncate">
              @{profile.username}
            </p>
          )}
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 h-14 md:h-16 bg-white/90 dark:bg-[#07060B]/88 backdrop-blur-md border-b border-[#E5DCF7] dark:border-[#241D36]">
          <div className={`${containerClass} mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4`}>
            <h1 className="font-display text-xl font-bold tracking-tight truncate">
              {title}
            </h1>
            {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
          </div>
        </header>

        <main className={`flex-1 ${containerClass} w-full mx-auto px-4 sm:px-6 py-5 sm:py-7 pb-24 md:pb-12`}>
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar: Home, Inbox, Play, Profile */}
      <nav
        aria-label="Mobile menu"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 h-16 pb-safe bg-white/95 dark:bg-[#0C0913]/95 backdrop-blur-md border-t border-[#E5DCF7] dark:border-[#241D36] grid grid-cols-4 items-center"
      >
        {navItems.map(({ to, label, icon: Icon, count, activeOverride }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) => {
              const active = activeOverride !== undefined ? activeOverride : isActive;
              return `relative flex flex-col items-center justify-center min-h-[48px] text-[11px] font-semibold transition-colors whitespace-nowrap ${
                active
                  ? 'text-violet-600 dark:text-pink-400'
                  : 'text-[#5D5375] dark:text-[#A89DC4]'
              }`;
            }}
          >
            {({ isActive }) => {
              const active = activeOverride !== undefined ? activeOverride : isActive;
              return (
                <>
                  <span
                    className={`flex items-center justify-center px-3.5 py-1 rounded-full transition-colors ${
                      active ? 'bg-violet-500/15 dark:bg-violet-500/22' : ''
                    }`}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="mt-0.5 leading-none">{label}</span>
                  {count > 0 && (
                    <span className="absolute top-1 right-[20%] font-mono text-[11px] font-bold leading-none text-pink-500 dark:text-pink-400 tabular-nums">
                      {count > 9 ? '9+' : count}
                    </span>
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
