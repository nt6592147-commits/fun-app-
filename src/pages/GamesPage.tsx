import { Link } from 'react-router-dom';
import {
  CalendarDays,
  Compass,
  Flame,
  HelpCircle,
  MessageSquarePlus,
  Orbit,
  Scale,
  Send,
  Sparkles,
  Star,
  type LucideIcon,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { getEnabledMonthlyGames, type MonthlyGameId } from '../config/monthlyGames';
import { useFeatureFlags } from '../contexts/FeatureFlagsContext';

const RELEASED_GAME_ICONS: Partial<Record<MonthlyGameId, LucideIcon>> = {
  hot_seat: Flame,
  this_or_that: Scale,
  quiz: HelpCircle,
  complete_sentence: MessageSquarePlus,
  rate_me: Star,
  daily_drop: CalendarDays,
  discover: Compass,
};

export function GamesPage() {
  const { flags } = useFeatureFlags();
  const extraLiveGames = getEnabledMonthlyGames(flags).filter((g) => g.id !== 'guess_who');

  const items = [
    {
      to: '/circles/new',
      title: 'Truth or Dare',
      subtitle: 'Spin the bottle with friends in a live room.',
      cta: 'Play',
      icon: Sparkles,
      iconTone: 'bg-pink-500/12 text-pink-600 dark:text-pink-400',
      buttonTone: 'bg-pink-600 hover:bg-pink-500 text-white',
    },
    {
      to: '/dashboard',
      title: 'Anonymous Messages',
      subtitle: 'Share your link and receive honest anonymous whispers.',
      cta: 'Open',
      icon: Send,
      iconTone: 'bg-violet-600/10 text-violet-700 dark:text-violet-400',
      buttonTone: 'bg-violet-600 hover:bg-violet-500 text-white',
    },
    ...extraLiveGames.map((game) => ({
      to: game.appRoute,
      title: game.title,
      subtitle: game.description,
      cta: 'Play',
      icon: RELEASED_GAME_ICONS[game.id] || Sparkles,
      iconTone: 'bg-sky-500/12 text-sky-600 dark:text-sky-400',
      buttonTone: 'bg-violet-600 hover:bg-violet-500 text-white',
    })),
  ];

  return (
    <AppShell
      title="Play"
      wide
      actions={
        <Link
          to="/circles"
          className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl border border-[#E7E2F2] dark:border-[#2A2440] bg-white dark:bg-[#161321] text-sm font-semibold text-[#151326] dark:text-[#F5F3FF] hover:border-violet-400 transition-colors whitespace-nowrap"
        >
          <Orbit className="h-4 w-4 text-violet-600 dark:text-violet-400" aria-hidden="true" />
          <span>My Rooms</span>
        </Link>
      }
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {items.map((item) => {
          const Icon = item.icon;
          const isFeatured = item.to === '/circles/new';
          return (
            <div
              key={item.title}
              className={`rounded-3xl border p-5 flex items-center justify-between gap-4 transition-all ${
                isFeatured
                  ? 'bg-gradient-to-br from-violet-600 via-fuchsia-600 to-pink-500 border-transparent text-white shadow-[0_14px_34px_-18px_rgba(219,39,119,0.5)]'
                  : 'bg-white dark:bg-[#161321] border-[#E7E2F2] dark:border-[#2A2440] hover:border-violet-300 dark:hover:border-violet-500/40 shadow-[0_10px_28px_-22px_rgba(124,58,237,0.28)]'
              }`}
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div
                  className={`h-12 w-12 rounded-2xl flex items-center justify-center shrink-0 ${
                    isFeatured
                      ? 'bg-white/18 border border-white/25 text-white'
                      : item.iconTone
                  }`}
                >
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h2
                    className={`font-display text-base font-bold truncate ${
                      isFeatured ? 'text-white' : 'text-[#151326] dark:text-[#F5F3FF]'
                    }`}
                  >
                    {item.title}
                  </h2>
                  <p
                    className={`text-xs sm:text-sm leading-snug ${
                      isFeatured ? 'text-white/85' : 'text-[#5F5872] dark:text-[#A9A2BD]'
                    }`}
                  >
                    {item.subtitle}
                  </p>
                </div>
              </div>

              <Link
                to={item.to}
                className={`h-10 px-4 rounded-xl text-sm font-bold inline-flex items-center justify-center shrink-0 transition-all active:scale-95 ${
                  isFeatured
                    ? 'bg-white text-violet-700 hover:bg-white/90'
                    : item.buttonTone
                }`}
              >
                {item.cta}
              </Link>
            </div>
          );
        })}
      </div>

      <p className="mt-8 text-center text-xs text-[#6F6882] dark:text-[#9890AE]">
        More games arrive in future Whisper updates.
      </p>
    </AppShell>
  );
}
