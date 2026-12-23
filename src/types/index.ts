export type ProfileThemeId = 'violet' | 'midnight' | 'lavender' | 'sunset' | 'obsidian';

export type MessageCategory = 'question' | 'compliment' | 'confession' | 'general';

export type MessageStatus = 'active' | 'flagged' | 'removed';

export type NotificationType =
  | 'new_message'
  | 'reaction'
  | 'response'
  | 'account'
  | 'moderation'
  | 'circle_invite';

export type ReportReason =
  | 'harassment'
  | 'hate_speech'
  | 'spam'
  | 'threats'
  | 'impersonation'
  | 'other';

export type ReportStatus = 'open' | 'reviewed' | 'resolved' | 'dismissed';

export type ReactionEmoji = 'heart' | 'fire' | 'laugh' | 'spark';

export type UserRole = 'user' | 'admin';

export interface UserProfile {
  uid: string;
  username: string;
  displayName: string;
  bio: string;
  avatarUrl: string;
  theme: ProfileThemeId;
  promptText: string;
  acceptingMessages: boolean;
  role: UserRole;
  isSuspended: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface PublicProfile {
  ownerId: string;
  username: string;
  displayName: string;
  bio: string;
  avatarUrl: string;
  theme: ProfileThemeId;
  promptText: string;
  acceptingMessages: boolean;
  isSuspended: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface AnonymousMessage {
  id: string;
  recipientId: string;
  recipientUsername: string;
  content: string;
  category: MessageCategory;
  promptText: string;
  status: MessageStatus;
  isRead: boolean;
  isFavorite: boolean;
  isReported: boolean;
  responseText?: string;
  responseTheme?: ProfileThemeId;
  createdAt: Date;
  updatedAt: Date;
}

export interface SharedResponse {
  id: string;
  messageId?: string;
  ownerId: string;
  recipientUsername: string;
  displayName: string;
  questionText: string;
  responseText: string;
  theme: ProfileThemeId;
  cardImageUrl?: string;
  createdAt: Date;
}

export interface ReactionItem {
  id: string;
  messageId: string;
  userId?: string;
  emoji: ReactionEmoji;
  createdAt: Date;
}

export interface AppNotification {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  linkPath: string;
  isRead: boolean;
  createdAt: Date;
}

export interface ModerationReport {
  id: string;
  messageId: string;
  reporterId: string;
  reportedUsername: string;
  reason: ReportReason;
  details: string;
  status: ReportStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface BlockedRule {
  id: string;
  ownerId: string;
  blockedUserId?: string;
  blockedTag: string;
  reason: string;
  createdAt: Date;
}

export interface PlatformStats {
  totalUsers: number;
  totalMessages: number;
  openReports: number;
  suspendedAccounts: number;
}

export interface DailyPrompt {
  id: string;
  text: string;
  category: MessageCategory;
  isActive: boolean;
  sortOrder: number;
  createdAt: Date;
}

export interface MessageStats {
  total: number;
  unread: number;
  favorites: number;
  responded: number;
  last7Days: { label: string; count: number }[];
}

export interface PushSubscriptionRecord {
  id: string;
  userId: string;
  endpoint: string;
  deviceLabel: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface NotificationPreferences {
  pushEnabled: boolean;
  notifyNewMessage: boolean;
  notifyReaction: boolean;
  notifyResponse: boolean;
  notifyAccount: boolean;
  notifyGameActivity?: boolean;
}

