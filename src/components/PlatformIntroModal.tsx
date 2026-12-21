import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Gamepad2,
  Inbox,
  Orbit,
  Send,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import {
  hasSeenIntro,
  markIntroSeen,
  shouldAutoStartSkipIntro,
} from '../utils/onboarding';
import { PLATFORM_INTRO_SLIDES } from '../utils/gameGuides';

interface PlatformIntroModalProps {
  /** Force open (e.g. from a "Quick tour" button) regardless of localStorage */
  forceOpen?: boolean;
  /** Disable automatic display on mount (e.g. on marketing pages where user triggers manually) */
  autoOpen?: boolean;
  onClose?: () => void;
}

const SLIDE_ICONS = [Sparkles, Send, Inbox, Gamepad2, Orbit, User];

export function PlatformIntroModal({
  forceOpen = false,
  autoOpen = true,
  onClose,
}: PlatformIntroModalProps) {
  const [open, setOpen] = useState(() => {
    if (forceOpen) return true;
    if (!autoOpen) return false;
    if (typeof window !== 'undefined' && shouldAutoStartSkipIntro(window.location.search)) {
      return false;
    }
    return !hasSeenIntro('platform_tour');
  });
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (forceOpen) {
      setIndex(0);
      setOpen(true);
    }
  }, [forceOpen]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        markIntroSeen('platform_tour');
        setOpen(false);
        onClose?.();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const slide = PLATFORM_INTRO_SLIDES[index];
  const Icon = SLIDE_ICONS[index] || Sparkles;
  const isFirst = index === 0;
  const isLast = index === PLATFORM_INTRO_SLIDES.length - 1;

  const closeTour = () => {
    markIntroSeen('platform_tour');
    setOpen(false);
    setIndex(0);
    onClose?.();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="hd-platform-intro-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
    >
      <div className="w-full max-w-md rounded-3xl bg-[#110E1A] border border-violet-500/35 text-[#F6F3FF] shadow-2xl overflow-hidden">
        {/* Header / Progress */}
        <div className="px-6 pt-5 pb-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 flex-1" aria-label={`Step ${index + 1} of ${PLATFORM_INTRO_SLIDES.length}`}>
            {PLATFORM_INTRO_SLIDES.map((s, i) => (
              <span
                key={s.id}
                className={`h-1.5 flex-1 rounded-full transition-colors ${
                  i <= index
                    ? 'bg-gradient-to-r from-violet-500 to-pink-500'
                    : 'bg-white/12'
                }`}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={closeTour}
            aria-label="Skip introduction"
            className="h-9 w-9 rounded-xl text-[#A89DC4] hover:text-white hover:bg-white/10 inline-flex items-center justify-center shrink-0"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="px-6 py-5 text-center space-y-4">
          <div className="mx-auto h-16 w-16 rounded-2xl bg-gradient-to-br from-violet-600/30 via-blue-500/20 to-pink-500/30 border border-white/15 flex items-center justify-center text-white">
            <Icon className="h-8 w-8" aria-hidden="true" />
          </div>

          <p className="text-xs font-bold uppercase tracking-widest text-pink-300">
            {slide.badge}
          </p>

          <h2
            id="hd-platform-intro-title"
            className="font-display text-2xl font-bold leading-snug tracking-tight"
          >
            {slide.title}
          </h2>

          <p className="text-sm sm:text-base text-[#C0B6DA] leading-relaxed max-w-sm mx-auto">
            {slide.description}
          </p>

          {isFirst && (
            <div className="grid grid-cols-3 gap-2 pt-2">
              {[
                { label: 'Connect', sub: 'Drops & Inbox' },
                { label: 'Play', sub: 'Social games' },
                { label: 'Hang Out', sub: 'Friend Circles' },
              ].map((pillar) => (
                <div
                  key={pillar.label}
                  className="rounded-2xl bg-[#1A1429] border border-white/10 px-2 py-3"
                >
                  <p className="text-xs font-bold text-white">{pillar.label}</p>
                  <p className="mt-0.5 text-[11px] text-[#A89DC4]">{pillar.sub}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer Controls: Skip / Back / Next / Finish */}
        <div className="px-6 pb-6 pt-2 flex items-center justify-between gap-2.5">
          {isFirst ? (
            <button
              type="button"
              onClick={closeTour}
              className="h-11 px-4 rounded-xl text-sm font-semibold text-[#A89DC4] hover:text-white hover:bg-white/8 transition-colors"
            >
              Skip
            </button>
          ) : (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setIndex((i) => Math.max(0, i - 1))}
                className="h-11 px-3.5 rounded-xl border border-white/15 text-sm font-semibold text-white hover:bg-white/10 inline-flex items-center gap-1"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>Back</span>
              </button>
              <button
                type="button"
                onClick={closeTour}
                className="h-11 px-3 rounded-xl text-xs font-semibold text-[#A89DC4] hover:text-white"
              >
                Skip
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              if (isLast) {
                closeTour();
              } else {
                setIndex((i) => Math.min(PLATFORM_INTRO_SLIDES.length - 1, i + 1));
              }
            }}
            className="h-11 px-6 rounded-xl hd-gradient-bg hover:opacity-95 text-white text-sm font-bold inline-flex items-center gap-1.5 transition-opacity"
          >
            <span>{isLast ? 'Finish' : 'Next'}</span>
            {isLast ? (
              <Check className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
