import { CheckCircle2, Download } from 'lucide-react';
import { AndroidIcon, AppleIcon } from '../contexts/PWAContext';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface AppInstallShowcaseProps {
  className?: string;
}

/**
 * Whisper install display allowing visitors to install on Android
 * (native one-tap prompt when supported, otherwise Chrome steps) or iOS
 * (Safari Add to Home Screen steps) directly from the site.
 */
export function AppInstallShowcase({ className = '' }: AppInstallShowcaseProps) {
  const { isInstalled, isInstallable, defaultPlatform, installOrGuide, openInstallGuide } =
    usePWAInstall();

  if (isInstalled) {
    return (
      <section
        id="install-app"
        className={`rounded-2xl bg-white dark:bg-[#171524] border border-[#E6E3F0] dark:border-[#2C2842] p-5 flex items-center justify-between gap-4 shadow-xs scroll-mt-20 ${className}`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <img
            src="/pwa-192x192.png"
            alt="Whisper app icon"
            width={40}
            height={40}
            className="h-10 w-10 rounded-xl shrink-0 shadow-xs"
          />
          <div className="min-w-0">
            <h2 className="font-display text-base font-semibold text-[#151326] dark:text-[#F5F3FF]">
              Whisper is installed
            </h2>
            <p className="text-sm text-[#5B5672] dark:text-[#A6A0C2]">
              Running from your home screen.
            </p>
          </div>
        </div>
        <CheckCircle2 className="h-5 w-5 text-emerald-500 shrink-0" aria-hidden="true" />
      </section>
    );
  }

  return (
    <section
      id="install-app"
      aria-labelledby="install-app-heading"
      className={`rounded-2xl bg-white dark:bg-[#171524] border border-[#E6E3F0] dark:border-[#2C2842] p-6 sm:p-7 shadow-xs scroll-mt-20 ${className}`}
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="flex-1 max-w-lg space-y-5">
          <div className="flex items-center gap-3.5">
            <img
              src="/pwa-192x192.png"
              alt="Whisper app icon"
              width={44}
              height={44}
              className="h-11 w-11 rounded-xl shrink-0 shadow-sm"
            />
            <div>
              <h2
                id="install-app-heading"
                className="font-display text-lg sm:text-xl font-bold tracking-tight text-[#151326] dark:text-[#F5F3FF]"
              >
                Get the Whisper App
              </h2>
              <p className="text-sm text-[#5B5672] dark:text-[#A6A0C2]">
                Install straight from your browser — no app store needed.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => void installOrGuide('android')}
              className={`h-12 px-4 rounded-xl text-left flex items-center gap-3 transition-colors ${
                defaultPlatform === 'android'
                  ? 'bg-violet-600 hover:bg-violet-700 text-white shadow-xs'
                  : 'bg-[#F0EEF8] hover:bg-[#E7E3F4] dark:bg-[#201D31] dark:hover:bg-[#28243D] border border-[#E6E3F0] dark:border-[#2C2842] text-[#151326] dark:text-[#F5F3FF]'
              }`}
            >
              <AndroidIcon className="h-5 w-5 shrink-0" />
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block text-[10px] uppercase tracking-wider opacity-80">
                  {isInstallable ? 'One-tap install' : 'Install on'}
                </span>
                <span className="block text-sm font-semibold truncate">Android</span>
              </span>
              <Download className="h-4 w-4 opacity-80 shrink-0" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => openInstallGuide('ios')}
              className={`h-12 px-4 rounded-xl text-left flex items-center gap-3 transition-colors ${
                defaultPlatform === 'ios'
                  ? 'bg-violet-600 hover:bg-violet-700 text-white shadow-xs'
                  : 'bg-[#F0EEF8] hover:bg-[#E7E3F4] dark:bg-[#201D31] dark:hover:bg-[#28243D] border border-[#E6E3F0] dark:border-[#2C2842] text-[#151326] dark:text-[#F5F3FF]'
              }`}
            >
              <AppleIcon className="h-5 w-5 shrink-0" />
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block text-[10px] uppercase tracking-wider opacity-80">
                  Add on Safari
                </span>
                <span className="block text-sm font-semibold truncate">iPhone &amp; iPad</span>
              </span>
              <Download className="h-4 w-4 opacity-80 shrink-0" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Minimal bright phone preview */}
        <div className="hidden sm:flex justify-center lg:justify-end shrink-0" aria-hidden="true">
          <div className="w-[148px] rounded-[1.75rem] border border-[#DFDAEE] dark:border-[#2C2842] bg-[#F0EEF8] dark:bg-[#0F0E17] p-2.5 shadow-sm">
            <div className="mx-auto mb-2.5 h-1 w-10 rounded-full bg-[#CFC9E2] dark:bg-[#2C2842]" />
            <div className="rounded-xl bg-white dark:bg-[#171524] p-3 border border-[#E6E3F0] dark:border-[#2C2842]">
              <div className="grid grid-cols-3 gap-2">
                <div className="aspect-square rounded-lg bg-[#F0EEF8] dark:bg-white/6" />
                <div className="aspect-square rounded-lg bg-pink-100/70 dark:bg-pink-500/10" />
                <div className="aspect-square rounded-lg bg-sky-100/70 dark:bg-sky-500/10" />
                <div className="aspect-square rounded-lg bg-emerald-100/70 dark:bg-emerald-500/10" />
                <div className="flex flex-col items-center">
                  <img
                    src="/pwa-192x192.png"
                    alt=""
                    width={36}
                    height={36}
                    className="w-full aspect-square rounded-lg shadow-xs"
                  />
                  <span className="mt-1 text-[8px] font-semibold text-[#151326] dark:text-[#F5F3FF]">
                    Whisper
                  </span>
                </div>
                <div className="aspect-square rounded-lg bg-[#F0EEF8] dark:bg-white/6" />
                <div className="aspect-square rounded-lg bg-[#F0EEF8]/80 dark:bg-white/5" />
                <div className="aspect-square rounded-lg bg-violet-100/70 dark:bg-violet-500/10" />
                <div className="aspect-square rounded-lg bg-[#F0EEF8]/80 dark:bg-white/5" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
