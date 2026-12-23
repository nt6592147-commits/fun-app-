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
  email?: string;
  emailVerified?: boolean;
  emailStatus?: 'sent' | 'not_configured' | 'failed';
  recoveryCode?: string;
  sessionReady?: boolean;
  session?: { access_token: string; refresh_token: string } | null;
}

export async function signUpWithUsername(
  rawUsername: string,
  password: string,
  options?: { email?: string; confirmPassword?: string; marketingOptIn?: boolean }
): Promise<{
  userId: string;
  username: string;
  email: string;
  emailStatus: 'sent' | 'not_configured' | 'failed';
  recoveryCode: string;
  user: User | null;
  hasSession: boolean;
}> {
  const res = await callTrustedBackend<AuthSessionPayload>({
    functionName: 'auth-username',
    apiPath: '/api/auth/signup',
    body: {
      action: 'signup',
      username: rawUsername,
      email: options?.email || '',
      password,
      confirmPassword: options?.confirmPassword,
      marketingOptIn: Boolean(options?.marketingOptIn),
    },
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
    email: res.data.email || options?.email || '',
    emailStatus: res.data.emailStatus || 'not_configured',
    recoveryCode: res.data.recoveryCode || '',
    user,
    hasSession,
  };
}

export async function loginWithUsername(
  rawIdentifier: string,
  password: string
): Promise<{ userId: string; username: string; user: User | null }> {
  const res = await callTrustedBackend<AuthSessionPayload>({
    functionName: 'auth-username',
    apiPath: '/api/auth/login',
    body: { action: 'login', identifier: rawIdentifier, username: rawIdentifier, password },
  });

  if (!res.ok || !res.data.session?.access_token || !res.data.session?.refresh_token) {
    throw new Error(res.data.error || 'Username/email or password is incorrect.');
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
    username: res.data.username || normalizeHandle(rawIdentifier),
    user: data.user,
  };
}

export interface EmailStatusResponse {
  email: string;
  verified: boolean;
  verifiedAt?: string | null;
  hasRecoveryCode: boolean;
  backupEmail: string;
  emailProviderConfigured: boolean;
  migrationRequired?: boolean;
}

export async function getEmailStatus(): Promise<EmailStatusResponse> {
  const res = await callTrustedBackend<Partial<EmailStatusResponse>>({
    functionName: 'auth-email',
    apiPath: '/api/auth/email-status',
    body: {},
    method: 'GET',
  });
  if (!res.ok) {
    return {
      email: '',
      verified: false,
      hasRecoveryCode: false,
      backupEmail: '',
      emailProviderConfigured: false,
    };
  }
  return {
    email: res.data.email || '',
    verified: Boolean(res.data.verified),
    verifiedAt: res.data.verifiedAt || null,
    hasRecoveryCode: Boolean(res.data.hasRecoveryCode),
    backupEmail: res.data.backupEmail || '',
    emailProviderConfigured: Boolean(res.data.emailProviderConfigured),
    migrationRequired: Boolean(res.data.migrationRequired),
  };
}

export async function verifyEmailToken(
  token: string
): Promise<{ username: string; email: string }> {
  const res = await callTrustedBackend<{ ok: boolean; username?: string; email?: string }>({
    functionName: 'auth-email',
    apiPath: '/api/auth/verify-email',
    body: { token },
  });
  if (!res.ok) {
    throw new Error(res.data.error || 'This verification link is invalid or expired.');
  }
  return { username: res.data.username || '', email: res.data.email || '' };
}

export async function resendVerificationEmail(): Promise<{
  emailStatus: 'sent' | 'not_configured' | 'failed';
  message: string;
  alreadyVerified?: boolean;
}> {
  const res = await callTrustedBackend<{
    ok: boolean;
    alreadyVerified?: boolean;
    emailStatus?: 'sent' | 'not_configured' | 'failed';
    message?: string;
  }>({
    functionName: 'auth-email',
    apiPath: '/api/auth/resend-verification',
    body: {},
  });
  if (!res.ok) {
    throw new Error(res.data.error || 'Could not resend verification email.');
  }
  return {
    emailStatus: res.data.emailStatus || 'not_configured',
    message: res.data.message || 'Verification updated.',
    alreadyVerified: Boolean(res.data.alreadyVerified),
  };
}

export async function updateAccountEmail(email: string): Promise<{
  email: string;
  verified: boolean;
  emailStatus: 'sent' | 'not_configured' | 'failed';
  message: string;
}> {
  const res = await callTrustedBackend<{
    ok: boolean;
    email?: string;
    verified?: boolean;
    emailStatus?: 'sent' | 'not_configured' | 'failed';
    message?: string;
  }>({
    functionName: 'auth-email',
    apiPath: '/api/auth/update-email',
    body: { email },
  });
  if (!res.ok) {
    throw new Error(res.data.error || 'Could not update your email address.');
  }
  return {
    email: res.data.email || email,
    verified: Boolean(res.data.verified),
    emailStatus: res.data.emailStatus || 'not_configured',
    message: res.data.message || 'Email saved.',
  };
}

export async function requestPasswordResetEmail(
  identifier: string
): Promise<{ message: string; emailProviderConfigured: boolean }> {
  const res = await callTrustedBackend<{
    ok: boolean;
    message?: string;
    emailProviderConfigured?: boolean;
  }>({
    functionName: 'auth-email',
    apiPath: '/api/auth/forgot-password',
    body: { identifier },
  });
  if (!res.ok) {
    throw new Error(res.data.error || 'Could not send password reset email.');
  }
  return {
    message:
      res.data.message ||
      'If an account with a verified email matches that info, we sent a reset link.',
    emailProviderConfigured: Boolean(res.data.emailProviderConfigured),
  };
}

export async function completePasswordReset(input: {
  token: string;
  newPassword: string;
  confirmPassword: string;
}): Promise<{ username: string }> {
  const res = await callTrustedBackend<{ ok: boolean; username?: string }>({
    functionName: 'auth-email',
    apiPath: '/api/auth/reset-password',
    body: input,
  });
  if (!res.ok) {
    throw new Error(res.data.error || 'Could not reset password.');
  }
  return { username: res.data.username || '' };
}

export interface EmailPreferencesPayload {
  accountAlerts: boolean;
  gameInvites: boolean;
  productUpdates: boolean;
  releaseAnnouncements: boolean;
  marketingOptInAt: string | null;
  migrationRequired?: boolean;
}

export async function fetchEmailPreferences(): Promise<EmailPreferencesPayload> {
  const res = await callTrustedBackend<Partial<EmailPreferencesPayload>>({
    functionName: 'auth-email',
    apiPath: '/api/account/email-preferences',
    body: {},
    method: 'GET',
  });
  if (!res.ok) {
    return {
      accountAlerts: true,
      gameInvites: true,
      productUpdates: false,
      releaseAnnouncements: false,
      marketingOptInAt: null,
    };
  }
  return {
    accountAlerts: res.data.accountAlerts !== false,
    gameInvites: res.data.gameInvites !== false,
    productUpdates: Boolean(res.data.productUpdates),
    releaseAnnouncements: Boolean(res.data.releaseAnnouncements),
    marketingOptInAt: res.data.marketingOptInAt || null,
    migrationRequired: Boolean(res.data.migrationRequired),
  };
}

export async function updateEmailPreferences(
  patch: Partial<
    Pick<
      EmailPreferencesPayload,
      'accountAlerts' | 'gameInvites' | 'productUpdates' | 'releaseAnnouncements'
    >
  >
): Promise<EmailPreferencesPayload> {
  const session = (await supabase.auth.getSession()).data.session;
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (session?.access_token) headers.Authorization = `Bearer ${session.access_token}`;
  const res = await fetch('/api/account/email-preferences', {
    method: 'PATCH',
    headers,
    body: JSON.stringify(patch),
  });
  const data = (await res.json().catch(() => ({}))) as Partial<EmailPreferencesPayload> & {
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || 'Could not update email preferences.');
  }
  return {
    accountAlerts: data.accountAlerts !== false,
    gameInvites: data.gameInvites !== false,
    productUpdates: Boolean(data.productUpdates),
    releaseAnnouncements: Boolean(data.releaseAnnouncements),
    marketingOptInAt: data.marketingOptInAt || null,
  };
}

export async function unsubscribeByToken(token: string): Promise<void> {
  const res = await callTrustedBackend<{ ok: boolean }>({
    functionName: 'auth-email',
    apiPath: '/api/email/unsubscribe',
    body: { token },
  });
  if (!res.ok) {
    throw new Error(res.data.error || 'This unsubscribe link is invalid or expired.');
  }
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
