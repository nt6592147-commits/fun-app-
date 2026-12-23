import { DEMO_SHARED_RESPONSES } from '../data/seed';
import { handleSupabaseError, OperationType } from '../lib/errors';
import { callTrustedBackend, isSupabaseConfigured, supabase } from '../lib/supabase';
import type {
  AnonymousMessage,
  MessageCategory,
  MessageStatus,
  ProfileThemeId,
  ReactionEmoji,
  SharedResponse,
} from '../types';
import { moderateMessageInput } from '../utils/moderation';
import { triggerSelfPushEvent } from './pushService';

function mapMessageRow(row: Record<string, unknown>): AnonymousMessage {
  return {
    id: String(row.id || ''),
    recipientId: String(row.recipient_id || ''),
    recipientUsername: String(row.recipient_username || ''),
    content: String(row.content || ''),
    category: (row.category as MessageCategory) || 'general',
    promptText: String(row.prompt_text || ''),
    status: (row.status as MessageStatus) || 'active',
    isRead: Boolean(row.is_read),
    isFavorite: Boolean(row.is_favorite),
    isReported: Boolean(row.is_reported),
    responseText: typeof row.response_text === 'string' ? row.response_text : undefined,
    responseTheme: row.response_theme as ProfileThemeId | undefined,
    createdAt: row.created_at ? new Date(String(row.created_at)) : new Date(),
    updatedAt: row.updated_at ? new Date(String(row.updated_at)) : new Date(),
  };
}

function mapSharedResponseRow(row: Record<string, unknown>): SharedResponse {
  return {
    id: String(row.id || ''),
    messageId: typeof row.message_id === 'string' ? row.message_id : undefined,
    ownerId: String(row.owner_id || ''),
    recipientUsername: String(row.recipient_username || ''),
    displayName: String(row.display_name || ''),
    questionText: String(row.question_text || ''),
    responseText: String(row.response_text || ''),
    theme: (row.theme as ProfileThemeId) || 'violet',
    cardImageUrl: typeof row.card_image_url === 'string' ? row.card_image_url : undefined,
    createdAt: row.created_at ? new Date(String(row.created_at)) : new Date(),
  };
}

const LOCAL_RATE_KEY = 'hushdrop_send_history';
const DEMO_SENT_KEY = 'hushdrop_demo_sent_messages';

function checkLocalRateLimit(username: string): { allowed: boolean; waitSec: number } {
  try {
    const raw = localStorage.getItem(LOCAL_RATE_KEY);
    const map: Record<string, number[]> = raw ? JSON.parse(raw) : {};
    const now = Date.now();
    const list = (map[username] || []).filter((t) => now - t < 60_000);
    if (list.length >= 6) {
      return {
        allowed: false,
        waitSec: Math.max(1, Math.ceil((60_000 - (now - list[0])) / 1000)),
      };
    }
    list.push(now);
    map[username] = list;
    localStorage.setItem(LOCAL_RATE_KEY, JSON.stringify(map));
    return { allowed: true, waitSec: 0 };
  } catch {
    return { allowed: true, waitSec: 0 };
  }
}

