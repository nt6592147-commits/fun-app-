import { useState, type ReactNode } from 'react';
import { HelpCircle, Play, Users, X } from 'lucide-react';
import {
  hasSeenIntro,
  markIntroSeen,
  shouldAutoStartSkipIntro,
  type IntroKey,
} from '../utils/onboarding';
import { GAME_GUIDES, type GameGuide } from '../utils/gameGuides';

interface GameIntroCardProps {
  introKey: Exclude<IntroKey, 'platform_tour'>;
  /** Optional custom icon override */
  icon?: ReactNode;
  /** Legacy overrides kept optional so existing callers stay compatible */
  title?: string;
  description?: string;
  steps?: string[];
  actionLabel?: string;
  /** Compact trigger bar alignment when collapsed */
  darkSurface?: boolean;
}

function MiniGuideDiagram({ pattern }: { pattern: GameGuide['visualPattern'] }) {
  if (pattern === 'bottle') {
    return (
      <div
        aria-hidden="true"
        className="flex items-center justify-center gap-3 rounded-2xl bg-[#0B0814] border border-white/10 px-4 py-3 text-xs font-semibold text-white"
      >
        <span className="h-8 w-8 rounded-full border-2 border-violet-400 bg-violet-500/20 flex items-center justify-center">
          A
        </span>
        <span className="flex items-center gap-1.5 text-[11px] text-[#C0B6DA]">
          <span className="w-6 border-t border-dashed border-violet-400/70" />
          <span>🍾</span>
          <span className="w-6 border-t border-dashed border-pink-400/70" />
        </span>
        <span className="h-8 w-8 rounded-full border-2 border-pink-400 bg-pink-500/20 flex items-center justify-center">
          B
        </span>
        <span className="text-[11px] text-[#A89DC4] hidden sm:inline">
          A asks · B answers
        </span>
      </div>
    );
  }
  if (pattern === 'versus') {
    return (
      <div
        aria-hidden="true"
        className="flex items-center justify-center gap-2 rounded-2xl bg-[#0B0814] border border-white/10 px-4 py-2.5 text-xs font-bold text-white"
      >
        <span className="px-3 py-1.5 rounded-xl bg-violet-600/35 border border-violet-400/40">Option A</span>
        <span className="text-[#A89DC4] font-mono text-[11px]">VS</span>
        <span className="px-3 py-1.5 rounded-xl bg-pink-600/35 border border-pink-400/40">Option B</span>
      </div>
    );
  }
  if (pattern === 'rating') {
    return (
      <div
        aria-hidden="true"
        className="flex items-center justify-center gap-1.5 rounded-2xl bg-[#0B0814] border border-white/10 px-4 py-2.5 text-[11px] font-mono text-white"
      >
        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
          <span
            key={n}
            className={`h-6 w-6 rounded-md flex items-center justify-center ${
              n >= 8 ? 'bg-violet-500 text-white font-bold' : 'bg-white/10 text-[#C0B6DA]'
            }`}
          >
            {n}
          </span>
        ))}
      </div>
    );
  }
  return null;
}

