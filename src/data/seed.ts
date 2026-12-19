import type { DailyPrompt, MessageCategory, ProfileThemeId, PublicProfile, SharedResponse } from '../types';

export const HERO_IMAGE = '/src/assets/images/hero_showcase_editorial_1797686413094.jpg';
export const SAFETY_IMAGE = '/src/assets/images/safety_minimal_glass_1797686415445.jpg';

export const AVATAR_ASSETS = {
  nathan: '/src/assets/images/avatar_nathan_1797686414255.jpg',
  maya: '/src/assets/images/avatar_maya_1797686414495.jpg',
  devon: '/src/assets/images/avatar_devon_1797686413911.jpg',
};

export interface DemoMessageItem {
  id: string;
  content: string;
  category: MessageCategory;
  response: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  theme: ProfileThemeId;
  timeAgo: string;
}

export const SHOWCASE_MESSAGES: DemoMessageItem[] = [
  {
    id: 'demo-1',
    content: 'What is one skill you secretly admire in other people and wish you started earlier?',
    category: 'question',
    response: 'People who can pick up any acoustic instrument and play by ear. I bought a guitar last spring and finally learned four chords.',
    username: 'nathan',
    displayName: 'Nathan Cole',
    avatarUrl: AVATAR_ASSETS.nathan,
    theme: 'violet',
    timeAgo: '2m ago',
  },
  {
    id: 'demo-2',
    content: 'Your weekend photo essays genuinely make my Monday mornings calmer. Please keep shooting.',
    category: 'compliment',
    response: 'Reading this made my entire week. Thank you for following along — new roll comes out Thursday.',
    username: 'maya',
    displayName: 'Maya Lin',
    avatarUrl: AVATAR_ASSETS.maya,
    theme: 'lavender',
    timeAgo: '18m ago',
  },
  {
    id: 'demo-3',
    content: 'I still replay your late-night synth track whenever I drive home after closing shifts.',
    category: 'confession',
    response: 'That is the coolest thing anyone has ever told me. Working on an extended version right now.',
    username: 'devon',
    displayName: 'Devon Brooks',
    avatarUrl: AVATAR_ASSETS.devon,
    theme: 'midnight',
    timeAgo: '1h ago',
  },
];

export const DEFAULT_DAILY_PROMPTS: DailyPrompt[] = [
  {
    id: 'prompt-1',
    text: 'Ask me anything honestly — no names attached.',
    category: 'question',
    isActive: true,
    sortOrder: 1,
    createdAt: new Date('2026-12-19T00:00:00Z'),
  },
  {
    id: 'prompt-2',
    text: 'Leave one kind compliment or honest impression.',
    category: 'compliment',
    isActive: true,
    sortOrder: 2,
    createdAt: new Date('2026-12-19T00:00:00Z'),
  },
  {
    id: 'prompt-3',
    text: 'What is a song, movie, or place you think I would love?',
    category: 'general',
    isActive: true,
    sortOrder: 3,
    createdAt: new Date('2026-12-19T00:00:00Z'),
  },
  {
    id: 'prompt-4',
    text: 'Tell me something you never got the chance to say.',
    category: 'confession',
    isActive: true,
    sortOrder: 4,
    createdAt: new Date('2026-12-19T00:00:00Z'),
  },
  {
    id: 'prompt-5',
    text: 'What should I build, write, or try next?',
    category: 'question',
    isActive: true,
    sortOrder: 5,
    createdAt: new Date('2026-12-19T00:00:00Z'),
  },
];

export const FEATURED_DEMO_PROFILES: PublicProfile[] = [
  {
    ownerId: 'demo_nathan',
    username: 'nathan',
    displayName: 'Nathan Cole',
    bio: 'Product designer sharing late-night thoughts, sketches, and open Q&A.',
    avatarUrl: AVATAR_ASSETS.nathan,
    theme: 'violet',
    promptText: 'Ask me anything honestly. No names attached.',
    acceptingMessages: true,
    isSuspended: false,
    createdAt: new Date('2026-12-01T10:00:00Z'),
    updatedAt: new Date('2026-12-19T08:00:00Z'),
  },
  {
    ownerId: 'demo_maya',
    username: 'maya',
    displayName: 'Maya Lin',
    bio: 'Creative director & 35mm film photographer. Tell me what resonated.',
    avatarUrl: AVATAR_ASSETS.maya,
    theme: 'lavender',
    promptText: 'Drop a compliment, question, or film recommendation.',
    acceptingMessages: true,
    isSuspended: false,
    createdAt: new Date('2026-12-02T10:00:00Z'),
    updatedAt: new Date('2026-12-18T12:00:00Z'),
  },
  {
    ownerId: 'demo_devon',
    username: 'devon',
    displayName: 'Devon Brooks',
    bio: 'Indie producer and midnight radio nerd. Always curious what you are listening to.',
    avatarUrl: AVATAR_ASSETS.devon,
    theme: 'midnight',
    promptText: 'Tell me your comfort song or ask about the next EP.',
    acceptingMessages: true,
    isSuspended: false,
    createdAt: new Date('2026-12-04T10:00:00Z'),
    updatedAt: new Date('2026-12-17T18:00:00Z'),
  },
];

export const DEMO_SHARED_RESPONSES: SharedResponse[] = [
  {
    id: 'resp-demo-1',
    ownerId: 'demo_nathan',
    recipientUsername: 'nathan',
    displayName: 'Nathan Cole',
    questionText: 'How do you keep your side projects from stalling out after week two?',
    responseText: 'Ship something tiny and slightly imperfect by Sunday night. Momentum beats perfection every time.',
    theme: 'violet',
    createdAt: new Date('2026-12-19T09:15:00Z'),
  },
  {
    id: 'resp-demo-2',
    ownerId: 'demo_maya',
    recipientUsername: 'maya',
    displayName: 'Maya Lin',
    questionText: 'Best beginner film camera under $150?',
    responseText: 'Look for a clean Canon AE-1 Program or Pentax K1000. Simple meter, great glass, lasts decades.',
    theme: 'lavender',
    createdAt: new Date('2026-12-18T16:40:00Z'),
  },
];

export const FAQ_ITEMS = [
  {
    question: 'Do people need an account to send me a message?',
    answer: 'No. Anyone with your personal Hushdrop link can open it on any phone or desktop and drop a message right away without signing up or logging in.',
  },
  {
    question: 'Is anonymous messaging guaranteed to be completely untraceable?',
    answer: 'We never reveal sender names, emails, or device details to recipients. However, like any responsible platform, our servers apply temporary privacy-preserving rate limits and abuse safeguards to deter spam and serious threats — anonymous messaging should not be treated as a shield for unlawful behavior.',
  },
  {
    question: 'How do you protect users from harassment and spam?',
    answer: 'Every message passes through input sanitization, automated profanity and spam filtering, and per-link rate limits before delivery. You can also set custom blocked words, pause incoming messages anytime, delete notes, or report abuse for moderator review.',
  },
  {
    question: 'Can I customize my link and response cards?',
    answer: 'Yes. Choose a unique handle, upload your avatar, pick from five curated violet and dark studio themes, set a daily prompt, and export downloadable PNG response cards sized for Instagram Stories or square feeds.',
  },
  {
    question: 'Can I install Hushdrop like a mobile app?',
    answer: 'Yes. Hushdrop is a Progressive Web App. Install it straight from your browser on Android, iOS Safari, or desktop for quick access to your inbox and share tools.',
  },
];
