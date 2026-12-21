import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Bookmark,
  Check,
  Copy,
  Crown,
  Flag,
  Loader2,
  LogOut,
  Pause,
  Play,
  RefreshCw,
  Send,
  Shield,
  SkipForward,
  Sparkles,
  Square,
  Trash2,
  Users,
  Zap,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { GameIntroCard } from '../components/GameIntroCard';
import { SpinBottleStage } from '../components/SpinBottleStage';
import { TruthOrDareBankPanel } from '../components/TruthOrDareBankPanel';
import {
  chooseCircleChallenge,
  CirclesApiError,
  deleteCircle,
  getCircleSnapshot,
  joinCircle,
  leaveCircle,
  reportCircleChallenge,
  respondToCircleChallenge,
  sendCircleReaction,
  sendHostAction,
  spinCircleBottle,
} from '../services/circlesService';
import {
  canMemberChooseChallenge,
  canMemberCompleteOrSkip,
  CIRCLE_AVATAR_EMOJIS,
  CIRCLE_CATEGORIES,
  CIRCLE_REACTION_EMOJIS,
  CIRCLE_THEMES,
  formatGameModeLabel,
  formatIntensityLabel,
  getRequiredPlayersForMode,
  resolveCurrentSpinner,
  SPECIAL_EVENT_META,
  splitRoundAnswers,
} from '../utils/circles';
import { getShareOrigin } from '../utils/formatters';
import type { CircleIntensity, CircleSnapshot, CircleSpecialEvent } from '../types/circles';

