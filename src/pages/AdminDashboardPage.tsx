import { useEffect, useState } from 'react';
import { AppShell } from '../components/AppShell';
import { listAllUsersAdmin, setUserSuspensionAdmin } from '../services/userService';
import { listAllMessagesAdmin, updateMessageStatusAdmin } from '../services/messageService';
import { getPlatformStatsAdmin, listReportsAdmin, updateReportStatusAdmin } from '../services/moderationService';
import { formatRelativeTime } from '../utils/formatters';
import {
  adminListDailyChallenges,
  adminListGameReports,
  adminSaveDailyChallenge,
  adminUpdateGameReport,
} from '../services/gamesService';
import { adminCirclesAction, type AdminCirclesOverview } from '../services/circlesService';
import { adminFetchFeedback } from '../services/feedbackService';
import { AdminFeedbackPanel } from '../components/AdminFeedbackPanel';
import { AdminFeatureReleasesPanel } from '../components/AdminFeatureReleasesPanel';
import type { AnonymousMessage, ModerationReport, PlatformStats, ReportStatus, UserProfile } from '../types';
import type { DailyChallenge, DailyGameType, GameAccentColor, GameReport } from '../types/games';

type AdminTab =
  | 'overview'
  | 'feedback'
  | 'features'
  | 'circles_ai'
  | 'reports'
  | 'game_reports'
  | 'daily_drops'
  | 'messages'
  | 'users';

