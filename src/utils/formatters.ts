import type { AnonymousMessage, MessageStats } from '../types';

export function formatRelativeTime(date: Date, now: Date = new Date()): string {
  const diffMs = Math.max(0, now.getTime() - date.getTime());
  const seconds = Math.floor(diffMs / 1000);
  if (seconds < 60) return 'Just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function formatFullDate(date: Date): string {
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function computeMessageStats(messages: AnonymousMessage[], now: Date = new Date()): MessageStats {
  const dayBuckets: { key: string; label: string; count: number }[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now);
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString('en-US', { weekday: 'short' });
    dayBuckets.push({ key, label, count: 0 });
  }

  let unread = 0;
  let favorites = 0;
  let responded = 0;

  for (const msg of messages) {
    if (!msg.isRead) unread++;
    if (msg.isFavorite) favorites++;
    if (msg.responseText && msg.responseText.trim().length > 0) responded++;
    const dayKey = new Date(msg.createdAt).toISOString().slice(0, 10);
    const bucket = dayBuckets.find((b) => b.key === dayKey);
    if (bucket) bucket.count++;
  }

  return {
    total: messages.length,
    unread,
    favorites,
    responded,
    last7Days: dayBuckets.map(({ label, count }) => ({ label, count })),
  };
}

export function getShareOrigin(): string {
  if (typeof window !== 'undefined' && window.location.origin) {
    return window.location.origin;
  }
  return 'https://whisper.app';
}

export function buildPersonalLink(username: string): string {
  return `${getShareOrigin()}/${username}`;
}

export const DEFAULT_SHARE_MESSAGE = 'Send me something on Whisper 👀';

export function buildWhatsAppShareUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function buildXShareUrl(text: string, url?: string): string {
  const params = new URLSearchParams({ text });
  if (url) params.set('url', url);
  return `https://x.com/intent/tweet?${params.toString()}`;
}

export function buildTelegramShareUrl(text: string, url: string): string {
  const params = new URLSearchParams({ text, url });
  return `https://t.me/share/url?${params.toString()}`;
}

export function buildFacebookShareUrl(url: string, quote?: string): string {
  const params = new URLSearchParams({ u: url });
  if (quote && quote.trim()) {
    params.set('quote', quote.trim());
  }
  return `https://www.facebook.com/sharer/sharer.php?${params.toString()}`;
}

export function composeShareText(message: string, url: string): string {
  const cleanMessage = message.trim() || DEFAULT_SHARE_MESSAGE;
  if (!url) return cleanMessage;
  return cleanMessage.includes(url) ? cleanMessage : `${cleanMessage}\n\n${url}`;
}

export type DirectSharePlatform = 'whatsapp' | 'x' | 'facebook' | 'telegram';

export function buildPlatformShareUrl(
  platform: DirectSharePlatform,
  message: string,
  url: string
): string {
  const cleanMessage = message.trim() || DEFAULT_SHARE_MESSAGE;
  switch (platform) {
    case 'whatsapp':
      return buildWhatsAppShareUrl(composeShareText(cleanMessage, url));
    case 'x':
      return buildXShareUrl(cleanMessage, url);
    case 'facebook':
      return buildFacebookShareUrl(url, cleanMessage);
    case 'telegram':
      return buildTelegramShareUrl(cleanMessage, url);
  }
}

