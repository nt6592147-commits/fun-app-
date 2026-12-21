import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

export function PublicHeader() {
  const { user, authReady } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);

  const authAction = authReady && user
    ? { to: '/dashboard', label: 'Open App' }
    : { to: '/login', label: 'Sign In' };

  return (
    <header className="sticky top-0 z-40 h-16 bg-[#07060B]/90 backdrop-blur-md border-b border-white/10">
      <div className="max-w-6xl mx-auto h-full px-5 flex items-center justify-between gap-4">
        {/* HushDrop logo */}
        <Link
          to="/"
          onClick={() => setMenuOpen(false)}
          className="flex items-center gap-2.5 whitespace-nowrap shrink-0"
        >
          <span className="h-8 w-8 rounded-xl bg-gradient-to-br from-violet-600 via-blue-500 to-pink-500 flex items-center justify-center text-white font-display font-bold text-sm">
            H
          </span>
          <span className="font-display text-xl font-bold tracking-tight text-white">
            HushDrop
          </span>
        </Link>

        {/* Desktop links */}
        <nav aria-label="Website navigation" className="hidden md:flex items-center gap-1">
          <a
            href="/#explore"
            className="h-10 px-4 rounded-xl text-sm font-medium text-white/75 hover:text-white hover:bg-white/6 inline-flex items-center transition-colors whitespace-nowrap"
          >
            Explore
          </a>
          <a
            href="/#games"
            className="h-10 px-4 rounded-xl text-sm font-medium text-white/75 hover:text-white hover:bg-white/6 inline-flex items-center transition-colors whitespace-nowrap"
          >
            Games
          </a>
          <Link
            to="/circles"
            className="h-10 px-4 rounded-xl text-sm font-medium text-white/75 hover:text-white hover:bg-white/6 inline-flex items-center transition-colors whitespace-nowrap"
          >
            Circles
          </Link>
        </nav>

        {/* Single primary auth action */}
        <div className="hidden md:flex items-center shrink-0">
          <Link
            to={authAction.to}
            className="inline-flex items-center justify-center h-10 px-5 rounded-xl bg-gradient-to-r from-violet-600 via-blue-600 to-pink-500 hover:opacity-95 text-white text-sm font-semibold transition-opacity whitespace-nowrap"
          >
            {authAction.label}
          </Link>
        </div>

        {/* Mobile Menu Trigger */}
        <button
          type="button"
          aria-label={menuOpen ? 'Close menu' : 'Open menu'}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((v) => !v)}
          className="md:hidden h-11 w-11 rounded-xl border border-white/12 bg-white/5 text-white inline-flex items-center justify-center"
        >
          {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile Dropdown */}
      {menuOpen && (
        <div className="md:hidden border-b border-white/10 bg-[#0D0A14]/98 backdrop-blur-xl px-5 py-4 space-y-2">
          <a
            href="/#explore"
            onClick={() => setMenuOpen(false)}
            className="h-11 px-4 rounded-xl text-base font-medium text-white/85 hover:text-white hover:bg-white/8 flex items-center"
          >
            Explore
          </a>
          <a
            href="/#games"
            onClick={() => setMenuOpen(false)}
            className="h-11 px-4 rounded-xl text-base font-medium text-white/85 hover:text-white hover:bg-white/8 flex items-center"
          >
            Games
          </a>
          <Link
            to="/circles"
            onClick={() => setMenuOpen(false)}
            className="h-11 px-4 rounded-xl text-base font-medium text-white/85 hover:text-white hover:bg-white/8 flex items-center"
          >
            Circles
          </Link>

          <div className="pt-2 border-t border-white/10">
            <Link
              to={authAction.to}
              onClick={() => setMenuOpen(false)}
              className="h-12 w-full rounded-xl bg-gradient-to-r from-violet-600 via-blue-600 to-pink-500 text-white text-sm font-bold inline-flex items-center justify-center"
            >
              {authAction.label}
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
