import { useEffect, useState } from 'react';
import { Loader2, Mail, MailWarning } from 'lucide-react';
import {
  adminFetchFeedback,
  adminUpdateFeedbackStatus,
  type AdminFeedbackItem,
} from '../services/feedbackService';
import {
  FEEDBACK_CATEGORIES,
  getFeedbackCategoryLabel,
  getFeedbackStatusLabel,
  type FeedbackCategory,
  type FeedbackStatus,
} from '../utils/feedback';
import { formatRelativeTime } from '../utils/formatters';

function statusBadgeClass(status: FeedbackStatus): string {
  switch (status) {
    case 'resolved':
      return 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25';
    case 'reviewed':
      return 'bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/25';
    default:
      return 'bg-violet-500/12 text-violet-700 dark:text-violet-300 border-violet-500/25';
  }
}

export function AdminFeedbackPanel({
  onCountChange,
}: {
  onCountChange?: (count: number) => void;
}) {
  const [items, setItems] = useState<AdminFeedbackItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [migrationRequired, setMigrationRequired] = useState(false);
  const [error, setError] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<FeedbackCategory | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<FeedbackStatus | 'all'>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const load = async (
    nextCategory: FeedbackCategory | 'all' = categoryFilter,
    nextStatus: FeedbackStatus | 'all' = statusFilter
  ) => {
    setLoading(true);
    setError('');
    try {
      const res = await adminFetchFeedback({ category: nextCategory, status: nextStatus });
      setItems(res.items);
      setMigrationRequired(res.migrationRequired);
      if (nextCategory === 'all' && nextStatus === 'all') {
        onCountChange?.(res.items.length);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load feedback.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load(categoryFilter, statusFilter);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [categoryFilter, statusFilter]);

  const handleStatusChange = async (id: string, status: FeedbackStatus) => {
    setUpdatingId(id);
    setError('');
    try {
      const updated = await adminUpdateFeedbackStatus(id, status);
      setItems((prev) =>
        prev.map((item) =>
          item.id === id
            ? { ...item, status: updated.status, updatedAt: updated.updatedAt }
            : item
        )
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update status.');
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="p-5 sm:p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-base font-bold text-[#151326] dark:text-[#F4F4F5]">
            User feedback
          </h3>
          <p className="text-xs text-[#5B5672] dark:text-[#9CA3AF]">
            Saved in Supabase first, with email alerts sent to bignate09129607331@gmail.com when configured.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter feedback by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as FeedbackCategory | 'all')}
            className="h-9 rounded-xl border border-[#E6E3F0] dark:border-[#26262C] bg-[#F7F6FC] dark:bg-[#0C0C0E] px-3 text-xs font-medium text-[#151326] dark:text-[#F4F4F5]"
          >
            <option value="all">All categories</option>
            {FEEDBACK_CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter feedback by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as FeedbackStatus | 'all')}
            className="h-9 rounded-xl border border-[#E6E3F0] dark:border-[#26262C] bg-[#F7F6FC] dark:bg-[#0C0C0E] px-3 text-xs font-medium text-[#151326] dark:text-[#F4F4F5]"
          >
            <option value="all">All statuses</option>
            <option value="new">New</option>
            <option value="reviewed">Reviewed</option>
            <option value="resolved">Resolved</option>
          </select>
        </div>
      </div>

      {migrationRequired && (
        <p className="rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800 px-4 py-3 text-xs text-amber-800 dark:text-amber-300">
          The feedback table is not created yet. Run Supabase migration 0009 to start storing submissions.
        </p>
      )}

      {error && (
        <p className="rounded-xl bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-900 px-4 py-3 text-xs text-rose-700 dark:text-rose-300">
          {error}
        </p>
      )}

      {loading ? (
        <div className="py-10 flex justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-violet-600" aria-hidden="true" />
        </div>
      ) : items.length === 0 ? (
        <p className="py-10 text-center text-sm text-[#5B5672] dark:text-[#9CA3AF]">
          No feedback matches these filters yet.
        </p>
      ) : (
        <div className="divide-y divide-[#E6E3F0] dark:divide-[#26262C] -mx-5 sm:-mx-6">
          {items.map((item) => {
            const expanded = expandedId === item.id;
            const who =
              item.displayName && item.username
                ? `${item.displayName} (@${item.username})`
                : item.username
                  ? `@${item.username}`
                  : item.displayName || 'Registered user';
            return (
              <div key={item.id} className="px-5 sm:px-6 py-4 space-y-2.5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-[#151326] dark:text-[#F4F4F5]">
                        {getFeedbackCategoryLabel(item.category)}
                      </span>
                      <span
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded-md border ${statusBadgeClass(
                          item.status
                        )}`}
                      >
                        {getFeedbackStatusLabel(item.status)}
                      </span>
                      {item.emailSent ? (
                        <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700 dark:text-emerald-400">
                          <Mail className="h-3 w-3" aria-hidden="true" />
                          Email sent
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] text-amber-700 dark:text-amber-400">
                          <MailWarning className="h-3 w-3" aria-hidden="true" />
                          Email pending setup
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#5B5672] dark:text-[#9CA3AF]">
                      {who}
                      {item.userEmail ? ` · ${item.userEmail}` : ''} ·{' '}
                      {formatRelativeTime(new Date(item.createdAt))}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={updatingId === item.id || item.status === 'reviewed'}
                      onClick={() => void handleStatusChange(item.id, 'reviewed')}
                      className="h-8 px-2.5 rounded-lg border border-[#E6E3F0] dark:border-[#26262C] text-xs font-medium text-[#151326] dark:text-[#F4F4F5] hover:bg-[#EFECF7] dark:hover:bg-[#1C1C21] disabled:opacity-45 transition-colors"
                    >
                      Mark reviewed
                    </button>
                    <button
                      type="button"
                      disabled={updatingId === item.id || item.status === 'resolved'}
                      onClick={() => void handleStatusChange(item.id, 'resolved')}
                      className="h-8 px-2.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-medium disabled:opacity-45 transition-colors"
                    >
                      Resolve
                    </button>
                  </div>
                </div>

                <p className="text-sm text-[#151326] dark:text-[#F4F4F5] whitespace-pre-wrap">
                  {item.message}
                </p>

                <button
                  type="button"
                  onClick={() => setExpandedId(expanded ? null : item.id)}
                  className="text-xs font-medium text-violet-600 dark:text-violet-400 hover:underline"
                >
                  {expanded ? 'Hide details' : 'View details'}
                </button>

                {expanded && (
                  <div className="rounded-xl bg-[#F7F6FC] dark:bg-[#0C0C0E] border border-[#E6E3F0] dark:border-[#26262C] p-3.5 text-xs space-y-1.5 text-[#5B5672] dark:text-[#9CA3AF]">
                    <p>
                      <span className="font-semibold text-[#151326] dark:text-[#F4F4F5]">Feedback ID:</span>{' '}
                      <span className="font-mono">{item.id}</span>
                    </p>
                    <p>
                      <span className="font-semibold text-[#151326] dark:text-[#F4F4F5]">Additional details:</span>{' '}
                      {item.details || 'None provided.'}
                    </p>
                    {item.emailError && (
                      <p>
                        <span className="font-semibold text-[#151326] dark:text-[#F4F4F5]">Email note:</span>{' '}
                        {item.emailError}
                      </p>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
