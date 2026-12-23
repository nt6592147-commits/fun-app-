import type { IntroKey } from './onboarding.ts';

export interface GameGuideButtonInfo {
  label: string;
  purpose: string;
}

export interface GameGuide {
  key: Exclude<IntroKey, 'platform_tour'>;
  title: string;
  summary: string;
  players: string;
  steps: string[];
  buttons: GameGuideButtonInfo[];
  roundFlow: string;
  visualPattern: 'bottle' | 'question' | 'versus' | 'clue' | 'quiz' | 'sentence' | 'rating' | 'room';
}

export const GAME_GUIDES: Record<Exclude<IntroKey, 'platform_tour'>, GameGuide> = {
  circles: {
    key: 'circles',
    title: 'Whisper Circles',
    summary: 'Create a room, invite your friends, and play together.',
    players: '4+ players for bottle-spin Truth or Dare',
    steps: [
      'Create a Circle',
      'Invite friends with the room code',
      'Start playing together',
    ],
    buttons: [
      { label: 'New Circle', purpose: 'Opens a private or public room in seconds.' },
      { label: 'Join', purpose: 'Enters any room using its short invite code.' },
      { label: 'Delete', purpose: 'Removes a room you hosted after playing.' },
    ],
    roundFlow: 'A game begins when the host taps Start Game and ends when the host taps End game.',
    visualPattern: 'room',
  },
  truth_or_dare: {
    key: 'truth_or_dare',
    title: 'Truth or Dare',
    summary: 'Spin the bottle, ask Truth or Dare, and pass the turn.',
    players: '4+ players around the circle',
    steps: [
      'The current spinner turns the bottle in the center',
      'Spinner asks; the player the bottle points to answers',
      'Selected player picks Truth or Dare and completes or skips',
      'Selected player becomes the next spinner',
    ],
    buttons: [
      { label: 'Spin', purpose: 'Only the current spinner can turn the bottle.' },
      { label: 'Truth / Dare', purpose: 'Selected player chooses which challenge to take.' },
      { label: 'Complete / Skip', purpose: 'Finishes the round and passes the spin to them.' },
    ],
    roundFlow: 'One player spins and asks, the bottle selects who plays, and once completed or skipped the selected player spins next.',
    visualPattern: 'bottle',
  },
  hot_seat: {
    key: 'hot_seat',
    title: 'Hot Seat',
    summary: 'One player answers questions from the group.',
    players: '1 host + any number of friends',
    steps: [
      'Pick or write one bold question',
      'Share your Hot Seat link with friends',
      'Read their anonymous answers together',
    ],
    buttons: [
      { label: 'Skip / Next', purpose: 'Loads a fresh question before you publish.' },
      { label: 'Create & Share', purpose: 'Makes a link friends can answer with no sign-up.' },
      { label: 'Share', purpose: 'Reopens the link card anytime to invite more friends.' },
    ],
    roundFlow: 'Starts when you share your question link and keeps collecting replies until you stop sharing or delete them.',
    visualPattern: 'question',
  },
  this_or_that: {
    key: 'this_or_that',
    title: 'This or That',
    summary: 'Choose between two options and compare answers.',
    players: '1 host + friends voting (or solo voting)',
    steps: [
      'Pick two opposing choices',
      'Vote on live polls to reveal percentages',
      'Share your poll so friends can pick a side',
    ],
    buttons: [
      { label: 'Launch & Share Poll', purpose: 'Publishes your matchup with a shareable link.' },
      { label: 'Choice 1 / Choice 2', purpose: 'Casts your vote and immediately shows results.' },
      { label: 'Share', purpose: 'Sends your poll link to friends or stories.' },
    ],
    roundFlow: 'Each tap casts one vote and updates the split live; create a new matchup anytime for the next round.',
    visualPattern: 'versus',
  },
  guess_who: {
    key: 'guess_who',
    title: 'Guess Who?',
    summary: 'Guess which friend matches a statement or clue.',
    players: '1 player guessing from received messages',
    steps: [
      'Open any anonymous message in your Inbox',
      'Pick a clue category that fits the sender',
      'Save a private suspect note just for fun',
    ],
    buttons: [
      { label: 'Guess Who?', purpose: 'Opens the guessing panel on a message.' },
      { label: 'Submit my guess', purpose: 'Saves your guess privately on that message.' },
    ],
    roundFlow: 'Starts when you open a message and ends when you lock in your guess (identities stay private unless revealed voluntarily).',
    visualPattern: 'clue',
  },
  quiz: {
    key: 'quiz',
    title: 'Who Knows Me Better?',
    summary: 'Find out which friend knows you best.',
    players: '1 quiz maker + any number of friends',
    steps: [
      'Pick a template or edit the questions',
      'Mark the right answer for each question',
      'Share your quiz and compare leaderboard scores',
    ],
    buttons: [
      { label: 'Use template', purpose: 'Pre-fills ready-made questions fast.' },
      { label: 'Checkmark icon', purpose: 'Marks the true answer (hidden from friends).' },
      { label: 'Publish & Share Quiz', purpose: 'Creates a quiz link with an automatic leaderboard.' },
    ],
    roundFlow: 'A friend starts by opening your link and finishes after answering every question to see their rank.',
    visualPattern: 'quiz',
  },
  complete_sentence: {
    key: 'complete_sentence',
    title: 'Complete the Sentence',
    summary: 'Finish a sentence with your own answer.',
    players: '1 host + any number of friends',
    steps: [
      'Pick a starter or write half a sentence',
      'Share your prompt link with friends',
      'Read how everyone fills in the blank',
    ],
    buttons: [
      { label: 'Starter buttons', purpose: 'Fills in a playful prompt instantly.' },
      { label: 'Create & Share Prompt', purpose: 'Publishes your sentence for anonymous endings.' },
      { label: 'Flag / Trash', purpose: 'Report or remove any reply you do not want.' },
    ],
    roundFlow: 'Starts once shared; friends submit endings anytime and you can start a fresh prompt whenever you like.',
    visualPattern: 'sentence',
  },
  rate_me: {
    key: 'rate_me',
    title: 'Rate Me',
    summary: 'Invite friends to rate your vibes from 1 to 10.',
    players: '1 host + any number of friends',
    steps: [
      'Keep or customize the positive trait list',
      'Share your Rate Me link with friends',
      'Check your average score per trait',
    ],
    buttons: [
      { label: 'Trait chips', purpose: 'Tap to remove a trait or add your own below.' },
      { label: 'Create & Share Rate Me', purpose: 'Opens a 1–10 rating card for friends.' },
    ],
    roundFlow: 'Each friend submits one 1–10 rating per trait; your averages update after each response.',
    visualPattern: 'rating',
  },
};

