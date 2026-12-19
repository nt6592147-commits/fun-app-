import type { ProfileThemeId } from '../types';

export interface ThemePreset {
  id: ProfileThemeId;
  name: string;
  description: string;
  gradientClass: string;
  cardHeaderClass: string;
  buttonClass: string;
  accentText: string;
  canvasStops: [string, string];
  canvasAccent: string;
  canvasCardBg: string;
  canvasText: string;
  canvasMuted: string;
}

export const PROFILE_THEMES: Record<ProfileThemeId, ThemePreset> = {
  violet: {
    id: 'violet',
    name: 'Violet Studio',
    description: 'Signature deep violet gradient with crisp white contrast.',
    gradientClass: 'from-[#6D28D9] via-[#7C3AED] to-[#4C1D95]',
    cardHeaderClass: 'bg-gradient-to-br from-[#6D28D9] via-[#7C3AED] to-[#4C1D95] text-white',
    buttonClass: 'bg-violet-600 hover:bg-violet-700 text-white',
    accentText: 'text-violet-600 dark:text-violet-400',
    canvasStops: ['#7C3AED', '#4C1D95'],
    canvasAccent: '#C4B5FD',
    canvasCardBg: '#FFFFFF',
    canvasText: '#141122',
    canvasMuted: '#5C5570',
  },
  midnight: {
    id: 'midnight',
    name: 'Midnight Velvet',
    description: 'Deep indigo ink with calm lavender highlights.',
    gradientClass: 'from-[#1E1B4B] via-[#312E81] to-[#0F0C29]',
    cardHeaderClass: 'bg-gradient-to-br from-[#1E1B4B] via-[#312E81] to-[#0F0C29] text-white',
    buttonClass: 'bg-indigo-600 hover:bg-indigo-700 text-white',
    accentText: 'text-indigo-600 dark:text-indigo-400',
    canvasStops: ['#1E1B4B', '#3B0764'],
    canvasAccent: '#A5B4FC',
    canvasCardBg: '#161326',
    canvasText: '#F4F2FA',
    canvasMuted: '#B4AECB',
  },
  lavender: {
    id: 'lavender',
    name: 'Soft Lavender',
    description: 'Airy lilac gradient suited for daylight sharing.',
    gradientClass: 'from-[#8B5CF6] via-[#A78BFA] to-[#6366F1]',
    cardHeaderClass: 'bg-gradient-to-br from-[#8B5CF6] via-[#A78BFA] to-[#6366F1] text-white',
    buttonClass: 'bg-purple-600 hover:bg-purple-700 text-white',
    accentText: 'text-purple-600 dark:text-purple-400',
    canvasStops: ['#A78BFA', '#6366F1'],
    canvasAccent: '#EDE9FE',
    canvasCardBg: '#FFFFFF',
    canvasText: '#1F1B2E',
    canvasMuted: '#645D78',
  },
  sunset: {
    id: 'sunset',
    name: 'Plum Dusk',
    description: 'Warm orchid to twilight plum for expressive prompts.',
    gradientClass: 'from-[#9333EA] via-[#A21CAF] to-[#581C87]',
    cardHeaderClass: 'bg-gradient-to-br from-[#9333EA] via-[#A21CAF] to-[#581C87] text-white',
    buttonClass: 'bg-fuchsia-700 hover:bg-fuchsia-800 text-white',
    accentText: 'text-fuchsia-700 dark:text-fuchsia-400',
    canvasStops: ['#A21CAF', '#581C87'],
    canvasAccent: '#F5D0FE',
    canvasCardBg: '#FFFFFF',
    canvasText: '#1C1226',
    canvasMuted: '#6E5A7A',
  },
  obsidian: {
    id: 'obsidian',
    name: 'Obsidian Minimal',
    description: 'Quiet charcoal black with subtle violet undertone.',
    gradientClass: 'from-[#181622] via-[#262038] to-[#0D0B14]',
    cardHeaderClass: 'bg-gradient-to-br from-[#181622] via-[#262038] to-[#0D0B14] text-white',
    buttonClass: 'bg-[#1D1830] hover:bg-[#2B2344] text-white dark:bg-violet-600 dark:hover:bg-violet-700',
    accentText: 'text-violet-700 dark:text-violet-300',
    canvasStops: ['#161321', '#2E1065'],
    canvasAccent: '#DDD6FE',
    canvasCardBg: '#FFFFFF',
    canvasText: '#141122',
    canvasMuted: '#5C5570',
  },
};

export const THEME_LIST: ThemePreset[] = Object.values(PROFILE_THEMES);

export function getThemePreset(theme?: ProfileThemeId): ThemePreset {
  if (!theme || !PROFILE_THEMES[theme]) return PROFILE_THEMES.violet;
  return PROFILE_THEMES[theme];
}
