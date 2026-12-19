import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../contexts/ThemeContext';

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === 'dark';

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      className={`inline-flex items-center justify-center gap-2 rounded-xl border border-[#E7E2F2] dark:border-[#2A2440] bg-white dark:bg-[#161321] text-[#141122] dark:text-[#F4F2FA] hover:bg-[#F3EFF9] dark:hover:bg-[#1F1A2F] transition-colors whitespace-nowrap shrink-0 ${
        compact ? 'h-10 w-10' : 'h-10 px-3.5 text-sm font-medium'
      }`}
    >
      {isDark ? <Sun className="h-4 w-4 text-violet-300" /> : <Moon className="h-4 w-4 text-violet-700" />}
      {!compact && <span>{isDark ? 'Light mode' : 'Dark mode'}</span>}
    </button>
  );
}
