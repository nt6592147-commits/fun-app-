import { handleSupabaseError, OperationType } from '../lib/errors';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { AppNotification, NotificationType } from '../types';

function mapNotificationRow(row: Record<string, unknown>): AppNotification {
  return {
    id: String(row.id || ''),
    userId: String(row.user_id || ''),
    type: (row.type as NotificationType) || 'account',
    title: String(row.title || 'Update'),
    body: String(row.message || ''),
    linkPath: String(row.link_path || '/dashboard'),
    isRead: Boolean(row.is_read),
    createdAt: row.created_at ? new Date(String(row.created_at)) : new Date(),
  };
}

export async function listNotifications(uid: string, max = 50): Promise<AppNotification[]> {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase
    .from('notifications')
    .select('*')
    .eq('user_id', uid)
    .order('created_at', { ascending: false })
    .limit(max);

  if (error) {
    handleSupabaseError(error, OperationType.LIST, 'notifications');
  }
  return (data || []).map(mapNotificationRow);
}

/**
 * Subscribes to authorized real-time notifications via Supabase Realtime.
 */
export function subscribeNotifications(
  uid: string,
  onData: (items: AppNotification[]) => void
): () => void {
  if (!isSupabaseConfigured) {
    onData([]);
    return () => {};
  }

  let active = true;
  const load = async () => {
    try {
      const items = await listNotifications(uid, 50);
      if (active) onData(items);
    } catch {
      // Handled gracefully without exposing internal error details in browser console
    }
  };
  void load();

  const channel = supabase
    .channel(`user-notifications-${uid}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'notifications',
        filter: `user_id=eq.${uid}`,
      },
      () => {
        void load();
      }
    )
    .subscribe();

  return () => {
    active = false;
    void supabase.removeChannel(channel);
  };
}

export async function markNotificationRead(id: string): Promise<void> {
  const { error } = await supabase
    .from('notifications')
    .update({ is_read: true })
    .eq('id', id);

  if (error) {
    handleSupabaseError(error, OperationType.UPDATE, 'notifications');
  }
}

export async function markAllNotificationsRead(items: AppNotification[]): Promise<void> {
  const unreadIds = items.filter((i) => !i.isRead).map((i) => i.id);
  if (unreadIds.length === 0) return;

  const { error } = await supabase
    .from('notifications')
    .update({ is_read: true })
    .in('id', unreadIds);

  if (error) {
    handleSupabaseError(error, OperationType.UPDATE, 'notifications');
  }
}

export async function deleteNotification(id: string): Promise<void> {
  const { error } = await supabase.from('notifications').delete().eq('id', id);
  if (error) {
    handleSupabaseError(error, OperationType.DELETE, 'notifications');
  }
}

export async function createAccountNotification(
  uid: string,
  title: string,
  message: string,
  linkPath = '/dashboard'
): Promise<void> {
  if (!isSupabaseConfigured) return;
  try {
    await supabase.from('notifications').insert({
      user_id: uid,
      type: 'account',
      title: title.slice(0, 100),
      message: message.slice(0, 300),
      link_path: linkPath.slice(0, 160),
      is_read: false,
    });
  } catch {
    // Non-blocking
  }
}
