import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Bell,
  Brain,
  Check,
  Copy,
  Flame,
  HelpCircle,
  Inbox,
  Orbit,
  PenLine,
  Share2,
  Sparkles,
  Trash2,
  Users,
  Zap,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { Avatar } from '../components/Avatar';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { PlatformIntroModal } from '../components/PlatformIntroModal';
import { ShareSheet } from '../components/ShareSheet';
import { NotificationPermissionPrompt } from '../components/NotificationPermissionPrompt';
import { useAuth } from '../contexts/AuthContext';
import { deleteMessage } from '../services/messageService';
import { listCircles } from '../services/circlesService';
import { buildPersonalLink, formatRelativeTime } from '../utils/formatters';
import circlesHeroArt from '../assets/images/circles_hero_art_1797793763418.jpg';
import type { AnonymousMessage } from '../types';
import type { CircleRoom } from '../types/circles';

const QUICK_PLAY = [
  {
    to: '/circles/new',
    label: 'Truth or Dare',
    detail: 'Spin the bottle, ask Truth or Dare, and complete the challenge.',
    icon: Sparkles,
  },
  {
    to: '/games/hot-seat',
    label: 'Hot Seat',
    detail: 'One player answers questions from the group.',
    icon: Flame,
  },
  {
    to: '/games/this-or-that',
    label: 'This or That',
    detail: 'Choose between two options and compare answers.',
    icon: Zap,
  },
  {
    to: '/games/quiz',
    label: 'Who Knows Me Better?',
    detail: 'Find out which friend knows you best.',
    icon: Brain,
  },
  {
    to: '/games/sentences',
    label: 'Complete the Sentence',
    detail: 'Finish a sentence with your own answer.',
    icon: PenLine,
  },
];

