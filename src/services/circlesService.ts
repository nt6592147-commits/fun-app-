import { supabase } from '../lib/supabase';
import type {
  CircleChatMessage,
  CircleGameMode,
  CircleIntensity,
  CircleInviteItem,
  CircleRoom,
  CircleSnapshot,
  CircleSpecialEvent,
  CircleTheme,
  InvitableUser,
} from '../types/circles';

const GUEST_TOKEN_PREFIX = 'hd_circle_guest_';

export class CirclesApiError extends Error {
  status: number;
  migrationRequired?: boolean;

  constructor(message: string, status: number, migrationRequired?: boolean) {
    super(message);
    this.status = status;
    this.migrationRequired = migrationRequired;
  }
}

export function getSavedGuestToken(roomCode: string): string {
  try {
    return localStorage.getItem(`${GUEST_TOKEN_PREFIX}${roomCode.toUpperCase()}`) || '';
  } catch {
    return '';
  }
}

export function saveGuestToken(roomCode: string, token: string): void {
  try {
    localStorage.setItem(`${GUEST_TOKEN_PREFIX}${roomCode.toUpperCase()}`, token);
  } catch {
    // Ignore storage quota issues
  }
}

export function clearGuestToken(roomCode: string): void {
  try {
    localStorage.removeItem(`${GUEST_TOKEN_PREFIX}${roomCode.toUpperCase()}`);
  } catch {
    // Ignore storage errors
  }
}

async function buildHeaders(roomCode?: string): Promise<Record<string, string>> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (supabase) {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (token) headers.Authorization = `Bearer ${token}`;
  }
  if (roomCode) {
    const guest = getSavedGuestToken(roomCode);
    if (guest) headers['x-circle-guest-token'] = guest;
  }
  return headers;
}

