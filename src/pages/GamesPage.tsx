import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Brain,
  Compass,
  Flame,
  HelpCircle,
  Orbit,
  PenLine,
  Star,
  Zap,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { getTimeUntilNextDrop, WEEKLY_DAILY_DROPS } from '../utils/games';
import todBottleArt from '../assets/images/tod_bottle_art_1797793762895.jpg';
import dailyChaosArt from '../assets/images/daily_chaos_art_1797793762904.jpg';

const GAMES = [
  {
    to: '/games/hot-seat',
    title: 'Hot Seat',
    subtitle: 'One player answers questions from the group.',
    icon: Flame,
    cta: 'Start',
  },
  {
    to: '/games/this-or-that',
    title: 'This or That',
    subtitle: 'Choose between two options and compare answers.',
    icon: Zap,
    cta: 'Start',
  },
  {
    to: '/games/quiz',
    title: 'Who Knows Me Better?',
    subtitle: 'Find out which friend knows you best.',
    icon: Brain,
    cta: 'Start',
  },
  {
    to: '/games/sentences',
    title: 'Complete the Sentence',
    subtitle: 'Finish a sentence with your own answer.',
    icon: PenLine,
    cta: 'Start',
  },
  {
    to: '/games/rate-me',
    title: 'Rate Me',
    subtitle: 'Invite friends to rate your vibes from 1 to 10.',
    icon: Star,
    cta: 'Start',
  },
  {
    to: '/inbox',
    title: 'Guess Who?',
    subtitle: 'Guess which friend matches a statement or clue.',
    icon: HelpCircle,
    cta: 'Open',
  },
];

export function GamesPage() {
  const [countdown, setCountdown] = useState(() => getTimeUntilNextDrop());
  const todayDrop = WEEKLY_DAILY_DROPS[new Date().getUTCDay()];

  useEffect(() => {
    const id = window.setInterval(() => setCountdown(getTimeUntilNextDrop()), 1000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <AppShell
      title="Play"
      wide
      actions={
        <Link
          to="/discover"
          className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl border border-[#E5DCF7] dark:border-[#28203C] bg-white dark:bg-[#110E1A] text-sm font-medium hover:bg-[#F2ECFF] dark:hover:bg-[#191426] whitespace-nowrap"
        >
          <Compass className="h-4 w-4 text-violet-600 dark:text-pink-400" aria-hidden="true" />
          <span>Discover</span>
        </Link>
      }
    >
      <div className="space-y-6">
        {/* Featured Truth or Dare + Daily Drop */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <motion.section
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-7 relative overflow-hidden rounded-3xl bg-[#090710] border border-violet-500/35 p-6 sm:p-7 text-white flex flex-col justify-between gap-6 min-h-[220px]"
          >
            <img
              src={todBottleArt}
              alt=""
              aria-hidden="true"
              className="absolute inset-0 h-full w-full object-cover opacity-60 pointer-events-none select-none"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#07060B]/95 via-[#07060B]/55 to-[#07060B]/20 pointer-events-none" />

            <div className="relative z-10 space-y-1.5">
              <p className="text-xs font-semibold text-pink-300">Group room</p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
                Truth or Dare
              </h2>
              <p className="text-sm text-white/85 max-w-md">
                Spin the bottle, ask Truth or Dare, and complete the challenge.
              </p>
            </div>

            <div className="relative z-10 flex flex-wrap gap-2.5">
              <Link
                to="/circles/new"
                className="h-12 px-5 rounded-2xl hd-gradient-bg text-white text-sm font-bold inline-flex items-center gap-2 hover:opacity-95 transition-opacity whitespace-nowrap"
              >
                <Orbit className="h-4 w-4" aria-hidden="true" />
                <span>Create a Circle</span>
              </Link>
              <Link
                to="/circles"
                className="h-12 px-5 rounded-2xl bg-white/12 hover:bg-white/20 backdrop-blur-sm border border-white/20 text-white text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap"
              >
                <span>Join room</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </motion.section>

          <motion.section
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22, delay: 0.04, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-5 relative overflow-hidden rounded-3xl bg-[#0B0814] border border-[#28203C] p-6 sm:p-7 text-white flex flex-col justify-between gap-5 min-h-[220px]"
          >
            <img
              src={dailyChaosArt}
              alt=""
              aria-hidden="true"
              className="absolute inset-0 h-full w-full object-cover opacity-55 pointer-events-none select-none"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#07060B]/95 via-[#07060B]/60 to-[#07060B]/30 pointer-events-none" />

            <div className="relative z-10 space-y-1.5">
              <p className="text-xs font-semibold text-violet-300">Daily Drop</p>
              <h2 className="font-display text-2xl font-bold tracking-tight">
                {todayDrop.title}
              </h2>
              <p className="text-xs font-mono tabular-nums text-white/80">
                {countdown.formatted}
              </p>
            </div>

            <Link
              to="/daily-drop"
              className="relative z-10 h-12 px-5 rounded-2xl bg-white text-[#120D21] hover:bg-violet-50 text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
            >
              <span>Start Game</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </motion.section>
        </div>

        {/* All Games Grid (no duplicates) */}
        <section className="space-y-3">
          <h2 className="font-display text-lg font-bold px-0.5">More games</h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {GAMES.map((card) => {
              const Icon = card.icon;
              return (
                <Link
                  key={card.title}
                  to={card.to}
                  className="rounded-3xl bg-white dark:bg-[#110E1A] border border-[#E5DCF7] dark:border-[#28203C] hover:border-violet-500/60 dark:hover:border-pink-500/50 p-5 flex flex-col justify-between gap-4 transition-colors group"
                >
                  <div className="space-y-2.5">
                    <div className="h-10 w-10 rounded-xl bg-violet-500/12 dark:bg-violet-500/18 text-violet-600 dark:text-pink-400 flex items-center justify-center">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <h3 className="font-display text-base font-bold">{card.title}</h3>
                    <p className="text-sm text-[#5D5375] dark:text-[#B8AFD1] leading-snug">
                      {card.subtitle}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-[#EFEAF8] dark:border-[#211A33] flex items-center justify-between text-sm font-semibold text-violet-600 dark:text-pink-400">
                    <span>{card.cta}</span>
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
