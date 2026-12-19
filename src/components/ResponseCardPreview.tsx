import type { ProfileThemeId } from '../types';
import { getThemePreset } from '../utils/themes';

interface ResponseCardPreviewProps {
  question: string;
  response?: string;
  username: string;
  displayName: string;
  theme: ProfileThemeId;
  compact?: boolean;
}

export function ResponseCardPreview({
  question,
  response,
  username,
  displayName,
  theme,
  compact = false,
}: ResponseCardPreviewProps) {
  const preset = getThemePreset(theme);

  return (
    <div
      className={`rounded-3xl bg-gradient-to-br ${preset.gradientClass} ${
        compact ? 'p-5' : 'p-6 sm:p-8'
      } text-white`}
    >
      <div className="rounded-2xl overflow-hidden bg-white dark:bg-[#161321] text-[#141122] dark:text-[#F4F2FA]">
        <div className={`bg-gradient-to-r ${preset.gradientClass} px-5 py-4 text-center`}>
          <p className="text-xs font-medium text-white/80">Anonymous message</p>
          <p className="font-display text-sm font-semibold text-white mt-0.5">
            to @{username}
          </p>
        </div>
        <div className={`${compact ? 'px-5 py-5' : 'px-6 py-7'} text-center`}>
          <p
            className={`font-display font-semibold leading-snug text-balance ${
              compact ? 'text-base' : 'text-lg sm:text-xl'
            }`}
          >
            {question}
          </p>
        </div>
      </div>

      {response && response.trim().length > 0 && (
        <div className={`${compact ? 'mt-4' : 'mt-5'} text-center px-2`}>
          <p className="text-xs font-medium text-white/75">
            {displayName} replied
          </p>
          <p className={`mt-1.5 font-medium leading-relaxed text-white ${compact ? 'text-sm' : 'text-base sm:text-lg'}`}>
            {response}
          </p>
        </div>
      )}

      <p className="mt-5 text-center font-mono text-[11px] text-white/70">
        hushdrop.app/{username}
      </p>
    </div>
  );
}
