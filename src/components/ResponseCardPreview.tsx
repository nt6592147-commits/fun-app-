import { ChevronDown } from 'lucide-react';
import type { ProfileThemeId } from '../types';
import { getThemePreset } from '../utils/themes';
import { formatQuotedCardText } from '../utils/replyShare';

interface ResponseCardPreviewProps {
  question: string;
  response?: string;
  username: string;
  displayName: string;
  theme: ProfileThemeId;
  personalUrl?: string;
  compact?: boolean;
}

function formatFooterUrl(username: string, personalUrl?: string): string {
  const cleanUrl = (personalUrl || '').trim();
  if (cleanUrl) {
    return cleanUrl.replace(/^https?:\/\//i, '').replace(/\/+$/, '');
  }
  const cleanHandle = username.replace(/^@+/, '').trim() || 'me';
  return `whisper.app/${cleanHandle}`;
}

export function ResponseCardPreview({
  question,
  response,
  username,
  displayName,
  theme,
  personalUrl,
  compact = false,
}: ResponseCardPreviewProps) {
  const preset = getThemePreset(theme);
  const cleanUsername = username.replace(/^@+/, '').trim() || 'friend';
  const footerUrl = formatFooterUrl(cleanUsername, personalUrl);

  return (
    <div
      className={`relative overflow-hidden rounded-[28px] bg-gradient-to-br ${preset.gradientClass} ${
        compact ? 'p-5' : 'p-6 sm:p-7'
      } text-white shadow-xl`}
    >
      {/* Ambient aurora highlights mirroring the exported canvas */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-12 -left-10 h-44 w-44 rounded-full bg-sky-400/35 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/3 -right-12 h-44 w-44 rounded-full bg-pink-400/40 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-14 left-1/4 h-40 w-40 rounded-full bg-violet-400/35 blur-3xl"
      />

      <div className="relative z-10 flex flex-col">
        {/* Top Whisper branding */}
        <div className="flex items-center justify-center gap-2 mb-4">
          <span className="h-7 w-7 rounded-lg bg-gradient-to-br from-blue-500 via-violet-600 to-pink-500 border border-white/60 inline-flex items-center justify-center font-display text-sm font-extrabold text-white shadow-md">
            H
          </span>
          <span className="font-display text-base font-extrabold tracking-tight text-white drop-shadow-sm">
            Whisper
          </span>
        </div>

        {/* Distinct frosted-white Anonymous Message Card */}
        <div className="rounded-[22px] overflow-hidden bg-white text-[#151326] shadow-2xl">
          <div className={`bg-gradient-to-r ${preset.gradientClass} px-5 py-3.5 text-center`}>
            <p className="text-[11px] font-semibold tracking-wider uppercase text-white/90">
              Anonymous message
            </p>
            <p className="font-display text-sm font-bold text-white mt-0.5">
              to @{cleanUsername}
            </p>
          </div>
          <div className={`${compact ? 'px-5 py-5' : 'px-6 py-6'} text-center`}>
            <p
              className={`font-display font-bold leading-snug break-words text-balance whitespace-pre-line ${
                compact ? 'text-base' : 'text-lg sm:text-xl'
              }`}
            >
              {formatQuotedCardText(question)}
            </p>
          </div>
        </div>

        {/* Connected Reply Card */}
        {response && response.trim().length > 0 && (
          <>
            <div className="flex justify-center -my-2 z-20">
              <span className="h-7 w-7 rounded-full bg-white/25 border border-white/75 backdrop-blur-md inline-flex items-center justify-center shadow">
                <ChevronDown className="h-4 w-4 text-white" aria-hidden="true" />
              </span>
            </div>
            <div
              className={`rounded-[20px] bg-white/20 border border-white/50 backdrop-blur-md shadow-xl text-center ${
                compact ? 'px-4 py-4' : 'px-5 py-5'
              }`}
            >
              <p className="text-[11px] font-bold tracking-wider uppercase text-pink-100">
                {displayName} replied
              </p>
              <p
                className={`mt-1.5 font-semibold leading-relaxed text-white break-words whitespace-pre-line ${
                  compact ? 'text-sm' : 'text-base sm:text-lg'
                }`}
              >
                {formatQuotedCardText(response)}
              </p>
            </div>
          </>
        )}

        {/* Bottom personal link pill */}
        <div className="mt-5 flex flex-col items-center gap-1.5">
          <span className="max-w-full truncate rounded-full bg-white/95 px-4 py-1.5 font-mono text-[11px] font-bold text-[#151326] shadow-md">
            {footerUrl}
          </span>
          {!compact && (
            <p className="text-[11px] font-medium text-white/80">
              Tap the link in caption to send yours
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