export interface PlatformIntroSlide {
  id: string;
  badge: string;
  title: string;
  description: string;
  group: 'Overview' | 'Connect' | 'Play' | 'Hang Out';
}

export const PLATFORM_INTRO_SLIDES: PlatformIntroSlide[] = [
  {
    id: 'welcome',
    badge: 'Welcome',
    title: 'Welcome to Whisper. Your space to connect, play, and have fun.',
    description: 'Everything sits inside three simple spaces: Connect, Play, and Hang Out.',
    group: 'Overview',
  },
  {
    id: 'drops',
    badge: 'Connect',
    title: 'Anonymous Whispers',
    description: 'Share your link and receive anonymous messages.',
    group: 'Connect',
  },
  {
    id: 'inbox',
    badge: 'Connect',
    title: 'Inbox',
    description: 'Read and respond to messages.',
    group: 'Connect',
  },
  {
    id: 'games',
    badge: 'Play',
    title: 'Games',
    description: 'Play interactive social games.',
    group: 'Play',
  },
  {
    id: 'circles',
    badge: 'Hang Out',
    title: 'Circles',
    description: 'Create rooms and play with friends.',
    group: 'Hang Out',
  },
  {
    id: 'profile',
    badge: 'Connect',
    title: 'Profile',
    description: 'Manage your account and personal link.',
    group: 'Connect',
  },
];
