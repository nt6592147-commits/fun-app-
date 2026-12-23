export type CircleTheme = 'electric' | 'neon_pink' | 'midnight' | 'sunset' | 'emerald';
export type CircleIntensity = 'mild' | 'spicy' | 'extreme';
export type CircleGameMode = 'truth_only' | 'dare_only' | 'truth_or_dare' | 'ai_surprise';
export type CircleStatus = 'lobby' | 'playing' | 'paused' | 'ended';
export type CircleMemberRole = 'host' | 'player' | 'spectator';
export type CircleMemberStatus = 'pending' | 'active' | 'left' | 'removed';
export type CircleSpecialEvent =
  | 'double_trouble'
  | 'everybody_plays'
  | 'hot_seat'
  | 'friendship_test'
  | 'random_chaos'
  | 'secret_reveal';

export type CircleChallengeType =
  | 'truth'
  | 'dare'
  | 'group_challenge'
  | 'hot_seat'
  | 'random_chaos';

export interface CircleRoom {
  id: string;
  roomCode: string;
  name: string;
  description: string;
  theme: CircleTheme;
  avatarEmoji: string;
  hostId: string | null;
  hostMemberId: string | null;
  isPublic: boolean;
  hasPassword: boolean;
  minPlayers: number;
  maxPlayers: number;
  allowLateJoin: boolean;
  allowSpectators: boolean;
  requireApproval: boolean;
  maxRounds: number;
  turnDurationSec: number;
  intensity: CircleIntensity;
  gameMode: CircleGameMode;
  aiEnabled: boolean;
  status: CircleStatus;
  currentRound: number;
  bottleAngle: number;
  spinNonce: string;
  selectedMemberId: string | null;
  activeEvent: CircleSpecialEvent | null;
  saved: boolean;
  inviteToken?: string | null;
  activeCount?: number;
  createdAt: string;
  updatedAt: string;
  endedAt: string | null;
}

export interface CircleMember {
  id: string;
  circleId: string;
  userId: string | null;
  isGuest: boolean;
  displayName: string;
  avatarEmoji: string;
  avatarUrl: string;
  role: CircleMemberRole;
  status: CircleMemberStatus;
  seatIndex: number;
  turnsTaken: number;
  challengesCompleted: number;
  skipsUsed: number;
  lastSeenAt: string;
}

export interface CircleChallenge {
  id: string;
  circleId: string;
  roundNumber: number;
  challengeType: CircleChallengeType;
  category: string;
  intensity: CircleIntensity;
  title: string;
  challengeText: string;
  estimatedDuration: string;
  targetType: 'single' | 'pair' | 'everyone';
  requiresAnswer: boolean;
  source: 'ai' | 'fallback' | 'host_custom';
  createdAt: string;
}

export interface CircleRound {
  id: string;
  circleId: string;
  roundNumber: number;
  selectedMemberId: string | null;
  secondaryMemberId: string | null;
  bottleAngle: number;
  spinNonce: string;
  choice: 'truth' | 'dare' | 'ai_surprise' | 'group' | null;
  eventType: CircleSpecialEvent | null;
  challengeId: string | null;
  status: 'spinning' | 'awaiting_choice' | 'active_challenge' | 'completed' | 'skipped';
  startedAt: string;
  completedAt: string | null;
}

export interface CircleAnswer {
  id: string;
  roundId: string;
  challengeId?: string | null;
  memberId: string | null;
  authorName?: string;
  answerText: string;
  createdAt: string;
}

export interface CircleEventItem {
  id: string;
  eventKind: string;
  actorName: string;
  summary: string;
  createdAt: string;
}

export interface CircleChatMessage {
  id: string;
  memberId: string | null;
  authorName: string;
  avatarEmoji: string;
  text: string;
  reactions?: Record<string, string[]>;
  createdAt: string;
}

export interface CircleTypingPayload {
  memberId: string;
  displayName: string;
  avatarEmoji?: string;
  typing: boolean;
}

export interface CircleTypingUser {
  memberId: string;
  displayName: string;
  avatarEmoji: string;
  expiresAt: number;
}

export interface CircleReactionItem {
  id: string;
  roundId: string | null;
  memberId: string | null;
  emoji: string;
  createdAt: string;
}

export interface CircleSummaryStats {
  roundsPlayed: number;
  totalPlayers: number;
  challengesCompleted: number;
  skipsUsed: number;
  eventsTriggered: number;
}

export interface CircleSnapshot {
  circle: CircleRoom;
  members: CircleMember[];
  pendingMembers: CircleMember[];
  currentRound: CircleRound | null;
  currentChallenge: CircleChallenge | null;
  currentSpinnerMemberId?: string | null;
  answers: CircleAnswer[];
  events: CircleEventItem[];
  chatMessages?: CircleChatMessage[];
  reactions: CircleReactionItem[];
  summary: CircleSummaryStats | null;
  me: CircleMember | null;
  guestToken?: string;
}

export interface InvitableUser {
  username: string;
  displayName: string;
  avatarUrl: string;
}

export interface CircleInviteItem {
  id: string;
  circleId: string;
  roomCode: string;
  roomName: string;
  roomEmoji: string;
  roomStatus: CircleStatus;
  activeCount: number;
  maxPlayers: number;
  inviteToken?: string | null;
  inviterName: string;
  inviterUsername: string;
  createdAt: string;
  expiresAt: string | null;
}

