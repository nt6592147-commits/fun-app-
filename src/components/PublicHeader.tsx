import { Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

export function PublicHeader() {
  const { user, authReady } = useAuth();

  return (
    <header className="sticky top-0 z-30 h-16 bg-white/95 dark:bg-[#111018]/95 backdrop-blur-sm border-b border-neutral-200 dark:border-neutral-800">
      <div className="max-w-5xl mx-auto h-full px-5 flex items-center justify-between gap-4">
        <Link
          to="/"
          className="font-display text-xl font-bold tracking-tight text-neutral-900 dark:text-white whitespace-nowrap shrink-0"
        >
          Hushdrop
        </Link>

        <div className="flex items-center gap-3 shrink-0">
          {authReady && user ? (
            <Link
              to="/dashboard"
              className="inline-flex items-center justify-center h-11 px-5 rounded-full bg-violet-600 hover:bg-violet-700 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              My messages
            </Link>
          ) : (
            <>
              <Link
                to="/login"
                className="inline-flex items-center justify-center h-11 px-4 rounded-full text-sm font-semibold text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors whitespace-nowrap shrink-0"
              >
                Log in
              </Link>
              <Link
                to="/signup"
                className="inline-flex items-center justify-center h-11 px-5 rounded-full bg-violet-600 hover:bg-violet-700 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                Get started
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
