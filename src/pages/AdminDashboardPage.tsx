import { useEffect, useState } from 'react';
import { AppShell } from '../components/AppShell';
import { listAllUsersAdmin, setUserSuspensionAdmin } from '../services/userService';
import { listAllMessagesAdmin, updateMessageStatusAdmin } from '../services/messageService';
import { getPlatformStatsAdmin, listReportsAdmin, updateReportStatusAdmin } from '../services/moderationService';
import { formatRelativeTime } from '../utils/formatters';
import type { AnonymousMessage, ModerationReport, PlatformStats, ReportStatus, UserProfile } from '../types';

type AdminTab = 'overview' | 'reports' | 'messages' | 'users';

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
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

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
              { id: 'reports', label: `Reports (${reports.length})` },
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