export function AdminDashboardPage() {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [stats, setStats] = useState<PlatformStats>({
    totalUsers: 0,
    totalMessages: 0,
    openReports: 0,
    suspendedAccounts: 0,
  });
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [messages, setMessages] = useState<AnonymousMessage[]>([]);
  const [reports, setReports] = useState<ModerationReport[]>([]);
  const [gameReports, setGameReports] = useState<GameReport[]>([]);
  const [dailyList, setDailyList] = useState<DailyChallenge[]>([]);
  const [dropDate, setDropDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [dropType, setDropType] = useState<DailyGameType>('hot_seat');
  const [dropTitle, setDropTitle] = useState('');
  const [dropPrompt, setDropPrompt] = useState('');
  const [dropColor, setDropColor] = useState<GameAccentColor>('violet');
  const [dropNotice, setDropNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [circlesOverview, setCirclesOverview] = useState<AdminCirclesOverview | null>(null);
  const [fbTitle, setFbTitle] = useState('');
  const [fbText, setFbText] = useState('');
  const [fbType, setFbType] = useState('truth');
  const [feedbackCount, setFeedbackCount] = useState(0);

  useEffect(() => {
    let active = true;
    const loadAll = async () => {
      setLoading(true);
      setError('');
      try {
        const [st, u, m, r] = await Promise.all([
          getPlatformStatsAdmin(),
          listAllUsersAdmin(),
          listAllMessagesAdmin(),
          listReportsAdmin(),
        ]);
        if (!active) return;
        setStats(st);
        setUsers(u);
        setMessages(m);
        setReports(r);
        void adminListDailyChallenges().then(setDailyList).catch(() => {});
        void adminListGameReports().then(setGameReports).catch(() => {});
        void adminCirclesAction({ action: 'overview' }).then(setCirclesOverview).catch(() => {});
        void adminFetchFeedback().then((res) => setFeedbackCount(res.items.length)).catch(() => {});
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Could not load admin data.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void loadAll();
    return () => {
      active = false;
    };
  }, []);

  const handleSaveDrop = async () => {
    setError('');
    setDropNotice('');
    try {
      await adminSaveDailyChallenge({
        challengeDate: dropDate,
        gameType: dropType,
        title: dropTitle.trim(),
        description: dropPrompt.trim(),
        promptText: dropPrompt.trim(),
        accentColor: dropColor,
      });
      setDropNotice('Daily Whisper scheduled.');
      setDropTitle('');
      setDropPrompt('');
      const updated = await adminListDailyChallenges();
      setDailyList(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save Daily Whisper.');
    }
  };

  const handleGameReportStatus = async (report: GameReport, status: GameReport['status']) => {
    await adminUpdateGameReport(report.id, status);
    setGameReports((prev) => prev.map((r) => (r.id === report.id ? { ...r, status } : r)));
  };

  const handleReportStatus = async (report: ModerationReport, status: ReportStatus) => {
    await updateReportStatusAdmin(report.id, status);
    setReports((prev) => prev.map((r) => (r.id === report.id ? { ...r, status } : r)));
  };

  const handleToggleSuspend = async (target: UserProfile) => {
    const next = !target.isSuspended;
    await setUserSuspensionAdmin(target.uid, next);
    setUsers((prev) => prev.map((u) => (u.uid === target.uid ? { ...u, isSuspended: next } : u)));
    setStats((prev) => ({
      ...prev,
      suspendedAccounts: prev.suspendedAccounts + (next ? 1 : -1),
    }));
  };

  const handleMessageStatus = async (msg: AnonymousMessage, status: 'active' | 'flagged' | 'removed') => {
    await updateMessageStatusAdmin(msg.id, status);
    setMessages((prev) => prev.map((m) => (m.id === msg.id ? { ...m, status } : m)));
  };

  return (
    <AppShell title="Admin console">
      <div className="space-y-6">
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: 'Registered users', value: stats.totalUsers },
            { label: 'Total messages', value: stats.totalMessages },
            { label: 'Open reports', value: stats.openReports },
            { label: 'Suspended accounts', value: stats.suspendedAccounts },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-2xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] p-5"
            >
              <p className="text-xs text-[#5C5570] dark:text-[#A69EC0]">{stat.label}</p>
              <p className="mt-2 font-display text-3xl font-bold tabular-nums">{stat.value}</p>
            </div>
          ))}
        </section>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#EFEAF8] dark:bg-[#1B1629] w-fit overflow-x-auto">
          {(
            [
              { id: 'overview', label: 'Recent activity' },
              { id: 'feedback', label: `Feedback (${feedbackCount})` },
              { id: 'features', label: 'Feature Releases' },
              { id: 'circles_ai', label: 'Rooms & Questions' },
              { id: 'daily_drops', label: 'Daily Whispers' },
              { id: 'game_reports', label: `Game Reports (${gameReports.length})` },
              { id: 'reports', label: `Message Reports (${reports.length})` },
              { id: 'messages', label: 'Messages' },
              { id: 'users', label: 'Users' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`h-9 px-3.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                tab === item.id
                  ? 'bg-white dark:bg-[#2A2242] text-[#141122] dark:text-[#F4F2FA]'
                  : 'text-[#5C5570] dark:text-[#A69EC0]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {error && (
          <p className="rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 p-4 text-xs text-rose-700 dark:text-rose-300">
            {error}
          </p>
        )}

        {loading ? (
          <div className="py-16 flex justify-center">
            <div className="h-8 w-8 rounded-full border-2 border-violet-600 border-t-transparent animate-spin" />
          </div>
        ) : (
          <section className="rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] overflow-hidden">
            {tab === 'overview' && (
              <div className="divide-y divide-[#E7E2F2] dark:divide-[#2A2440]">
                {messages.slice(0, 12).map((msg) => (
                  <div key={msg.id} className="p-5 flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-xs text-[#5C5570] dark:text-[#A69EC0]">
                        To @{msg.recipientUsername} · {msg.status} · {formatRelativeTime(msg.createdAt)}
                      </p>
                      <p className="mt-1 text-sm line-clamp-2">{msg.content}</p>
                    </div>
                  </div>
                ))}
                {messages.length === 0 && (
                  <p className="p-8 text-center text-sm text-[#5C5570] dark:text-[#A69EC0]">
                    No platform activity recorded yet.
                  </p>
                )}
              </div>
            )}

            {tab === 'feedback' && (
              <AdminFeedbackPanel onCountChange={setFeedbackCount} />
            )}

            {tab === 'features' && (
              <AdminFeatureReleasesPanel />
            )}

            {tab === 'circles_ai' && (
              <div className="p-5 sm:p-6 space-y-6">
                {!circlesOverview ? (
                  <p className="text-sm text-[#5D5375] dark:text-[#A89DC4]">
                    Room stats are not ready yet. Check back once group rooms are turned on.
                  </p>
                ) : (
                  <>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div className="rounded-2xl bg-[#F4F0FC] dark:bg-[#191426] p-4">
                        <p className="text-xs text-[#5D5375] dark:text-[#A89DC4]">Questions picked</p>
                        <p className="mt-1 font-display text-2xl font-bold tabular-nums">{circlesOverview.aiStats.totalRequests}</p>
                      </div>
                      <div className="rounded-2xl bg-[#F4F0FC] dark:bg-[#191426] p-4">
                        <p className="text-xs text-[#5D5375] dark:text-[#A89DC4]">Auto-generated</p>
                        <p className="mt-1 font-display text-2xl font-bold tabular-nums">{circlesOverview.aiStats.aiCount}</p>
                      </div>
                      <div className="rounded-2xl bg-[#F4F0FC] dark:bg-[#191426] p-4">
                        <p className="text-xs text-[#5D5375] dark:text-[#A89DC4]">Saved deck</p>
                        <p className="mt-1 font-display text-2xl font-bold tabular-nums">{circlesOverview.aiStats.fallbackCount}</p>
                      </div>
                      <div className="rounded-2xl bg-[#F4F0FC] dark:bg-[#191426] p-4">
                        <p className="text-xs text-[#5D5375] dark:text-[#A89DC4]">Average speed</p>
                        <p className="mt-1 font-display text-2xl font-bold tabular-nums">{circlesOverview.aiStats.avgLatencyMs}ms</p>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <h3 className="font-display text-base font-bold">Circles ({circlesOverview.circles.length})</h3>
                      <div className="divide-y divide-[#E7E2F2] dark:divide-[#2A2440]">
                        {circlesOverview.circles.map((c) => (
                          <div key={c.id} className="py-3 flex items-center justify-between gap-3 text-sm">
                            <div className="min-w-0">
                              <p className="font-semibold truncate">{c.avatarEmoji} {c.name}</p>
                              <p className="text-xs font-mono text-[#5D5375] dark:text-[#A89DC4]">
                                {c.roomCode} · {c.status} · {c.intensity}
                              </p>
                            </div>
                            {c.status !== 'ended' && (
                              <button
                                type="button"
                                onClick={() => {
                                  void adminCirclesAction({ action: 'close-circle', circleId: c.id }).then(() =>
                                    adminCirclesAction({ action: 'overview' }).then(setCirclesOverview)
                                  );
                                }}
                                className="h-9 px-3 rounded-lg bg-rose-600 text-white text-xs font-semibold shrink-0"
                              >
                                Close
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-3 pt-2 border-t border-[#E7E2F2] dark:border-[#2A2440]">
                      <h3 className="font-display text-base font-bold">Add a saved Truth or Dare question</h3>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <input
                          type="text"
                          value={fbTitle}
                          onChange={(e) => setFbTitle(e.target.value)}
                          placeholder="Title"
                          className="h-10 rounded-xl border border-[#E7E2F2] dark:border-[#2A2440] bg-[#FAF8FF] dark:bg-[#090710] px-3 text-sm"
                        />
                        <select
                          value={fbType}
                          onChange={(e) => setFbType(e.target.value)}
                          className="h-10 rounded-xl border border-[#E7E2F2] dark:border-[#2A2440] bg-[#FAF8FF] dark:bg-[#090710] px-3 text-sm"
                        >
                          <option value="truth">Truth</option>
                          <option value="dare">Dare</option>
                          <option value="group_challenge">Group Challenge</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => {
                            if (!fbTitle.trim() || !fbText.trim()) return;
                            void adminCirclesAction({
                              action: 'add-fallback',
                              title: fbTitle.trim(),
                              challengeText: fbText.trim(),
                              challengeType: fbType,
                            }).then(() => {
                              setFbTitle('');
                              setFbText('');
                              return adminCirclesAction({ action: 'overview' }).then(setCirclesOverview);
                            });
                          }}
                          className="h-10 rounded-xl bg-violet-600 text-white text-xs font-bold"
                        >
                          Add question
                        </button>
                      </div>
                      <input
                        type="text"
                        value={fbText}
                        onChange={(e) => setFbText(e.target.value)}
                        placeholder="Challenge prompt..."
                        className="w-full h-10 rounded-xl border border-[#E7E2F2] dark:border-[#2A2440] bg-[#FAF8FF] dark:bg-[#090710] px-3 text-sm"
                      />
                    </div>
                  </>
                )}
              </div>
            )}

            {tab === 'daily_drops' && (
              <div className="p-5 sm:p-6 space-y-6">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block">
                    <span className="text-xs font-semibold">Date</span>
                    <input
                      type="date"
                      value={dropDate}
                      onChange={(e) => setDropDate(e.target.value)}
                      className="mt-1 w-full h-11 rounded-xl border border-[#E7E2F2] dark:border-[#2A2440] bg-[#FAF9FC] dark:bg-[#0F0C18] px-3 text-sm"
                    />
                  </label>
                  <label className="block">
                    <span className="text-xs font-semibold">Game type</span>
                    <select
                      value={dropType}
                      onChange={(e) => setDropType(e.target.value as DailyGameType)}
                      className="mt-1 w-full h-11 rounded-xl border border-[#E7E2F2] dark:border-[#2A2440] bg-[#FAF9FC] dark:bg-[#0F0C18] px-3 text-sm"
                    >
                      <option value="confession">Confession</option>
                      <option value="truth_or_dare">Truth or Dare</option>
                      <option value="quiz">Who Knows Me Better?</option>
                      <option value="rate_me">Rate Me</option>
                      <option value="hot_seat">Hot Seat</option>
                      <option value="this_or_that">This or That</option>
                      <option value="complete_sentence">Complete the Sentence</option>
                    </select>
                  </label>
                  <label className="block sm:col-span-2">
                    <span className="text-xs font-semibold">Title</span>
                    <input
                      type="text"
                      value={dropTitle}
                      onChange={(e) => setDropTitle(e.target.value)}
                      placeholder="Friday Night Hot Seat"
                      className="mt-1 w-full h-11 rounded-xl border border-[#E7E2F2] dark:border-[#2A2440] bg-[#FAF9FC] dark:bg-[#0F0C18] px-3 text-sm"
                    />
                  </label>
                  <label className="block sm:col-span-2">
                    <span className="text-xs font-semibold">Prompt / question</span>
                    <textarea
                      rows={2}
                      value={dropPrompt}
                      onChange={(e) => setDropPrompt(e.target.value)}
                      placeholder="What is one thing people always misunderstand about you?"
                      className="mt-1 w-full rounded-xl border border-[#E7E2F2] dark:border-[#2A2440] bg-[#FAF9FC] dark:bg-[#0F0C18] p-3 text-sm resize-none"
                    />
                  </label>
                  <label className="block">
                    <span className="text-xs font-semibold">Accent color</span>
                    <select
                      value={dropColor}
                      onChange={(e) => setDropColor(e.target.value as GameAccentColor)}
                      className="mt-1 w-full h-11 rounded-xl border border-[#E7E2F2] dark:border-[#2A2440] bg-[#FAF9FC] dark:bg-[#0F0C18] px-3 text-sm"
                    >
                      <option value="violet">Violet</option>
                      <option value="rose">Rose</option>
                      <option value="amber">Amber</option>
                      <option value="emerald">Emerald</option>
                      <option value="indigo">Indigo</option>
                      <option value="fuchsia">Fuchsia</option>
                    </select>
                  </label>
                  <div className="flex items-end">
                    <button
                      type="button"
                      onClick={() => void handleSaveDrop()}
                      className="w-full h-11 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-sm font-bold"
                    >
                      Schedule Daily Whisper
                    </button>
                  </div>
                </div>
                {dropNotice && <p className="text-sm font-medium text-emerald-700 dark:text-emerald-400">{dropNotice}</p>}
                <div className="divide-y divide-[#E7E2F2] dark:divide-[#2A2440]">
                  {dailyList.map((d) => (
                    <div key={d.id} className="py-3 flex justify-between gap-4 text-sm">
                      <div>
                        <p className="font-semibold">{d.challengeDate} · {d.title}</p>
                        <p className="text-xs text-[#5C5570] dark:text-[#A69EC0]">{d.promptText}</p>
                      </div>
                      <span className="text-xs font-mono tabular-nums shrink-0">{d.participationCount} joined</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {tab === 'game_reports' && (
              <div className="divide-y divide-[#E7E2F2] dark:divide-[#2A2440]">
                {gameReports.map((gr) => (
                  <div key={gr.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <p className="text-xs text-[#5C5570] dark:text-[#A69EC0]">
                        {gr.contentType.replace('_', ' ')} · {gr.reason} · {gr.status}
                      </p>
                      <p className="mt-1 text-sm">{gr.details || 'No details provided.'}</p>
                    </div>
                    <div className="flex gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleGameReportStatus(gr, 'resolved')}
                        className="h-9 px-3 rounded-lg bg-violet-600 text-white text-xs font-medium"
                      >
                        Resolve
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleGameReportStatus(gr, 'dismissed')}
                        className="h-9 px-3 rounded-lg border border-[#E7E2F2] dark:border-[#2A2440] text-xs font-medium"
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>
                ))}
                {gameReports.length === 0 && (
                  <p className="p-8 text-center text-sm text-[#5C5570] dark:text-[#A69EC0]">
                    No game moderation reports right now.
                  </p>
                )}
              </div>
            )}

            {tab === 'reports' && (
              <div className="divide-y divide-[#E7E2F2] dark:divide-[#2A2440]">
                {reports.map((report) => (
                  <div key={report.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-xs text-[#5C5570] dark:text-[#A69EC0] capitalize">
                        {report.reason.replace('_', ' ')} · @{report.reportedUsername} · {report.status} · {formatRelativeTime(report.createdAt)}
                      </p>
                      <p className="mt-1 text-sm">
                        {report.details || 'No additional notes provided.'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleReportStatus(report, 'resolved')}
                        className="h-9 px-3 rounded-lg bg-violet-600 text-white text-xs font-medium"
                      >
                        Resolve
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleReportStatus(report, 'dismissed')}
                        className="h-9 px-3 rounded-lg border border-[#E7E2F2] dark:border-[#2A2440] text-xs font-medium"
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>
                ))}
                {reports.length === 0 && (
                  <p className="p-8 text-center text-sm text-[#5C5570] dark:text-[#A69EC0]">
                    No moderation reports right now.
                  </p>
                )}
              </div>
            )}

            {tab === 'messages' && (
              <div className="divide-y divide-[#E7E2F2] dark:divide-[#2A2440]">
                {messages.map((msg) => (
                  <div key={msg.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-xs text-[#5C5570] dark:text-[#A69EC0]">
                        @{msg.recipientUsername} · {msg.status} · {formatRelativeTime(msg.createdAt)}
                      </p>
                      <p className="mt-1 text-sm line-clamp-2">{msg.content}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {msg.status !== 'active' && (
                        <button
                          type="button"
                          onClick={() => void handleMessageStatus(msg, 'active')}
                          className="h-9 px-3 rounded-lg border border-[#E7E2F2] dark:border-[#2A2440] text-xs font-medium"
                        >
                          Restore
                        </button>
                      )}
                      {msg.status !== 'flagged' && (
                        <button
                          type="button"
                          onClick={() => void handleMessageStatus(msg, 'flagged')}
                          className="h-9 px-3 rounded-lg bg-amber-600 text-white text-xs font-medium"
                        >
                          Flag
                        </button>
                      )}
                      {msg.status !== 'removed' && (
                        <button
                          type="button"
                          onClick={() => void handleMessageStatus(msg, 'removed')}
                          className="h-9 px-3 rounded-lg bg-rose-600 text-white text-xs font-medium"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {tab === 'users' && (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="border-b border-[#E7E2F2] dark:border-[#2A2440] text-xs text-[#5C5570] dark:text-[#A69EC0]">
                    <tr>
                      <th className="py-3.5 px-5 font-medium">User</th>
                      <th className="py-3.5 px-5 font-medium">Handle</th>
                      <th className="py-3.5 px-5 font-medium">Status</th>
                      <th className="py-3.5 px-5 font-medium text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E7E2F2] dark:divide-[#2A2440]">
                    {users.map((u) => (
                      <tr key={u.uid}>
                        <td className="py-3.5 px-5 font-medium">{u.displayName}</td>
                        <td className="py-3.5 px-5 font-mono text-xs text-[#5C5570] dark:text-[#A69EC0]">
                          {u.username ? `@${u.username}` : 'Unset'}
                        </td>
                        <td className="py-3.5 px-5 text-xs">
                          {u.isSuspended ? 'Suspended' : 'Active'}
                        </td>
                        <td className="py-3.5 px-5 text-right">
                          <button
                            type="button"
                            onClick={() => void handleToggleSuspend(u)}
                            className={`h-8 px-3 rounded-lg text-xs font-medium ${
                              u.isSuspended
                                ? 'bg-violet-600 text-white'
                                : 'border border-[#E7E2F2] dark:border-[#2A2440] hover:bg-rose-50 dark:hover:bg-rose-950/30 hover:text-rose-600'
                            }`}
                          >
                            {u.isSuspended ? 'Reinstate' : 'Suspend'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}
      </div>
    </AppShell>
  );
}
