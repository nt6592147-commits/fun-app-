import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCheck,
  Circle,
  Flag,
  Inbox as InboxIcon,
  MoreHorizontal,
  Reply,
  Search,
  Share2,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ReportModal } from '../components/ReportModal';
import { useAuth } from '../contexts/AuthContext';
import { deleteMessage, markMessageRead, toggleMessageFavorite } from '../services/messageService';
import { reportMessage } from '../services/reportService';
import { formatRelativeTime } from '../utils/formatters';
import type { AnonymousMessage, ReportReason } from '../types';

type InboxFilter = 'all' | 'unread' | 'favorites' | 'replied';

export function InboxPage() {
  const { user, messages } = useAuth();
  const [filter, setFilter] = useState<InboxFilter>('all');
  const [search, setSearch] = useState('');
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<AnonymousMessage | null>(null);
  const [pendingReport, setPendingReport] = useState<AnonymousMessage | null>(null);
  const [busy, setBusy] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!openMenuId) return;
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && target.closest(`[data-menu-root="${openMenuId}"]`)) return;
      setOpenMenuId(null);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpenMenuId(null);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [openMenuId]);

  const counts = useMemo(() => {
    let unread = 0;
    let favorites = 0;
    let replied = 0;
    for (const m of messages) {
      if (!m.isRead) unread += 1;
      if (m.isFavorite) favorites += 1;
      if (m.responseText && m.responseText.trim().length > 0) replied += 1;
    }
    return { all: messages.length, unread, favorites, replied };
  }, [messages]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return messages.filter((msg) => {
      if (filter === 'unread' && msg.isRead) return false;
      if (filter === 'favorites' && !msg.isFavorite) return false;
      if (filter === 'replied' && (!msg.responseText || !msg.responseText.trim())) return false;
      if (term) {
        return (
          msg.content.toLowerCase().includes(term) ||
          (msg.responseText || '').toLowerCase().includes(term)
        );
      }
      return true;
    });
  }, [messages, filter, search]);

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    setBusy(true);
    try {
      await deleteMessage(pendingDelete.id);
      setPendingDelete(null);
    } finally {
      setBusy(false);
    }
  };

  const handleReportSubmit = async (reason: ReportReason, details: string) => {
    if (!pendingReport || !user) return;
    await reportMessage({
      messageId: pendingReport.id,
      reporterId: user.uid,
      reportedUsername: pendingReport.recipientUsername,
      reason,
      details,
    });
  };

  const tabs: { id: InboxFilter; label: string; count: number }[] = [
    { id: 'all', label: 'All', count: counts.all },
    { id: 'unread', label: 'Unread', count: counts.unread },
    { id: 'favorites', label: 'Saved', count: counts.favorites },
    { id: 'replied', label: 'Replied', count: counts.replied },
  ];

  const emptyStateCopy = (() => {
    if (messages.length === 0) {
      return {
        title: 'Your inbox is quiet for now',
        body: 'Share your Whisper Link on WhatsApp or Instagram to start receiving honest anonymous messages.',
        action: 'share' as const,
      };
    }
    if (search.trim()) {
      return {
        title: 'No matches found',
        body: `Nothing matched "${search.trim()}". Try a different keyword.`,
        action: 'clear' as const,
      };
    }
    if (filter === 'unread') {
      return {
        title: 'You’re all caught up',
        body: 'Every anonymous message has been read.',
        action: 'all' as const,
      };
    }
    if (filter === 'favorites') {
      return {
        title: 'No saved messages yet',
        body: 'Tap the menu on any message and choose Save to keep favorites handy.',
        action: 'all' as const,
      };
    }
    if (filter === 'replied') {
      return {
        title: 'No replies yet',
        body: 'Open any message to write a reply and share a custom card.',
        action: 'all' as const,
      };
    }
    return {
      title: 'No messages here',
      body: 'Check back soon for new whispers.',
      action: 'all' as const,
    };
  })();

  return (
    <AppShell title="Inbox">
      <div ref={menuContainerRef} className="space-y-5">
        {/* Filter Tabs + Search */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Filter inbox messages"
            className="flex items-center gap-1 p-1 rounded-2xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] self-start overflow-x-auto max-w-full"
          >
            {tabs.map((tab) => {
              const active = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  role="tab"
                  aria-selected={active}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`h-9 px-3 rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap inline-flex items-center gap-1.5 tabular-nums ${
                    active
                      ? 'bg-gradient-to-r from-violet-600 to-pink-500 text-white shadow-xs'
                      : 'text-[#5F5872] dark:text-[#A9A2BD] hover:text-[#151326] dark:hover:text-[#F5F3FF]'
                  }`}
                >
                  <span>{tab.label}</span>
                  {tab.count > 0 && (
                    <span
                      className={`text-[11px] font-mono ${
                        active ? 'text-white/90' : 'text-[#86809E] dark:text-[#7D7596]'
                      }`}
                    >
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="relative sm:w-60">
            <label htmlFor="inbox-search" className="sr-only">
              Search inbox
            </label>
            <Search
              className="h-4 w-4 text-violet-500/80 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="inbox-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search messages..."
              className="w-full h-11 pl-10 pr-9 rounded-2xl border border-[#E7E2F2] dark:border-[#2A2440] bg-white dark:bg-[#161321] text-sm focus:border-violet-500 focus:ring-2 focus:ring-violet-500/15 focus:outline-none"
            />
            {search && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearch('')}
                className="h-7 w-7 rounded-lg absolute right-2 top-1/2 -translate-y-1/2 text-[#6F6882] hover:text-[#151326] dark:hover:text-white inline-flex items-center justify-center"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {/* Message List */}
        {filtered.length === 0 ? (
          <div className="rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] px-6 py-14 text-center space-y-3">
            <div className="h-12 w-12 mx-auto rounded-2xl bg-violet-100 dark:bg-violet-500/15 text-violet-600 dark:text-violet-300 flex items-center justify-center">
              <InboxIcon className="h-6 w-6" aria-hidden="true" />
            </div>
            <div className="space-y-1 max-w-xs mx-auto">
              <p className="font-display text-base font-bold text-[#151326] dark:text-[#F5F3FF]">
                {emptyStateCopy.title}
              </p>
              <p className="text-sm text-[#6F6882] dark:text-[#9890AE]">{emptyStateCopy.body}</p>
            </div>
            {emptyStateCopy.action === 'share' && (
              <Link
                to="/dashboard"
                className="mt-2 inline-flex items-center justify-center h-11 px-5 rounded-2xl bg-gradient-to-r from-violet-600 to-pink-500 hover:from-violet-500 hover:to-pink-400 text-white text-sm font-semibold transition-all shadow-sm"
              >
                Share your link
              </Link>
            )}
            {emptyStateCopy.action === 'clear' && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="mt-2 inline-flex items-center justify-center h-10 px-4 rounded-xl border border-[#DDD5EC] dark:border-[#2F2847] text-sm font-semibold hover:bg-[#F6F3FC] dark:hover:bg-[#1E1930] transition-colors"
              >
                Clear search
              </button>
            )}
            {emptyStateCopy.action === 'all' && (
              <button
                type="button"
                onClick={() => setFilter('all')}
                className="mt-2 inline-flex items-center justify-center h-10 px-4 rounded-xl border border-[#DDD5EC] dark:border-[#2F2847] text-sm font-semibold hover:bg-[#F6F3FC] dark:hover:bg-[#1E1930] transition-colors"
              >
                View all messages
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {filtered.map((msg, idx) => {
              const menuOpen = openMenuId === msg.id;
              const openUpward = idx > 0 && idx >= filtered.length - 2;
              const hasReply = Boolean(msg.responseText && msg.responseText.trim().length > 0);
              return (
                <article
                  key={msg.id}
                  className={`relative rounded-3xl bg-white dark:bg-[#161321] border p-5 transition-all ${
                    !msg.isRead
                      ? 'border-violet-300 dark:border-violet-500/45 shadow-[0_10px_28px_-20px_rgba(124,58,237,0.45)]'
                      : 'border-[#E7E2F2] dark:border-[#2A2440]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <Link
                      to={`/messages/${msg.id}`}
                      className={`text-base leading-relaxed flex-1 min-w-0 hover:text-violet-700 dark:hover:text-violet-300 transition-colors ${
                        !msg.isRead
                          ? 'font-semibold text-[#151326] dark:text-[#F5F3FF]'
                          : 'font-normal text-[#2D283E] dark:text-[#E7E4F3]'
                      }`}
                    >
                      {msg.content}
                    </Link>
                    {!msg.isRead && (
                      <span
                        className="h-2.5 w-2.5 rounded-full bg-gradient-to-br from-violet-600 to-pink-500 shrink-0 mt-2"
                        aria-label="Unread"
                      />
                    )}
                  </div>

                  {hasReply && (
                    <div className="mt-3 text-sm text-[#4A435D] dark:text-[#D4D0E5] rounded-2xl bg-[#F6F3FC] dark:bg-[#100D19] border border-[#EAE4F5] dark:border-[#2A2440] px-3.5 py-2.5">
                      <span className="font-semibold text-violet-600 dark:text-violet-400">Your reply: </span>
                      {msg.responseText}
                    </div>
                  )}

                  <div className="mt-4 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-xs text-[#6F6882] dark:text-[#9890AE]">
                      <span>{formatRelativeTime(msg.createdAt)}</span>
                      {msg.isFavorite && (
                        <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-semibold">
                          <Star className="h-3 w-3 fill-amber-400 text-amber-400" aria-hidden="true" />
                          Saved
                        </span>
                      )}
                      {hasReply && (
                        <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-semibold">
                          <CheckCheck className="h-3 w-3" aria-hidden="true" />
                          Replied
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <Link
                        to={`/messages/${msg.id}`}
                        className="h-9 px-3.5 rounded-xl bg-gradient-to-r from-violet-600 to-pink-500 hover:from-violet-500 hover:to-pink-400 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-all shadow-xs"
                      >
                        <Reply className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{hasReply ? 'View reply' : 'Reply'}</span>
                      </Link>

                      <div className="relative" data-menu-root={msg.id}>
                        <button
                          type="button"
                          aria-label="Message actions"
                          aria-haspopup="menu"
                          aria-expanded={menuOpen}
                          onClick={() => setOpenMenuId((cur) => (cur === msg.id ? null : msg.id))}
                          className="h-9 w-9 rounded-xl border border-[#E7E2F2] dark:border-[#2A2440] text-[#5F5872] dark:text-[#A9A2BD] hover:bg-[#F6F3FC] dark:hover:bg-[#1E1930] hover:text-[#151326] dark:hover:text-[#F5F3FF] inline-flex items-center justify-center transition-colors"
                        >
                          <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                        </button>

                        {menuOpen && (
                          <div
                            role="menu"
                            className={`absolute right-0 ${
                              openUpward ? 'bottom-11' : 'top-11'
                            } z-30 w-44 rounded-2xl bg-white dark:bg-[#1B172A] border border-[#E7E2F2] dark:border-[#2F2847] shadow-xl p-1.5 space-y-0.5`}
                          >
                            <button
                              role="menuitem"
                              type="button"
                              onClick={() => {
                                setOpenMenuId(null);
                                void toggleMessageFavorite(msg.id, !msg.isFavorite);
                              }}
                              className="w-full h-9 px-3 rounded-xl text-sm font-medium flex items-center gap-2 hover:bg-[#F6F3FC] dark:hover:bg-white/6"
                            >
                              <Star
                                className={`h-4 w-4 ${
                                  msg.isFavorite
                                    ? 'fill-amber-400 text-amber-400'
                                    : 'text-[#6F6882] dark:text-[#9890AE]'
                                }`}
                                aria-hidden="true"
                              />
                              <span>{msg.isFavorite ? 'Unsave' : 'Save'}</span>
                            </button>
                            <Link
                              role="menuitem"
                              to={`/messages/${msg.id}`}
                              onClick={() => setOpenMenuId(null)}
                              className="w-full h-9 px-3 rounded-xl text-sm font-medium flex items-center gap-2 hover:bg-[#F6F3FC] dark:hover:bg-white/6"
                            >
                              <Share2 className="h-4 w-4 text-[#6F6882] dark:text-[#9890AE]" aria-hidden="true" />
                              <span>Share card</span>
                            </Link>
                            <button
                              role="menuitem"
                              type="button"
                              onClick={() => {
                                setOpenMenuId(null);
                                void markMessageRead(msg.id, !msg.isRead);
                              }}
                              className="w-full h-9 px-3 rounded-xl text-sm font-medium flex items-center gap-2 hover:bg-[#F6F3FC] dark:hover:bg-white/6"
                            >
                              {msg.isRead ? (
                                <Circle className="h-4 w-4 text-[#6F6882] dark:text-[#9890AE]" aria-hidden="true" />
                              ) : (
                                <CheckCheck className="h-4 w-4 text-violet-500" aria-hidden="true" />
                              )}
                              <span>{msg.isRead ? 'Mark unread' : 'Mark read'}</span>
                            </button>
                            <button
                              role="menuitem"
                              type="button"
                              onClick={() => {
                                setOpenMenuId(null);
                                setPendingReport(msg);
                              }}
                              className="w-full h-9 px-3 rounded-xl text-sm font-medium flex items-center gap-2 hover:bg-[#F6F3FC] dark:hover:bg-white/6"
                            >
                              <Flag className="h-4 w-4 text-[#6F6882] dark:text-[#9890AE]" aria-hidden="true" />
                              <span>Report</span>
                            </button>
                            <button
                              role="menuitem"
                              type="button"
                              onClick={() => {
                                setOpenMenuId(null);
                                setPendingDelete(msg);
                              }}
                              className="w-full h-9 px-3 rounded-xl text-sm font-medium text-rose-500 flex items-center gap-2 hover:bg-rose-500/10"
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                              <span>Delete</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete message?"
        description="This permanently deletes the message."
        confirmLabel="Delete"
        destructive
        busy={busy}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => void handleConfirmDelete()}
      />

      <ReportModal
        open={Boolean(pendingReport)}
        onClose={() => setPendingReport(null)}
        onSubmit={handleReportSubmit}
      />
    </AppShell>
  );
}
