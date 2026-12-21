import { useState, type FormEvent } from 'react';
import { Flag, X } from 'lucide-react';
import { submitGameReport } from '../services/gamesService';
import type { GameContentType } from '../types/games';

interface GameReportModalProps {
  open: boolean;
  contentType: GameContentType;
  contentId: string;
  onClose: () => void;
  onSubmitted?: () => void;
}

const REASONS = [
  { id: 'harassment', label: 'Harassment or bullying' },
  { id: 'hate_speech', label: 'Hate speech' },
  { id: 'inappropriate', label: 'Inappropriate content' },
  { id: 'spam', label: 'Spam or scam' },
  { id: 'threats', label: 'Threats or harm' },
  { id: 'other', label: 'Other' },
];

export function GameReportModal({
  open,
  contentType,
  contentId,
  onClose,
  onSubmitted,
}: GameReportModalProps) {
  const [reason, setReason] = useState('inappropriate');
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await submitGameReport({ contentType, contentId, reason, details });
      setDone(true);
      onSubmitted?.();
      window.setTimeout(() => {
        setDone(false);
        setDetails('');
        onClose();
      }, 900);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send report.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Report content"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-bold inline-flex items-center gap-2">
            <Flag className="h-5 w-5 text-rose-500" />
            <span>Report content</span>
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close report dialog"
            className="h-10 w-10 rounded-xl inline-flex items-center justify-center hover:bg-[#F3EFF9] dark:hover:bg-[#1F1A2F]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {done ? (
          <p className="py-6 text-center text-sm font-semibold text-emerald-700 dark:text-emerald-400">
            Thank you. Our team will review this report.
          </p>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <label className="block">
              <span className="text-sm font-semibold">Reason</span>
              <select
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="mt-1.5 w-full h-12 rounded-2xl border border-[#E7E2F2] dark:border-[#2A2440] bg-[#FAF9FC] dark:bg-[#0F0C18] px-4 text-sm focus:border-violet-600 focus:outline-none"
              >
                {REASONS.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="text-sm font-semibold">Additional details (optional)</span>
              <textarea
                rows={3}
                maxLength={500}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder="Share anything that helps moderators review this..."
                className="mt-1.5 w-full rounded-2xl border border-[#E7E2F2] dark:border-[#2A2440] bg-[#FAF9FC] dark:bg-[#0F0C18] px-4 py-3 text-sm focus:border-violet-600 focus:outline-none resize-none"
              />
            </label>

            {error && <p role="alert" className="text-sm text-rose-600 dark:text-rose-400">{error}</p>}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 h-12 rounded-2xl border border-[#E7E2F2] dark:border-[#2A2440] text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="flex-1 h-12 rounded-2xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-sm font-bold"
              >
                {busy ? 'Sending...' : 'Submit report'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
