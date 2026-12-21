import type { User } from '@supabase/supabase-js';
import { callTrustedBackend, supabase } from '../lib/supabase';
import { unsubscribeCurrentDevice } from './pushService';
import { normalizeHandle } from '../utils/usernameSuggestions';

const REMEMBERED_USERNAME_KEY = 'hushdrop_remembered_username';

export function getRememberedUsername(): string {
  try {
    return localStorage.getItem(REMEMBERED_USERNAME_KEY) || '';
  } catch {
    return '';
  }
}

export function setRememberedUsername(username: string): void {
  try {
    if (username.trim()) {
      localStorage.setItem(REMEMBERED_USERNAME_KEY, normalizeHandle(username));
    } else {
      localStorage.removeItem(REMEMBERED_USERNAME_KEY);
    }
  } catch {
    // Ignore storage issues
  }
}

interface AuthSessionPayload {
  username: string;
  recoveryCode?: string;
  sessionReady?: boolean;
  session?: { access_token: string; refresh_token: string } | null;
}

export async function signUpWithUsername(
  rawUsername: string,
  password: string
): Promise<{
  userId: string;
  username: string;
  recoveryCode: string;
  user: User | null;
  hasSession: boolean;
}> {
  const res = await callTrustedBackend<AuthSessionPayload>({
    functionName: 'auth-username',
    apiPath: '/api/auth/signup',
    body: { action: 'signup', username: rawUsername, password },
  });

  if (!res.ok) {
    throw new Error(res.data.error || 'Could not create account.');
  }

  let userId = '';
  let user: User | null = null;
  let hasSession = false;

  if (res.data.session?.access_token && res.data.session?.refresh_token) {
    const { data, error } = await supabase.auth.setSession({
      access_token: res.data.session.access_token,
      refresh_token: res.data.session.refresh_token,
    });
    if (error) throw new Error(error.message);
    user = data.user ?? null;
    userId = user?.id || '';
    hasSession = Boolean(data.session && user);
  }

  return {
    userId,
    username: res.data.username || normalizeHandle(rawUsername),
    recoveryCode: res.data.recoveryCode || '',
    user,
    hasSession,
  };
}

export async function loginWithUsername(
  rawUsername: string,
  password: string
): Promise<{ userId: string; username: string; user: User | null }> {
  const res = await callTrustedBackend<AuthSessionPayload>({
    functionName: 'auth-username',
    apiPath: '/api/auth/login',
    body: { action: 'login', username: rawUsername, password },
  });

  if (!res.ok || !res.data.session?.access_token || !res.data.session?.refresh_token) {
    throw new Error(res.data.error || 'Username or password is incorrect.');
  }

  const { data, error } = await supabase.auth.setSession({
    access_token: res.data.session.access_token,
    refresh_token: res.data.session.refresh_token,
  });
  if (error || !data.session || !data.user) {
    throw new Error(error?.message || 'Could not complete sign-in. Please try again.');
  }

  return {
    userId: data.user.id,
    username: res.data.username || normalizeHandle(rawUsername),
    user: data.user,
  };
}

export async function resetPasswordWithRecoveryCode(input: {
  username: string;
  recoveryCode: string;
  newPassword: string;
}): Promise<{ recoveryCode: string }> {
  const res = await callTrustedBackend<{ ok: boolean; recoveryCode?: string }>({
    functionName: 'auth-username',
    apiPath: '/api/auth/recovery',
    body: {
      action: 'reset-with-recovery-code',
      username: input.username,
      recoveryCode: input.recoveryCode,
      newPassword: input.newPassword,
    },
  });

  if (!res.ok) {
    throw new Error(res.data.error || 'Could not reset password.');
  }
  return { recoveryCode: res.data.recoveryCode || '' };
}

export async function rotateRecoveryCode(): Promise<string> {
  const res = await callTrustedBackend<{ ok: boolean; recoveryCode?: string }>({
    functionName: 'auth-username',
    apiPath: '/api/auth/recovery',
    body: { action: 'rotate-recovery-code' },
  });
  if (!res.ok || !res.data.recoveryCode) {
    throw new Error(res.data.error || 'Could not create recovery code.');
  }
  return res.data.recoveryCode;
}

export async function updateBackupEmail(email: string): Promise<string> {
  const res = await callTrustedBackend<{ ok: boolean; backupEmail?: string }>({
    functionName: 'auth-username',
    apiPath: '/api/auth/recovery',
    body: { action: 'update-backup-email', email },
  });
  if (!res.ok) {
    throw new Error(res.data.error || 'Could not save backup email.');
  }
  return res.data.backupEmail || '';
}

export async function getRecoveryStatus(): Promise<{ hasRecoveryCode: boolean; backupEmail: string }> {
  const res = await callTrustedBackend<{ hasRecoveryCode?: boolean; backupEmail?: string }>({
    functionName: 'auth-username',
    apiPath: '/api/auth/recovery',
    body: { action: 'get-recovery-status' },
  });
  if (!res.ok) {
    return { hasRecoveryCode: false, backupEmail: '' };
  }
  return {
    hasRecoveryCode: Boolean(res.data.hasRecoveryCode),
    backupEmail: res.data.backupEmail || '',
  };
}

export async function logoutUser(): Promise<void> {
  await unsubscribeCurrentDevice().catch(() => {});
  await supabase.auth.signOut();
}
