import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Loader2,
  MessageCircle,
  Search,
  Send,
  UserPlus,
  X,
} from 'lucide-react';
import { inviteUserToCircle, searchInvitableUsers } from '../services/circlesService';
import { buildCircleInviteUrl, buildWhatsAppInviteUrl } from '../utils/circles';
import type { InvitableUser } from '../types/circles';

interface InviteBySeatModalProps {
  open: boolean;
  onClose: () => void;
  roomCode: string;
  roomName: string;
  inviteToken?: string | null;
  seatLabel?: string;
  isRegisteredUser: boolean;
}

export function InviteBySeatModal({
  open,
  onClose,
  roomCode,
  roomName,
  inviteToken,
  seatLabel,
  isRegisteredUser,
}: InviteBySeatModalProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<InvitableUser[]>([]);
  const [searching, setSearching] = useState(false);
  const [inviting, setInviting] = useState<Record<string, boolean>>({});
  const [invited, setInvited] = useState<Record<string, boolean>>({});
  const [error, setError] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);

  const inviteUrl = buildCircleInviteUrl(roomCode, inviteToken);
  const whatsappUrl = buildWhatsAppInviteUrl(roomName, inviteUrl);

  useEffect(() => {
    if (!open) return;
    setError('');
    setQuery('');
    setResults([]);
    const focusTimer = setTimeout(() => inputRef.current?.focus(), 60);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  useEffect(() => {
    if (!open || !isRegisteredUser) return;
    const clean = query.trim().replace(/^@+/, '');
    if (clean.length < 2) {
      setResults([]);
      setSearching(false);
      return;
    }
    let cancelled = false;
    setSearching(true);
    setError('');
    const timer = setTimeout(() => {
      searchInvitableUsers(clean)
        .then((users) => {
          if (!cancelled) setResults(users);
        })
        .catch((err) => {
          if (!cancelled) {
            setResults([]);
            setError(err instanceof Error ? err.message : 'Could not search players right now.');
          }
        })
        .finally(() => {
          if (!cancelled) setSearching(false);
        });
    }, 260);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, open, isRegisteredUser]);

  if (!open) return null;

  const handleInvite = async (username: string) => {
    if (inviting[username] || invited[username]) return;
    setInviting((prev) => ({ ...prev, [username]: true }));
    setError('');
    try {
      await inviteUserToCircle(roomCode, username);
      setInvited((prev) => ({ ...prev, [username]: true }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send invite.');
    } finally {
      setInviting((prev) => ({ ...prev, [username]: false }));
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#120E1E]/60 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="invite-seat-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] text-[#1B1628] dark:text-[#F5F2FB] shadow-2xl p-5 sm:p-6 space-y-5 max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-2xl bg-gradient-to-br from-violet-600 to-pink-500 text-white flex items-center justify-center shrink-0">
              <UserPlus className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 id="invite-seat-title" className="font-display text-lg font-bold leading-tight">
                {seatLabel ? `Fill ${seatLabel}` : 'Invite a friend'}
              </h2>
              <p className="text-xs text-[#5F5872] dark:text-[#A9A2BD]">
                Invite by username or share the link.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close invite dialog"
            className="h-9 w-9 rounded-xl border border-[#E7E2F2] dark:border-[#2A2440] flex items-center justify-center text-[#5F5872] hover:text-[#1B1628] dark:hover:text-white transition-colors"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Shareable Link & WhatsApp */}
        <div className="rounded-2xl bg-[#F6F3FC] dark:bg-[#100D19] border border-[#E7E2F2] dark:border-[#2A2440] p-3.5 space-y-2.5">
          <p className="text-xs font-semibold text-[#4A435D] dark:text-[#C5BED8]">
            Share room link
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => void handleCopyLink()}
              className="h-10 rounded-xl bg-white dark:bg-[#1C172C] border border-[#DDD5EC] dark:border-[#2F2847] text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:border-violet-400 transition-colors"
            >
              {copiedLink ? (
                <Check className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{copiedLink ? 'Link copied!' : 'Copy link'}</span>
            </button>
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="h-10 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>WhatsApp</span>
            </a>
          </div>
        </div>

        {/* Username Search (for signed-in Whisper users) */}
        {isRegisteredUser ? (
          <div className="space-y-3">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#7A728F]"
                aria-hidden="true"
              />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search @username..."
                className="w-full h-11 rounded-2xl border border-[#DDD5EC] dark:border-[#2F2847] bg-[#F8F6FC] dark:bg-[#100D19] pl-10 pr-9 text-sm focus:border-violet-500 focus:outline-none"
              />
              {searching && (
                <Loader2
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 h-4 w-4 animate-spin text-violet-500"
                  aria-hidden="true"
                />
              )}
            </div>

            {error && (
              <p
                role="alert"
                className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-300"
              >
                {error}
              </p>
            )}

            {results.length > 0 ? (
              <ul className="space-y-2 max-h-56 overflow-y-auto">
                {results.map((u) => {
                  const isSent = Boolean(invited[u.username]);
                  const isBusy = Boolean(inviting[u.username]);
                  return (
                    <li
                      key={u.username}
                      className="flex items-center justify-between gap-3 rounded-2xl bg-[#F8F6FC] dark:bg-[#100D19] border border-[#E7E2F2] dark:border-[#2A2440] px-3 py-2.5"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {u.avatarUrl ? (
                          <img
                            src={u.avatarUrl}
                            alt=""
                            className="h-9 w-9 rounded-full object-cover shrink-0 border border-[#DDD5EC] dark:border-[#2F2847]"
                          />
                        ) : (
                          <div className="h-9 w-9 rounded-full bg-gradient-to-br from-violet-500 to-pink-500 text-white text-xs font-bold flex items-center justify-center shrink-0">
                            {(u.displayName || u.username).slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="text-sm font-semibold truncate">{u.displayName}</p>
                          <p className="text-xs font-mono text-[#6F6882] dark:text-[#9890AE] truncate">
                            @{u.username}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={isSent || isBusy}
                        onClick={() => void handleInvite(u.username)}
                        className={`h-9 px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1 shrink-0 transition-colors ${
                          isSent
                            ? 'bg-emerald-100 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'bg-violet-600 hover:bg-violet-500 text-white disabled:opacity-60'
                        }`}
                      >
                        {isBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        ) : isSent ? (
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <Send className="h-3 w-3" aria-hidden="true" />
                        )}
                        <span>{isSent ? 'Invited' : 'Invite'}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : query.trim().replace(/^@+/, '').length >= 2 && !searching && !error ? (
              <p className="text-xs text-center py-4 text-[#6F6882] dark:text-[#9890AE]">
                No players found matching &ldquo;{query.trim()}&rdquo;. Share the link above instead!
              </p>
            ) : (
              <p className="text-xs text-center py-2 text-[#6F6882] dark:text-[#9890AE]">
                Type at least 2 letters of a friend&apos;s username to send them an invite.
              </p>
            )}
          </div>
        ) : (
          <p className="text-xs text-center rounded-2xl bg-violet-50 dark:bg-violet-500/10 border border-violet-200 dark:border-violet-500/20 px-4 py-3 text-violet-700 dark:text-violet-300">
            Share the link above to bring more friends in — or sign in to search Whisper usernames.
          </p>
        )}
      </div>
    </div>
  );
}
