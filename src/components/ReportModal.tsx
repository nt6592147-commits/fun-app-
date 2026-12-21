import { useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import type { ReportReason } from '../types';

interface ReportModalProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (reason: ReportReason, details: string) => Promise<void>;
}

const REASONS: { value: ReportReason; label: string }[] = [
  { value: 'harassment', label: 'Harassment or bullying' },
  { value: 'hate_speech', label: 'Hate speech or slurs' },
  { value: 'threats', label: 'Threats or violence' },
  { value: 'spam', label: 'Spam or scam links' },
  { value: 'impersonation', label: 'Impersonation' },
  { value: 'other', label: 'Other safety concern' },
];

export function ReportModal({ open, onClose, onSubmit }: ReportModalProps) {
  const [reason, setReason] = useState<ReportReason>('harassment');
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await onSubmit(reason, details);
      setDetails('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit report.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-modal-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-4"
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="w-full max-w-md rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] p-6"
      >
        <div className="flex items-start justify-between gap-4">
          <h2 id="report-modal-title" className="font-display text-lg font-semibold text-[#141122] dark:text-[#F4F2FA]">
            Report message
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close report dialog"
            className="h-9 w-9 inline-flex items-center justify-center rounded-xl text-[#5C5570] dark:text-[#A69EC0] hover:bg-[#F3EFF9] dark:hover:bg-[#1F1A2F]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-2 text-sm text-[#5C5570] dark:text-[#A69EC0]">
          Reports go straight to our safety team. The sender is never told you reported them.
        </p>

        <fieldset className="mt-4 space-y-2">
          <legend className="text-xs font-semibold text-[#5C5570] dark:text-[#A69EC0] mb-2">
            Reason
          </legend>
          {REASONS.map((item) => (
            <label
              key={item.value}
              className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl border text-sm cursor-pointer transition-colors ${
                reason === item.value
                  ? 'border-violet-600 bg-violet-50/70 dark:bg-violet-950/40 text-[#141122] dark:text-[#F4F2FA]'
                  : 'border-[#E7E2F2] dark:border-[#2A2440] text-[#5C5570] dark:text-[#A69EC0] hover:bg-[#F6F3FB] dark:hover:bg-[#1D182C]'
              }`}
            >
              <input
                type="radio"
                name="report-reason"
                value={item.value}
                checked={reason === item.value}
                onChange={() => setReason(item.value)}
                className="accent-violet-600"
              />
              <span>{item.label}</span>
            </label>
          ))}
        </fieldset>

        <label className="block mt-4">
          <span className="text-xs font-semibold text-[#5C5570] dark:text-[#A69EC0]">
            Extra details (optional)
          </span>
          <textarea
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            maxLength={400}
            rows={2}
            placeholder="Tell us anything that helps our team review this quickly."
            className="mt-1.5 w-full rounded-xl border border-[#E7E2F2] dark:border-[#2A2440] bg-[#FAF9FC] dark:bg-[#0F0C18] px-3.5 py-2.5 text-sm text-[#141122] dark:text-[#F4F2FA] placeholder:text-[#8E86A3] focus:border-violet-600 focus:outline-none resize-none"
          />
        </label>

        {error && (
          <p className="mt-3 text-xs text-rose-600 dark:text-rose-400">{error}</p>
        )}

        <div className="mt-5 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="h-11 px-4 rounded-xl border border-[#E7E2F2] dark:border-[#2A2440] text-sm font-medium text-[#141122] dark:text-[#F4F2FA]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="h-11 px-5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-medium transition-colors disabled:opacity-50"
          >
            {busy ? 'Sending...' : 'Submit report'}
          </button>
        </div>
      </form>
    </div>
  );
}
