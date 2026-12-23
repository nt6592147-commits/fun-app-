import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Bookmark,
  Check,
  Copy,
  Crown,
  Flag,
  Loader2,
  LogOut,
  MessageCircle,
  Pause,
  Play,
  RefreshCw,
  Send,
  Shield,
  SkipForward,
  Sparkles,
  Square,
  Trash2,
  UserPlus,
  Users,
  Zap,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { CircleChatPanel } from '../components/CircleChatPanel';
import { InviteBySeatModal } from '../components/InviteBySeatModal';
import { SpinBottleStage } from '../components/SpinBottleStage';
import {
  askCircleQuestion,
  chooseCircleChallenge,
  CirclesApiError,
  clearGuestToken,
  deleteCircle,
  getCircleSnapshot,
  joinCircle,
  leaveCircle,
  reportCircleChallenge,
  respondToCircleChallenge,
  sendCircleChatMessage,
  sendCircleReaction,
  sendHostAction,
  spinCircleBottle,
  toggleCircleChatReaction,
} from '../services/circlesService';
import {
  applyTypingEvent,
  buildCircleInviteUrl,
  buildWhatsAppInviteUrl,
  canMemberAskQuestion,
  canMemberChooseChallenge,
  canMemberCompleteOrSkip,
  CIRCLE_AVATAR_EMOJIS,
  CIRCLE_CATEGORIES,
  CIRCLE_REACTION_EMOJIS,
  CIRCLE_THEMES,
  CIRCLE_TYPING_THROTTLE_MS,
  formatGameModeLabel,
  formatIntensityLabel,
  formatTypingLabel,
  getRequiredPlayersForMode,
  getRoomExitNotice,
  getRoundStage,
  pruneExpiredTypers,
  removeTypingUser,
  resolveCurrentSpinner,
  resolveRoomExitReason,
  SPECIAL_EVENT_META,
  splitRoundAnswers,
  toggleChatReaction,
} from '../utils/circles';
import { getShareOrigin } from '../utils/formatters';
import type {
  CircleIntensity,
  CircleSnapshot,
  CircleSpecialEvent,
  CircleTypingPayload,
  CircleTypingUser,
} from '../types/circles';