export async function sendAnonymousMessage(input: {
  recipientId: string;
  recipientUsername: string;
  content: string;
  category: MessageCategory;
  promptText: string;
  isDemoProfile?: boolean;
  honeypot?: string;
}): Promise<{ ok: boolean; demo?: boolean; id: string }> {
  if (input.honeypot && input.honeypot.trim().length > 0) {
    throw new Error('Submission blocked by spam filter.');
  }

  const localCheck = moderateMessageInput(input.content);
  if (!localCheck.allowed) {
    throw new Error(localCheck.reason || 'Please adjust your message before sending.');
  }

  const rate = checkLocalRateLimit(input.recipientUsername);
  if (!rate.allowed) {
    throw new Error(`Please wait ${rate.waitSec}s before sending another message.`);
  }

  if (input.isDemoProfile) {
    // Still exercise the server validation route on demo profiles
    try {
      const checkRes = await fetch('/api/validate-message', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: localCheck.sanitized,
          recipientUsername: input.recipientUsername,
          website: input.honeypot || '',
        }),
      });
      if (checkRes.status === 400 || checkRes.status === 429) {
        const data = (await checkRes.json().catch(() => ({}))) as { reason?: string };
        throw new Error(data.reason || 'Message could not be sent.');
      }
    } catch (err) {
      if (err instanceof Error && !err.message.includes('fetch') && !err.message.includes('Network')) {
        throw err;
      }
    }

    const demoId = `demo_${Date.now()}`;
    try {
      const raw = localStorage.getItem(DEMO_SENT_KEY);
      const list = raw ? JSON.parse(raw) : [];
      list.unshift({
        id: demoId,
        recipientUsername: input.recipientUsername,
        content: localCheck.sanitized,
        category: input.category,
        createdAt: new Date().toISOString(),
      });
      localStorage.setItem(DEMO_SENT_KEY, JSON.stringify(list.slice(0, 20)));
    } catch {
      // Ignore storage errors
    }
    return { ok: true, demo: true, id: demoId };
  }

  const res = await callTrustedBackend<{ ok: boolean; id?: string }>({
    functionName: 'send-anonymous-message',
    apiPath: '/api/send-message',
    body: {
      recipientUsername: input.recipientUsername,
      content: localCheck.sanitized,
      category: input.category,
      website: input.honeypot || '',
    },
  });

  if (!res.ok) {
    throw new Error(res.data.error || 'Unable to send your message right now.');
  }
  return { ok: true, id: res.data.id || '' };
}

export async function listInboxMessages(uid: string, max = 100): Promise<AnonymousMessage[]> {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase
    .from('messages')
    .select('*')
    .eq('recipient_id', uid)
    .order('created_at', { ascending: false })
    .limit(max);

  if (error) {
    handleSupabaseError(error, OperationType.LIST, 'messages');
  }
  return (data || []).map(mapMessageRow);
}

/**
 * Subscribes to real-time inbox message updates scoped strictly to the recipient via Supabase Realtime.
 */
