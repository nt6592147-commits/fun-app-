import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Copy, ExternalLink, MessageCircle, MessageSquare, Share2, Trash2 } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ShareSheet } from '../components/ShareSheet';
import { useAuth } from '../contexts/AuthContext';
import { deleteMessage } from '../services/messageService';
import { buildPersonalLink, buildWhatsAppShareUrl, formatRelativeTime } from '../utils/formatters';
import type { AnonymousMessage } from '../types';

export function DashboardPage() {
  const { profile, messages, unreadMessagesCount } = useAuth();
  const [copied, setCopied] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<AnonymousMessage | null>(null);
  const [busy, setBusy] = useState(false);

  const username = profile?.username || '';
  const personalUrl = username ? buildPersonalLink(username) : '';
  const recentMessages = messages.slice(0, 6);
  const waShareUrl = personalUrl
    ? buildWhatsAppShareUrl(`Send me an anonymous message on Hushdrop! ${personalUrl}`)
    : '';

  const handleCopy = async () => {
    if (!personalUrl) return;
    try {
      await navigator.clipboard.writeText(personalUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // Ignore clipboard failures
    }
  };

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

  return (
    <AppShell
      title="Home"
      actions={
        username ? (
          <Link
            to={`/${username}`}
            className="hidden sm:inline-flex items-center gap-1.5 h-10 px-4 rounded-xl border border-[#E7E2F2] dark:border-[#2A2440] bg-white dark:bg-[#161321] text-sm font-medium hover:bg-[#F3EFF9] dark:hover:bg-[#1F1A2F] transition-colors whitespace-nowrap shrink-0"
          >
            <span>Open my link</span>
            <ExternalLink className="h-4 w-4" />
          </Link>
        ) : null
      }
    >
      <div className="max-w-3xl mx-auto space-y-8">
        {/* Primary Action Card: Your Anonymous Link */}
        <section className="rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] p-6 sm:p-8 shadow-xs">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-bold tracking-wider uppercase text-violet-700 dark:text-violet-300">
                Your anonymous link
              </p>
              {username && (
                <p className="mt-1 text-base font-semibold text-[#141122] dark:text-[#F4F2FA]">
                  @{username}
                </p>
              )}
              <p className="mt-1 text-sm sm:text-base text-[#5C5570] dark:text-[#A69EC0]">
                Share this link with friends so they can send you anonymous messages.
              </p>
            </div>

            <div className="flex items-center gap-5 text-sm">
              <div>
                <p className="text-xs text-[#5C5570] dark:text-[#A69EC0]">Total</p>
                <p className="font-display text-2xl font-bold tabular-nums text-[#141122] dark:text-[#F4F2FA]">
                  {messages.length}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#5C5570] dark:text-[#A69EC0]">Unread</p>
                <p className="font-display text-2xl font-bold tabular-nums text-violet-700 dark:text-violet-300">
                  {unreadMessagesCount}
                </p>
              </div>
            </div>
          </div>

          <div className="mt-5 rounded-2xl bg-[#F5F2FB] dark:bg-[#0F0C18] border border-[#E7E2F2] dark:border-[#2A2440] px-4 sm:px-5 py-4 flex items-center justify-between gap-3">
            <span className="font-mono text-sm sm:text-base font-medium text-[#141122] dark:text-[#F4F2FA] truncate">
              {personalUrl || 'Loading your link...'}
            </span>
          </div>

          <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <button
              type="button"
              disabled={!personalUrl}
              onClick={() => void handleCopy()}
              className="h-14 px-5 rounded-2xl bg-violet-600 hover:bg-violet-700 disabled:opacity-50 text-white text-sm sm:text-base font-bold tracking-wide inline-flex items-center justify-center gap-2 transition-colors"
            >
              {copied ? <Check className="h-5 w-5" /> : <Copy className="h-5 w-5" />}
              <span>{copied ? 'COPIED!' : 'COPY LINK'}</span>
            </button>
            <a
              href={waShareUrl || '#'}
              target="_blank"
              rel="noopener noreferrer"
              aria-disabled={!waShareUrl}
              className={`h-14 px-5 rounded-2xl border-2 border-[#E7E2F2] dark:border-[#2A2440] text-[#141122] dark:text-[#F4F2FA] hover:bg-[#F5F2FB] dark:hover:bg-[#1E192E] text-sm sm:text-base font-bold tracking-wide inline-flex items-center justify-center gap-2 transition-colors ${!waShareUrl ? 'pointer-events-none opacity-50' : ''}`}
            >
              <MessageCircle className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
              <span>WHATSAPP</span>
            </a>
            <button
              type="button"
              disabled={!personalUrl}
              onClick={() => setShareOpen(true)}
              className="h-14 px-5 rounded-2xl border-2 border-violet-600 dark:border-violet-500 text-violet-700 dark:text-violet-300 hover:bg-violet-50 dark:hover:bg-violet-950/35 disabled:opacity-50 text-sm sm:text-base font-bold tracking-wide inline-flex items-center justify-center gap-2 transition-colors"
            >
              <Share2 className="h-5 w-5" />
              <span>SHARE LINK</span>
            </button>
          </div>
        </section>

        {/* Secondary Section: Your Messages */}
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-4 px-1">
            <h2 className="font-display text-lg sm:text-xl font-bold tracking-tight uppercase text-[#141122] dark:text-[#F4F2FA]">
              Your messages
            </h2>
            {messages.length > 0 && (
              <Link
                to="/inbox"
                className="text-sm font-semibold text-violet-700 dark:text-violet-300 hover:underline whitespace-nowrap shrink-0"
              >
                See all ({messages.length})
              </Link>
            )}
          </div>

          {messages.length === 0 ? (
            <div className="rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] px-6 py-12 sm:py-14 text-center">
              <div className="mx-auto h-14 w-14 rounded-2xl bg-violet-100 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300 flex items-center justify-center">
                <MessageSquare className="h-7 w-7" />
              </div>
              <h3 className="mt-5 font-display text-xl font-bold text-[#141122] dark:text-[#F4F2FA]">
                No messages yet.
              </h3>
              <p className="mt-2 text-base text-[#5C5570] dark:text-[#A69EC0] max-w-sm mx-auto leading-relaxed">
                Share your anonymous link with friends to start receiving messages.
              </p>
              {username && (
                <button
                  type="button"
                  onClick={() => setShareOpen(true)}
                  className="mt-6 h-13 px-7 rounded-2xl bg-violet-600 hover:bg-violet-700 text-white text-base font-bold tracking-wide inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <Share2 className="h-5 w-5" />
                  <span>SHARE MY LINK</span>
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {recentMessages.map((msg) => (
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
                    {!msg.isRead ? ' · New' : ''}
                  </p>

                  <div className="mt-4 pt-4 border-t border-[#EFEAF8] dark:border-[#241E38] flex flex-wrap items-center gap-2.5">
                    <Link
                      to={`/messages/${msg.id}`}
                      className="h-11 px-5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-sm font-semibold inline-flex items-center justify-center transition-colors"
                    >
                      Reply / Share
                    </Link>
                    <button
                      type="button"
                      onClick={() => setPendingDelete(msg)}
                      className="h-11 px-4 rounded-xl border border-[#E7E2F2] dark:border-[#2A2440] text-sm font-medium text-[#5C5570] dark:text-[#A69EC0] hover:text-rose-600 hover:border-rose-300 dark:hover:border-rose-800 inline-flex items-center gap-2 transition-colors"
                    >
                      <Trash2 className="h-4 w-4" />
                      <span>Delete</span>
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>

      {username && (
        <ShareSheet
          open={shareOpen}
          username={username}
          promptText={profile?.promptText || 'Send me an anonymous message.'}
          onClose={() => setShareOpen(false)}
        />
      )}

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
    </AppShell>
  );
}
