import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, KeyRound, Lock, Plus, Trash2, Users, X } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { CircleInvitesCard } from '../components/CircleInvitesCard';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { useAuth } from '../contexts/AuthContext';
import { CirclesApiError, deleteCircle, listCircles } from '../services/circlesService';
import { normalizeRoomCode } from '../utils/circles';
import type { CircleRoom } from '../types/circles';

export function CirclesPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const [publicCircles, setPublicCircles] = useState<CircleRoom[]>([]);
  const [myCircles, setMyCircles] = useState<CircleRoom[]>([]);
  const [joinCode, setJoinCode] = useState('');
  const [loading, setLoading] = useState(true);
  const [migrationRequired, setMigrationRequired] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(() => {
    const state = location.state as { notice?: string } | null;
    return typeof state?.notice === 'string' ? state.notice : '';
  });
  const [pendingDelete, setPendingDelete] = useState<CircleRoom | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const state = location.state as { notice?: string } | null;
    if (typeof state?.notice === 'string' && state.notice) {
      setNotice(state.notice);
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [location.pathname, location.state, navigate]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const res = await listCircles();
        if (!active) return;
        setPublicCircles(res.publicCircles || []);
        setMyCircles(res.myCircles || []);
        setMigrationRequired(false);
      } catch (err) {
        if (!active) return;
        if (err instanceof CirclesApiError && err.migrationRequired) {
          setMigrationRequired(true);
        }
        setError(err instanceof Error ? err.message : 'Could not load Circles.');
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, []);

  const handleJoinByCode = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = normalizeRoomCode(joinCode);
    if (cleaned.length < 4) return;
    navigate(`/circles/${cleaned}`);
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    setError('');
    try {
      await deleteCircle(pendingDelete.roomCode);
      setMyCircles((prev) => prev.filter((c) => c.id !== pendingDelete.id));
      setPublicCircles((prev) => prev.filter((c) => c.id !== pendingDelete.id));
      setPendingDelete(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete this room right now.');
      setPendingDelete(null);
    } finally {
      setDeleting(false);
    }
  };

  const renderCircleCard = (circle: CircleRoom) => {
    const isOwner = Boolean(user && circle.hostId === user.uid);
    return (
      <div
        key={circle.id}
        className="rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] hover:border-violet-400/70 p-4 flex items-center justify-between gap-3 transition-all shadow-[0_8px_24px_-20px_rgba(124,58,237,0.22)]"
      >
        <Link to={`/circles/${circle.roomCode}`} className="flex items-center gap-3 min-w-0 flex-1">
          <span
            className="h-11 w-11 rounded-2xl bg-violet-50 dark:bg-violet-500/15 flex items-center justify-center text-xl shrink-0"
            aria-hidden="true"
          >
            {circle.avatarEmoji}
          </span>
          <div className="min-w-0">
            <h3 className="font-display text-sm sm:text-base font-bold truncate text-[#151326] dark:text-[#F5F3FF]">
              {circle.name}
            </h3>
            <p className="mt-0.5 text-xs text-[#6F6882] dark:text-[#9890AE] font-mono inline-flex items-center gap-1.5 tabular-nums">
              {circle.hasPassword && <Lock className="h-3 w-3 text-violet-500" aria-hidden="true" />}
              <span>{circle.roomCode}</span>
              <span>·</span>
              <Users className="h-3 w-3" aria-hidden="true" />
              <span>
                {circle.activeCount !== undefined ? `${circle.activeCount}/` : ''}
                {circle.maxPlayers}
              </span>
            </p>
          </div>
        </Link>

        <div className="flex items-center gap-1.5 shrink-0">
          {isOwner && (
            <button
              type="button"
              aria-label={`Delete ${circle.name}`}
              onClick={() => setPendingDelete(circle)}
              className="h-9 w-9 rounded-xl inline-flex items-center justify-center text-[#6F6882] dark:text-[#9890AE] hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
          <Link
            to={`/circles/${circle.roomCode}`}
            className="h-9 px-3.5 rounded-xl bg-gradient-to-r from-violet-600/12 to-pink-500/12 dark:from-violet-500/20 dark:to-pink-500/20 hover:from-violet-600/20 hover:to-pink-500/20 text-violet-700 dark:text-violet-200 text-xs sm:text-sm font-semibold inline-flex items-center gap-1 transition-colors"
          >
            <span>{circle.status === 'ended' ? 'Summary' : 'Enter'}</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>
    );
  };

  return (
    <AppShell
      title="Circles"
      wide
      actions={
        <Link
          to="/circles/new"
          className="h-9 px-3.5 rounded-xl bg-gradient-to-r from-violet-600 to-pink-500 hover:from-violet-500 hover:to-pink-400 text-white text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-all shadow-sm"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>New Room</span>
        </Link>
      }
    >
      <div className="space-y-6">
        {notice && (
          <div
            role="status"
            className="rounded-2xl bg-violet-50 dark:bg-[#161321] border border-violet-200 dark:border-violet-500/30 px-4 py-3 flex items-center justify-between gap-3 text-sm text-[#1B1628] dark:text-[#E4E4E7]"
          >
            <span>{notice}</span>
            <button
              type="button"
              onClick={() => setNotice('')}
              aria-label="Dismiss notice"
              className="h-7 w-7 rounded-lg text-[#5F5872] dark:text-[#9CA3AF] hover:bg-black/5 dark:hover:bg-white/10 inline-flex items-center justify-center shrink-0"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Pending room invitations with Accept / Decline */}
        <CircleInvitesCard />

        {/* Compact Join by Code Bar */}
        <form
          onSubmit={handleJoinByCode}
          className="rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] p-3 flex flex-col sm:flex-row gap-2.5 shadow-[0_10px_30px_-20px_rgba(124,58,237,0.18)]"
        >
          <label className="relative flex-1">
            <span className="sr-only">Room code</span>
            <KeyRound className="h-4 w-4 text-violet-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={joinCode}
              onChange={(e) => setJoinCode(normalizeRoomCode(e.target.value))}
              placeholder="Have a room code? Enter it here"
              maxLength={12}
              className="w-full h-11 pl-10 pr-3.5 rounded-2xl bg-[#F6F3FC] dark:bg-[#100D19] border border-[#DDD5EC] dark:border-[#2F2847] text-sm font-mono uppercase tracking-wider text-[#1B1628] dark:text-[#F4F4F5] placeholder:font-sans placeholder:normal-case placeholder:tracking-normal placeholder:text-[#7A728F] focus:border-violet-500 focus:outline-none"
            />
          </label>
          <button
            type="submit"
            disabled={joinCode.trim().length < 4}
            className="h-11 px-5 rounded-2xl bg-violet-600 hover:bg-violet-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-semibold whitespace-nowrap transition-colors"
          >
            Join Room
          </button>
        </form>

        {error && (
          <div className="rounded-2xl bg-white dark:bg-[#141417] border border-amber-500/40 p-5 space-y-1">
            <p className="text-sm font-semibold">
              {migrationRequired ? 'Live rooms are not ready yet' : 'Could not load Circles'}
            </p>
            <p className="text-xs text-[#64646F] dark:text-[#9CA3AF]">
              {migrationRequired
                ? 'Online rooms are still being turned on. Check back soon.'
                : error}
            </p>
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 animate-pulse">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-20 rounded-2xl bg-white dark:bg-[#141417] border border-[#E5E5EC] dark:border-[#26262C]"
              />
            ))}
          </div>
        ) : (
          <>
            {myCircles.length > 0 && (
              <section className="space-y-3">
                <h2 className="font-display text-base font-semibold">Your Circles</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {myCircles.map(renderCircleCard)}
                </div>
              </section>
            )}

            <section className="space-y-3">
              <h2 className="font-display text-base font-semibold">Public Circles</h2>
              {publicCircles.length === 0 ? (
                <div className="rounded-2xl bg-white dark:bg-[#141417] border border-[#E5E5EC] dark:border-[#26262C] p-10 text-center">
                  <p className="text-sm text-[#64646F] dark:text-[#9CA3AF]">
                    No active public Circles right now.
                  </p>
                  <Link
                    to="/circles/new"
                    className="mt-4 h-10 px-5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-semibold inline-flex items-center gap-1.5"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>Create a Circle</span>
                  </Link>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {publicCircles.map(renderCircleCard)}
                </div>
              )}
            </section>
          </>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title={pendingDelete ? `Delete "${pendingDelete.name}"?` : 'Delete this room?'}
        description="This permanently deletes the room and its round history for everyone."
        confirmLabel="Delete room"
        destructive
        busy={deleting}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </AppShell>
  );
}