export function GameIntroCard({
  introKey,
  icon,
  title,
  description,
  steps,
  actionLabel = 'Start Playing',
  darkSurface = false,
}: GameIntroCardProps) {
  const guide = GAME_GUIDES[introKey];
  const [visible, setVisible] = useState(() => {
    if (typeof window !== 'undefined' && shouldAutoStartSkipIntro(window.location.search)) {
      return false;
    }
    return !hasSeenIntro(introKey);
  });

  const resolvedTitle = title || guide.title;
  const resolvedDescription = description || guide.summary;
  const resolvedSteps = steps && steps.length > 0 ? steps : guide.steps;

  const handleDismiss = () => {
    markIntroSeen(introKey);
    setVisible(false);
  };

  if (!visible) {
    return (
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => setVisible(true)}
          className={`h-9 px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
            darkSurface
              ? 'border-white/15 bg-white/5 hover:bg-white/10 text-[#C8BFE0]'
              : 'border-[#E5DCF7] dark:border-[#28203C] bg-white dark:bg-[#110E1A] hover:bg-[#F2ECFF] dark:hover:bg-[#191426] text-[#4F4668] dark:text-[#C8BFE0]'
          }`}
        >
          <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
          <span>How to Play</span>
        </button>
      </div>
    );
  }

  return (
    <section
      aria-label={`How to Play ${resolvedTitle}`}
      className={`rounded-3xl border p-5 sm:p-6 space-y-4 ${
        darkSurface
          ? 'bg-[#120E1E] border-violet-500/40 text-[#F6F3FF]'
          : 'bg-violet-600/8 dark:bg-[#120E1E] border-violet-500/35 text-[#120D21] dark:text-[#F6F3FF]'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3.5 min-w-0">
          {icon && (
            <div className="h-11 w-11 rounded-2xl bg-violet-600/15 dark:bg-violet-500/20 text-violet-700 dark:text-pink-300 flex items-center justify-center shrink-0">
              {icon}
            </div>
          )}
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-violet-600 dark:text-pink-300">
              How to Play
            </p>
            <h2 className="font-display text-lg sm:text-xl font-bold leading-snug">
              {resolvedTitle}
            </h2>
            <p className={`mt-0.5 text-sm leading-snug ${darkSurface ? 'text-[#C8BFE0]' : 'text-[#4F4668] dark:text-[#C8BFE0]'}`}>
              {resolvedDescription}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Skip Introduction"
          className={`h-9 w-9 rounded-xl inline-flex items-center justify-center shrink-0 ${
            darkSurface ? 'text-[#A89DC4] hover:bg-white/10 hover:text-white' : 'text-[#5D5375] dark:text-[#A89DC4] hover:bg-violet-500/10'
          }`}
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Players needed */}
      <div className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-xl ${
        darkSurface ? 'bg-white/8 text-violet-200' : 'bg-white/75 dark:bg-white/8 text-violet-700 dark:text-violet-200'
      }`}>
        <Users className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{guide.players}</span>
      </div>

      {/* Small visual cue where helpful */}
      <MiniGuideDiagram pattern={guide.visualPattern} />

      {/* Steps */}
      <div className={`grid grid-cols-1 ${resolvedSteps.length === 4 ? 'sm:grid-cols-2 lg:grid-cols-4' : 'sm:grid-cols-3'} gap-2`}>
        {resolvedSteps.map((step, idx) => (
          <div
            key={step}
            className={`rounded-2xl px-3.5 py-2.5 flex items-start gap-2.5 text-sm font-medium ${
              darkSurface
                ? 'bg-[#090710]/85 text-[#EAE4FF] border border-white/8'
                : 'bg-white/80 dark:bg-[#090710]/85 border border-violet-500/15 dark:border-white/8'
            }`}
          >
            <span className="font-mono text-xs font-bold text-violet-600 dark:text-pink-400 pt-0.5 shrink-0">
              {idx + 1}.
            </span>
            <span className="leading-snug">{step}</span>
          </div>
        ))}
      </div>

      {/* Key button guide & round start/end */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 text-xs">
        <div className="space-y-1.5">
          <p className={`font-bold uppercase tracking-wide text-[11px] ${darkSurface ? 'text-[#A89DC4]' : 'text-[#5D5375] dark:text-[#A89DC4]'}`}>
            Buttons
          </p>
          <ul className="space-y-1">
            {guide.buttons.map((b) => (
              <li key={b.label} className={darkSurface ? 'text-[#D7CEEF]' : 'text-[#3D3554] dark:text-[#D7CEEF]'}>
                <span className="font-bold text-violet-700 dark:text-white">{b.label}:</span> {b.purpose}
              </li>
            ))}
          </ul>
        </div>
        <div className="space-y-1">
          <p className={`font-bold uppercase tracking-wide text-[11px] ${darkSurface ? 'text-[#A89DC4]' : 'text-[#5D5375] dark:text-[#A89DC4]'}`}>
            Rounds
          </p>
          <p className={`leading-relaxed ${darkSurface ? 'text-[#D7CEEF]' : 'text-[#3D3554] dark:text-[#D7CEEF]'}`}>
            {guide.roundFlow}
          </p>
        </div>
      </div>

      {/* Start Playing / Skip Introduction */}
      <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-violet-500/20">
        <button
          type="button"
          onClick={handleDismiss}
          className="h-11 px-5 rounded-xl hd-gradient-bg hover:opacity-95 text-white text-sm font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
        >
          <Play className="h-4 w-4" aria-hidden="true" />
          <span>{actionLabel}</span>
        </button>
        <button
          type="button"
          onClick={handleDismiss}
          className={`h-11 px-4 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap ${
            darkSurface
              ? 'text-[#C0B6DA] hover:text-white hover:bg-white/10'
              : 'text-[#5D5375] dark:text-[#C0B6DA] hover:bg-violet-500/10'
          }`}
        >
          Skip Introduction
        </button>
      </div>
    </section>
  );
}
