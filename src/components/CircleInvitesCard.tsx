import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Loader2, Users, X } from 'lucide-react';
import { listMyCircleInvites, respondToCircleInvite } from '../services/circlesService';
import type { CircleInviteItem } from '../types/circles';

interface CircleInvitesCardProps {
  onCountChange?: (count: number) => void;
}

export function CircleInvitesCard({ onCountChange }: CircleInvitesCardProps) {
  const navigate = useNavigate();
  const [invites, setInvites] = useState<CircleInviteItem[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    listMyCircleInvites()
      .then((rows) => {
        if (!active) return;
        setInvites(rows);
        onCountChange?.(rows.length);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [onCountChange]);

  const handleRespond = async (invite: CircleInviteItem, action: 'accept' | 'decline') => {
    setBusyId(invite.id);
    setError('');
    try {
      const res = await respondToCircleInvite(invite.id, action);
      setInvites((prev) => {
        const next = prev.filter((item) => item.id !== invite.id);
        onCountChange?.(next.length);
        return next;
      });
      if (action === 'accept' && res.roomCode) {
        const qs = res.inviteToken ? `?t=${encodeURIComponent(res.inviteToken)}` : '';
        navigate(`/join/${res.roomCode}${qs}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not respond to that invite.');
    } finally {
      setBusyId(null);
    }
  };

  if (invites.length === 0) return null;

  return (
    <section className="rounded-3xl bg-gradient-to-br from-violet-500/10 via-pink-500/8 to-sky-500/10 dark:from-violet-500/15 dark:via-pink-500/10 dark:to-sky-500/10 border border-violet-200 dark:border-violet-500/30 p-4 sm:p-5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-sm font-bold text-[#1B1628] dark:text-[#F5F2FB] flex items-center gap-2">
          <Users className="h-4 w-4 text-violet-600 dark:text-violet-300" aria-hidden="true" />
          <span>Room invitations ({invites.length})</span>
        </h2>
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-300"
        >
          {error}
        </p>
      )}

      <ul className="space-y-2.5">
        {invites.map((inv) => {
          const busy = busyId === inv.id;
          return (
            <li
              key={inv.id}
              className="rounded-2xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className="h-10 w-10 rounded-xl bg-violet-100 dark:bg-violet-500/15 flex items-center justify-center text-xl shrink-0"
                  aria-hidden="true"
                >
                  {inv.roomEmoji}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold truncate">{inv.roomName}</p>
                  <p className="text-xs text-[#5F5872] dark:text-[#A9A2BD] truncate">
                    Invited by {inv.inviterName} · {inv.activeCount}/{inv.maxPlayers} seated
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleRespond(inv, 'decline')}
                  className="h-9 px-3 rounded-xl border border-[#DDD5EC] dark:border-[#2F2847] text-xs font-semibold text-[#5F5872] dark:text-[#A9A2BD] hover:bg-rose-50 dark:hover:bg-rose-950/30 hover:text-rose-600 inline-flex items-center gap-1 disabled:opacity-50 transition-colors"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Decline</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleRespond(inv, 'accept')}
                  className="h-9 px-3.5 rounded-xl bg-gradient-to-r from-violet-600 to-pink-500 hover:from-violet-500 hover:to-pink-400 text-white text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-50 transition-all"
                >
                  {busy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>Join</span>
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
