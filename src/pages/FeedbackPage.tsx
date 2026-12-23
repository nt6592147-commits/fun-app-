import { useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, ChevronDown, Loader2, MessageSquareHeart, Send } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useAuth } from '../contexts/AuthContext';
import {
  fetchFeedbackStatus,
  fetchMyFeedback,
  submitUserFeedback,
  type FeedbackSubmissionItem,
} from '../services/feedbackService';
import {
  buildFeedbackFingerprint,
  FEEDBACK_CATEGORIES,
  FEEDBACK_DETAILS_MAX,
  FEEDBACK_MESSAGE_MAX,
  FEEDBACK_MESSAGE_MIN,
  getFeedbackCategoryLabel,
  getFeedbackStatusLabel,
  validateFeedbackInput,
  type FeedbackCategory,
  type FeedbackStatus,
} from '../utils/feedback';
import { formatRelativeTime } from '../utils/formatters';

function statusTone(status: FeedbackStatus): string {
  switch (status) {
    case 'resolved':
      return 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25';
    case 'reviewed':
      return 'bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/25';
    default:
      return 'bg-violet-500/12 text-violet-700 dark:text-violet-300 border-violet-500/25';
  }
}

export function FeedbackPage() {
  const { profile } = useAuth();
  const [category, setCategory] = useState<FeedbackCategory>('general');
  const [message, setMessage] = useState('');
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [lastFingerprint, setLastFingerprint] = useState('');

  const [historyOpen, setHistoryOpen] = useState(false);
  const [history, setHistory] = useState<FeedbackSubmissionItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState('');
  const [storageMissing, setStorageMissing] = useState(false);

  const selectedCategory =
    FEEDBACK_CATEGORIES.find((c) => c.id === category) || FEEDBACK_CATEGORIES[0];

  useEffect(() => {
    let active = true;
    fetchFeedbackStatus()
      .then((status) => {
        if (active) setStorageMissing(status.migrationRequired);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!historyOpen) return;
    let active = true;
    setHistoryLoading(true);
    setHistoryError('');
    fetchMyFeedback()
      .then((res) => {
        if (!active) return;
        setHistory(res.items);
        if (res.migrationRequired) {
          setStorageMissing(true);
          setHistoryError('Feedback storage is not set up in Supabase yet. Run migration 0009 to enable saving and history.');
        }
      })
      .catch((err) => {
        if (active) {
          setHistoryError(err instanceof Error ? err.message : 'Could not load your feedback.');
        }
      })
      .finally(() => {
        if (active) setHistoryLoading(false);
      });
    return () => {
      active = false;
    };
  }, [historyOpen]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError('');
    setSuccess('');

    const validation = validateFeedbackInput({ category, message, details });
    if (!validation.ok) {
      setError(validation.error);
      return;
    }

    const fingerprint = buildFeedbackFingerprint(
      validation.category,
      validation.message,
      validation.details
    );
    if (fingerprint === lastFingerprint) {
      setError('You just sent this exact feedback. Thank you!');
      return;
    }

    setSubmitting(true);
    try {
      const result = await submitUserFeedback({
        category: validation.category,
        message: validation.message,
        details: validation.details,
      });
      setLastFingerprint(fingerprint);
      setMessage('');
      setDetails('');
      if (result.emailStatus === 'sent') {
        setSuccess(
          'Sent! Your feedback was delivered directly to our email inbox.'
        );
      } else if (result.savedToDb) {
        setSuccess(
          'Thanks for sharing your thoughts! Your feedback has been saved for the Whisper team.'
        );
      } else {
        setSuccess(
          'Thanks for writing! Live email delivery will start once email provider keys are added on the server.'
        );
      }
      if (result.savedToDb) {
        setHistory((prev) => [result.feedback, ...prev]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit feedback right now.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell title="Feedback">
      <div className="max-w-2xl mx-auto space-y-5">
        <section className="rounded-2xl bg-white dark:bg-[#141417] border border-[#E6E3F0] dark:border-[#26262C] p-5 sm:p-6 shadow-[0_1px_2px_rgba(21,19,38,0.03)]">
          <div className="flex items-start gap-3.5">
            <div className="h-10 w-10 rounded-xl bg-pink-500/12 text-pink-600 dark:text-pink-400 flex items-center justify-center shrink-0">
              <MessageSquareHeart className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-lg font-bold text-[#151326] dark:text-[#F4F4F5]">
                Help shape Whisper
              </h2>
              <p className="mt-1 text-sm text-[#5B5672] dark:text-[#9CA3AF]">
                Tell us what you love, what needs fixing, or what game you want next.
                {profile?.username ? ` Submitted as @${profile.username}.` : ''}
              </p>
            </div>
          </div>

          {storageMissing && (
            <div
              role="alert"
              className="mt-5 rounded-2xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/70 px-4 py-3 text-xs sm:text-sm text-amber-900 dark:text-amber-100 space-y-1"
            >
              <p className="font-semibold">Feedback storage setup needed</p>
              <p className="text-amber-800 dark:text-amber-200/90">
                The Supabase <code className="font-mono text-[11px] bg-amber-100 dark:bg-amber-900/50 px-1 py-0.5 rounded">feedback</code> table is missing. Ask your administrator to run <code className="font-mono text-[11px] bg-amber-100 dark:bg-amber-900/50 px-1 py-0.5 rounded">0009_feedback_and_feature_flags.sql</code> in the Supabase SQL Editor.
              </p>
            </div>
          )}

          <form onSubmit={(e) => void handleSubmit(e)} noValidate className="mt-6 space-y-5">
            <div>
              <span className="block text-sm font-semibold text-[#151326] dark:text-[#F4F4F5] mb-2">
                Category
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {FEEDBACK_CATEGORIES.map((opt) => {
                  const active = opt.id === category;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setCategory(opt.id);
                        setError('');
                        setSuccess('');
                      }}
                      aria-pressed={active}
                      className={`h-10 px-3.5 rounded-xl border text-left text-sm font-medium transition-colors ${
                        active
                          ? 'border-violet-500 bg-violet-600/10 text-violet-700 dark:text-violet-300'
                          : 'border-[#E6E3F0] dark:border-[#26262C] bg-[#F7F6FC] dark:bg-[#0C0C0E] text-[#5B5672] dark:text-[#9CA3AF] hover:border-violet-300 dark:hover:border-violet-700'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label
                  htmlFor="feedback-message"
                  className="text-sm font-semibold text-[#151326] dark:text-[#F4F4F5]"
                >
                  Your message
                </label>
                <span className="text-xs font-mono tabular-nums text-[#5B5672] dark:text-[#9CA3AF]">
                  {message.length}/{FEEDBACK_MESSAGE_MAX}
                </span>
              </div>
              <textarea
                id="feedback-message"
                value={message}
                onChange={(e) => {
                  setMessage(e.target.value);
                  setError('');
                  setSuccess('');
                }}
                rows={4}
                maxLength={FEEDBACK_MESSAGE_MAX}
                placeholder={selectedCategory.placeholder}
                className="w-full rounded-xl border border-[#E6E3F0] dark:border-[#26262C] bg-[#F7F6FC] dark:bg-[#0C0C0E] px-3.5 py-2.5 text-sm text-[#151326] dark:text-[#F4F4F5] placeholder:text-[#86809E] focus:border-violet-500 focus:outline-none resize-none"
              />
              <p className="mt-1 text-xs text-[#5B5672] dark:text-[#9CA3AF]">
                Minimum {FEEDBACK_MESSAGE_MIN} characters. Please do not include passwords.
              </p>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label
                  htmlFor="feedback-details"
                  className="text-sm font-semibold text-[#151326] dark:text-[#F4F4F5]"
                >
                  Additional details <span className="font-normal text-[#5B5672] dark:text-[#9CA3AF]">(optional)</span>
                </label>
                <span className="text-xs font-mono tabular-nums text-[#5B5672] dark:text-[#9CA3AF]">
                  {details.length}/{FEEDBACK_DETAILS_MAX}
                </span>
              </div>
              <textarea
                id="feedback-details"
                value={details}
                onChange={(e) => {
                  setDetails(e.target.value);
                  setError('');
                }}
                rows={2}
                maxLength={FEEDBACK_DETAILS_MAX}
                placeholder="Device, page, or steps to repeat (optional)"
                className="w-full rounded-xl border border-[#E6E3F0] dark:border-[#26262C] bg-[#F7F6FC] dark:bg-[#0C0C0E] px-3.5 py-2.5 text-sm text-[#151326] dark:text-[#F4F4F5] placeholder:text-[#86809E] focus:border-violet-500 focus:outline-none resize-none"
              />
            </div>

            {error && (
              <p
                role="alert"
                className="rounded-xl bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-900 px-3.5 py-2.5 text-sm font-medium text-rose-700 dark:text-rose-300"
              >
                {error}
              </p>
            )}

            {success && (
              <p
                role="status"
                className="rounded-xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-900 px-3.5 py-2.5 text-sm font-medium text-emerald-700 dark:text-emerald-300 flex items-center gap-2"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{success}</span>
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full h-11 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-55 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Sending...</span>
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" aria-hidden="true" />
                  <span>Send feedback</span>
                </>
              )}
            </button>
          </form>
        </section>

        {/* Collapsible Personal History */}
        <div>
          <button
            type="button"
            onClick={() => setHistoryOpen((v) => !v)}
            aria-expanded={historyOpen}
            className="w-full h-12 px-5 rounded-2xl bg-white dark:bg-[#141417] border border-[#E6E3F0] dark:border-[#26262C] flex items-center justify-between text-sm font-medium text-[#151326] dark:text-[#F4F4F5] hover:bg-[#EFECF7] dark:hover:bg-[#1C1C21] transition-colors"
          >
            <span>My submitted feedback{history.length > 0 ? ` (${history.length})` : ''}</span>
            <ChevronDown
              className={`h-4 w-4 text-[#5B5672] dark:text-[#9CA3AF] transition-transform ${
                historyOpen ? 'rotate-180' : ''
              }`}
              aria-hidden="true"
            />
          </button>

          {historyOpen && (
            <div className="mt-3 rounded-2xl bg-white dark:bg-[#141417] border border-[#E6E3F0] dark:border-[#26262C] divide-y divide-[#E6E3F0] dark:divide-[#26262C] overflow-hidden">
              {historyLoading ? (
                <div className="p-6 flex justify-center">
                  <Loader2 className="h-5 w-5 animate-spin text-violet-600" aria-hidden="true" />
                </div>
              ) : historyError ? (
                <p className="p-5 text-sm text-rose-600 dark:text-rose-400">{historyError}</p>
              ) : history.length === 0 ? (
                <p className="p-6 text-center text-sm text-[#5B5672] dark:text-[#9CA3AF]">
                  You have not sent any feedback yet.
                </p>
              ) : (
                history.map((item) => (
                  <div key={item.id} className="p-4 sm:p-5 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#151326] dark:text-[#F4F4F5]">
                        {getFeedbackCategoryLabel(item.category)}
                      </span>
                      <div className="flex items-center gap-2">
                        <span
                          className={`text-[11px] font-semibold px-2 py-0.5 rounded-md border ${statusTone(
                            item.status
                          )}`}
                        >
                          {getFeedbackStatusLabel(item.status)}
                        </span>
                        <span className="text-xs text-[#5B5672] dark:text-[#9CA3AF]">
                          {formatRelativeTime(new Date(item.createdAt))}
                        </span>
                      </div>
                    </div>
                    <p className="text-sm text-[#151326] dark:text-[#F4F4F5] whitespace-pre-wrap">
                      {item.message}
                    </p>
                    {item.details && (
                      <p className="text-xs text-[#5B5672] dark:text-[#9CA3AF] whitespace-pre-wrap">
                        {item.details}
                      </p>
                    )}
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
