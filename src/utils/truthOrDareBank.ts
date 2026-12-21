import type { CircleIntensity } from '../types/circles.ts';

export type PromptBankType = 'truth' | 'dare' | 'group';

export interface CuratedPrompt {
  id: string;
  type: PromptBankType;
  category: string;
  intensity: CircleIntensity;
  title: string;
  text: string;
  duration: string;
}

export const CURATED_TOD_BANK: CuratedPrompt[] = [
  // TRUTHS — MILD
  {
    id: 't-m-1',
    type: 'truth',
    category: 'Funny',
    intensity: 'mild',
    title: 'Unpopular Snack Take',
    text: 'What food combination do you genuinely love that everyone else finds weird?',
    duration: '30 sec',
  },
  {
    id: 't-m-2',
    type: 'truth',
    category: 'Friendship',
    intensity: 'mild',
    title: 'First Vibe Check',
    text: 'What was your very first honest impression of the person who invited you here?',
    duration: '45 sec',
  },
  {
    id: 't-m-3',
    type: 'truth',
    category: 'Funny',
    intensity: 'mild',
    title: 'Most Replayed Track',
    text: 'Which song would surprise this group the most if they saw your repeat count this month?',
    duration: '30 sec',
  },
  {
    id: 't-m-4',
    type: 'truth',
    category: 'Deep & Emotional',
    intensity: 'mild',
    title: 'Random Smile Memory',
    text: 'What tiny moment from the past year still makes you smile out of nowhere?',
    duration: '60 sec',
  },
  {
    id: 't-m-5',
    type: 'truth',
    category: 'Social Media',
    intensity: 'mild',
    title: 'Last Rabbit Hole',
    text: 'What completely pointless topic kept you scrolling way too late recently?',
    duration: '30 sec',
  },
  // TRUTHS — SPICY
  {
    id: 't-s-1',
    type: 'truth',
    category: 'Relationships',
    intensity: 'spicy',
    title: 'Instant Green Flag',
    text: 'What small everyday habit makes someone immediately more attractive to you?',
    duration: '45 sec',
  },
  {
    id: 't-s-2',
    type: 'truth',
    category: 'Confessions',
    intensity: 'spicy',
    title: 'Harmless Plot Twist',
    text: 'What is the funniest harmless excuse you ever used to cancel plans last minute?',
    duration: '45 sec',
  },
  {
    id: 't-s-3',
    type: 'truth',
    category: 'Relationships',
    intensity: 'spicy',
    title: 'Quiet Crush Rule',
    text: 'Have you ever dropped a subtle hint hoping someone would catch on, and they totally missed it?',
    duration: '45 sec',
  },
  {
    id: 't-s-4',
    type: 'truth',
    category: 'Friendship',
    intensity: 'spicy',
    title: 'Unsent Draft',
    text: 'What is the most honest text you typed out, stared at, and then deleted before sending?',
    duration: '45 sec',
  },
  // TRUTHS — EXTREME (Bold but safe)
  {
    id: 't-e-1',
    type: 'truth',
    category: 'Confessions',
    intensity: 'extreme',
    title: 'Main Character Regret',
    text: 'What bold decision do you secretly wish you had the courage to make last year?',
    duration: '60 sec',
  },
  {
    id: 't-e-2',
    type: 'truth',
    category: 'Deep & Emotional',
    intensity: 'extreme',
    title: 'Most Misunderstood',
    text: 'What is one thing people almost always get wrong about you until they know you well?',
    duration: '60 sec',
  },
  {
    id: 't-e-3',
    type: 'truth',
    category: 'Relationships',
    intensity: 'extreme',
    title: 'Dealbreaker Confession',
    text: 'What minor red flag have you definitely ignored at least once when you liked someone?',
    duration: '45 sec',
  },

  // DARES — MILD
  {
    id: 'd-m-1',
    type: 'dare',
    category: 'Funny',
    intensity: 'mild',
    title: 'Blockbuster Reading',
    text: 'Read the last harmless reminder or grocery note on your phone like a dramatic movie trailer.',
    duration: '30 sec',
  },
  {
    id: 'd-m-2',
    type: 'dare',
    category: 'Social Media',
    intensity: 'mild',
    title: 'Five-Emoji Recap',
    text: 'Describe your entire week using exactly five emojis — let everyone else guess what happened.',
    duration: '45 sec',
  },
  {
    id: 'd-m-3',
    type: 'dare',
    category: 'Friendship',
    intensity: 'mild',
    title: 'Hype Speech',
    text: 'Give a 20-second sports commentator breakdown of the person who spoke right before you.',
    duration: '30 sec',
  },
  {
    id: 'd-m-4',
    type: 'dare',
    category: 'Chaotic',
    intensity: 'mild',
    title: 'Accent Swap',
    text: 'Speak your next two turns in the most dramatic news-anchor voice you can pull off.',
    duration: '60 sec',
  },
  // DARES — SPICY
  {
    id: 'd-s-1',
    type: 'dare',
    category: 'Friendship',
    intensity: 'spicy',
    title: 'Compliment Sprint',
    text: 'Give a genuinely specific, unexpected compliment to two different people in the Circle right now.',
    duration: '45 sec',
  },
  {
    id: 'd-s-2',
    type: 'dare',
    category: 'Confessions',
    intensity: 'spicy',
    title: 'Hot Take Stand',
    text: 'Drop your spiciest harmless opinion and defend it for 30 seconds without backing down.',
    duration: '45 sec',
  },
  {
    id: 'd-s-3',
    type: 'dare',
    category: 'Night Out',
    intensity: 'spicy',
    title: 'DJ Confessional',
    text: 'Pick one throwback song you would bravely queue at a party and explain why it slaps.',
    duration: '30 sec',
  },
  // DARES — EXTREME (Bold but safe)
  {
    id: 'd-e-1',
    type: 'dare',
    category: 'Chaotic',
    intensity: 'extreme',
    title: 'Nickname Lock',
    text: 'Let the group vote on a hilarious harmless nickname you have to answer to for the next 3 rounds.',
    duration: '60 sec',
  },
  {
    id: 'd-e-2',
    type: 'dare',
    category: 'Social Media',
    intensity: 'extreme',
    title: 'Honest First Text',
    text: 'Show the exact opening message you would use if you had to make a new friend right now.',
    duration: '30 sec',
  },

  // GROUP CHALLENGES
  {
    id: 'g-m-1',
    type: 'group',
    category: 'Friendship',
    intensity: 'mild',
    title: 'Two-Word Mood',
    text: 'Everyone drops strictly two words at the same time describing their energy tonight.',
    duration: '45 sec',
  },
  {
    id: 'g-m-2',
    type: 'group',
    category: 'Funny',
    intensity: 'mild',
    title: 'Most Likely To',
    text: 'On the count of three, everyone names who is most likely to survive a zombie movie longest.',
    duration: '45 sec',
  },
  {
    id: 'g-s-1',
    type: 'group',
    category: 'Night Out',
    intensity: 'spicy',
    title: 'Unpopular Group Vote',
    text: 'Someone picks a classic debate (texting vs calling, early bird vs night owl). Minority explains why!',
    duration: '60 sec',
  },
];