export function subscribeInboxMessages(
  uid: string,
  onData: (messages: AnonymousMessage[]) => void
): () => void {
  if (!isSupabaseConfigured) {
    onData([]);
    return () => {};
  }

  let active = true;
  const load = async () => {
    try {
      const items = await listInboxMessages(uid, 100);
      if (active) onData(items);
    } catch {
      // Handled gracefully without exposing internal error details in browser console
    }
  };
  void load();

  const channel = supabase
    .channel(`inbox-messages-${uid}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'messages',
        filter: `recipient_id=eq.${uid}`,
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

export async function getMessageById(id: string): Promise<AnonymousMessage | null> {
  if (!isSupabaseConfigured) return null;
  const { data, error } = await supabase
    .from('messages')
    .select('*')
    .eq('id', id)
    .maybeSingle();

  if (error) {
    handleSupabaseError(error, OperationType.GET, 'messages');
  }
  return data ? mapMessageRow(data) : null;
}

export async function markMessageRead(id: string, isRead = true): Promise<void> {
  const { error } = await supabase
    .from('messages')
    .update({ is_read: isRead })
    .eq('id', id);

  if (error) {
    handleSupabaseError(error, OperationType.UPDATE, 'messages');
  }
}

export async function toggleMessageFavorite(id: string, isFavorite: boolean): Promise<void> {
  const { error } = await supabase
    .from('messages')
    .update({ is_favorite: isFavorite })
    .eq('id', id);

  if (error) {
    handleSupabaseError(error, OperationType.UPDATE, 'messages');
  }
}

export async function saveMessageResponse(
  message: AnonymousMessage,
  displayName: string,
  responseText: string,
  theme: ProfileThemeId,
  publishPublicly = true,
  cardImageUrl?: string
): Promise<string | null> {
  const clean = responseText.trim().slice(0, 500);
  if (!clean) throw new Error('Write a response before saving.');

  const { error: msgErr } = await supabase
    .from('messages')
    .update({
      response_text: clean,
      response_theme: theme,
      is_read: true,
    })
    .eq('id', message.id);

  if (msgErr) {
    handleSupabaseError(msgErr, OperationType.UPDATE, 'messages');
  }

  if (publishPublicly) {
    const { data: existingRows } = await supabase
      .from('shared_responses')
      .select('id')
      .eq('message_id', message.id)
      .eq('owner_id', message.recipientId)
      .order('created_at', { ascending: false })
      .limit(1);

    const existingId = existingRows?.[0]?.id ? String(existingRows[0].id) : null;
    const responsePayload = {
      message_id: message.id,
      owner_id: message.recipientId,
      recipient_username: message.recipientUsername,
      display_name: displayName.slice(0, 50),
      question_text: message.content.slice(0, 500),
      response_text: clean,
      theme,
      ...(cardImageUrl !== undefined ? { card_image_url: cardImageUrl || null } : {}),
    };

    const query = existingId
      ? supabase
          .from('shared_responses')
          .update(responsePayload)
          .eq('id', existingId)
          .eq('owner_id', message.recipientId)
      : supabase
          .from('shared_responses')
          .insert({ ...responsePayload, card_image_url: cardImageUrl || null });

    const { data, error } = await query.select('id').single();

    if (error) {
      handleSupabaseError(
        error,
        existingId ? OperationType.UPDATE : OperationType.CREATE,
        'shared_responses'
      );
    }
    void triggerSelfPushEvent('response', message.id).catch(() => {});
    return data?.id ? String(data.id) : existingId;
  }

  void triggerSelfPushEvent('response', message.id).catch(() => {});
  return null;
}

export async function deleteMessage(id: string): Promise<void> {
  const { error } = await supabase.from('messages').delete().eq('id', id);
  if (error) {
    handleSupabaseError(error, OperationType.DELETE, 'messages');
  }
}

export async function listSharedResponsesForUser(username: string): Promise<SharedResponse[]> {
  if (!isSupabaseConfigured) {
    return DEMO_SHARED_RESPONSES.filter((r) => r.recipientUsername === username.toLowerCase());
  }
  const { data, error } = await supabase
    .from('shared_responses')
    .select('*')
    .eq('recipient_username', username.toLowerCase())
    .order('created_at', { ascending: false })
    .limit(10);

  if (error || !data || data.length === 0) {
    return DEMO_SHARED_RESPONSES.filter((r) => r.recipientUsername === username.toLowerCase());
  }
  return data.map(mapSharedResponseRow);
}

export async function reactToMessage(
  messageId: string,
  userId: string,
  reactionType: ReactionEmoji
): Promise<void> {
  const { error } = await supabase.from('reactions').insert({
    message_id: messageId,
    user_id: userId,
    reaction_type: reactionType,
  });
  if (error) {
    handleSupabaseError(error, OperationType.CREATE, 'reactions');
  }
  void triggerSelfPushEvent('reaction', messageId).catch(() => {});
}

export async function listAllMessagesAdmin(): Promise<AnonymousMessage[]> {
  const res = await callTrustedBackend<{ messages?: Record<string, unknown>[] }>({
    functionName: 'admin-actions',
    apiPath: '/api/admin/actions',
    body: { action: 'list-messages' },
  });
  if (!res.ok) {
    throw new Error(res.data.error || 'Could not load messages.');
  }
  return (res.data.messages || []).map(mapMessageRow);
}

export async function updateMessageStatusAdmin(
  id: string,
  status: MessageStatus
): Promise<void> {
  const res = await callTrustedBackend<{ ok: boolean }>({
    functionName: 'admin-actions',
    apiPath: '/api/admin/actions',
    body: { action: 'update-message-status', messageId: id, status },
  });
  if (!res.ok) {
    throw new Error(res.data.error || 'Could not update message status.');
  }
}