export function CircleRoomPage() {
  const { code = '' } = useParams();
  const navigate = useNavigate();
  const { user, profile } = useAuth();

  const [snapshot, setSnapshot] = useState<CircleSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionNotice, setActionNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [isSpinning, setIsSpinning] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [showHostDrawer, setShowHostDrawer] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Join gate fields
  const [nickname, setNickname] = useState(profile?.displayName || '');
  const [avatarEmoji, setAvatarEmoji] = useState('😎');
  const [roomPassword, setRoomPassword] = useState('');

  // Gameplay fields
  const [selectedCategory, setSelectedCategory] = useState('');
  const [customPrompt, setCustomPrompt] = useState('');
  const [answerText, setAnswerText] = useState('');
  const [reportSent, setReportSent] = useState(false);

  const lastNonceRef = useRef('');
  const fetchSeqRef = useRef(0);
  const spinTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const scheduleSpinStop = useCallback(() => {
    if (spinTimerRef.current !== null) {
      window.clearTimeout(spinTimerRef.current);
    }
    spinTimerRef.current = window.setTimeout(() => {
      setIsSpinning(false);
      spinTimerRef.current = null;
    }, 2850);
  }, []);

  useEffect(() => {
    return () => {
      if (spinTimerRef.current !== null) window.clearTimeout(spinTimerRef.current);
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const fetchSnapshot = useCallback(
    async (silent = false) => {
      if (!code) return;
      const seq = ++fetchSeqRef.current;
      if (!silent) setLoading(true);
      try {
        const next = await getCircleSnapshot(code);
        // Ignore stale out-of-order responses
        if (seq < fetchSeqRef.current) return;
        setSnapshot(next);
        setError('');
        if (next.circle.spinNonce && next.circle.spinNonce !== lastNonceRef.current) {
          if (lastNonceRef.current !== '') {
            setIsSpinning(true);
            scheduleSpinStop();
          }
          lastNonceRef.current = next.circle.spinNonce;
        }
      } catch (err) {
        if (seq < fetchSeqRef.current) return;
        if (!silent) {
          setError(err instanceof Error ? err.message : 'Could not load Circle.');
        }
      } finally {
        if (!silent && seq >= fetchSeqRef.current) setLoading(false);
      }
    },
    [code, scheduleSpinStop]
  );

  useEffect(() => {
    void fetchSnapshot(false);
  }, [fetchSnapshot]);

  // Realtime subscription + fast active-tab polling (keeps private Circles in sync) + reconnect resync
  useEffect(() => {
    if (!snapshot?.circle.id) return;
    const circleId = snapshot.circle.id;
    const isPlaying = snapshot.circle.status === 'playing';

    let channel: ReturnType<NonNullable<typeof supabase>['channel']> | null = null;
    if (supabase) {
      channel = supabase
        .channel(`circle-${circleId}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'circles', filter: `id=eq.${circleId}` }, () => {
          void fetchSnapshot(true);
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'circle_members', filter: `circle_id=eq.${circleId}` }, () => {
          void fetchSnapshot(true);
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'circle_rounds', filter: `circle_id=eq.${circleId}` }, () => {
          void fetchSnapshot(true);
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'circle_challenges', filter: `circle_id=eq.${circleId}` }, () => {
          void fetchSnapshot(true);
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'circle_answers', filter: `circle_id=eq.${circleId}` }, () => {
          void fetchSnapshot(true);
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'circle_events', filter: `circle_id=eq.${circleId}` }, () => {
          void fetchSnapshot(true);
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'circle_reactions', filter: `circle_id=eq.${circleId}` }, () => {
          void fetchSnapshot(true);
        })
        .subscribe();
    }

    const pollMs = isPlaying ? 2000 : 4000;
    const pollId = window.setInterval(() => {
      if (!document.hidden) {
        void fetchSnapshot(true);
      }
    }, pollMs);

    const handleResync = () => {
      if (!document.hidden) {
        void fetchSnapshot(true);
      }
    };
    window.addEventListener('online', handleResync);
    document.addEventListener('visibilitychange', handleResync);

    return () => {
      window.clearInterval(pollId);
      window.removeEventListener('online', handleResync);
      document.removeEventListener('visibilitychange', handleResync);
      if (channel && supabase) {
        void supabase.removeChannel(channel);
      }
    };
  }, [snapshot?.circle.id, snapshot?.circle.status, fetchSnapshot]);

  const players = useMemo(
    () => (snapshot?.members || []).filter((m) => m.role === 'host' || m.role === 'player'),
    [snapshot?.members]
  );

  const selectedPlayer = useMemo(
    () => players.find((p) => p.id === snapshot?.currentRound?.selectedMemberId) || null,
    [players, snapshot?.currentRound?.selectedMemberId]
  );

  // Under traditional bottle-spin rules, the player who SPUN the bottle (secondaryMemberId) is the QUESTIONER.
  const questionerPlayer = useMemo(() => {
    const serverQ = players.find((p) => p.id === snapshot?.currentRound?.secondaryMemberId) || null;
    return serverQ && serverQ.id !== selectedPlayer?.id ? serverQ : null;
  }, [players, snapshot?.currentRound?.secondaryMemberId, selectedPlayer?.id]);

  // Server-authoritative next spinner resolution
  const spinnerResolution = useMemo(() => {
    if (!snapshot) {
      return { spinner: null, canSpin: false, reason: 'no_players' as const };
    }
    const local = resolveCurrentSpinner(
      players,
      snapshot.currentRound,
      snapshot.circle.selectedMemberId
    );
    if (!local.canSpin) return local;
    if (snapshot.currentSpinnerMemberId) {
      const matched = players.find((p) => p.id === snapshot.currentSpinnerMemberId);
      if (matched) return { spinner: matched, canSpin: true, reason: 'ready' as const };
    }
    return local;
  }, [snapshot, players]);

  const turnSpinner = spinnerResolution.spinner;

  const requiredPlayers = snapshot
    ? getRequiredPlayersForMode(snapshot.circle.gameMode, snapshot.circle.minPlayers)
    : 4;
  const playersNeeded = Math.max(0, requiredPlayers - players.length);

  const isHost = snapshot?.me?.role === 'host';
  const canDeleteRoom = Boolean(
    isHost || (user && snapshot?.circle.hostId && snapshot.circle.hostId === user.uid)
  );
  const isSelectedMe = Boolean(snapshot?.me && selectedPlayer && snapshot.me.id === selectedPlayer.id);
  const isQuestionerMe = Boolean(snapshot?.me && questionerPlayer && snapshot.me.id === questionerPlayer.id);
  const isTurnSpinnerMe = Boolean(snapshot?.me && turnSpinner && snapshot.me.id === turnSpinner.id);
  const canSpinNow = Boolean(
    snapshot &&
      snapshot.circle.status === 'playing' &&
      snapshot.me &&
      snapshot.me.role !== 'spectator' &&
      spinnerResolution.canSpin &&
      isTurnSpinnerMe &&
      !busy &&
      !isSpinning
  );
  const canChooseNow = Boolean(
    snapshot && canMemberChooseChallenge(snapshot.me, snapshot.currentRound, players)
  );
  const canCompleteOrSkipNow = Boolean(
    snapshot && canMemberCompleteOrSkip(snapshot.me, snapshot.currentRound, players)
  );
  const { selectedAnswers, groupReplies } = useMemo(
    () =>
      splitRoundAnswers(
        snapshot?.answers || [],
        snapshot?.currentRound?.id,
        snapshot?.currentChallenge?.id,
        selectedPlayer?.id
      ),
    [snapshot?.answers, snapshot?.currentRound?.id, snapshot?.currentChallenge?.id, selectedPlayer?.id]
  );
  const inviteUrl = snapshot ? `${getShareOrigin()}/join/${snapshot.circle.roomCode}` : '';

  const showToast = (text: string) => {
    setActionNotice(text);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setActionNotice(''), 2600);
  };

  const handleCopyInvite = async () => {
    if (!inviteUrl) return;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleJoin = async (e: FormEvent, asSpectator = false) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const next = await joinCircle(code, {
        nickname: user ? undefined : nickname.trim(),
        avatarEmoji,
        password: roomPassword.trim() || undefined,
        asSpectator,
      });
      setSnapshot(next);
    } catch (err) {
      setError(err instanceof CirclesApiError ? err.message : 'Could not join Circle.');
    } finally {
      setBusy(false);
    }
  };

  const handleLeave = async () => {
    await leaveCircle(code).catch(() => {});
    navigate('/circles');
  };

  const handleDeleteCircle = async () => {
    setDeleting(true);
    setError('');
    try {
      await deleteCircle(code);
      navigate('/circles');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete this room right now.');
      setDeleteOpen(false);
    } finally {
      setDeleting(false);
    }
  };

  const handleHostAction = async (payload: Parameters<typeof sendHostAction>[1]) => {
    setBusy(true);
    setError('');
    try {
      const next = await sendHostAction(code, payload);
      setSnapshot(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSpin = async () => {
    if (!canSpinNow || isSpinning || busy) return;
    setBusy(true);
    setError('');
    setReportSent(false);
    try {
      const next = await spinCircleBottle(code);
      setSnapshot(next);
      lastNonceRef.current = next.circle.spinNonce;
      setIsSpinning(true);
      scheduleSpinStop();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not spin bottle.');
      void fetchSnapshot(true);
    } finally {
      setBusy(false);
    }
  };

  const handleChoose = async (choice: 'truth' | 'dare' | 'ai_surprise' | 'group', reroll = false) => {
    setBusy(true);
    setError('');
    setReportSent(false);
    try {
      const next = await chooseCircleChallenge(code, {
        choice,
        category: selectedCategory || undefined,
        customHostPrompt: isHost && customPrompt.trim() ? customPrompt.trim() : undefined,
        reroll,
        roundId: snapshot?.currentRound?.id,
      });
      setSnapshot(next);
      if (customPrompt.trim()) setCustomPrompt('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load challenge.');
      void fetchSnapshot(true);
    } finally {
      setBusy(false);
    }
  };

  const handleRespond = async (action: 'answer' | 'complete' | 'skip', completeTurn = false) => {
    setBusy(true);
    setError('');
    try {
      const trimmed = answerText.trim();
      const next = await respondToCircleChallenge(code, {
        action,
        answerText: trimmed || undefined,
        roundId: snapshot?.currentRound?.id,
        challengeId: snapshot?.currentChallenge?.id,
        completeTurn: action === 'answer' ? completeTurn : undefined,
      });
      setSnapshot(next);
      if (trimmed) setAnswerText('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update turn.');
      void fetchSnapshot(true);
    } finally {
      setBusy(false);
    }
  };

  const handleReaction = async (emoji: string) => {
    await sendCircleReaction(code, emoji, snapshot?.currentRound?.id).catch(() => {});
    showToast(`Sent ${emoji}`);
  };

  const handleReportChallenge = async () => {
    await reportCircleChallenge(
      code,
      snapshot?.currentChallenge?.id,
      'inappropriate',
      'Flagged from live Circle room'
    ).catch(() => {});
    setReportSent(true);
    showToast('Thanks — challenge flagged for review.');
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#07060B] text-white flex items-center justify-center p-6">
        <Loader2 className="h-8 w-8 animate-spin text-violet-400" aria-label="Loading Circle" />
      </div>
    );
  }

  if (!snapshot) {
    return (
      <div className="min-h-screen bg-[#07060B] text-[#F6F3FF] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-3xl bg-[#110E1A] border border-[#28203C] p-8 text-center space-y-4">
          <h1 className="font-display text-2xl font-bold">Circle unavailable</h1>
          <p className="text-sm text-[#A89DC4]">{error || 'This room could not be found.'}</p>
          <Link
            to="/circles"
            className="inline-flex items-center justify-center h-12 px-6 rounded-2xl hd-gradient-bg text-white text-sm font-bold"
          >
            Back to Circles
          </Link>
        </div>
      </div>
    );
  }

  const { circle, currentRound, currentChallenge, events, reactions, summary, me } = snapshot;
  const theme = CIRCLE_THEMES.find((t) => t.id === circle.theme) || CIRCLE_THEMES[0];

  // Guest / non-member Join Gate
  if (!me) {
    return (
      <div className="min-h-screen bg-[#07060B] text-[#F6F3FF] flex items-center justify-center px-5 py-10">
        <div className="w-full max-w-md rounded-3xl bg-[#110E1A] border border-[#28203C] overflow-hidden">
          <div className={`bg-gradient-to-br ${theme.gradient} p-7 text-white`}>
            <p className="font-mono text-xs uppercase tracking-widest opacity-85">
              Room {circle.roomCode}
            </p>
            <div className="mt-3 flex items-center gap-3">
              <span className="text-3xl">{circle.avatarEmoji}</span>
              <h1 className="font-display text-2xl font-bold">{circle.name}</h1>
            </div>
            {circle.description && (
              <p className="mt-2 text-sm text-white/90">{circle.description}</p>
            )}
          </div>

          <form onSubmit={(e) => void handleJoin(e, false)} className="p-6 sm:p-7 space-y-5">
            {!user && (
              <>
                <label className="block">
                  <span className="text-sm font-semibold">Pick a nickname</span>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={32}
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    placeholder="Your display name"
                    className="mt-2 w-full h-12 rounded-2xl border border-[#28203C] bg-[#090710] px-4 text-base text-white focus:border-violet-500 focus:outline-none"
                  />
                </label>

                <div>
                  <span className="text-sm font-semibold">Pick an avatar</span>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {CIRCLE_AVATAR_EMOJIS.map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => setAvatarEmoji(emoji)}
                        className={`h-11 w-11 rounded-xl border text-xl ${
                          avatarEmoji === emoji
                            ? 'border-pink-400 bg-violet-500/25'
                            : 'border-[#28203C] bg-[#090710]'
                        }`}
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            {user && (
              <div className="rounded-2xl bg-[#191426] border border-[#28203C] px-4 py-3 text-sm">
                Joining as <span className="font-bold text-white">{profile?.displayName || profile?.username}</span>
              </div>
            )}

            {circle.hasPassword && (
              <label className="block">
                <span className="text-sm font-semibold">Room password</span>
                <input
                  type="password"
                  required
                  value={roomPassword}
                  onChange={(e) => setRoomPassword(e.target.value)}
                  placeholder="Enter password"
                  className="mt-2 w-full h-12 rounded-2xl border border-[#28203C] bg-[#090710] px-4 text-base text-white focus:border-violet-500 focus:outline-none"
                />
              </label>
            )}

            {error && <p role="alert" className="text-sm font-medium text-rose-400">{error}</p>}

            <button
              type="submit"
              disabled={busy}
              className="w-full h-13 rounded-2xl hd-gradient-bg text-white text-base font-bold disabled:opacity-60"
            >
              {busy ? 'Joining...' : 'Join Circle'}
            </button>

            {circle.allowSpectators && (
              <button
                type="button"
                disabled={busy}
                onClick={(e) => void handleJoin(e as unknown as FormEvent, true)}
                className="w-full h-11 rounded-2xl border border-[#28203C] text-sm font-semibold text-[#C0B6DA] hover:bg-[#191426]"
              >
                Watch as spectator
              </button>
            )}
          </form>
        </div>
      </div>
    );
  }

  // Waiting for host approval
  if (me.status === 'pending') {
    return (
      <div className="min-h-screen bg-[#07060B] text-[#F6F3FF] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-3xl bg-[#110E1A] border border-[#28203C] p-8 text-center space-y-4">
          <Loader2 className="h-8 w-8 mx-auto animate-spin text-pink-400" />
          <h1 className="font-display text-2xl font-bold">Waiting for the host</h1>
          <p className="text-sm text-[#A89DC4]">
            Your request to join <strong>{circle.name}</strong> has been sent. Stay right here — you&apos;ll enter automatically once approved.
          </p>
        </div>
      </div>
    );
  }

  const eventMeta = circle.activeEvent ? SPECIAL_EVENT_META[circle.activeEvent] : null;

  return (
    <div className="min-h-screen bg-[#07060B] text-[#F6F3FF] flex flex-col">
      {/* Top Compact Room Header */}
      <header className="sticky top-0 z-20 bg-[#0C0914]/92 backdrop-blur-md border-b border-[#241D36]">
        <div className="max-w-6xl mx-auto h-15 px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-2xl shrink-0">{circle.avatarEmoji}</span>
            <div className="min-w-0">
              <h1 className="font-display text-base sm:text-lg font-bold truncate leading-tight">
                {circle.name}
              </h1>
              <p className="text-[11px] font-mono text-[#A89DC4] tabular-nums">
                {circle.roomCode} · {snapshot.members.length}/{circle.maxPlayers} players
                {circle.status === 'playing' ? ` · Rd ${circle.currentRound}/${circle.maxRounds}` : ` · ${circle.status}`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleCopyInvite()}
              className="h-10 px-3 rounded-xl border border-[#28203C] bg-[#141020] hover:bg-[#1D1730] text-xs font-semibold inline-flex items-center gap-1.5"
            >
              {copiedLink ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">{copiedLink ? 'Copied' : 'Invite'}</span>
            </button>
            {isHost && (
              <button
                type="button"
                onClick={() => setShowHostDrawer((v) => !v)}
                className="h-10 px-3 rounded-xl bg-violet-500/20 border border-violet-500/40 text-violet-200 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Shield className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Host</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleLeave()}
              aria-label="Leave Circle"
              className="h-10 w-10 rounded-xl border border-[#28203C] text-[#A89DC4] hover:text-rose-400 hover:border-rose-500/50 inline-flex items-center justify-center"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-5 sm:py-7 space-y-5">
        <GameIntroCard
          introKey="truth_or_dare"
          darkSurface
          icon={<Sparkles className="h-5 w-5" aria-hidden="true" />}
        />

        {error && (
          <div className="rounded-2xl bg-rose-950/50 border border-rose-500/40 px-4 py-3 text-sm text-rose-200">
            {error}
          </div>
        )}
        {actionNotice && (
          <div className="rounded-2xl bg-violet-950/60 border border-violet-500/40 px-4 py-2.5 text-xs font-semibold text-violet-200">
            {actionNotice}
          </div>
        )}

        {/* Host Controls Panel */}
        {isHost && showHostDrawer && (
          <section className="rounded-3xl bg-[#110E1A] border border-violet-500/40 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-base font-bold inline-flex items-center gap-2">
                <Crown className="h-4 w-4 text-amber-400" />
                Host controls
              </h2>
              <div className="flex flex-wrap gap-2">
                {circle.status === 'playing' && (
                  <button
                    type="button"
                    onClick={() => void handleHostAction({ action: 'pause' })}
                    className="h-9 px-3 rounded-xl border border-[#28203C] text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Pause className="h-3.5 w-3.5" /> Pause
                  </button>
                )}
                {circle.status === 'paused' && (
                  <button
                    type="button"
                    onClick={() => void handleHostAction({ action: 'resume' })}
                    className="h-9 px-3 rounded-xl bg-emerald-600 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Play className="h-3.5 w-3.5" /> Resume
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleHostAction({ action: 'increase-capacity', maxPlayers: Math.min(20, circle.maxPlayers + 2) })}
                  className="h-9 px-3 rounded-xl border border-[#28203C] text-xs font-semibold"
                >
                  +2 Seats ({circle.maxPlayers})
                </button>
                <button
                  type="button"
                  onClick={() => void handleHostAction({ action: 'toggle-save' })}
                  className="h-9 px-3 rounded-xl border border-[#28203C] text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Bookmark className={`h-3.5 w-3.5 ${circle.saved ? 'fill-pink-400 text-pink-400' : ''}`} />
                  {circle.saved ? 'Saved' : 'Save Circle'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleHostAction({ action: 'end' })}
                  className="h-9 px-3 rounded-xl bg-rose-600/80 hover:bg-rose-600 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Square className="h-3.5 w-3.5" /> End game
                </button>
                {canDeleteRoom && (
                  <button
                    type="button"
                    onClick={() => setDeleteOpen(true)}
                    className="h-9 px-3 rounded-xl border border-rose-500/40 text-rose-300 hover:bg-rose-600/20 text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Delete room
                  </button>
                )}
              </div>
            </div>

            {/* Question Level Setting */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#241D36]">
              <p className="text-xs font-semibold text-[#A89DC4]">Question level</p>
              <div className="flex gap-1.5">
                {(['mild', 'spicy', 'extreme'] as CircleIntensity[]).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    disabled={busy}
                    onClick={() => void handleHostAction({ action: 'update-settings', intensity: lvl })}
                    className={`h-8 px-3 rounded-lg text-xs font-semibold border transition-colors ${
                      circle.intensity === lvl
                        ? 'border-violet-400 bg-violet-600 text-white'
                        : 'border-[#28203C] text-[#C0B6DA] hover:bg-[#191426]'
                    }`}
                  >
                    {formatIntensityLabel(lvl)}
                  </button>
                ))}
              </div>
            </div>

            {/* Manage Players */}
            {players.length > 1 && (
              <div className="space-y-2 pt-2 border-t border-[#241D36]">
                <p className="text-xs font-semibold text-[#A89DC4]">Manage players</p>
                <div className="space-y-1.5">
                  {players.filter((p) => p.id !== me.id).map((p) => (
                    <div key={p.id} className="flex items-center justify-between gap-2 text-sm rounded-xl bg-[#090710] px-3 py-2 border border-[#241D36]">
                      <span className="truncate">{p.avatarEmoji} {p.displayName}</span>
                      <div className="flex gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleHostAction({ action: 'transfer-host', memberId: p.id })}
                          className="h-7 px-2.5 rounded-lg border border-[#2E2448] text-[11px] font-semibold text-[#C0B6DA] hover:text-white"
                        >
                          Make host
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleHostAction({ action: 'remove-member', memberId: p.id })}
                          className="h-7 px-2.5 rounded-lg border border-rose-500/35 text-[11px] font-semibold text-rose-300 hover:bg-rose-500/15"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Trigger Special Event */}
            <div className="pt-2 border-t border-[#241D36]">
              <p className="text-xs text-[#A89DC4] mb-2">Start a surprise group twist</p>
              <div className="flex flex-wrap gap-1.5">
                {(Object.keys(SPECIAL_EVENT_META) as CircleSpecialEvent[]).map((ev) => (
                  <button
                    key={ev}
                    type="button"
                    onClick={() => void handleHostAction({ action: 'trigger-event', eventType: ev })}
                    className="h-9 px-3 rounded-xl bg-[#1A1429] border border-[#2E2448] hover:border-pink-400/60 text-[11px] font-bold tracking-wide"
                  >
                    {SPECIAL_EVENT_META[ev].label}
                  </button>
                ))}
              </div>
            </div>

            {/* Pending Approvals */}
            {snapshot.pendingMembers.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-[#241D36]">
                <p className="text-xs font-semibold text-amber-300">Waiting for approval</p>
                {snapshot.pendingMembers.map((pm) => (
                  <div key={pm.id} className="flex items-center justify-between gap-2 text-sm">
                    <span>{pm.avatarEmoji} {pm.displayName}</span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => void handleHostAction({ action: 'approve-member', memberId: pm.id })}
                        className="h-8 px-3 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleHostAction({ action: 'remove-member', memberId: pm.id })}
                        className="h-8 px-3 rounded-lg border border-[#28203C] text-xs"
                      >
                        Deny
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Special AI Event Banner */}
        {eventMeta && circle.status === 'playing' && (
          <div className="rounded-2xl hd-gradient-bg px-5 py-3.5 text-white flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold tracking-widest uppercase inline-flex items-center gap-1.5">
                <Zap className="h-4 w-4" />
                {eventMeta.label}
              </p>
              <p className="text-sm text-white/90">{eventMeta.tagline}</p>
            </div>
          </div>
        )}

        {/* ENDED SUMMARY STATE */}
        {circle.status === 'ended' ? (
          <section className="max-w-xl mx-auto rounded-3xl bg-[#110E1A] border border-[#28203C] p-8 text-center space-y-6">
            <h2 className="font-display text-3xl font-bold">Game over</h2>
            <p className="text-sm text-[#A89DC4]">Thanks for playing.</p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: 'Rounds', value: summary?.roundsPlayed ?? circle.currentRound },
                { label: 'Players', value: summary?.totalPlayers ?? snapshot.members.length },
                { label: 'Completed', value: summary?.challengesCompleted ?? 0 },
                { label: 'Events', value: summary?.eventsTriggered ?? 0 },
              ].map((s) => (
                <div key={s.label} className="rounded-2xl bg-[#191426] p-4">
                  <p className="text-xs text-[#A89DC4]">{s.label}</p>
                  <p className="mt-1 font-display text-2xl font-bold tabular-nums">{s.value}</p>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap justify-center gap-3">
              <Link
                to="/circles/new"
                className="h-12 px-6 rounded-2xl hd-gradient-bg text-white text-sm font-bold inline-flex items-center justify-center"
              >
                Start a new Circle
              </Link>
              <Link
                to="/circles"
                className="h-12 px-6 rounded-2xl border border-[#28203C] text-sm font-semibold inline-flex items-center justify-center"
              >
                Back to Circles
              </Link>
              {canDeleteRoom && (
                <button
                  type="button"
                  onClick={() => setDeleteOpen(true)}
                  className="h-12 px-6 rounded-2xl border border-rose-500/40 text-rose-300 hover:bg-rose-600/20 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  <span>Delete room</span>
                </button>
              )}
            </div>
          </section>
        ) : circle.status === 'lobby' ? (
          /* LOBBY STATE */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <section className="lg:col-span-7 rounded-3xl bg-[#110E1A] border border-[#28203C] p-6 sm:p-7 space-y-6">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-pink-400">
                    Lobby · {players.length}/{requiredPlayers} ready to start
                  </p>
                  <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold">
                    Share code <span className="font-mono hd-gradient-text">{circle.roomCode}</span>
                  </h2>
                  <p className="mt-1.5 text-sm text-[#A89DC4]">
                    {formatGameModeLabel(circle.gameMode)} · {formatIntensityLabel(circle.intensity)} questions
                  </p>
                </div>
              </div>

              <SpinBottleStage
                players={players}
                bottleAngle={circle.bottleAngle}
                selectedMemberId={null}
                isSpinning={false}
                canSpin={false}
                onSpin={() => {}}
                previewOnly
                minSeats={requiredPlayers}
              />

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {snapshot.members.map((m) => (
                  <div
                    key={m.id}
                    className="rounded-2xl bg-[#191426] border border-[#28203C] p-3.5 flex items-center gap-3"
                  >
                    <span className="text-2xl shrink-0">{m.avatarEmoji}</span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold truncate flex items-center gap-1">
                        <span>{m.displayName}</span>
                        {m.role === 'host' && <Crown className="h-3.5 w-3.5 text-amber-400 shrink-0" />}
                      </p>
                      <p className="text-[11px] text-[#A89DC4] capitalize">
                        {m.isGuest ? 'Guest' : m.role}
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              {isHost ? (
                <button
                  type="button"
                  disabled={busy || playersNeeded > 0}
                  onClick={() => void handleHostAction({ action: 'start' })}
                  className="w-full h-13 rounded-2xl hd-gradient-bg hover:opacity-95 disabled:opacity-50 text-white text-base font-bold inline-flex items-center justify-center gap-2"
                >
                  <Play className="h-5 w-5" />
                  <span>
                    {playersNeeded > 0
                      ? `Need ${playersNeeded} more ${playersNeeded === 1 ? 'player' : 'players'}`
                      : 'Start Game'}
                  </span>
                </button>
              ) : (
                <p className="text-center text-sm text-[#A89DC4] py-2">
                  {playersNeeded > 0
                    ? `Waiting for ${playersNeeded} more ${playersNeeded === 1 ? 'player' : 'players'} to join.`
                    : 'Ready! Waiting for host to start.'}
                </p>
              )}
            </section>

            <aside className="lg:col-span-5 rounded-3xl bg-[#110E1A] border border-[#28203C] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold inline-flex items-center gap-2">
                  <Users className="h-4 w-4 text-violet-400" />
                  Invite Friends
                </h3>
              </div>
              <div className="rounded-2xl bg-[#090710] border border-[#28203C] p-3.5 flex items-center justify-between gap-2">
                <span className="font-mono text-xs truncate text-[#D7CEEF]">{inviteUrl}</span>
                <button
                  type="button"
                  onClick={() => void handleCopyInvite()}
                  className="h-9 px-3 rounded-xl bg-violet-600 text-white text-xs font-bold shrink-0"
                >
                  {copiedLink ? 'Copied' : 'Copy'}
                </button>
              </div>
              <div className="space-y-2 pt-2 border-t border-[#241D36]">
                <p className="text-xs font-semibold text-[#A89DC4]">Activity</p>
                {events.slice(0, 6).map((ev) => (
                  <p key={ev.id} className="text-xs text-[#C0B6DA] leading-relaxed">
                    {ev.summary}
                  </p>
                ))}
              </div>
            </aside>

            <div className="lg:col-span-12 pt-2">
              <TruthOrDareBankPanel
                compact
                onSelectPrompt={
                  isHost
                    ? (prompt) => {
                        setCustomPrompt(prompt.text.slice(0, 160));
                        showToast(`Added "${prompt.title}" for your next turn.`);
                      }
                    : undefined
                }
              />
            </div>
          </div>
        ) : (
          /* ACTIVE GAMEPLAY STAGE */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Bottle Stage */}
            <section className="lg:col-span-6 rounded-3xl bg-[#110E1A] border border-[#28203C] p-5 sm:p-6 space-y-4">
              <SpinBottleStage
                players={players}
                bottleAngle={circle.bottleAngle}
                selectedMemberId={currentRound?.selectedMemberId || null}
                questionerMemberId={questionerPlayer?.id || null}
                turnSpinnerMemberId={turnSpinner?.id || null}
                isSpinning={isSpinning}
                canSpin={canSpinNow}
                onSpin={() => void handleSpin()}
              />

              {/* Clear role readout so every device agrees on Questioner / Selected / Spinner */}
              {!isSpinning && (
                selectedPlayer && currentRound && (currentRound.status === 'awaiting_choice' || currentRound.status === 'active_challenge') ? (
                  <div className="grid grid-cols-2 gap-2.5 pt-1">
                    <div className="rounded-2xl bg-sky-500/10 border border-sky-400/30 p-3 text-center">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-sky-300">Questioner</p>
                      <p className="mt-0.5 text-sm font-bold text-white truncate">
                        {questionerPlayer ? `${questionerPlayer.avatarEmoji} ${questionerPlayer.displayName}` : 'Group'}
                      </p>
                    </div>
                    <div className="rounded-2xl bg-pink-500/10 border border-pink-400/30 p-3 text-center">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-pink-300">Selected</p>
                      <p className="mt-0.5 text-sm font-bold text-white truncate">
                        {selectedPlayer.avatarEmoji} {selectedPlayer.displayName}
                      </p>
                    </div>
                  </div>
                ) : turnSpinner ? (
                  <div className="rounded-2xl bg-amber-400/10 border border-amber-400/30 px-4 py-2.5 text-center">
                    <p className="text-xs font-semibold text-amber-200">
                      {isTurnSpinnerMe
                        ? 'Your turn to spin the bottle.'
                        : `Waiting for ${turnSpinner.avatarEmoji} ${turnSpinner.displayName} to spin...`}
                    </p>
                  </div>
                ) : null
              )}

              {/* Quick Reaction Bar */}
              <div className="flex items-center justify-center gap-1.5 flex-wrap pt-2 border-t border-[#211A33]">
                {CIRCLE_REACTION_EMOJIS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => void handleReaction(emoji)}
                    className="h-10 w-10 rounded-xl bg-[#191426] hover:bg-[#271E3C] text-lg transition-transform active:scale-90"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </section>

            {/* Right Column: Challenge Controls & Feed */}
            <section className="lg:col-span-6 space-y-4">
              {/* Waiting for first spin */}
              {!currentRound && !isSpinning && (
                <div className="rounded-3xl bg-[#110E1A] border border-violet-500/35 p-6 space-y-3 text-center">
                  <h2 className="font-display text-2xl font-bold">Ready to spin</h2>
                  <p className="text-sm text-[#C0B6DA]">
                    {isTurnSpinnerMe
                      ? 'Tap Spin to turn the bottle for Round 1.'
                      : `Waiting for ${turnSpinner?.displayName || 'the host'} to spin the bottle...`}
                  </p>
                  {canSpinNow && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleSpin()}
                      className="h-12 px-6 rounded-2xl hd-gradient-bg text-white text-sm font-bold"
                    >
                      Spin the bottle
                    </button>
                  )}
                </div>
              )}

              {/* Choose Truth / Dare (Questioner asks; ONLY Selected Player chooses) */}
              {currentRound && !currentChallenge && !isSpinning && (
                <div className="rounded-3xl bg-[#110E1A] border border-violet-500/35 p-6 space-y-4">
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-pink-400">
                      Round {currentRound.roundNumber} ·{' '}
                      {questionerPlayer
                        ? `${questionerPlayer.displayName} asks ${selectedPlayer?.displayName || 'player'}`
                        : `${selectedPlayer?.displayName || 'Player'}'s turn`}
                    </p>
                    <h2 className="font-display text-2xl font-bold">
                      {isSelectedMe
                        ? `${questionerPlayer?.displayName || 'Everyone'} asks: Truth or Dare?`
                        : isQuestionerMe
                          ? `Ask ${selectedPlayer?.displayName || 'them'}: "Truth or Dare?"`
                          : 'Truth or Dare?'}
                    </h2>
                    {!canChooseNow && (
                      <p className="text-sm text-[#C0B6DA]">
                        Waiting for {selectedPlayer?.displayName || 'the selected player'} to choose Truth or Dare...
                      </p>
                    )}
                  </div>

                  {canChooseNow && (
                    <>
                      <div className={`grid grid-cols-1 ${circle.gameMode === 'ai_surprise' ? 'sm:grid-cols-3' : 'sm:grid-cols-2'} gap-2.5`}>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleChoose('truth')}
                          className="h-13 rounded-2xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-bold disabled:opacity-50"
                        >
                          Truth
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleChoose('dare')}
                          className="h-13 rounded-2xl bg-pink-600 hover:bg-pink-500 text-white text-sm font-bold disabled:opacity-50"
                        >
                          Dare
                        </button>
                        {circle.gameMode === 'ai_surprise' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleChoose('ai_surprise')}
                            className="h-13 rounded-2xl hd-gradient-bg text-white text-sm font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                          >
                            <Sparkles className="h-4 w-4" />
                            <span>Surprise</span>
                          </button>
                        )}
                      </div>

                      <div className="space-y-2 pt-2">
                        <select
                          value={selectedCategory}
                          onChange={(e) => setSelectedCategory(e.target.value)}
                          className="w-full h-11 rounded-xl border border-[#28203C] bg-[#090710] px-3 text-xs text-[#D7CEEF]"
                        >
                          <option value="">Any category</option>
                          {CIRCLE_CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>{cat}</option>
                          ))}
                        </select>
                        {isHost && (
                          <input
                            type="text"
                            maxLength={160}
                            value={customPrompt}
                            onChange={(e) => setCustomPrompt(e.target.value)}
                            placeholder="Optional custom prompt for this round"
                            className="w-full h-11 rounded-xl border border-[#28203C] bg-[#090710] px-3 text-xs text-white placeholder:text-[#7E7399]"
                          />
                        )}
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* Active Challenge Card (strictly linked to Round # + Question ID) */}
              {currentChallenge && (
                <div className="rounded-3xl bg-[#110E1A] border border-pink-500/40 p-6 space-y-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold text-pink-300">
                        Round {currentRound?.roundNumber ?? currentChallenge.roundNumber} · {currentChallenge.challengeType.replace('_', ' ').toUpperCase()}
                        {questionerPlayer && selectedPlayer
                          ? ` · ${questionerPlayer.displayName} → ${selectedPlayer.displayName}`
                          : ''}
                      </p>
                      <h2 className="mt-1 font-display text-2xl font-bold">{currentChallenge.title}</h2>
                    </div>
                    <span className="text-[11px] font-mono text-[#A89DC4] shrink-0">
                      #{currentChallenge.id.slice(0, 6)}
                    </span>
                  </div>

                  <p className="text-lg sm:text-xl leading-relaxed text-white">
                    {currentChallenge.challengeText}
                  </p>

                  {currentRound && currentRound.status === 'active_challenge' && (
                    <div className="space-y-3 pt-2">
                      {canCompleteOrSkipNow ? (
                        <>
                          <div className="flex gap-2">
                            <input
                              type="text"
                              maxLength={500}
                              value={answerText}
                              onChange={(e) => setAnswerText(e.target.value)}
                              placeholder={
                                currentChallenge.challengeType === 'dare'
                                  ? 'Optional note or proof for your dare...'
                                  : 'Type your answer...'
                              }
                              className="flex-1 h-11 rounded-xl border border-[#28203C] bg-[#090710] px-3.5 text-sm text-white focus:border-violet-500 focus:outline-none"
                            />
                            <button
                              type="button"
                              disabled={busy || !answerText.trim()}
                              onClick={() =>
                                void handleRespond(
                                  'answer',
                                  currentChallenge.challengeType !== 'dare'
                                )
                              }
                              className="h-11 px-4 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-bold disabled:opacity-50 inline-flex items-center justify-center gap-1.5 shrink-0"
                            >
                              <Send className="h-3.5 w-3.5" />
                              <span>{currentChallenge.challengeType === 'dare' ? 'Post note' : 'Submit answer'}</span>
                            </button>
                          </div>

                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleRespond('complete')}
                              className="flex-1 h-12 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold inline-flex items-center justify-center gap-1.5"
                            >
                              <Check className="h-4 w-4" />
                              <span>
                                {currentChallenge.challengeType === 'dare' ? 'Complete Dare' : 'Done'}
                              </span>
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleRespond('skip')}
                              className="h-12 px-4 rounded-2xl border border-[#28203C] hover:bg-[#191426] text-sm font-semibold inline-flex items-center justify-center gap-1.5"
                            >
                              <SkipForward className="h-4 w-4" /> Skip
                            </button>
                            {isHost && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleChoose(currentRound.choice || 'ai_surprise', true)}
                                className="h-12 px-4 rounded-2xl border border-violet-500/40 text-violet-200 text-sm font-semibold inline-flex items-center justify-center gap-1.5"
                              >
                                <RefreshCw className="h-4 w-4" /> New card
                              </button>
                            )}
                          </div>
                        </>
                      ) : (
                        <>
                          <p className="text-xs font-semibold text-[#C0B6DA]">
                            Waiting for {selectedPlayer?.displayName || 'the selected player'} to{' '}
                            {currentChallenge.challengeType === 'dare' ? 'complete the dare.' : 'answer.'}
                          </p>
                          <div className="flex gap-2">
                            <input
                              type="text"
                              maxLength={500}
                              value={answerText}
                              onChange={(e) => setAnswerText(e.target.value)}
                              placeholder="Add a reaction comment..."
                              className="flex-1 h-11 rounded-xl border border-[#28203C] bg-[#090710] px-3.5 text-sm text-white focus:border-violet-500 focus:outline-none"
                            />
                            <button
                              type="button"
                              disabled={busy || !answerText.trim()}
                              onClick={() => void handleRespond('answer')}
                              className="h-11 px-4 rounded-xl bg-[#241C3A] hover:bg-[#2E244A] text-white disabled:opacity-50 inline-flex items-center justify-center"
                              aria-label="Send reply"
                            >
                              <Send className="h-4 w-4" />
                            </button>
                          </div>
                          {isHost && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleChoose(currentRound.choice || 'ai_surprise', true)}
                              className="h-10 px-4 rounded-xl border border-violet-500/40 text-violet-200 text-xs font-semibold inline-flex items-center gap-1.5"
                            >
                              <RefreshCw className="h-3.5 w-3.5" /> New card
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  )}

                  {currentRound && (currentRound.status === 'completed' || currentRound.status === 'skipped') && (
                    <div className="pt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[#241D36]">
                      <span className="text-xs font-semibold text-amber-200">
                        {currentRound.status === 'completed' ? 'Round complete.' : 'Skipped.'}{' '}
                        {turnSpinner ? `${turnSpinner.displayName} takes the next spin!` : ''}
                      </span>
                      {canSpinNow ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleSpin()}
                          className="h-11 px-5 rounded-xl hd-gradient-bg text-white text-sm font-bold"
                        >
                          Spin next round
                        </button>
                      ) : (
                        <span className="text-xs text-[#A89DC4]">
                          Waiting for {turnSpinner?.displayName || 'next spinner'} to spin...
                        </span>
                      )}
                    </div>
                  )}

                  {/* Selected Player's Answer (strictly separated from group replies) */}
                  {selectedAnswers.length > 0 && (
                    <div className="space-y-2 pt-3 border-t border-[#241D36]">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-pink-300">
                        {selectedPlayer?.displayName || 'Selected player'}&apos;s answer
                      </p>
                      {selectedAnswers.map((ans) => (
                        <div
                          key={ans.id}
                          className="rounded-xl bg-pink-500/12 border border-pink-500/35 px-3.5 py-2.5 text-sm text-white"
                        >
                          <span className="font-bold text-pink-200">{ans.authorName}: </span>
                          <span>{ans.answerText}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Other Participants' Replies */}
                  {groupReplies.length > 0 && (
                    <div className="space-y-2 pt-3 border-t border-[#241D36]">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#A89DC4]">
                        Circle replies
                      </p>
                      {groupReplies.map((ans) => (
                        <div key={ans.id} className="rounded-xl bg-[#191426] px-3.5 py-2.5 text-sm">
                          <span className="font-bold text-violet-300">{ans.authorName}: </span>
                          <span>{ans.answerText}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex items-center justify-between text-[11px] text-[#8F84AA]">
                    <span>{currentChallenge.estimatedDuration} · {formatIntensityLabel(currentChallenge.intensity)}</span>
                    <button
                      type="button"
                      disabled={reportSent}
                      onClick={() => void handleReportChallenge()}
                      className="inline-flex items-center gap-1 hover:text-rose-400 disabled:opacity-60"
                    >
                      <Flag className="h-3 w-3" />
                      <span>{reportSent ? 'Reported' : 'Report'}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Activity & Reactions Feed */}
              <div className="rounded-3xl bg-[#110E1A] border border-[#28203C] p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-sm font-bold">Live feed</h3>
                  <div className="flex items-center gap-1 text-base">
                    {reactions.slice(0, 6).map((rx) => (
                      <span key={rx.id}>{rx.emoji}</span>
                    ))}
                  </div>
                </div>
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {events.slice(0, 8).map((ev) => (
                    <p key={ev.id} className="text-xs text-[#C0B6DA] leading-relaxed">
                      <span className="font-semibold text-white">{ev.actorName}: </span>
                      {ev.summary}
                    </p>
                  ))}
                </div>
              </div>
            </section>
          </div>
        )}
      </main>

      <ConfirmDialog
        open={deleteOpen}
        title="Delete this room?"
        description="This permanently deletes the room and its round history for everyone. This cannot be undone."
        confirmLabel="Delete room"
        destructive
        busy={deleting}
        onCancel={() => setDeleteOpen(false)}
        onConfirm={() => void handleDeleteCircle()}
      />
    </div>
  );
}
