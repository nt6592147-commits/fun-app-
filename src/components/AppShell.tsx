import { type ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Home, MessageCircle, Settings, User } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

interface AppShellProps {
  title: string;
  children: ReactNode;
  actions?: ReactNode;
}

export function AppShell({ title, children, actions }: AppShellProps) {
  const { unreadMessagesCount } = useAuth();

  const navItems = [
    { to: '/dashboard', label: 'Home', icon: Home, count: 0 },
    { to: '/inbox', label: 'Messages', icon: MessageCircle, count: unreadMessagesCount },
    { to: '/profile', label: 'Profile', icon: User, count: 0 },
    { to: '/settings', label: 'Settings', icon: Settings, count: 0 },
  ];

  return (
    <div className="min-h-screen bg-[#F7F7F9] dark:bg-[#0E0D13] text-neutral-900 dark:text-neutral-100 flex">
      {/* Simple Desktop Sidebar (4 items only) */}
      <aside className="hidden md:flex md:flex-col w-60 shrink-0 bg-white dark:bg-[#15141C] border-r border-neutral-200 dark:border-neutral-800 sticky top-0 h-screen">
        <div className="h-16 px-6 flex items-center border-b border-neutral-200 dark:border-neutral-800">
          <Link to="/dashboard" className="font-display text-xl font-bold tracking-tight whitespace-nowrap">
            Hushdrop
          </Link>
        </div>

        <nav aria-label="Main menu" className="flex-1 p-3 space-y-1">
          {navItems.map(({ to, label, icon: Icon, count }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `h-12 px-4 rounded-2xl flex items-center justify-between text-base font-medium transition-colors ${
                  isActive
                    ? 'bg-violet-600 text-white'
                    : 'text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <span className="flex items-center gap-3">
                    <Icon className="h-5 w-5 shrink-0" />
                    <span>{label}</span>
                  </span>
                  {count > 0 && (
                    <span
                      className={`font-mono text-xs font-semibold tabular-nums ${
                        isActive ? 'text-white' : 'text-violet-600 dark:text-violet-400'
                      }`}
                    >
                      {count > 99 ? '99+' : count}
                    </span>
                  )}
                </>
              )}
            </NavLink>
          ))}
        </nav>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 h-14 md:h-16 bg-white/95 dark:bg-[#15141C]/95 backdrop-blur-sm border-b border-neutral-200 dark:border-neutral-800">
          <div className="max-w-3xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
            <h1 className="font-display text-xl font-bold tracking-tight truncate">
              {title}
            </h1>
            {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
          </div>
        </header>

        <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 pb-24 md:pb-12">
          {children}
        </main>
      </div>

      {/* Simple Mobile Bottom Navigation Bar (4 items only, 64px height) */}
      <nav
        aria-label="Mobile menu"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 h-16 pb-safe bg-white dark:bg-[#15141C] border-t border-neutral-200 dark:border-neutral-800 grid grid-cols-4 items-center"
      >
        {navItems.map(({ to, label, icon: Icon, count }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              `relative flex flex-col items-center justify-center min-h-[48px] text-xs font-semibold transition-colors ${
                isActive
                  ? 'text-violet-600 dark:text-violet-400'
                  : 'text-neutral-500 dark:text-neutral-400'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <span
                  className={`flex items-center justify-center px-3 py-1 rounded-full transition-colors ${
                    isActive ? 'bg-violet-100 dark:bg-violet-950/60' : ''
                  }`}
                >
                  <Icon className="h-5 w-5" />
                </span>
                <span className="mt-0.5 leading-none">{label}</span>
                {count > 0 && (
                  <span className="absolute top-1 right-[22%] font-mono text-[11px] font-bold leading-none text-violet-600 dark:text-violet-400 tabular-nums">
                    {count > 9 ? '9+' : count}
                  </span>
                )}
              </>
            )}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
