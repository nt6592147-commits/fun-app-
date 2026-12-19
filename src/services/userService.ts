import { FEATURED_DEMO_PROFILES } from '../data/seed';
import { handleSupabaseError, OperationType } from '../lib/errors';
import { callTrustedBackend, isSupabaseConfigured, supabase } from '../lib/supabase';
import { checkUsernameWithSuggestions } from './usernameService';
import type { ProfileThemeId, PublicProfile, UserProfile } from '../types';
import { normalizeHandle } from '../utils/usernameSuggestions';

function mapProfileRow(row: Record<string, unknown>): UserProfile {
  return {
    uid: String(row.id || ''),
    username: String(row.username || ''),
    displayName: String(row.display_name || row.username || 'User'),
    bio: String(row.bio || ''),
    avatarUrl: String(row.avatar_url || ''),
    theme: (row.theme as ProfileThemeId) || 'violet',
    promptText: String(row.prompt_text || 'Send an anonymous message.'),
    acceptingMessages: typeof row.accepting_messages === 'boolean' ? row.accepting_messages : true,
    role: row.role === 'admin' ? 'admin' : 'user',
    isSuspended: Boolean(row.is_suspended),
    createdAt: row.created_at ? new Date(String(row.created_at)) : new Date(),
    updatedAt: row.updated_at ? new Date(String(row.updated_at)) : new Date(),
  };
}

function mapPublicProfileRow(row: Record<string, unknown>): PublicProfile {
  return {
    ownerId: String(row.owner_id || row.id || ''),
    username: String(row.username || ''),
    displayName: String(row.display_name || row.username || 'User'),
    bio: String(row.bio || ''),
    avatarUrl: String(row.avatar_url || ''),
    theme: (row.theme as ProfileThemeId) || 'violet',
    promptText: String(row.prompt_text || 'Send an anonymous message.'),
    acceptingMessages: typeof row.accepting_messages === 'boolean' ? row.accepting_messages : true,
    isSuspended: Boolean(row.is_suspended),
    createdAt: row.created_at ? new Date(String(row.created_at)) : new Date(),
    updatedAt: row.updated_at ? new Date(String(row.updated_at)) : new Date(),
  };
}

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  if (!isSupabaseConfigured) return null;
  const { data, error } = await supabase
    .from('profiles')
    .select('id, username, display_name, avatar_url, bio, theme, prompt_text, accepting_messages, role, is_suspended, created_at, updated_at')
    .eq('id', uid)
    .maybeSingle();

  if (error) {
    handleSupabaseError(error, OperationType.GET, 'profiles');
  }
  return data ? mapProfileRow(data) : null;
}

export async function claimUsername(
  uid: string,
  rawUsername: string
): Promise<string> {
  const check = await checkUsernameWithSuggestions(rawUsername);
  if (!check.available) {
    throw new Error(check.error || 'That username is unavailable.');
  }

  const { error } = await supabase
    .from('profiles')
    .update({ username: check.normalized })
    .eq('id', uid);

  if (error) {
    if (error.code === '23505') {
      throw new Error('That username is already taken.');
    }
    handleSupabaseError(error, OperationType.UPDATE, 'profiles');
  }

  return check.normalized;
}

export async function updateProfileSettings(
  uid: string,
  updates: {
    displayName: string;
    bio: string;
    avatarUrl: string;
    theme: ProfileThemeId;
    promptText: string;
    acceptingMessages: boolean;
  }
): Promise<void> {
  const { error } = await supabase
    .from('profiles')
    .update({
      display_name: updates.displayName.trim().slice(0, 50) || 'Friend',
      bio: updates.bio.trim().slice(0, 200),
      avatar_url: updates.avatarUrl.trim().slice(0, 600),
      theme: updates.theme,
      prompt_text: updates.promptText.trim().slice(0, 140) || 'Send an anonymous message.',
      accepting_messages: updates.acceptingMessages,
    })
    .eq('id', uid);

  if (error) {
    handleSupabaseError(error, OperationType.UPDATE, 'profiles');
  }
}

export async function uploadUserAvatar(uid: string, file: File): Promise<string> {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
    throw new Error('Please upload a PNG, JPG, or WebP image.');
  }
  if (file.size > 2 * 1024 * 1024) {
    throw new Error('Image must be under 2 MB.');
  }
  if (!isSupabaseConfigured) {
    throw new Error('Supabase Storage is not configured yet.');
  }

  const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
  const filePath = `${uid}/avatar_${Date.now()}.${ext}`;

  const { error } = await supabase.storage
    .from('avatars')
    .upload(filePath, file, { contentType: file.type, upsert: true });

  if (error) {
    handleSupabaseError(error, OperationType.WRITE, 'storage/avatars');
  }

  const { data } = supabase.storage.from('avatars').getPublicUrl(filePath);
  return data.publicUrl;
}

export async function uploadResponseCardImage(uid: string, dataUrl: string): Promise<string> {
  if (!isSupabaseConfigured) {
    throw new Error('Supabase Storage is not configured yet.');
  }
  const response = await fetch(dataUrl);
  const blob = await response.blob();
  const filePath = `${uid}/card_${Date.now()}.png`;

  const { error } = await supabase.storage
    .from('response-cards')
    .upload(filePath, blob, { contentType: 'image/png', upsert: true });

  if (error) {
    handleSupabaseError(error, OperationType.WRITE, 'storage/response-cards');
  }

  const { data } = supabase.storage.from('response-cards').getPublicUrl(filePath);
  return data.publicUrl;
}

export async function getPublicProfileByUsername(rawUsername: string): Promise<{
  profile: PublicProfile | null;
  isDemo: boolean;
}> {
  const normalized = normalizeHandle(rawUsername);
  if (!normalized) return { profile: null, isDemo: false };

  if (isSupabaseConfigured) {
    try {
      const { data, error } = await supabase
        .from('public_profiles')
        .select('owner_id, username, display_name, bio, avatar_url, theme, prompt_text, accepting_messages, is_suspended, created_at, updated_at')
        .eq('username', normalized)
        .maybeSingle();

      if (!error && data) {
        return { profile: mapPublicProfileRow(data), isDemo: false };
      }
    } catch {
      // Fall through to showcase demo profile if available
    }
  }

  const demo = FEATURED_DEMO_PROFILES.find((p) => p.username === normalized);
  if (demo) return { profile: demo, isDemo: true };
  return { profile: null, isDemo: false };
}

export async function listAllUsersAdmin(): Promise<UserProfile[]> {
  const res = await callTrustedBackend<{ users?: Record<string, unknown>[] }>({
    functionName: 'admin-actions',
    apiPath: '/api/admin/actions',
    body: { action: 'list-users' },
  });
  if (!res.ok) {
    throw new Error(res.data.error || 'Could not load users.');
  }
  return (res.data.users || []).map(mapProfileRow);
}

export async function setUserSuspensionAdmin(
  uid: string,
  isSuspended: boolean
): Promise<void> {
  const res = await callTrustedBackend<{ ok: boolean }>({
    functionName: 'admin-actions',
    apiPath: '/api/admin/actions',
    body: { action: 'suspend-user', userId: uid, isSuspended },
  });
  if (!res.ok) {
    throw new Error(res.data.error || 'Could not update user suspension.');
  }
}

export { checkUsernameWithSuggestions };