async function apiFetch<T>(url: string, init: RequestInit = {}, roomCode?: string): Promise<T> {
  const headers = await buildHeaders(roomCode);
  const res = await fetch(url, {
    ...init,
    headers: { ...headers, ...(init.headers as Record<string, string> | undefined) },
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new CirclesApiError(
      typeof data.error === 'string' ? data.error : 'Something went wrong. Please try again.',
      res.status,
      Boolean(data.migrationRequired)
    );
  }
  return data as T;
}

export async function listCircles(): Promise<{ publicCircles: CircleRoom[]; myCircles: CircleRoom[] }> {
  return apiFetch('/api/circles');
}

export interface CreateCircleInput {
  name: string;
  description: string;
  theme: CircleTheme;
  avatarEmoji: string;
  isPublic: boolean;
  password: string;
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
}

export async function createCircle(input: CreateCircleInput): Promise<CircleSnapshot> {
  return apiFetch('/api/circles', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function getCircleSnapshot(code: string, inviteToken?: string): Promise<CircleSnapshot> {
  const qs = inviteToken ? `?t=${encodeURIComponent(inviteToken)}` : '';
  return apiFetch(`/api/circles/${encodeURIComponent(code)}${qs}`, {}, code);
}

export async function joinCircle(
  code: string,
  payload: {
    nickname?: string;
    avatarEmoji?: string;
    password?: string;
    asSpectator?: boolean;
    inviteToken?: string;
  }
): Promise<CircleSnapshot> {
  const snapshot = await apiFetch<CircleSnapshot>(
    `/api/circles/${encodeURIComponent(code)}/join`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    code
  );
  if (snapshot.guestToken) {
    saveGuestToken(code, snapshot.guestToken);
  }
  return snapshot;
}

export async function searchInvitableUsers(query: string): Promise<InvitableUser[]> {
  const q = query.trim().replace(/^@+/, '');
  if (q.length < 2) return [];
  const data = await apiFetch<{ users: InvitableUser[] }>(
    `/api/users/search?q=${encodeURIComponent(q)}`
  );
  return data.users || [];
}

export async function inviteUserToCircle(
  code: string,
  username: string
): Promise<{ ok: boolean; inviteId: string; username: string }> {
  return apiFetch(
    `/api/circles/${encodeURIComponent(code)}/invite`,
    {
      method: 'POST',
      body: JSON.stringify({ username }),
    },
    code
  );
}

export async function listMyCircleInvites(): Promise<CircleInviteItem[]> {
  const data = await apiFetch<{ invites: CircleInviteItem[] }>('/api/circles/invites/mine');
  return data.invites || [];
}

export async function respondToCircleInvite(
  inviteId: string,
  action: 'accept' | 'decline'
): Promise<{ ok: boolean; status: string; roomCode?: string; inviteToken?: string | null }> {
  return apiFetch(`/api/circles/invites/${encodeURIComponent(inviteId)}/respond`, {
    method: 'POST',
    body: JSON.stringify({ action }),
  });
}

export async function leaveCircle(code: string): Promise<void> {
  await apiFetch(`/api/circles/${encodeURIComponent(code)}/leave`, { method: 'POST' }, code);
  clearGuestToken(code);
}

export async function deleteCircle(code: string): Promise<void> {
  await apiFetch(`/api/circles/${encodeURIComponent(code)}`, { method: 'DELETE' }, code);
  clearGuestToken(code);
}

export async function sendHostAction(
  code: string,
  payload: {
    action:
      | 'start'
      | 'pause'
      | 'resume'
      | 'end'
      | 'toggle-save'
      | 'increase-capacity'
      | 'approve-member'
      | 'remove-member'
      | 'transfer-host'
      | 'trigger-event'
      | 'invite-username'
      | 'update-settings';
    memberId?: string;
    maxPlayers?: number;
    maxRounds?: number;
    intensity?: CircleIntensity;
    eventType?: CircleSpecialEvent;
    username?: string;
  }
): Promise<CircleSnapshot> {
  return apiFetch(
    `/api/circles/${encodeURIComponent(code)}/host-action`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    code
  );
}

export async function spinCircleBottle(code: string): Promise<CircleSnapshot> {
  return apiFetch(`/api/circles/${encodeURIComponent(code)}/spin`, { method: 'POST' }, code);
}

export async function chooseCircleChallenge(
  code: string,
  payload: {
    choice: 'truth' | 'dare' | 'ai_surprise' | 'group';
    category?: string;
    customHostPrompt?: string;
    reroll?: boolean;
    roundId?: string;
  }
): Promise<CircleSnapshot> {
  return apiFetch(
    `/api/circles/${encodeURIComponent(code)}/choose`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    code
  );
}

export async function askCircleQuestion(
  code: string,
  payload: {
    mode: 'custom' | 'suggested';
    promptText?: string;
    challengeType?: 'truth' | 'dare';
    category?: string;
    roundId?: string;
  }
): Promise<CircleSnapshot> {
  return apiFetch(
    `/api/circles/${encodeURIComponent(code)}/ask`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    code
  );
}

export async function respondToCircleChallenge(
  code: string,
  payload: {
    action: 'answer' | 'complete' | 'skip';
    answerText?: string;
    roundId?: string;
    challengeId?: string;
    completeTurn?: boolean;
  }
): Promise<CircleSnapshot> {
  return apiFetch(
    `/api/circles/${encodeURIComponent(code)}/respond`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    code
  );
}

export async function sendCircleReaction(code: string, emoji: string, roundId?: string): Promise<void> {
  await apiFetch(
    `/api/circles/${encodeURIComponent(code)}/react`,
    {
      method: 'POST',
      body: JSON.stringify({ emoji, roundId }),
    },
    code
  );
}

export async function sendCircleChatMessage(
  code: string,
  text: string
): Promise<{ message: CircleChatMessage }> {
  return apiFetch(
    `/api/circles/${encodeURIComponent(code)}/chat`,
    {
      method: 'POST',
      body: JSON.stringify({ text }),
    },
    code
  );
}

export async function toggleCircleChatReaction(
  code: string,
  messageId: string,
  emoji: string
): Promise<{ messageId: string; reactions: Record<string, string[]> }> {
  return apiFetch(
    `/api/circles/${encodeURIComponent(code)}/chat/${encodeURIComponent(messageId)}/react`,
    {
      method: 'POST',
      body: JSON.stringify({ emoji }),
    },
    code
  );
}

export async function reportCircleChallenge(
  code: string,
  challengeId: string | undefined,
  reason: string,
  details: string
): Promise<void> {
  await apiFetch(
    `/api/circles/${encodeURIComponent(code)}/report`,
    {
      method: 'POST',
      body: JSON.stringify({ challengeId, reason, details }),
    },
    code
  );
}

export interface AdminCirclesOverview {
  circles: CircleRoom[];
  aiStats: {
    totalRequests: number;
    aiCount: number;
    fallbackCount: number;
    avgLatencyMs: number;
  };
  fallbacks: Array<{
    id: string;
    challenge_type: string;
    category: string;
    intensity: string;
    title: string;
    challenge_text: string;
  }>;
}

export async function adminCirclesAction<T = AdminCirclesOverview>(payload: Record<string, unknown>): Promise<T> {
  return apiFetch('/api/admin/circles', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
