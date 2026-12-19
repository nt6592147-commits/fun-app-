import { handleSupabaseError, OperationType } from '../lib/errors';
import { callTrustedBackend, isSupabaseConfigured, supabase } from '../lib/supabase';
import type { BlockedRule, PlatformStats } from '../types';

export { listReportsAdmin, reportMessage, updateReportStatusAdmin } from './reportService';

export async function listBlockedRules(uid: string): Promise<BlockedRule[]> {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase
    .from('blocked_users')
    .select('*')
    .eq('user_id', uid)
    .order('created_at', { ascending: false })
    .limit(50);

  if (error) {
    handleSupabaseError(error, OperationType.LIST, 'blocked_users');
  }

  return (data || []).map((row) => ({
    id: String(row.id || ''),
    ownerId: String(row.user_id || ''),
    blockedUserId: typeof row.blocked_user_id === 'string' ? row.blocked_user_id : undefined,
    blockedTag: String(row.blocked_tag || row.blocked_user_id || ''),
    reason: String(row.reason || ''),
    createdAt: row.created_at ? new Date(String(row.created_at)) : new Date(),
  }));
}

export async function addBlockedRule(
  uid: string,
  blockedTag: string,
  reason = ''
): Promise<BlockedRule> {
  const cleanTag = blockedTag.trim().toLowerCase().slice(0, 80);
  if (cleanTag.length < 2) {
    throw new Error('Enter at least 2 characters to block.');
  }

  const { data, error } = await supabase
    .from('blocked_users')
    .insert({
      user_id: uid,
      blocked_tag: cleanTag,
      reason: reason.trim().slice(0, 160),
    })
    .select('*')
    .single();

  if (error) {
    handleSupabaseError(error, OperationType.CREATE, 'blocked_users');
  }

  return {
    id: String(data.id),
    ownerId: uid,
    blockedTag: cleanTag,
    reason: reason.trim(),
    createdAt: data.created_at ? new Date(String(data.created_at)) : new Date(),
  };
}

export async function removeBlockedRule(id: string): Promise<void> {
  const { error } = await supabase.from('blocked_users').delete().eq('id', id);
  if (error) {
    handleSupabaseError(error, OperationType.DELETE, 'blocked_users');
  }
}

export async function getPlatformStatsAdmin(): Promise<PlatformStats> {
  const res = await callTrustedBackend<PlatformStats>({
    functionName: 'admin-actions',
    apiPath: '/api/admin/actions',
    body: { action: 'stats' },
  });
  if (!res.ok) {
    throw new Error(res.data.error || 'Could not load platform statistics.');
  }
  return {
    totalUsers: Number(res.data.totalUsers || 0),
    totalMessages: Number(res.data.totalMessages || 0),
    openReports: Number(res.data.openReports || 0),
    suspendedAccounts: Number(res.data.suspendedAccounts || 0),
  };
}
