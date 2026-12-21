import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, KeyRound, Lock, Orbit, Plus, Trash2, Users } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { GameIntroCard } from '../components/GameIntroCard';
import { TruthOrDareBankPanel } from '../components/TruthOrDareBankPanel';
import { useAuth } from '../contexts/AuthContext';
import { CirclesApiError, deleteCircle, listCircles } from '../services/circlesService';
import { CIRCLE_THEMES, formatIntensityLabel, normalizeRoomCode } from '../utils/circles';
import circlesHeroArt from '../assets/images/circles_hero_art_1797793763418.jpg';
import type { CircleRoom } from '../types/circles';

export function CirclesPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [publicCircles, setPublicCircles] = useState<CircleRoom[]>([]);
  const [myCircles, setMyCircles] = useState<CircleRoom[]>([]);
  const [joinCode, setJoinCode] = useState('');
  const [loading, setLoading] = useState(true);
  const [migrationRequired, setMigrationRequired] = useState(false);
  const [error, setError] = useState('');
  const [pendingDelete, setPendingDelete] = useState<CircleRoom | null>(null);
  const [deleting, setDeleting] = useState(false);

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
    const theme = CIRCLE_THEMES.find((t) => t.id === circle.theme) || CIRCLE_THEMES[0];
    const isOwner = Boolean(user && circle.hostId === user.uid);
    return (
      <div
        key={circle.id}
        className="rounded-3xl bg-white dark:bg-[#110E1A] border border-[#E5DCF7] dark:border-[#28203C] hover:border-violet-500/60 dark:hover:border-pink-500/50 p-5 flex flex-col justify-between gap-4 transition-colors"
      >
        <Link to={`/circles/${circle.roomCode}`} className="space-y-2.5 block min-w-0">
          <div className="flex items-start justify-between gap-3">
            <div className={`h-12 w-12 rounded-2xl bg-gradient-to-br ${theme.gradient} flex items-center justify-center text-2xl shrink-0`}>
              <span aria-hidden="true">{circle.avatarEmoji}</span>
            </div>
            <span className="font-mono text-xs text-[#5D5375] dark:text-[#A89DC4] inline-flex items-center gap-1">
              {circle.hasPassword && <Lock className="h-3.5 w-3.5" aria-hidden="true" />}
              {circle.roomCode}
            </span>
          </div>
          <div>
            <h3 className="font-display text-lg font-bold leading-snug truncate">{circle.name}</h3>
            {circle.description && (
              <p className="mt-1 text-sm text-[#5D5375] dark:text-[#A89DC4] line-clamp-2">
                {circle.description}
              </p>
            )}
          </div>
        </Link>
        <div className="pt-3 border-t border-[#EFEAF8] dark:border-[#211A33] flex items-center justify-between gap-2 text-xs text-[#5D5375] dark:text-[#A89DC4]">
          <span className="inline-flex items-center gap-1.5 tabular-nums">
            <Users className="h-3.5 w-3.5" aria-hidden="true" />
            {circle.activeCount !== undefined ? `${circle.activeCount}/` : 'Up to '}
            {circle.maxPlayers} · {formatIntensityLabel(circle.intensity)}
          </span>
          <div className="flex items-center gap-2 shrink-0">
            {isOwner && (
              <button
                type="button"
                aria-label={`Delete ${circle.name}`}
                onClick={() => setPendingDelete(circle)}
                className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-[#5D5375] dark:text-[#A89DC4] hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
            <Link
              to={`/circles/${circle.roomCode}`}
              className="font-semibold text-violet-600 dark:text-pink-400 inline-flex items-center gap-1"
            >
              {circle.status === 'ended' ? 'Summary' : 'Enter'}
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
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
          className="h-10 px-4 rounded-xl hd-gradient-bg text-white text-sm font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>New Circle</span>
        </Link>
      }
    >
      <div className="space-y-6">
        <GameIntroCard
          introKey="circles"
          title="How Circles work"
          description="Create a room, invite your friends, and play together."
          icon={<Orbit className="h-5 w-5" aria-hidden="true" />}
          steps={['Create a Circle.', 'Invite friends.', 'Start playing.']}
          actionLabel="Start Playing"
        />

        {/* Hero + Join by Code */}
        <section className="relative overflow-hidden rounded-3xl bg-[#090710] border border-violet-500/35 p-6 sm:p-8 text-white">
          <img
            src={circlesHeroArt}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 h-full w-full object-cover opacity-50 pointer-events-none select-none"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#07060B]/95 via-[#07060B]/70 to-[#07060B]/40 pointer-events-none" />

          <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-end">
            <div className="lg:col-span-7 space-y-1.5">
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
                HushDrop Circles
              </h2>
              <p className="text-sm text-white/80">
                Create a room, invite your friends, and play together.
              </p>
            </div>

            <form
              onSubmit={handleJoinByCode}
              className="lg:col-span-5 flex flex-col sm:flex-row gap-2.5"
            >
              <label className="relative flex-1">
                <span className="sr-only">Room code</span>
                <KeyRound className="h-4 w-4 text-white/60 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={joinCode}
                  onChange={(e) => setJoinCode(normalizeRoomCode(e.target.value))}
                  placeholder="Room code"
                  maxLength={12}
                  className="w-full h-12 pl-10 pr-4 rounded-2xl bg-black/55 border border-white/25 text-white placeholder:text-white/50 font-mono text-sm uppercase tracking-wider focus:border-pink-400 focus:outline-none"
                />
              </label>
              <button
                type="submit"
                disabled={joinCode.trim().length < 4}
                className="h-12 px-5 rounded-2xl bg-white text-[#120D21] hover:bg-violet-50 disabled:opacity-50 text-sm font-bold whitespace-nowrap"
              >
                Join
              </button>
            </form>
          </div>
        </section>

        {error && (
          <div className="rounded-3xl bg-white dark:bg-[#110E1A] border border-amber-500/40 p-6 space-y-2">
            <h3 className="font-display text-lg font-bold">
              {migrationRequired ? 'Live rooms are not ready yet' : 'Could not load Circles'}
            </h3>
            <p className="text-sm text-[#5D5375] dark:text-[#A89DC4] leading-relaxed">
              {migrationRequired
                ? 'Online rooms are still being turned on. While you wait, browse and play the ready-to-play questions below.'
                : error}
            </p>
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 animate-pulse">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-44 rounded-3xl bg-white dark:bg-[#110E1A] border border-[#E5DCF7] dark:border-[#28203C]" />
            ))}
          </div>
        ) : (
          <>
            {myCircles.length > 0 && (
              <section className="space-y-3">
                <h2 className="font-display text-xl font-bold tracking-tight">My Circles</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {myCircles.map(renderCircleCard)}
                </div>
              </section>
            )}

            <section className="space-y-3">
              <div className="flex items-center justify-between gap-4">
                <h2 className="font-display text-xl font-bold tracking-tight">Public Circles</h2>
                <Link
                  to="/circles/new"
                  className="text-sm font-semibold text-violet-600 dark:text-pink-400 hover:underline whitespace-nowrap"
                >
                  Create one
                </Link>
              </div>
              {publicCircles.length === 0 ? (
                <div className="rounded-3xl bg-white dark:bg-[#110E1A] border border-[#E5DCF7] dark:border-[#28203C] p-10 text-center">
                  <Orbit className="h-8 w-8 mx-auto text-violet-500" aria-hidden="true" />
                  <p className="mt-3 text-sm sm:text-base text-[#5D5375] dark:text-[#A89DC4] max-w-xs mx-auto">
                    No active Circles. Create one and invite your friends.
                  </p>
                  <Link
                    to="/circles/new"
                    className="mt-5 h-12 px-6 rounded-2xl hd-gradient-bg text-white text-sm font-bold inline-flex items-center gap-2"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>Create a Circle</span>
                  </Link>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {publicCircles.map(renderCircleCard)}
                </div>
              )}
            </section>
          </>
        )}

        <TruthOrDareBankPanel />
      </div>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title={pendingDelete ? `Delete "${pendingDelete.name}"?` : 'Delete this room?'}
        description="This permanently deletes the room and its round history for everyone. This cannot be undone."
        confirmLabel="Delete room"
        destructive
        busy={deleting}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </AppShell>
  );
}