export const BANK_CATEGORIES = Array.from(new Set(CURATED_TOD_BANK.map((item) => item.category))).sort();

export function filterPromptBank(
  bank: CuratedPrompt[],
  filters: {
    type?: PromptBankType | 'all';
    intensity?: CircleIntensity | 'all';
    category?: string;
  } = {}
): CuratedPrompt[] {
  return bank.filter((item) => {
    if (filters.type && filters.type !== 'all' && item.type !== filters.type) return false;
    if (filters.intensity && filters.intensity !== 'all' && item.intensity !== filters.intensity) return false;
    if (filters.category && filters.category !== 'all' && item.category !== filters.category) return false;
    return true;
  });
}

export function pickRandomPrompt(
  pool: CuratedPrompt[],
  excludeId?: string
): CuratedPrompt | null {
  if (pool.length === 0) return null;
  const fresh = excludeId ? pool.filter((item) => item.id !== excludeId) : pool;
  const target = fresh.length > 0 ? fresh : pool;
  return target[Math.floor(Math.random() * target.length)] || null;
}

export function countPromptsByType(bank: CuratedPrompt[]): Record<'all' | PromptBankType, number> {
  return {
    all: bank.length,
    truth: bank.filter((i) => i.type === 'truth').length,
    dare: bank.filter((i) => i.type === 'dare').length,
    group: bank.filter((i) => i.type === 'group').length,
  };
}
