import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCheck, Circle, Flag, MessageSquare, Search, Star, Trash2 } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ReportModal } from '../components/ReportModal';
import { useAuth } from '../contexts/AuthContext';
import { deleteMessage, markMessageRead, toggleMessageFavorite } from '../services/messageService';
import { reportMessage } from '../services/reportService';
import { formatRelativeTime } from '../utils/formatters';
import type { AnonymousMessage, ReportReason } from '../types';

type SimpleFilter = 'all' | 'unread' | 'favorites';

export function InboxPage() {
  const { user, messages } = useAuth();
  const [filter, setFilter] = useState<SimpleFilter>('all');
  const [search, setSearch] = useState('');
  const [pendingDelete, setPendingDelete] = useState<AnonymousMessage | null>(null);
  const [pendingReport, setPendingReport] = useState<AnonymousMessage | null>(null);
  const [busy, setBusy] = useState(false);

  const unreadCount = useMemo(() => messages.filter((m) => !m.isRead).length, [messages]);
  const favCount = useMemo(() => messages.filter((m) => m.isFavorite).length, [messages]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return messages.filter((msg) => {
      if (filter === 'unread' && msg.isRead) return false;
      if (filter === 'favorites' && !msg.isFavorite) return false;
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

  return (
    <AppShell title="Messages">
      <div className="max-w-3xl mx-auto space-y-5">
        {/* Simple Filter & Search */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 rounded-2xl bg-[#EFEAF8] dark:bg-[#1B1629] self-start overflow-x-auto">
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`h-11 px-4 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap ${
                filter === 'all'
                  ? 'bg-white dark:bg-[#2A2242] text-[#141122] dark:text-[#F4F2FA] shadow-xs'
                  : 'text-[#5C5570] dark:text-[#A69EC0]'
              }`}
            >
              All ({messages.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter('unread')}
              className={`h-11 px-4 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap ${
                filter === 'unread'
                  ? 'bg-white dark:bg-[#2A2242] text-[#141122] dark:text-[#F4F2FA] shadow-xs'
                  : 'text-[#5C5570] dark:text-[#A69EC0]'
              }`}
            >
              Unread ({unreadCount})
            </button>
            <button
              type="button"
              onClick={() => setFilter('favorites')}
              className={`h-11 px-4 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap ${
                filter === 'favorites'
                  ? 'bg-white dark:bg-[#2A2242] text-[#141122] dark:text-[#F4F2FA] shadow-xs'
                  : 'text-[#5C5570] dark:text-[#A69EC0]'
              }`}
            >
              Favorites ({favCount})
            </button>
          </div>

          <label className="relative flex-1 sm:max-w-xs">
            <span className="sr-only">Search messages</span>
            <Search className="h-4 w-4 text-[#5C5570] dark:text-[#A69EC0] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search messages..."
              className="w-full h-12 pl-11 pr-4 rounded-2xl border border-[#E7E2F2] dark:border-[#2A2440] bg-white dark:bg-[#161321] text-base focus:border-violet-600 focus:outline-none"
            />
          </label>
        </div>

        {/* Message Cards */}
        {filtered.length === 0 ? (
          <div className="rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] px-6 py-14 text-center">
            <div className="mx-auto h-14 w-14 rounded-2xl bg-violet-100 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300 flex items-center justify-center">
              <MessageSquare className="h-7 w-7" />
            </div>
            <h2 className="mt-5 font-display text-xl font-bold">
              {messages.length === 0 ? 'No messages yet.' : 'No matching messages.'}
            </h2>
            <p className="mt-2 text-base text-[#5C5570] dark:text-[#A69EC0] max-w-sm mx-auto leading-relaxed">
              {messages.length === 0
                ? 'Share your anonymous link with friends to start receiving messages.'
                : 'Try clearing your search or switching filters.'}
            </p>
            {messages.length === 0 && (
              <Link
                to="/dashboard"
                className="mt-6 inline-flex items-center justify-center h-13 px-7 rounded-2xl bg-violet-600 hover:bg-violet-700 text-white text-base font-bold"
              >
                Get my link
              </Link>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {filtered.map((msg) => (
              <article
                key={msg.id}
                className={`rounded-3xl bg-white dark:bg-[#161321] border p-5 sm:p-6 transition-colors ${
                  !msg.isRead
                    ? 'border-violet-300 dark:border-violet-700'
                    : 'border-[#E7E2F2] dark:border-[#2A2440]'
                }`}
              >
                <p className="text-base sm:text-lg leading-relaxed text-[#141122] dark:text-[#F4F2FA]">
                  {msg.content}
                </p>
                <p className="mt-2.5 text-sm text-[#5C5570] dark:text-[#A69EC0]">
                  {formatRelativeTime(msg.createdAt)}
                  {!msg.isRead ? ' · Unread' : ''}
                  {msg.responseText ? ' · Replied' : ''}
                  {msg.isReported ? ' · Reported' : ''}
                </p>

                <div className="mt-4 pt-4 border-t border-[#EFEAF8] dark:border-[#241E38] flex flex-wrap items-center justify-between gap-2.5">
                  <Link
                    to={`/messages/${msg.id}`}
                    className="h-11 px-5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-sm font-semibold inline-flex items-center justify-center transition-colors"
                  >
                    Reply / Share
                  </Link>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      aria-label={msg.isRead ? 'Mark unread' : 'Mark read'}
                      onClick={() => void markMessageRead(msg.id, !msg.isRead)}
                      className="h-11 w-11 rounded-xl border border-[#E7E2F2] dark:border-[#2A2440] text-[#5C5570] dark:text-[#A69EC0] hover:bg-[#F3EFF9] dark:hover:bg-[#1F1A2F] inline-flex items-center justify-center transition-colors"
                    >
                      {msg.isRead ? <CheckCheck className="h-4 w-4 text-violet-600 dark:text-violet-400" /> : <Circle className="h-4 w-4" />}
                    </button>
                    <button
                      type="button"
                      aria-label={msg.isFavorite ? 'Remove favorite' : 'Favorite message'}
                      onClick={() => void toggleMessageFavorite(msg.id, !msg.isFavorite)}
                      className="h-11 w-11 rounded-xl border border-[#E7E2F2] dark:border-[#2A2440] text-[#5C5570] dark:text-[#A69EC0] hover:bg-[#F3EFF9] dark:hover:bg-[#1F1A2F] inline-flex items-center justify-center transition-colors"
                    >
                      <Star className={`h-4 w-4 ${msg.isFavorite ? 'text-amber-500 fill-amber-500' : ''}`} />
                    </button>
                    <button
                      type="button"
                      aria-label="Report message"
                      onClick={() => setPendingReport(msg)}
                      className="h-11 w-11 rounded-xl border border-[#E7E2F2] dark:border-[#2A2440] text-[#5C5570] dark:text-[#A69EC0] hover:text-rose-600 hover:border-rose-300 dark:hover:border-rose-800 inline-flex items-center justify-center transition-colors"
                    >
                      <Flag className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      aria-label="Delete message"
                      onClick={() => setPendingDelete(msg)}
                      className="h-11 w-11 rounded-xl border border-[#E7E2F2] dark:border-[#2A2440] text-[#5C5570] dark:text-[#A69EC0] hover:text-rose-600 hover:border-rose-300 dark:hover:border-rose-800 inline-flex items-center justify-center transition-colors"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete message?"
        description="This message will be permanently deleted from your inbox."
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