export function CircleRoomPage() {
  const { code = '' } = useParams();
  const [searchParams] = useSearchParams();
  const urlInviteToken = (searchParams.get('t') || '').trim();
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
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [inviteSeatLabel, setInviteSeatLabel] = useState('');
  const [endOpen, setEndOpen] = useState(false);
  const [ending, setEnding] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatSending, setChatSending] = useState(false);
  const [chatError, setChatError] = useState('');
  const [lastReadChatId, setLastReadChatId] = useState('');
  const [typingUsers, setTypingUsers] = useState<CircleTypingUser[]>([]);
  const [closedState, setClosedState] = useState<{ title: string; notice: string } | null>(null);

  // Join gate fields
  const [nickname, setNickname] = useState(profile?.displayName || '');
  const [avatarEmoji, setAvatarEmoji] = useState('😎');
  const [roomPassword, setRoomPassword] = useState('');

  // Gameplay fields
  const [selectedCategory, setSelectedCategory] = useState('');
  const [questionDraft, setQuestionDraft] = useState('');
  const [surpriseType, setSurpriseType] = useState<'truth' | 'dare'>('truth');
  const [answerText, setAnswerText] = useState('');
  const [reportSent, setReportSent] = useState(false);

  const lastNonceRef = useRef('');
  const lastChoiceKeyRef = useRef('');
  const chatInitializedRef = useRef(false);
  const wasMemberRef = useRef(false);
  const wasHostRef = useRef(false);
  const exitingRef = useRef(false);
  const userRef = useRef(Boolean(user));
  const meRef = useRef<{ id: string; displayName: string; avatarEmoji: string } | null>(null);
  const realtimeChannelRef = useRef<ReturnType<NonNullable<typeof supabase>['channel']> | null>(null);
  const lastTypingSentAtRef = useRef(0);
  const amTypingRef = useRef(false);
  const fetchSeqRef = useRef(0);
  const spinTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    userRef.current = Boolean(user);
  }, [user]);

  useEffect(() => {
    meRef.current = snapshot?.me
      ? {
          id: snapshot.me.id,
          displayName: snapshot.me.displayName,
          avatarEmoji: snapshot.me.avatarEmoji,
        }
      : null;
  }, [snapshot?.me]);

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

  const exitRoom = useCallback(
    (reason: 'deleted' | 'ended' | 'removed') => {
      if (exitingRef.current) return;
      exitingRef.current = true;
      const notice = getRoomExitNotice(reason);
      setChatOpen(false);
      setShowHostDrawer(false);
      setEndOpen(false);
      setDeleteOpen(false);
      clearGuestToken(code);
      if (userRef.current) {
        navigate('/circles', { replace: true, state: { notice } });
        return;
      }
      const title =
        reason === 'deleted'
          ? 'Room deleted'
          : reason === 'ended'
            ? 'Game ended'
            : 'Removed from room';
      setSnapshot(null);
      setLoading(false);
      setClosedState({ title, notice });
    },
    [code, navigate]
  );

  const fetchSnapshot = useCallback(
    async (silent = false) => {
      if (!code || exitingRef.current) return;
      const seq = ++fetchSeqRef.current;
      if (!silent) setLoading(true);
      try {
        const next = await getCircleSnapshot(code, urlInviteToken || undefined);
        // Ignore stale out-of-order responses
        if (seq < fetchSeqRef.current || exitingRef.current) return;

        const exitReason = resolveRoomExitReason({
          wasMember: wasMemberRef.current,
          wasHost: wasHostRef.current,
          nextStatus: next.circle.status,
          nextMeExists: Boolean(next.me),
        });
        if (exitReason) {
          exitRoom(exitReason);
          return;
        }

        if (next.me) {
          wasMemberRef.current = true;
          wasHostRef.current = next.me.role === 'host';
        }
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
        if (seq < fetchSeqRef.current || exitingRef.current) return;
        const isDeleted = err instanceof CirclesApiError && err.status === 404;
        if (isDeleted) {
          const exitReason = resolveRoomExitReason({
            wasMember: wasMemberRef.current,
            wasHost: wasHostRef.current,
            isRoomDeleted: true,
          });
          if (exitReason) {
            exitRoom(exitReason);
            return;
          }
        }
        if (!silent) {
          setError(err instanceof Error ? err.message : 'Could not load Circle.');
        }
      } finally {
        if (!silent && seq >= fetchSeqRef.current && !exitingRef.current) setLoading(false);
      }
    },
    [code, exitRoom, scheduleSpinStop, urlInviteToken]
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
        .on('broadcast', { event: 'chat_typing' }, ({ payload }) => {
          const typingPayload = payload as Partial<CircleTypingPayload> | null;
          setTypingUsers((prev) =>
            applyTypingEvent(prev, typingPayload, meRef.current?.id || null, Date.now())
          );
        })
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
      realtimeChannelRef.current = channel;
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
      if (channel && amTypingRef.current && meRef.current) {
        amTypingRef.current = false;
        lastTypingSentAtRef.current = 0;
        void channel.send({
          type: 'broadcast',
          event: 'chat_typing',
          payload: {
            memberId: meRef.current.id,
            displayName: meRef.current.displayName,
            avatarEmoji: meRef.current.avatarEmoji,
            typing: false,
          },
        });
      }
      if (realtimeChannelRef.current === channel) {
        realtimeChannelRef.current = null;
      }
      if (channel && supabase) {
        void supabase.removeChannel(channel);
      }
    };
  }, [snapshot?.circle.id, snapshot?.circle.status, fetchSnapshot]);

  // Auto-expire stale typing indicators with a single targeted timeout (no idle polling)
  useEffect(() => {
    if (typingUsers.length === 0) return;
    const nextExpiry = Math.min(...typingUsers.map((u) => u.expiresAt));
    const delay = Math.max(80, nextExpiry - Date.now() + 20);
    const timer = window.setTimeout(() => {
      setTypingUsers((prev) => pruneExpiredTypers(prev, Date.now()));
    }, delay);
    return () => window.clearTimeout(timer);
  }, [typingUsers]);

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
  const roundStage = getRoundStage(snapshot?.currentRound);
  const canChooseNow = Boolean(
    snapshot && canMemberChooseChallenge(snapshot.me, snapshot.currentRound, players)
  );
  const canAskNow = Boolean(
    snapshot && canMemberAskQuestion(snapshot.me, snapshot.currentRound, players)
  );
  const canCompleteOrSkipNow = Boolean(
    snapshot && canMemberCompleteOrSkip(snapshot.me, snapshot.currentRound, players)
  );
  const activeChoice = snapshot?.currentRound?.choice || null;
  const activeChoiceLabel =
    activeChoice === 'dare'
      ? 'Dare'
      : activeChoice === 'truth'
        ? 'Truth'
        : activeChoice === 'ai_surprise'
          ? 'Surprise'
          : '';
  const effectiveAskType: 'truth' | 'dare' =
    activeChoice === 'dare' ? 'dare' : activeChoice === 'truth' ? 'truth' : surpriseType;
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
  const inviteUrl = snapshot
    ? buildCircleInviteUrl(
        snapshot.circle.roomCode,
        snapshot.circle.inviteToken || urlInviteToken || null,
        getShareOrigin()
      )
    : '';
  const whatsappInviteUrl =
    snapshot && inviteUrl ? buildWhatsAppInviteUrl(snapshot.circle.name, inviteUrl) : '';
  const returnToJoinPath = `/join/${encodeURIComponent(code)}${urlInviteToken ? `?t=${encodeURIComponent(urlInviteToken)}` : ''}`;
  const chatMessages = useMemo(() => snapshot?.chatMessages || [], [snapshot?.chatMessages]);

  // Reset room-scoped refs and read-tracking when switching rooms
  useEffect(() => {
    chatInitializedRef.current = false;
    wasMemberRef.current = false;
    wasHostRef.current = false;
    exitingRef.current = false;
    setLastReadChatId('');
    setChatOpen(false);
    setChatError('');
    setEndOpen(false);
    setDeleteOpen(false);
    setTypingUsers([]);
    amTypingRef.current = false;
    lastTypingSentAtRef.current = 0;
    setClosedState(null);
  }, [code]);

  // Initialize last-read to current history on first load, and keep synced while chat is open
  useEffect(() => {
    if (!snapshot) return;
    const latestId = chatMessages.length > 0 ? chatMessages[chatMessages.length - 1].id : '';
    if (!chatInitializedRef.current) {
      chatInitializedRef.current = true;
      setLastReadChatId(latestId);
      return;
    }
    if (chatOpen && latestId !== lastReadChatId) {
      setLastReadChatId(latestId);
    }
  }, [snapshot, chatMessages, chatOpen, lastReadChatId]);

  const unreadChatCount = useMemo(() => {
    if (!chatInitializedRef.current || chatOpen || chatMessages.length === 0) return 0;
    const myId = snapshot?.me?.id || null;
    if (!lastReadChatId) {
      return chatMessages.filter((m) => m.memberId !== myId).length;
    }
    const idx = chatMessages.findIndex((m) => m.id === lastReadChatId);
    const slice = idx >= 0 ? chatMessages.slice(idx + 1) : chatMessages;
    return slice.filter((m) => m.memberId !== myId).length;
  }, [chatMessages, chatOpen, lastReadChatId, snapshot?.me?.id]);

  const showToast = useCallback((text: string) => {
    setActionNotice(text);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setActionNotice(''), 3200);
  }, []);

  // Notify the Questioner right when the selected player picks Truth or Dare
  useEffect(() => {
    const round = snapshot?.currentRound;
    if (!round || roundStage !== 'awaiting_question' || !round.choice) {
      if (roundStage === 'none' || roundStage === 'finished') {
        setQuestionDraft('');
      }
      return;
    }
    const key = `${round.id}:${round.choice}`;
    if (lastChoiceKeyRef.current === key) return;
    lastChoiceKeyRef.current = key;
    if (canAskNow && selectedPlayer) {
      const label = round.choice === 'dare' ? 'Dare' : round.choice === 'truth' ? 'Truth' : 'Surprise';
      showToast(`${selectedPlayer.displayName} chose ${label} — your turn to ask!`);
    }
  }, [snapshot?.currentRound, roundStage, canAskNow, selectedPlayer, showToast]);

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
        inviteToken: urlInviteToken || undefined,
      });
      if (next.me) {
        wasMemberRef.current = true;
        wasHostRef.current = next.me.role === 'host';
      }
      setSnapshot(next);
    } catch (err) {
      setError(err instanceof CirclesApiError ? err.message : 'Could not join Circle.');
    } finally {
      setBusy(false);
    }
  };

  const handleLeave = async () => {
    exitingRef.current = true;
    await leaveCircle(code).catch(() => {});
    clearGuestToken(code);
    navigate(userRef.current ? '/circles' : '/');
  };

  const handleEndGame = async () => {
    setEnding(true);
    setError('');
    try {
      const next = await sendHostAction(code, { action: 'end' });
      setSnapshot(next);
      setEndOpen(false);
      setShowHostDrawer(false);
      showToast('Game ended and all players were removed.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not end the game right now.');
      setEndOpen(false);
    } finally {
      setEnding(false);
    }
  };

  const handleDeleteCircle = async () => {
    setDeleting(true);
    setError('');
    try {
      await deleteCircle(code);
      exitingRef.current = true;
      setDeleteOpen(false);
      setShowHostDrawer(false);
      setChatOpen(false);
      clearGuestToken(code);
      if (userRef.current) {
        navigate('/circles', {
          replace: true,
          state: { notice: 'Room deleted and everyone was removed.' },
        });
      } else {
        setSnapshot(null);
        setClosedState({
          title: 'Room deleted',
          notice: 'Room deleted and everyone was removed.',
        });
      }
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
        reroll,
        roundId: snapshot?.currentRound?.id,
      });
      setSnapshot(next);
      const qPlayer = next.members.find((m) => m.id === next.currentRound?.secondaryMemberId);
      if (!reroll && qPlayer && next.currentRound?.choice && !next.currentRound?.challengeId) {
        const label = choice === 'dare' ? 'Dare' : choice === 'truth' ? 'Truth' : 'Surprise';
        showToast(`Sent ${label} to ${qPlayer.displayName}!`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save choice.');
      void fetchSnapshot(true);
    } finally {
      setBusy(false);
    }
  };

  const handleAsk = async (mode: 'custom' | 'suggested') => {
    const trimmed = questionDraft.trim();
    if (mode === 'custom' && trimmed.length < 5) {
      setError(`Type a ${effectiveAskType === 'dare' ? 'dare' : 'question'} (at least 5 characters).`);
      return;
    }
    setBusy(true);
    setError('');
    setReportSent(false);
    try {
      const next = await askCircleQuestion(code, {
        mode,
        promptText: mode === 'custom' ? trimmed : undefined,
        challengeType: activeChoice === 'ai_surprise' ? surpriseType : undefined,
        category: selectedCategory || undefined,
        roundId: snapshot?.currentRound?.id,
      });
      setSnapshot(next);
      setQuestionDraft('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send question.');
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

  const handleTypingChange = useCallback((isTyping: boolean) => {
    const channel = realtimeChannelRef.current;
    const me = meRef.current;
    if (!channel || !me) return;

    const now = Date.now();
    if (isTyping) {
      if (amTypingRef.current && now - lastTypingSentAtRef.current < CIRCLE_TYPING_THROTTLE_MS) {
        return;
      }
      amTypingRef.current = true;
      lastTypingSentAtRef.current = now;
    } else {
      if (!amTypingRef.current) return;
      amTypingRef.current = false;
      lastTypingSentAtRef.current = 0;
    }

    const payload: CircleTypingPayload = {
      memberId: me.id,
      displayName: me.displayName,
      avatarEmoji: me.avatarEmoji,
      typing: isTyping,
    };
    void channel.send({
      type: 'broadcast',
      event: 'chat_typing',
      payload,
    });
  }, []);

  // Clear a player's typing indicator immediately once their message arrives
  useEffect(() => {
    if (chatMessages.length === 0 || typingUsers.length === 0) return;
    const latest = chatMessages[chatMessages.length - 1];
    if (!latest?.memberId) return;
    if (typingUsers.some((u) => u.memberId === latest.memberId)) {
      setTypingUsers((prev) => removeTypingUser(prev, latest.memberId, Date.now()));
    }
  }, [chatMessages, typingUsers]);

  const stageTypingLabel = formatTypingLabel(typingUsers);

  const handleOpenChat = () => {
    setChatError('');
    setChatOpen(true);
    if (chatMessages.length > 0) {
      setLastReadChatId(chatMessages[chatMessages.length - 1].id);
    }
  };

  const handleCloseChat = useCallback(() => {
    setChatOpen(false);
  }, []);

  const handleSendChat = async (text: string): Promise<boolean> => {
    setChatSending(true);
    setChatError('');
    handleTypingChange(false);
    try {
      const { message: sent } = await sendCircleChatMessage(code, text);
      setSnapshot((prev) => {
        if (!prev) return prev;
        const existing = prev.chatMessages || [];
        if (existing.some((m) => m.id === sent.id)) return prev;
        return {
          ...prev,
          chatMessages: [...existing, sent],
        };
      });
      setLastReadChatId(sent.id);
      return true;
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Could not send message.');
      return false;
    } finally {
      setChatSending(false);
    }
  };

  const handleToggleChatReaction = useCallback(
    async (messageId: string, emoji: string) => {
      const memberId = meRef.current?.id;
      if (!memberId) return;
      const previousReactionsRef: { value: Record<string, string[]> | undefined } = {
        value: undefined,
      };
      setSnapshot((prev) => {
        if (!prev || prev.circle.status === 'ended') return prev;
        const list = prev.chatMessages || [];
        return {
          ...prev,
          chatMessages: list.map((msg) => {
            if (msg.id !== messageId) return msg;
            previousReactionsRef.value = msg.reactions;
            return {
              ...msg,
              reactions: toggleChatReaction(msg.reactions, emoji, memberId),
            };
          }),
        };
      });
      setChatError('');
      try {
        const res = await toggleCircleChatReaction(code, messageId, emoji);
        setSnapshot((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            chatMessages: (prev.chatMessages || []).map((msg) =>
              msg.id === res.messageId ? { ...msg, reactions: res.reactions } : msg
            ),
          };
        });
      } catch (err) {
        setSnapshot((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            chatMessages: (prev.chatMessages || []).map((msg) =>
              msg.id === messageId ? { ...msg, reactions: previousReactionsRef.value || {} } : msg
            ),
          };
        });
        setChatError(err instanceof Error ? err.message : 'Could not update reaction.');
      }
    },
    [code]
  );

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
      <div className="min-h-screen bg-[#0C0C0E] text-white flex items-center justify-center p-6">
        <Loader2 className="h-8 w-8 animate-spin text-violet-400" aria-label="Loading Circle" />
      </div>
    );
  }

  if (closedState) {
    return (
      <div className="min-h-screen bg-[#0C0C0E] text-[#F4F4F5] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-3xl bg-[#141417] border border-[#26262C] p-8 text-center space-y-5">
          <h1 className="font-display text-2xl font-bold">{closedState.title}</h1>
          <p className="text-sm text-[#9CA3AF]">{closedState.notice}</p>
          <div className="flex flex-col sm:flex-row gap-2.5 justify-center pt-1">
            <Link
              to="/"
              className="h-11 px-5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-semibold inline-flex items-center justify-center transition-colors"
            >
              Back to Whisper
            </Link>
            <Link
              to="/login"
              className="h-11 px-5 rounded-xl border border-[#26262C] bg-[#1C1C21] hover:bg-[#232329] text-[#F4F4F5] text-sm font-medium inline-flex items-center justify-center transition-colors"
            >
              Sign in
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!snapshot) {
    return (
      <div className="min-h-screen bg-[#0C0C0E] text-[#F6F3FF] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-3xl bg-[#141417] border border-[#26262C] p-8 text-center space-y-4">
          <h1 className="font-display text-2xl font-bold">Circle unavailable</h1>
          <p className="text-sm text-[#A89DC4]">{error || 'This room could not be found.'}</p>
          <Link
            to={user ? '/circles' : '/'}
            className="inline-flex items-center justify-center h-12 px-6 rounded-2xl hd-gradient-bg text-white text-sm font-bold"
          >
            {user ? 'Back to Circles' : 'Go home'}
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
      <div className="min-h-screen bg-[#0C0C0E] text-[#F6F3FF] flex items-center justify-center px-5 py-10">
        <div className="w-full max-w-md rounded-3xl bg-[#141417] border border-[#26262C] overflow-hidden">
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

            {!user && (
              <div className="pt-3 border-t border-[#26262C] text-center space-y-2">
                <p className="text-xs text-[#A89DC4]">Have a Whisper account?</p>
                <div className="grid grid-cols-2 gap-2">
                  <Link
                    to={`/login?next=${encodeURIComponent(returnToJoinPath)}`}
                    className="h-10 rounded-xl border border-violet-500/40 bg-violet-500/10 hover:bg-violet-500/20 text-xs font-semibold text-violet-200 inline-flex items-center justify-center transition-colors"
                  >
                    Log in
                  </Link>
                  <Link
                    to={`/signup?next=${encodeURIComponent(returnToJoinPath)}`}
                    className="h-10 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white inline-flex items-center justify-center transition-colors"
                  >
                    Create account
                  </Link>
                </div>
              </div>
            )}
          </form>
        </div>
      </div>
    );
  }

  // Waiting for host approval
  if (me.status === 'pending') {
    return (
      <div className="min-h-screen bg-[#0C0C0E] text-[#F6F3FF] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-3xl bg-[#141417] border border-[#26262C] p-8 text-center space-y-4">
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
    <div className="min-h-screen bg-[#0C0C0E] text-[#F4F4F5] flex flex-col">
      {/* Minimal Room Header */}
      <header className="sticky top-0 z-20 pt-safe bg-[#0C0C0E]/92 backdrop-blur-md border-b border-[#222228]">
        <div className="max-w-5xl mx-auto h-14 px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="text-xl shrink-0">{circle.avatarEmoji}</span>
            <div className="min-w-0">
              <h1 className="font-display text-base font-bold truncate leading-tight">
                {circle.name}
              </h1>
              <p className="text-[11px] font-mono text-[#9CA3AF] tabular-nums">
                {circle.roomCode} · {players.length}/{circle.maxPlayers}
                {circle.status === 'playing' ? ` · Rd ${circle.currentRound}` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleOpenChat}
              aria-label={unreadChatCount > 0 ? `Open chat (${unreadChatCount} unread)` : 'Open chat'}
              className="relative h-9 px-3 rounded-xl border border-[#26262C] bg-[#141417] hover:bg-[#1C1C21] text-xs font-medium inline-flex items-center gap-1.5"
            >
              <MessageCircle className="h-3.5 w-3.5 text-violet-400" />
              <span className="hidden sm:inline">Chat</span>
              {unreadChatCount > 0 && (
                <span className="animate-hd-badge-pop absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-violet-600 text-[10px] font-bold text-white inline-flex items-center justify-center ring-2 ring-[#0C0C0E] tabular-nums">
                  {unreadChatCount > 9 ? '9+' : unreadChatCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setInviteSeatLabel('');
                setInviteModalOpen(true);
              }}
              className="h-9 px-3 rounded-xl border border-violet-500/40 bg-violet-600/20 hover:bg-violet-600/30 text-violet-100 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Invite</span>
            </button>
            {isHost && (
              <button
                type="button"
                onClick={() => setShowHostDrawer((v) => !v)}
                className="h-9 px-3 rounded-xl border border-[#26262C] bg-[#141417] hover:bg-[#1C1C21] text-[#F4F4F5] text-xs font-medium inline-flex items-center gap-1.5"
              >
                <Shield className="h-3.5 w-3.5 text-violet-400" />
                <span className="hidden sm:inline">Menu</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleLeave()}
              aria-label="Leave Circle"
              className="h-9 w-9 rounded-xl border border-[#26262C] bg-[#141417] text-[#9CA3AF] hover:text-rose-400 inline-flex items-center justify-center"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-5 sm:py-6 space-y-4">

        {error && (
          <div className="rounded-2xl bg-rose-950/50 border border-rose-500/40 px-4 py-3 text-sm text-rose-200">
            {error}
          </div>
        )}
        {actionNotice && (
          <div
            role="status"
            className="animate-hd-pop-in rounded-2xl bg-violet-950/60 border border-violet-500/40 px-4 py-2.5 text-xs font-semibold text-violet-200"
          >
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
                  onClick={() => setEndOpen(true)}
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
            <p className="text-xs text-[#9CA3AF]">
              Ending the game or deleting the room automatically removes everyone.
            </p>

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
          <section className="max-w-xl mx-auto rounded-3xl bg-[#141417] border border-[#26262C] p-8 text-center space-y-6">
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
            <section className="lg:col-span-7 rounded-3xl bg-[#141417] border border-[#26262C] p-6 sm:p-7 space-y-6">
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
                minSeats={Math.max(requiredPlayers, Math.min(circle.maxPlayers, 6))}
                onInviteSeat={
                  players.length < circle.maxPlayers
                    ? (seatNumber) => {
                        setInviteSeatLabel(`Seat ${seatNumber}`);
                        setInviteModalOpen(true);
                      }
                    : undefined
                }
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

            <aside className="lg:col-span-5 rounded-3xl bg-[#141417] border border-[#26262C] p-5 space-y-4">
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
                  className="h-9 px-3 rounded-xl bg-violet-600 text-white text-xs font-bold shrink-0 inline-flex items-center gap-1"
                >
                  {copiedLink ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copiedLink ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setInviteSeatLabel('');
                    setInviteModalOpen(true);
                  }}
                  className="h-10 rounded-xl bg-violet-600/20 hover:bg-violet-600/30 border border-violet-500/40 text-violet-100 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Invite by username</span>
                </button>
                <a
                  href={whatsappInviteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-10 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>WhatsApp</span>
                </a>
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
          </div>
        ) : (
          /* ACTIVE GAMEPLAY STAGE */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Bottle Stage */}
            <section className="lg:col-span-6 rounded-3xl bg-[#141417] border border-[#26262C] p-5 sm:p-6 space-y-4">
              <SpinBottleStage
                players={players}
                bottleAngle={circle.bottleAngle}
                selectedMemberId={currentRound?.selectedMemberId || null}
                questionerMemberId={questionerPlayer?.id || null}
                turnSpinnerMemberId={turnSpinner?.id || null}
                roundStage={roundStage}
                selectedChoice={activeChoice}
                isSpinning={isSpinning}
                canSpin={canSpinNow}
                onSpin={() => void handleSpin()}
                minSeats={
                  circle.allowLateJoin && players.length < circle.maxPlayers
                    ? Math.min(circle.maxPlayers, players.length + 1)
                    : players.length
                }
                onInviteSeat={
                  circle.allowLateJoin && players.length < circle.maxPlayers
                    ? (seatNumber) => {
                        setInviteSeatLabel(`Seat ${seatNumber}`);
                        setInviteModalOpen(true);
                      }
                    : undefined
                }
              />

              {/* Clear role readout so every device agrees on Questioner / Selected / Spinner */}
              {!isSpinning && (
                selectedPlayer && currentRound && (currentRound.status === 'awaiting_choice' || currentRound.status === 'active_challenge') ? (
                  <div className="grid grid-cols-2 gap-2.5 pt-1">
                    <div
                      className={`rounded-2xl border p-3 text-center transition-all duration-300 ${
                        roundStage === 'awaiting_question'
                          ? 'bg-sky-500/18 border-sky-400/70 ring-1 ring-sky-400/40'
                          : 'bg-sky-500/10 border-sky-400/25'
                      }`}
                    >
                      <p
                        key={roundStage === 'awaiting_question' ? 'q-asking' : 'q-idle'}
                        className="animate-hd-badge-pop inline-flex items-center justify-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-sky-300"
                      >
                        {roundStage === 'awaiting_question' && (
                          <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-sky-300 animate-pulse" />
                        )}
                        <span>{roundStage === 'awaiting_question' ? 'Asking now' : 'Questioner'}</span>
                      </p>
                      <p className="mt-0.5 text-sm font-bold text-white truncate">
                        {questionerPlayer ? `${questionerPlayer.avatarEmoji} ${questionerPlayer.displayName}` : 'Group'}
                      </p>
                    </div>
                    <div
                      className={`rounded-2xl border p-3 text-center transition-all duration-300 ${
                        activeChoice === 'truth'
                          ? 'bg-violet-500/15 border-violet-400/50'
                          : roundStage === 'awaiting_selection' || roundStage === 'active_challenge'
                            ? 'bg-pink-500/14 border-pink-400/55 ring-1 ring-pink-400/30'
                            : 'bg-pink-500/10 border-pink-400/25'
                      }`}
                    >
                      <p
                        key={`${roundStage}:${activeChoice || 'none'}`}
                        className={`animate-hd-badge-pop inline-flex items-center justify-center gap-1.5 text-[10px] font-bold uppercase tracking-wider ${
                          activeChoice === 'truth' ? 'text-violet-300' : 'text-pink-300'
                        }`}
                      >
                        {(roundStage === 'awaiting_selection' || roundStage === 'active_challenge') && (
                          <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current animate-pulse" />
                        )}
                        <span>
                          {roundStage === 'awaiting_selection'
                            ? 'Choosing...'
                            : activeChoiceLabel
                              ? `Chose ${activeChoiceLabel}`
                              : 'Selected'}
                        </span>
                      </p>
                      <p className="mt-0.5 text-sm font-bold text-white truncate">
                        {selectedPlayer.avatarEmoji} {selectedPlayer.displayName}
                      </p>
                    </div>
                  </div>
                ) : turnSpinner ? (
                  <div className="animate-hd-pop-in rounded-2xl bg-amber-400/10 border border-amber-400/30 px-4 py-2.5 text-center">
                    <p className="text-xs font-semibold text-amber-200 inline-flex items-center justify-center gap-1.5">
                      <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-amber-300 animate-pulse" />
                      <span>
                        {isTurnSpinnerMe
                          ? 'Your turn to spin the bottle.'
                          : `Waiting for ${turnSpinner.avatarEmoji} ${turnSpinner.displayName} to spin...`}
                      </span>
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

              {/* Compact 3-step turn indicator during an active round */}
              {currentRound && !isSpinning && roundStage !== 'none' && roundStage !== 'finished' && (
                <div
                  aria-label="Turn progress"
                  className="grid grid-cols-3 gap-1.5"
                >
                  {[
                    { id: 'pick', label: '1. Pick', active: roundStage === 'awaiting_selection', done: roundStage === 'awaiting_question' || roundStage === 'active_challenge' },
                    { id: 'ask', label: '2. Ask', active: roundStage === 'awaiting_question', done: roundStage === 'active_challenge' },
                    { id: 'answer', label: '3. Answer', active: roundStage === 'active_challenge', done: false },
                  ].map((step) => (
                    <div
                      key={step.id}
                      className={`h-8 rounded-lg px-2 flex items-center justify-center gap-1.5 text-[11px] font-semibold border transition-all duration-300 ${
                        step.active
                          ? activeChoice === 'dare'
                            ? 'bg-pink-500/15 border-pink-400/60 text-pink-200'
                            : step.id === 'ask'
                              ? 'bg-sky-500/15 border-sky-400/60 text-sky-200'
                              : 'bg-violet-500/15 border-violet-400/60 text-violet-200'
                          : step.done
                            ? 'bg-[#18181D] border-[#2E2E36] text-[#A1A1AA]'
                            : 'bg-[#121215] border-[#222228] text-[#6B7280]'
                      }`}
                    >
                      {step.active ? (
                        <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current animate-pulse" />
                      ) : step.done ? (
                        <Check className="h-3 w-3 text-emerald-400 shrink-0" aria-hidden="true" />
                      ) : null}
                      <span className="truncate">{step.label}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* Stage 1: Selected player chooses Truth or Dare */}
              {currentRound && roundStage === 'awaiting_selection' && !isSpinning && (
                <div
                  key={`${currentRound.id}:selection`}
                  className="animate-hd-stage-in rounded-2xl bg-[#141417] border border-[#26262C] p-5 sm:p-6 space-y-4"
                >
                  <div className="space-y-1.5">
                    <span className="animate-hd-badge-pop inline-flex items-center gap-1.5 rounded-lg bg-pink-500/15 px-2.5 py-1 text-[11px] font-semibold text-pink-300">
                      <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-pink-400 animate-pulse" />
                      <span>
                        Round {currentRound.roundNumber} ·{' '}
                        {canChooseNow
                          ? 'Your choice'
                          : `${selectedPlayer?.displayName || 'Player'} choosing`}
                      </span>
                    </span>
                    <h2 className="font-display text-xl sm:text-2xl font-bold text-[#F4F4F5]">
                      {isSelectedMe
                        ? `${questionerPlayer?.displayName || 'Everyone'} asks: Truth or Dare?`
                        : isQuestionerMe
                          ? `Ask ${selectedPlayer?.displayName || 'them'}: "Truth or Dare?"`
                          : 'Truth or Dare?'}
                    </h2>
                    {!canChooseNow && (
                      <p className="text-sm text-[#9CA3AF]">
                        Waiting for {selectedPlayer?.displayName || 'the selected player'} to choose...
                      </p>
                    )}
                  </div>

                  {canChooseNow && (
                    <div className={`grid grid-cols-1 ${circle.gameMode === 'ai_surprise' ? 'sm:grid-cols-3' : 'sm:grid-cols-2'} gap-2.5`}>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleChoose('truth')}
                        className="h-12 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-semibold disabled:opacity-50 transition-all active:scale-[0.98]"
                      >
                        Truth
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleChoose('dare')}
                        className="h-12 rounded-xl bg-pink-600 hover:bg-pink-500 text-white text-sm font-semibold disabled:opacity-50 transition-all active:scale-[0.98]"
                      >
                        Dare
                      </button>
                      {circle.gameMode === 'ai_surprise' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleChoose('ai_surprise')}
                          className="h-12 rounded-xl bg-[#1C1C21] border border-violet-500/40 hover:bg-[#25252C] text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 transition-all active:scale-[0.98]"
                        >
                          <Sparkles className="h-4 w-4 text-violet-400" />
                          <span>Surprise</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Stage 2: Turn returns to the Questioner to type & send their question/dare (or pick random) */}
              {currentRound && roundStage === 'awaiting_question' && !isSpinning && (
                <div
                  key={`${currentRound.id}:question:${activeChoice || ''}`}
                  className={`animate-hd-stage-in rounded-2xl p-5 sm:p-6 space-y-4 border transition-colors ${
                    canAskNow
                      ? 'bg-[#141417] border-sky-400/60 ring-1 ring-sky-400/20'
                      : 'bg-[#141417] border-[#26262C]'
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        key={`choice-${activeChoice || 'none'}`}
                        className={`animate-hd-badge-pop inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                          activeChoice === 'dare'
                            ? 'bg-pink-500/15 text-pink-300'
                            : 'bg-violet-500/15 text-violet-300'
                        }`}
                      >
                        <span>
                          {isSelectedMe
                            ? `You chose ${activeChoiceLabel}`
                            : `${selectedPlayer?.displayName || 'Player'} chose ${activeChoiceLabel}`}
                        </span>
                      </span>

                      <span className="animate-hd-badge-pop inline-flex items-center gap-1.5 rounded-lg bg-sky-500/15 px-2.5 py-1 text-[11px] font-semibold text-sky-300">
                        <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-sky-300 animate-pulse" />
                        <span>
                          {canAskNow
                            ? 'Your turn to ask'
                            : `${questionerPlayer?.displayName || 'Questioner'} writing`}
                        </span>
                      </span>
                    </div>

                    <h2 className="pt-1 font-display text-xl sm:text-2xl font-bold text-[#F4F4F5]">
                      {canAskNow
                        ? `${selectedPlayer?.displayName || 'Player'} chose ${activeChoiceLabel}!`
                        : `Waiting for ${questionerPlayer?.displayName || 'the Questioner'}`}
                    </h2>

                    <p className="text-sm text-[#9CA3AF]">
                      {canAskNow
                        ? `Type your ${effectiveAskType === 'dare' ? 'dare' : 'truth question'} and send it, or pick a random one.`
                        : isSelectedMe
                          ? `${questionerPlayer?.displayName || 'The Questioner'} is writing your ${activeChoice === 'dare' ? 'dare' : 'question'}...`
                          : `${questionerPlayer?.displayName || 'The Questioner'} is sending a ${activeChoice === 'dare' ? 'dare' : 'question'} for ${selectedPlayer?.displayName || 'them'}...`}
                    </p>
                  </div>

                  {canAskNow && (
                    <div className="space-y-3">
                      {activeChoice === 'ai_surprise' && (
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => setSurpriseType('truth')}
                            className={`h-9 rounded-lg text-xs font-semibold border transition-colors ${
                              surpriseType === 'truth'
                                ? 'bg-violet-600 border-violet-500 text-white'
                                : 'bg-[#0C0C0E] border-[#26262C] text-[#9CA3AF] hover:text-white'
                            }`}
                          >
                            Ask Truth
                          </button>
                          <button
                            type="button"
                            onClick={() => setSurpriseType('dare')}
                            className={`h-9 rounded-lg text-xs font-semibold border transition-colors ${
                              surpriseType === 'dare'
                                ? 'bg-pink-600 border-pink-500 text-white'
                                : 'bg-[#0C0C0E] border-[#26262C] text-[#9CA3AF] hover:text-white'
                            }`}
                          >
                            Give Dare
                          </button>
                        </div>
                      )}

                      <div>
                        <label htmlFor="questioner-prompt-input" className="sr-only">
                          {effectiveAskType === 'dare' ? 'Your dare' : 'Your truth question'}
                        </label>
                        <textarea
                          id="questioner-prompt-input"
                          rows={3}
                          maxLength={360}
                          autoFocus
                          value={questionDraft}
                          onChange={(e) => {
                            setQuestionDraft(e.target.value);
                            if (error) setError('');
                          }}
                          onKeyDown={(e) => {
                            if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && questionDraft.trim().length >= 5) {
                              void handleAsk('custom');
                            }
                          }}
                          placeholder={
                            effectiveAskType === 'dare'
                              ? `Type a dare for ${selectedPlayer?.displayName || 'them'}...`
                              : `Type a truth question for ${selectedPlayer?.displayName || 'them'}...`
                          }
                          className="w-full resize-none rounded-xl border border-[#26262C] bg-[#0C0C0E] px-3.5 py-2.5 text-sm text-[#F4F4F5] placeholder:text-[#71717A] focus:border-violet-500 focus:outline-none leading-relaxed"
                        />
                        {questionDraft.trim().length > 0 && questionDraft.trim().length < 5 && (
                          <p className="mt-1 text-xs text-amber-300">
                            Type at least 5 characters to send.
                          </p>
                        )}
                      </div>

                      <select
                        value={selectedCategory}
                        onChange={(e) => setSelectedCategory(e.target.value)}
                        aria-label="Category for random suggestion"
                        className="w-full h-10 rounded-xl border border-[#26262C] bg-[#0C0C0E] px-3 text-xs text-[#D4D4D8] focus:border-violet-500 focus:outline-none"
                      >
                        <option value="">Any category (for random)</option>
                        {CIRCLE_CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>{cat}</option>
                        ))}
                      </select>

                      <div className="flex flex-col sm:flex-row gap-2">
                        <button
                          type="button"
                          disabled={busy || questionDraft.trim().length < 5}
                          onClick={() => void handleAsk('custom')}
                          className={`flex-1 h-11 px-4 rounded-xl text-white text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-45 transition-colors ${
                            effectiveAskType === 'dare'
                              ? 'bg-pink-600 hover:bg-pink-500'
                              : 'bg-violet-600 hover:bg-violet-500'
                          }`}
                        >
                          <Send className="h-4 w-4" aria-hidden="true" />
                          <span>
                            {busy ? 'Sending...' : effectiveAskType === 'dare' ? 'Send Dare' : 'Send Truth'}
                          </span>
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleAsk('suggested')}
                          className="h-11 px-4 rounded-xl border border-[#26262C] bg-[#1C1C21] hover:bg-[#25252C] text-[#F4F4F5] text-sm font-medium inline-flex items-center justify-center gap-1.5 disabled:opacity-50 transition-colors whitespace-nowrap"
                        >
                          <Sparkles className="h-4 w-4 text-violet-400" aria-hidden="true" />
                          <span>Pick random</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Active Challenge Card */}
              {currentChallenge && (
                <div
                  key={`${currentRound?.id || 'ch'}:${currentChallenge.id}`}
                  className="animate-hd-stage-in rounded-2xl bg-[#141417] border border-[#26262C] p-5 sm:p-6 space-y-4"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`animate-hd-badge-pop inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                          currentChallenge.challengeType === 'dare'
                            ? 'bg-pink-500/15 text-pink-300'
                            : 'bg-violet-500/15 text-violet-300'
                        }`}
                      >
                        {currentRound?.status === 'active_challenge' && (
                          <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current animate-pulse" />
                        )}
                        <span>{currentChallenge.challengeType.replace('_', ' ').toUpperCase()}</span>
                      </span>
                      {questionerPlayer && selectedPlayer && (
                        <span className="text-xs font-medium text-[#9CA3AF]">
                          {questionerPlayer.displayName} → {selectedPlayer.displayName}
                        </span>
                      )}
                    </div>
                    <h2 className="font-display text-xl font-bold text-[#F4F4F5]">
                      {currentChallenge.title}
                    </h2>
                  </div>

                  <p className="text-base sm:text-lg leading-relaxed text-[#F4F4F5]">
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

                  <div className="flex items-center justify-end pt-1">
                    <button
                      type="button"
                      disabled={reportSent}
                      onClick={() => void handleReportChallenge()}
                      className="text-[11px] text-[#9CA3AF] inline-flex items-center gap-1 hover:text-rose-400 disabled:opacity-60"
                    >
                      <Flag className="h-3 w-3" />
                      <span>{reportSent ? 'Reported' : 'Report'}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Subtle latest activity & chat preview lines */}
              {(events.length > 0 || chatMessages.length > 0 || Boolean(stageTypingLabel)) && (
                <div className="space-y-1.5 px-1">
                  {events.length > 0 && (
                    <div className="flex items-center justify-between gap-3 text-xs text-[#9CA3AF]">
                      <p className="truncate">
                        <span className="font-medium text-[#D4D4D8]">{events[0].actorName}: </span>
                        {events[0].summary}
                      </p>
                      {reactions.length > 0 && (
                        <span className="flex items-center gap-1 shrink-0">
                          {reactions.slice(0, 4).map((rx) => (
                            <span key={rx.id}>{rx.emoji}</span>
                          ))}
                        </span>
                      )}
                    </div>
                  )}
                  {(stageTypingLabel || chatMessages.length > 0) && (
                    <button
                      type="button"
                      onClick={handleOpenChat}
                      className="w-full flex items-center justify-between gap-2 text-left text-xs text-[#9CA3AF] hover:text-[#F4F4F5] transition-colors"
                    >
                      <span className="inline-flex items-center gap-1.5 min-w-0">
                        {stageTypingLabel ? (
                          <>
                            <span className="inline-flex items-center gap-0.5 shrink-0" aria-hidden="true">
                              <span
                                className="h-1.5 w-1.5 rounded-full bg-violet-400 animate-hd-typing-dot"
                                style={{ animationDelay: '0ms' }}
                              />
                              <span
                                className="h-1.5 w-1.5 rounded-full bg-violet-400 animate-hd-typing-dot"
                                style={{ animationDelay: '180ms' }}
                              />
                              <span
                                className="h-1.5 w-1.5 rounded-full bg-violet-400 animate-hd-typing-dot"
                                style={{ animationDelay: '360ms' }}
                              />
                            </span>
                            <span className="truncate text-violet-300 font-medium">{stageTypingLabel}</span>
                          </>
                        ) : (
                          <>
                            <MessageCircle className="h-3.5 w-3.5 text-violet-400 shrink-0" aria-hidden="true" />
                            <span className="truncate">
                              <span className="font-medium text-[#D4D4D8]">
                                {chatMessages[chatMessages.length - 1].authorName}:{' '}
                              </span>
                              {chatMessages[chatMessages.length - 1].text}
                            </span>
                          </>
                        )}
                      </span>
                      <span className="shrink-0 text-[11px] font-medium text-violet-300">
                        {unreadChatCount > 0 ? `${unreadChatCount > 9 ? '9+' : unreadChatCount} new` : 'Open'}
                      </span>
                    </button>
                  )}
                </div>
              )}
            </section>
          </div>
        )}
      </main>

      <CircleChatPanel
        open={chatOpen}
        messages={chatMessages}
        myMemberId={me.id}
        typingUsers={typingUsers}
        disabled={circle.status === 'ended'}
        sending={chatSending}
        error={chatError}
        onClose={handleCloseChat}
        onSend={handleSendChat}
        onReact={(messageId, emoji) => void handleToggleChatReaction(messageId, emoji)}
        onTypingChange={handleTypingChange}
      />

      <ConfirmDialog
        open={endOpen}
        title="End this game?"
        description="This ends the game and automatically removes all players from the room."
        confirmLabel="End game"
        destructive
        busy={ending}
        onCancel={() => setEndOpen(false)}
        onConfirm={() => void handleEndGame()}
      />

      <InviteBySeatModal
        open={inviteModalOpen}
        onClose={() => setInviteModalOpen(false)}
        roomCode={circle.roomCode}
        roomName={circle.name}
        inviteToken={circle.inviteToken || urlInviteToken || null}
        seatLabel={inviteSeatLabel}
        isRegisteredUser={Boolean(user)}
      />

      <ConfirmDialog
        open={deleteOpen}
        title="Delete this room?"
        description="This permanently deletes the room and automatically removes everyone from it. This cannot be undone."
        confirmLabel="Delete room"
        destructive
        busy={deleting}
        onCancel={() => setDeleteOpen(false)}
        onConfirm={() => void handleDeleteCircle()}
      />
    </div>
  );
}