export function DashboardPage() {
  const { profile, messages, unreadMessagesCount } = useAuth();
  const [copied, setCopied] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<AnonymousMessage | null>(null);
  const [busy, setBusy] = useState(false);
  const [activeCircle, setActiveCircle] = useState<CircleRoom | null>(null);
  const [tourOpen, setTourOpen] = useState(false);

  const username = profile?.username || '';
  const displayName = profile?.displayName || username || 'Friend';
  const personalUrl = username ? buildPersonalLink(username) : '';
  const recentMessages = messages.slice(0, 3);

  useEffect(() => {
    let mounted = true;
    listCircles()
      .then((res) => {
        if (!mounted) return;
        const live = res.myCircles.find((c) => c.status !== 'ended') || res.myCircles[0] || null;
        setActiveCircle(live);
      })
      .catch(() => {
        // Silent fallback — Home still works without active circle data
      });
    return () => {
      mounted = false;
    };
  }, []);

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
      wide
      actions={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTourOpen(true)}
            aria-label="Quick tour"
            className="h-11 px-3 rounded-xl border border-[#E5DCF7] dark:border-[#28203C] bg-white dark:bg-[#110E1A] flex items-center gap-1.5 text-xs font-semibold text-[#5D5375] dark:text-[#A89DC4] hover:text-violet-600 dark:hover:text-pink-400 transition-colors"
          >
            <HelpCircle className="h-[18px] w-[18px]" aria-hidden="true" />
            <span className="hidden sm:inline">Tour</span>
          </button>
          <Link
            to="/notifications"
            aria-label="Notifications"
            className="h-11 w-11 rounded-xl border border-[#E5DCF7] dark:border-[#28203C] bg-white dark:bg-[#110E1A] flex items-center justify-center text-[#5D5375] dark:text-[#A89DC4] hover:text-violet-600 dark:hover:text-pink-400 transition-colors"
          >
            <Bell className="h-[18px] w-[18px]" aria-hidden="true" />
          </Link>
          <Link to="/profile" aria-label="Your profile" className="rounded-full shrink-0">
            <Avatar src={profile?.avatarUrl || ''} name={displayName} size="sm" />
          </Link>
        </div>
      }
    >
      <PlatformIntroModal forceOpen={tourOpen} onClose={() => setTourOpen(false)} />
      <div className="space-y-8">
        <NotificationPermissionPrompt />

        <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight px-0.5">
          Your space to connect and play.
        </h2>

        {/* 1. CONNECT */}
        <section className="space-y-3">
          <div className="flex items-baseline justify-between gap-2 px-0.5">
            <h3 className="font-display text-lg font-bold">Connect</h3>
            <span className="text-xs text-[#5D5375] dark:text-[#A89DC4]">
              Your link &amp; anonymous drops
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            {/* Drop Link */}
            <div className="lg:col-span-5 rounded-3xl bg-white dark:bg-[#110E1A] border border-[#E5DCF7] dark:border-[#28203C] p-5 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-display text-base font-bold">Your link</p>
                  {username && (
                    <span className="font-mono text-xs text-violet-600 dark:text-violet-300">
                      @{username}
                    </span>
                  )}
                </div>
                <div className="rounded-2xl bg-[#F4F0FC] dark:bg-[#090710] border border-[#E5DCF7] dark:border-[#28203C] px-4 py-3">
                  <span className="font-mono text-sm font-medium truncate block">
                    {personalUrl || 'Loading...'}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={!personalUrl}
                  onClick={() => void handleCopy()}
                  className="h-11 px-4 rounded-2xl border border-[#E5DCF7] dark:border-[#28203C] hover:bg-[#F2ECFF] dark:hover:bg-[#191426] disabled:opacity-50 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                >
                  {copied ? (
                    <Check className="h-4 w-4 text-emerald-500" aria-hidden="true" />
                  ) : (
                    <Copy className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>
                <button
                  type="button"
                  disabled={!personalUrl}
                  onClick={() => setShareOpen(true)}
                  className="h-11 px-4 rounded-2xl hd-gradient-bg hover:opacity-95 disabled:opacity-50 text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-opacity whitespace-nowrap"
                >
                  <Share2 className="h-4 w-4" aria-hidden="true" />
                  <span>Share</span>
                </button>
              </div>
            </div>

            {/* Inbox Preview */}
            <div className="lg:col-span-7 rounded-3xl bg-white dark:bg-[#110E1A] border border-[#E5DCF7] dark:border-[#28203C] p-5 flex flex-col gap-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <p className="font-display text-base font-bold">Inbox</p>
                  {unreadMessagesCount > 0 && (
                    <span className="font-mono text-xs font-bold text-pink-500 dark:text-pink-400 tabular-nums">
                      {unreadMessagesCount} new
                    </span>
                  )}
                </div>
                {messages.length > 0 && (
                  <Link
                    to="/inbox"
                    className="text-sm font-semibold text-violet-600 dark:text-pink-400 hover:underline whitespace-nowrap"
                  >
                    Open Inbox
                  </Link>
                )}
              </div>

              {messages.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center py-4 gap-2">
                  <Inbox className="h-7 w-7 text-violet-500/80" aria-hidden="true" />
                  <p className="text-sm text-[#5D5375] dark:text-[#A89DC4] max-w-xs">
                    No messages yet. Share your link to get started.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {recentMessages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`rounded-2xl border px-4 py-3 flex items-center justify-between gap-3 ${
                        !msg.isRead
                          ? 'border-violet-500/55 bg-violet-500/5'
                          : 'border-[#EFEAF8] dark:border-[#211A33] bg-[#FAF8FF] dark:bg-[#0D0A15]'
                      }`}
                    >
                      <Link to={`/messages/${msg.id}`} className="min-w-0 flex-1">
                        <p className="text-sm font-medium truncate">{msg.content}</p>
                        <p className="mt-0.5 text-xs text-[#5D5375] dark:text-[#A89DC4]">
                          {formatRelativeTime(msg.createdAt)}
                          {!msg.isRead ? ' · New' : ''}
                        </p>
                      </Link>
                      <div className="flex items-center gap-1 shrink-0">
                        <Link
                          to={`/messages/${msg.id}`}
                          className="h-9 px-3 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold inline-flex items-center"
                        >
                          Reply
                        </Link>
                        <button
                          type="button"
                          aria-label="Delete message"
                          onClick={() => setPendingDelete(msg)}
                          className="h-9 w-9 rounded-xl text-[#5D5375] dark:text-[#A89DC4] hover:text-rose-500 inline-flex items-center justify-center"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  ))}
                  <p className="text-xs text-[#5D5375] dark:text-[#A89DC4] px-1 pt-0.5">
                    Tap Reply to answer or share a message card.
                  </p>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* 2. PLAY */}
        <section className="space-y-3">
          <div className="flex items-baseline justify-between gap-4 px-0.5">
            <h3 className="font-display text-lg font-bold">Play</h3>
            <Link
              to="/play"
              className="text-sm font-semibold text-violet-600 dark:text-pink-400 hover:underline inline-flex items-center gap-1 whitespace-nowrap"
            >
              <span>All games</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {QUICK_PLAY.map(({ to, label, detail, icon: Icon }) => (
              <Link
                key={to}
                to={to}
                className="group rounded-2xl bg-white dark:bg-[#110E1A] border border-[#E5DCF7] dark:border-[#28203C] hover:border-violet-500/60 dark:hover:border-pink-500/50 p-5 flex flex-col justify-between gap-4 transition-colors"
              >
                <div className="space-y-2.5">
                  <Icon className="h-5 w-5 text-violet-600 dark:text-pink-400" aria-hidden="true" />
                  <div>
                    <p className="font-display text-base font-bold">{label}</p>
                    <p className="mt-1 text-sm text-[#5D5375] dark:text-[#A89DC4] leading-snug">
                      {detail}
                    </p>
                  </div>
                </div>
                <span className="text-sm font-semibold text-violet-600 dark:text-pink-400 inline-flex items-center gap-1">
                  Start
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                </span>
              </Link>
            ))}
          </div>
        </section>

        {/* 3. HANG OUT */}
        <section className="space-y-3">
          <div className="flex items-baseline justify-between gap-2 px-0.5">
            <h3 className="font-display text-lg font-bold">Hang Out</h3>
            <span className="text-xs text-[#5D5375] dark:text-[#A89DC4]">HushDrop Circles</span>
          </div>

          <div className={`grid grid-cols-1 ${activeCircle ? 'lg:grid-cols-12' : ''} gap-4`}>
            <div
              className={`${
                activeCircle ? 'lg:col-span-7' : ''
              } relative overflow-hidden rounded-3xl bg-[#0B0814] border border-violet-500/35 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5 text-white`}
            >
              <img
                src={circlesHeroArt}
                alt=""
                aria-hidden="true"
                className="absolute inset-0 h-full w-full object-cover opacity-45 pointer-events-none select-none"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-[#07060B]/95 via-[#07060B]/70 to-[#07060B]/35 pointer-events-none" />

              <div className="relative z-10 space-y-1">
                <h4 className="font-display text-xl font-bold">Create a Circle</h4>
                <p className="text-sm text-white/80">
                  Create a room, invite your friends, and play together.
                </p>
              </div>

              <div className="relative z-10 flex flex-wrap gap-2.5 shrink-0">
                <Link
                  to="/circles/new"
                  className="h-11 px-5 rounded-2xl bg-white text-[#120D21] hover:bg-violet-50 text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                >
                  <Orbit className="h-4 w-4 text-violet-600" aria-hidden="true" />
                  <span>Create a Circle</span>
                </Link>
                <Link
                  to="/circles"
                  className="h-11 px-5 rounded-2xl bg-white/12 hover:bg-white/20 backdrop-blur-sm border border-white/20 text-white text-sm font-semibold inline-flex items-center justify-center transition-colors whitespace-nowrap"
                >
                  Join room
                </Link>
              </div>
            </div>

            {activeCircle && (
              <Link
                to={`/circles/${activeCircle.roomCode}`}
                className="lg:col-span-5 rounded-3xl bg-white dark:bg-[#110E1A] border border-[#E5DCF7] dark:border-[#28203C] hover:border-violet-500/60 p-5 flex items-center justify-between gap-4 transition-colors"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="h-12 w-12 rounded-2xl bg-violet-500/15 flex items-center justify-center text-2xl shrink-0">
                    <span aria-hidden="true">{activeCircle.avatarEmoji}</span>
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs text-[#5D5375] dark:text-[#A89DC4] font-semibold">
                      Recent Circle
                    </p>
                    <p className="font-display text-base font-bold truncate">{activeCircle.name}</p>
                    <p className="text-xs font-mono text-[#5D5375] dark:text-[#A89DC4] inline-flex items-center gap-1 mt-0.5 tabular-nums">
                      <Users className="h-3 w-3" aria-hidden="true" />
                      {activeCircle.roomCode}
                    </p>
                  </div>
                </div>
                <span className="h-10 px-4 rounded-xl bg-violet-600 text-white text-xs font-bold inline-flex items-center shrink-0">
                  Enter
                </span>
              </Link>
            )}
          </div>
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
        description="This permanently deletes the message."
        confirmLabel="Delete"
        destructive
        busy={busy}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </AppShell>
  );
}
