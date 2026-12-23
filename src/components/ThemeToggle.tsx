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
      className={`inline-flex items-center justify-center gap-2 rounded-xl border border-[#E6E3F0] dark:border-[#2C2842] bg-white dark:bg-[#171524] text-[#151326] dark:text-[#F5F3FF] hover:bg-[#F0EEF8] dark:hover:bg-[#201D31] transition-colors whitespace-nowrap shrink-0 ${
        compact ? 'h-10 w-10' : 'h-10 px-3.5 text-sm font-medium'
      }`}
    >
      {isDark ? <Sun className="h-4 w-4 text-amber-300" /> : <Moon className="h-4 w-4 text-violet-600" />}
      {!compact && <span>{isDark ? 'Light mode' : 'Dark mode'}</span>}
    </button>
  );
}
