import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, ChevronDown, Download, Share } from 'lucide-react';
import { AndroidIcon, AppleIcon, WindowsIcon } from '../contexts/PWAContext';
import { usePWAInstall } from '../hooks/usePWAInstall';
import {
  getInstallButtonMode,
  getInstallPlatformLabel,
  type InstallPlatform,
} from '../utils/pwa';

interface PWAInstallButtonProps {
  className?: string;
  variant?: 'primary' | 'subtle' | 'card' | 'header';
  showInstalledState?: boolean;
  label?: string;
  alwaysShowGuide?: boolean;
}

function PlatformIcon({
  platform,
  className = 'h-3.5 w-3.5 shrink-0',
}: {
  platform: InstallPlatform;
  className?: string;
}) {
  if (platform === 'ios') return <AppleIcon className={className} />;
  if (platform === 'windows') return <WindowsIcon className={className} />;
  return <AndroidIcon className={className} />;
}

export function PWAInstallButton({
  className = '',
  variant = 'primary',
  showInstalledState = false,
  label = 'Install Whisper',
  alwaysShowGuide = true,
}: PWAInstallButtonProps) {
  const [expanded, setExpanded] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const {
    isInstallable,
    isInstalled,
    isIOS,
    defaultPlatform,
    installOrGuide,
    openInstallGuide,
  } = usePWAInstall();

  const rawMode = getInstallButtonMode({
    isInstalled,
    canPrompt: isInstallable,
    isIos: isIOS,
  });

  useEffect(() => {
    if (!expanded || variant !== 'header') return;
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setExpanded(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExpanded(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [expanded, variant]);

  if (isInstalled) {
    if (showInstalledState) {
      return (
        <span className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-600 dark:text-emerald-400">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Installed on this device</span>
        </span>
      );
    }
    return null;
  }

  if (rawMode === 'hidden' && !alwaysShowGuide) {
    return null;
  }

  const detectedLabel = getInstallPlatformLabel(defaultPlatform);
  const isIosGuide = rawMode === 'ios';
  const displayLabel = isIosGuide ? 'Add to Home Screen' : label;
  const Icon = isIosGuide ? Share : Download;

  const handlePlatformSelect = (platform: InstallPlatform) => {
    setExpanded(false);
    if (platform === 'ios') {
      openInstallGuide('ios');
    } else {
      void installOrGuide(platform);
    }
  };

  const handleClick = () => {
    void installOrGuide(defaultPlatform);
  };

  if (variant === 'header') {
    const primaryActionLabel =
      defaultPlatform === 'ios'
        ? 'Add to iPhone / iPad'
        : defaultPlatform === 'windows'
          ? 'Download for Windows'
          : 'Download for Android';

    const otherPlatforms = (['android', 'ios', 'windows'] as InstallPlatform[]).filter(
      (p) => p !== defaultPlatform
    );

    return (
      <div ref={menuRef} className={`relative ${className}`}>
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          aria-haspopup="menu"
          aria-label={`Get Whisper app (${detectedLabel} detected)`}
          className="h-9 px-3 rounded-xl border border-violet-200 dark:border-violet-500/35 bg-white dark:bg-[#161321] hover:bg-violet-50 dark:hover:bg-[#1F1A30] text-violet-700 dark:text-violet-300 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shadow-xs"
        >
          <PlatformIcon platform={defaultPlatform} className="h-3.5 w-3.5 shrink-0" />
          <span>Install</span>
          <ChevronDown
            className={`h-3.5 w-3.5 shrink-0 transition-transform duration-200 ${
              expanded ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
        </button>

        {expanded && (
          <div
            role="menu"
            aria-label="Install Whisper"
            className="absolute right-0 top-11 z-40 w-64 rounded-2xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] shadow-xl p-2 space-y-2"
          >
            <div className="px-2 pt-1 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <img
                  src="/icon.svg"
                  alt=""
                  width={24}
                  height={24}
                  className="h-6 w-6 rounded-md shrink-0"
                />
                <span className="text-xs font-bold text-[#151326] dark:text-[#F5F3FF] truncate">
                  Get Whisper App
                </span>
              </div>
              <span className="text-[10px] font-semibold uppercase tracking-wide text-violet-600 dark:text-violet-400 shrink-0">
                {detectedLabel}
              </span>
            </div>

            <button
              type="button"
              role="menuitem"
              onClick={() => handlePlatformSelect(defaultPlatform)}
              className="w-full h-10 px-3 rounded-xl bg-gradient-to-r from-violet-600 to-pink-500 hover:brightness-110 text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition-all"
            >
              <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{primaryActionLabel}</span>
            </button>

            <div className="pt-1 border-t border-[#EFEAF8] dark:border-[#241E38]">
              <p className="px-2 pb-1 text-[10px] font-medium uppercase tracking-wide text-[#7A728F] dark:text-[#9890AE]">
                Other devices
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                {otherPlatforms.map((platform) => (
                  <button
                    key={platform}
                    type="button"
                    role="menuitem"
                    onClick={() => handlePlatformSelect(platform)}
                    className="h-8 px-2.5 rounded-lg border border-[#E7E2F2] dark:border-[#2A2440] bg-[#FAF8FE] dark:bg-[#1C172C] hover:bg-[#F0EBF9] dark:hover:bg-[#241E36] text-[#151326] dark:text-[#F5F3FF] text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    <PlatformIcon platform={platform} className="h-3 w-3 shrink-0" />
                    <span>{getInstallPlatformLabel(platform)}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (variant === 'card') {
    const panelId = 'whisper-install-dropdown';
    return (
      <div
        className={`rounded-2xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] overflow-hidden shadow-[0_8px_22px_-18px_rgba(124,58,237,0.28)] ${className}`}
      >
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          aria-controls={panelId}
          className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2.5 text-left hover:bg-[#F9F7FD] dark:hover:bg-[#1C172B] transition-colors"
        >
          <span className="flex items-center gap-2.5 min-w-0">
            <img
              src="/pwa-192x192.png"
              alt=""
              width={28}
              height={28}
              className="h-7 w-7 rounded-lg shrink-0 ring-1 ring-black/5 dark:ring-white/10"
            />
            <span className="text-xs sm:text-sm font-semibold text-[#151326] dark:text-[#F5F3FF] truncate">
              Get the Whisper App
            </span>
          </span>
          <span className="inline-flex items-center gap-1 text-xs font-bold text-violet-600 dark:text-violet-400 shrink-0">
            <span>Install</span>
            <ChevronDown
              className={`h-4 w-4 transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`}
              aria-hidden="true"
            />
          </span>
        </button>

        {expanded && (
          <div
            id={panelId}
            className="px-3.5 pb-3 pt-2 border-t border-[#EFEAF8] dark:border-[#241E38] bg-[#FAF8FE] dark:bg-[#13101D] space-y-2.5"
          >
            <p className="text-xs text-[#6F6882] dark:text-[#9890AE]">
              Detected device: <strong className="text-[#151326] dark:text-[#F5F3FF]">{detectedLabel}</strong>
            </p>
            <div className="grid grid-cols-3 gap-2">
              {(['android', 'ios', 'windows'] as InstallPlatform[]).map((platform) => {
                const isDetected = platform === defaultPlatform;
                return (
                  <button
                    key={platform}
                    type="button"
                    onClick={() => handlePlatformSelect(platform)}
                    className={`h-9 px-2.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                      isDetected
                        ? 'bg-violet-600 hover:bg-violet-500 text-white'
                        : 'border border-[#DDD5EC] dark:border-[#2F2847] bg-white dark:bg-[#1C172C] hover:bg-[#F3EFFA] dark:hover:bg-[#241E36] text-[#151326] dark:text-[#F5F3FF]'
                    }`}
                  >
                    <PlatformIcon platform={platform} className="h-3.5 w-3.5 shrink-0" />
                    <span>{getInstallPlatformLabel(platform)}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  }

  if (variant === 'subtle') {
    return (
      <button
        type="button"
        onClick={handleClick}
        className={`inline-flex items-center justify-center gap-2 h-11 px-4 rounded-xl border border-[#E6E3F0] dark:border-[#2C2842] bg-white dark:bg-[#171524] hover:bg-[#F0EEF8] dark:hover:bg-[#201D31] text-[#151326] dark:text-[#F5F3FF] text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${className}`}
      >
        <Icon className="h-4 w-4 shrink-0 text-violet-600 dark:text-violet-400" aria-hidden="true" />
        <span>{displayLabel}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      className={`inline-flex items-center justify-center gap-2 h-10 px-4 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${className}`}
    >
      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{displayLabel}</span>
    </button>
  );
}
