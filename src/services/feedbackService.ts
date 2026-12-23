import { supabase } from '../lib/supabase';
import { getDefaultFeatureFlags, type MonthlyGameId } from '../config/monthlyGames';
import type {
  FeedbackCategory,
  FeedbackEmailStatus,
  FeedbackStatus,
} from '../utils/feedback';

export interface FeatureFlagItem {
  id: MonthlyGameId;
  title: string;
  description: string;
  releaseWindow: string;
  appRoute: string;
  enabled: boolean;
  updatedAt: string | null;
}

export interface FeedbackSubmissionItem {
  id: string;
  category: FeedbackCategory;
  message: string;
  details: string;
  status: FeedbackStatus;
  createdAt: string;
  updatedAt: string;
}

export interface AdminFeedbackItem extends FeedbackSubmissionItem {
  userId: string | null;
  username: string | null;
  displayName: string | null;
  userEmail: string | null;
  adminNote: string;
  emailSent: boolean;
  emailError: string | null;
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (!supabase) return headers;
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

export async function fetchPublicFeatureFlags(): Promise<Record<MonthlyGameId, boolean>> {
  const defaults = getDefaultFeatureFlags();
  try {
    const res = await fetch('/api/features', { headers: { Accept: 'application/json' } });
    if (!res.ok) return defaults;
    const data = (await res.json()) as { flags?: Partial<Record<MonthlyGameId, boolean>> };
    if (!data.flags) return defaults;
    return { ...defaults, ...data.flags };
  } catch {
    return defaults;
  }
}

export async function adminFetchFeatureFlags(): Promise<{
  features: FeatureFlagItem[];
  migrationRequired: boolean;
}> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/admin/features', { headers });
  const data = (await res.json().catch(() => ({}))) as {
    features?: FeatureFlagItem[];
    migrationRequired?: boolean;
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || 'Could not load feature releases.');
  }
  return {
    features: Array.isArray(data.features) ? data.features : [],
    migrationRequired: Boolean(data.migrationRequired),
  };
}

export async function adminToggleFeatureFlag(
  id: MonthlyGameId,
  enabled: boolean
): Promise<{ id: MonthlyGameId; enabled: boolean; updatedAt: string }> {
  const headers = await getAuthHeaders();
  const res = await fetch(`/api/admin/features/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ enabled }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    feature?: { id: MonthlyGameId; enabled: boolean; updatedAt: string };
    error?: string;
  };
  if (!res.ok || !data.feature) {
    throw new Error(data.error || 'Could not update feature status.');
  }
  return data.feature;
}

export async function submitUserFeedback(input: {
  category: FeedbackCategory;
  message: string;
  details: string;
  contactEmail?: string;
  senderName?: string;
}): Promise<{
  feedback: FeedbackSubmissionItem;
  emailStatus: FeedbackEmailStatus;
  savedToDb: boolean;
}> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/feedback', {
    method: 'POST',
    headers,
    body: JSON.stringify(input),
  });
  const data = (await res.json().catch(() => ({}))) as {
    feedback?: {
      id: string;
      category: FeedbackCategory;
      message: string;
      details: string;
      status: FeedbackStatus;
      createdAt: string;
    };
    emailStatus?: FeedbackEmailStatus;
    savedToDb?: boolean;
    error?: string;
  };
  if (!res.ok || !data.feedback) {
    throw new Error(data.error || 'Could not send your feedback. Please try again.');
  }
  return {
    feedback: {
      ...data.feedback,
      updatedAt: data.feedback.createdAt,
    },
    emailStatus: data.emailStatus || 'not_configured',
    savedToDb: Boolean(data.savedToDb),
  };
}

export async function fetchMyFeedback(): Promise<{
  items: FeedbackSubmissionItem[];
  migrationRequired: boolean;
}> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/feedback/mine', { headers });
  const data = (await res.json().catch(() => ({}))) as {
    items?: FeedbackSubmissionItem[];
    migrationRequired?: boolean;
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || 'Could not load your feedback history.');
  }
  return {
    items: Array.isArray(data.items) ? data.items : [],
    migrationRequired: Boolean(data.migrationRequired),
  };
}

export async function fetchFeedbackStatus(): Promise<{
  storageReady: boolean;
  migrationRequired: boolean;
  emailConfigured: boolean;
}> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/feedback/status', { headers });
  const data = (await res.json().catch(() => ({}))) as {
    storageReady?: boolean;
    migrationRequired?: boolean;
    emailConfigured?: boolean;
  };
  if (!res.ok) {
    return { storageReady: true, migrationRequired: false, emailConfigured: false };
  }
  return {
    storageReady: Boolean(data.storageReady),
    migrationRequired: Boolean(data.migrationRequired),
    emailConfigured: Boolean(data.emailConfigured),
  };
}

export async function adminFetchFeedback(filters?: {
  category?: FeedbackCategory | 'all';
  status?: FeedbackStatus | 'all';
}): Promise<{ items: AdminFeedbackItem[]; migrationRequired: boolean }> {
  const headers = await getAuthHeaders();
  const params = new URLSearchParams();
  if (filters?.category && filters.category !== 'all') params.set('category', filters.category);
  if (filters?.status && filters.status !== 'all') params.set('status', filters.status);
  const qs = params.toString();
  const res = await fetch(`/api/admin/feedback${qs ? `?${qs}` : ''}`, { headers });
  const data = (await res.json().catch(() => ({}))) as {
    items?: AdminFeedbackItem[];
    migrationRequired?: boolean;
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || 'Could not load user feedback.');
  }
  return {
    items: Array.isArray(data.items) ? data.items : [],
    migrationRequired: Boolean(data.migrationRequired),
  };
}

export async function adminUpdateFeedbackStatus(
  id: string,
  status: FeedbackStatus,
  adminNote?: string
): Promise<{ id: string; status: FeedbackStatus; adminNote: string; updatedAt: string }> {
  const headers = await getAuthHeaders();
  const res = await fetch(`/api/admin/feedback/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ status, ...(adminNote !== undefined ? { adminNote } : {}) }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    id?: string;
    status?: FeedbackStatus;
    adminNote?: string;
    updatedAt?: string;
    error?: string;
  };
  if (!res.ok || !data.id || !data.status) {
    throw new Error(data.error || 'Could not update feedback status.');
  }
  return {
    id: data.id,
    status: data.status,
    adminNote: data.adminNote || '',
    updatedAt: data.updatedAt || new Date().toISOString(),
  };
}
