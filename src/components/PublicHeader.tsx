import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { ThemeToggle } from './ThemeToggle';
import { WhisperLogo } from './WhisperLogo';

export function PublicHeader() {
  const { user, authReady } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);

  const authAction = authReady && user
    ? { to: '/dashboard', label: 'Open App' }
    : { to: '/login', label: 'Sign In' };

  return (
    <header className="sticky top-0 z-40 pt-safe bg-[#F7F6FC]/92 dark:bg-[#0F0E17]/92 backdrop-blur-md border-b border-[#E6E3F0] dark:border-[#2C2842]">
      <div className="max-w-6xl mx-auto h-15 px-5 flex items-center justify-between gap-8">
        <Link
          to="/"
          onClick={() => setMenuOpen(false)}
          className="flex items-center gap-2.5 whitespace-nowrap shrink-0"
        >
          <WhisperLogo size={30} className="shadow-xs" />
          <span className="font-display text-lg font-bold tracking-tight text-[#151326] dark:text-[#F5F3FF]">
            Whisper
          </span>
        </Link>

        <nav aria-label="Website navigation" className="hidden md:flex items-center gap-6">
          <a
            href="/#explore"
            className="text-sm font-medium text-[#5B5672] dark:text-[#A6A0C2] hover:text-[#151326] dark:hover:text-[#F5F3FF] transition-colors whitespace-nowrap shrink-0"
          >
            Explore
          </a>
          <a
            href="/#how-it-works"
            className="text-sm font-medium text-[#5B5672] dark:text-[#A6A0C2] hover:text-[#151326] dark:hover:text-[#F5F3FF] transition-colors whitespace-nowrap shrink-0"
          >
            How it works
          </a>
          <a
            href="/#games"
            className="text-sm font-medium text-[#5B5672] dark:text-[#A6A0C2] hover:text-[#151326] dark:hover:text-[#F5F3FF] transition-colors whitespace-nowrap shrink-0"
          >
            Play
          </a>
          <Link
            to="/circles"
            className="text-sm font-medium text-[#5B5672] dark:text-[#A6A0C2] hover:text-[#151326] dark:hover:text-[#F5F3FF] transition-colors whitespace-nowrap shrink-0"
          >
            Circles
          </Link>
        </nav>

        <div className="hidden md:flex items-center gap-3 shrink-0">
          <ThemeToggle compact />
          <Link
            to={authAction.to}
            className="inline-flex items-center justify-center h-9 px-4 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            {authAction.label}
          </Link>
        </div>

        <div className="flex md:hidden items-center gap-2">
          <ThemeToggle compact />
          <button
            type="button"
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((v) => !v)}
            className="h-10 w-10 rounded-xl border border-[#E6E3F0] dark:border-[#2C2842] bg-white dark:bg-[#171524] text-[#151326] dark:text-[#F5F3FF] inline-flex items-center justify-center"
          >
            {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {menuOpen && (
        <div className="md:hidden border-b border-[#E6E3F0] dark:border-[#2C2842] bg-white dark:bg-[#171524] px-5 py-4 space-y-1.5 shadow-sm">
          <a
            href="/#explore"
            onClick={() => setMenuOpen(false)}
            className="h-11 px-3 rounded-xl text-sm font-medium text-[#3D3852] dark:text-[#D5D0EA] hover:bg-[#F0EEF8] dark:hover:bg-white/5 flex items-center"
          >
            Explore
          </a>
          <a
            href="/#how-it-works"
            onClick={() => setMenuOpen(false)}
            className="h-11 px-3 rounded-xl text-sm font-medium text-[#3D3852] dark:text-[#D5D0EA] hover:bg-[#F0EEF8] dark:hover:bg-white/5 flex items-center"
          >
            How it works
          </a>
          <a
            href="/#games"
            onClick={() => setMenuOpen(false)}
            className="h-11 px-3 rounded-xl text-sm font-medium text-[#3D3852] dark:text-[#D5D0EA] hover:bg-[#F0EEF8] dark:hover:bg-white/5 flex items-center"
          >
            Play
          </a>
          <Link
            to="/circles"
            onClick={() => setMenuOpen(false)}
            className="h-11 px-3 rounded-xl text-sm font-medium text-[#3D3852] dark:text-[#D5D0EA] hover:bg-[#F0EEF8] dark:hover:bg-white/5 flex items-center"
          >
            Circles
          </Link>
          <div className="pt-2 border-t border-[#E6E3F0] dark:border-[#2C2842]">
            <Link
              to={authAction.to}
              onClick={() => setMenuOpen(false)}
              className="h-11 w-full rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-sm font-semibold inline-flex items-center justify-center"
            >
              {authAction.label}
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
