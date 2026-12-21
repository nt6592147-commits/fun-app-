import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCheck,
  Circle,
  Flag,
  HelpCircle,
  Inbox as InboxIcon,
  MoreHorizontal,
  Reply,
  Search,
  Share2,
  Star,
  Trash2,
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

  const unreadCount = useMemo(() => messages.filter((m) => !m.isRead).length, [messages]);
  const favCount = useMemo(() => messages.filter((m) => m.isFavorite).length, [messages]);
  const repliedCount = useMemo(() => messages.filter((m) => Boolean(m.responseText)).length, [messages]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return messages.filter((msg) => {
      if (filter === 'unread' && msg.isRead) return false;
      if (filter === 'favorites' && !msg.isFavorite) return false;
      if (filter === 'replied' && !msg.responseText) return false;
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
    { id: 'all', label: 'All', count: messages.length },
    { id: 'unread', label: 'Unread', count: unreadCount },
    { id: 'favorites', label: 'Saved', count: favCount },
    { id: 'replied', label: 'Replied', count: repliedCount },
  ];

  return (
    <AppShell title="Inbox">
      <div ref={menuContainerRef} className="max-w-3xl mx-auto space-y-5">
        {/* Filter Bar & Search */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Filter inbox messages"
            className="flex items-center gap-1 p-1 rounded-2xl bg-[#EFEAF8] dark:bg-[#141020] border border-transparent dark:border-[#28203C] self-start overflow-x-auto max-w-full"
          >
            {tabs.map((tab) => (
              <button
                key={tab.id}
                role="tab"
                aria-selected={filter === tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`h-10 px-3.5 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap tabular-nums ${
                  filter === tab.id
                    ? 'bg-white dark:bg-[#241B3B] text-[#120D21] dark:text-white shadow-xs'
                    : 'text-[#5D5375] dark:text-[#A89DC4] hover:text-[#120D21] dark:hover:text-white'
                }`}
              >
                {tab.label} ({tab.count})
              </button>
            ))}
          </div>

          <label className="relative flex-1 sm:max-w-xs">
            <span className="sr-only">Search inbox</span>
            <Search className="h-4 w-4 text-[#5D5375] dark:text-[#A89DC4] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search"
              className="w-full h-11 pl-11 pr-4 rounded-2xl border border-[#E5DCF7] dark:border-[#28203C] bg-white dark:bg-[#110E1A] text-sm focus:border-violet-500 focus:outline-none"
            />
          </label>
        </div>

        {/* Message List */}
        {filtered.length === 0 ? (
          <div className="rounded-3xl bg-white dark:bg-[#110E1A] border border-[#E5DCF7] dark:border-[#28203C] px-6 py-14 text-center">
            <div className="mx-auto h-14 w-14 rounded-2xl bg-violet-500/12 dark:bg-violet-500/18 text-violet-600 dark:text-pink-400 flex items-center justify-center">
              <InboxIcon className="h-7 w-7" aria-hidden="true" />
            </div>
            <p className="mt-4 text-sm sm:text-base text-[#5D5375] dark:text-[#A89DC4] max-w-xs mx-auto leading-relaxed">
              {messages.length === 0
                ? 'No messages yet. Share your link to get started.'
                : 'No matching messages.'}
            </p>
            {messages.length === 0 && (
              <Link
                to="/dashboard"
                className="mt-6 inline-flex items-center justify-center h-12 px-6 rounded-2xl hd-gradient-bg text-white text-sm font-bold"
              >
                Get your link
              </Link>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-xs text-[#5D5375] dark:text-[#A89DC4] px-1">
              Tap Reply to answer, or Share to post a card.
            </p>
            {filtered.map((msg) => {
              const menuOpen = openMenuId === msg.id;
              return (
                <article
                  key={msg.id}
                  className={`rounded-3xl bg-white dark:bg-[#110E1A] border p-5 sm:p-6 transition-colors ${
                    !msg.isRead
                      ? 'border-violet-500/65 dark:border-pink-500/55'
                      : 'border-[#E5DCF7] dark:border-[#28203C]'
                  }`}
                >
                  <p className="text-base sm:text-lg leading-relaxed">{msg.content}</p>
                  {msg.responseText && (
                    <p className="mt-3 text-sm text-[#5D5375] dark:text-[#C0B6DA] rounded-2xl bg-[#F4F0FC] dark:bg-[#191426] px-4 py-2.5">
                      <span className="font-semibold text-violet-600 dark:text-pink-400">You: </span>
                      {msg.responseText}
                    </p>
                  )}
                  <p className="mt-3 text-xs text-[#5D5375] dark:text-[#A89DC4]">
                    {formatRelativeTime(msg.createdAt)}
                    {!msg.isRead ? ' · New' : ''}
                    {msg.isFavorite ? ' · Saved' : ''}
                    {msg.isReported ? ' · Reported' : ''}
                  </p>

                  {/* Prioritized Actions: Reply, React, Share, Report + More menu */}
                  <div className="mt-4 pt-4 border-t border-[#EFEAF8] dark:border-[#211A33] flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Link
                        to={`/messages/${msg.id}`}
                        className="h-11 px-4 rounded-xl hd-gradient-bg hover:opacity-95 text-white text-sm font-semibold inline-flex items-center gap-1.5 transition-opacity"
                      >
                        <Reply className="h-4 w-4" aria-hidden="true" />
                        <span>Reply</span>
                      </Link>
                      <button
                        type="button"
                        aria-label={msg.isFavorite ? 'Remove favorite' : 'React with star'}
                        aria-pressed={msg.isFavorite}
                        onClick={() => void toggleMessageFavorite(msg.id, !msg.isFavorite)}
                        className={`h-11 px-3.5 rounded-xl border text-sm font-medium inline-flex items-center gap-1.5 transition-colors ${
                          msg.isFavorite
                            ? 'border-amber-400/60 bg-amber-400/10 text-amber-600 dark:text-amber-300'
                            : 'border-[#E5DCF7] dark:border-[#28203C] text-[#5D5375] dark:text-[#A89DC4] hover:bg-[#F2ECFF] dark:hover:bg-[#191426]'
                        }`}
                      >
                        <Star className={`h-4 w-4 ${msg.isFavorite ? 'fill-amber-400 text-amber-400' : ''}`} />
                        <span className="hidden sm:inline">React</span>
                      </button>
                      <Link
                        to={`/messages/${msg.id}`}
                        aria-label="Share message"
                        className="h-11 px-3.5 rounded-xl border border-[#E5DCF7] dark:border-[#28203C] text-[#5D5375] dark:text-[#A89DC4] hover:bg-[#F2ECFF] dark:hover:bg-[#191426] text-sm font-medium inline-flex items-center gap-1.5 transition-colors"
                      >
                        <Share2 className="h-4 w-4" aria-hidden="true" />
                        <span className="hidden sm:inline">Share</span>
                      </Link>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        aria-label="Report message"
                        onClick={() => setPendingReport(msg)}
                        className="h-11 w-11 rounded-xl border border-[#E5DCF7] dark:border-[#28203C] text-[#5D5375] dark:text-[#A89DC4] hover:text-rose-500 hover:border-rose-500/50 inline-flex items-center justify-center transition-colors"
                      >
                        <Flag className="h-4 w-4" />
                      </button>

                      <div className="relative" data-menu-root={msg.id}>
                        <button
                          type="button"
                          aria-label="More options"
                          aria-haspopup="menu"
                          aria-expanded={menuOpen}
                          onClick={() => setOpenMenuId((cur) => (cur === msg.id ? null : msg.id))}
                          className="h-11 w-11 rounded-xl border border-[#E5DCF7] dark:border-[#28203C] text-[#5D5375] dark:text-[#A89DC4] hover:bg-[#F2ECFF] dark:hover:bg-[#191426] inline-flex items-center justify-center transition-colors"
                        >
                          <MoreHorizontal className="h-4 w-4" />
                        </button>

                        {menuOpen && (
                          <div
                            role="menu"
                            className="absolute right-0 bottom-12 z-20 w-44 rounded-2xl bg-white dark:bg-[#171224] border border-[#E5DCF7] dark:border-[#28203C] shadow-lg p-1.5 space-y-0.5"
                          >
                            <Link
                              role="menuitem"
                              to={`/messages/${msg.id}`}
                              onClick={() => setOpenMenuId(null)}
                              className="w-full h-10 px-3 rounded-xl text-sm font-medium flex items-center gap-2 hover:bg-[#F2ECFF] dark:hover:bg-[#231B36]"
                            >
                              <HelpCircle className="h-4 w-4 text-violet-500" aria-hidden="true" />
                              <span>Guess Who?</span>
                            </Link>
                            <button
                              role="menuitem"
                              type="button"
                              onClick={() => {
                                setOpenMenuId(null);
                                void markMessageRead(msg.id, !msg.isRead);
                              }}
                              className="w-full h-10 px-3 rounded-xl text-sm font-medium flex items-center gap-2 hover:bg-[#F2ECFF] dark:hover:bg-[#231B36]"
                            >
                              {msg.isRead ? (
                                <Circle className="h-4 w-4 text-[#5D5375] dark:text-[#A89DC4]" />
                              ) : (
                                <CheckCheck className="h-4 w-4 text-violet-500" />
                              )}
                              <span>{msg.isRead ? 'Mark unread' : 'Mark read'}</span>
                            </button>
                            <button
                              role="menuitem"
                              type="button"
                              onClick={() => {
                                setOpenMenuId(null);
                                setPendingDelete(msg);
                              }}
                              className="w-full h-10 px-3 rounded-xl text-sm font-medium text-rose-500 flex items-center gap-2 hover:bg-rose-500/10"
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
