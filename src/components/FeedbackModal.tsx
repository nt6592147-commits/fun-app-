import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  Bug,
  CheckCircle2,
  Lightbulb,
  Loader2,
  Mail,
  MessageSquareHeart,
  Send,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { fetchFeedbackStatus, submitUserFeedback } from '../services/feedbackService';
import {
  buildFeedbackFingerprint,
  buildFeedbackMailtoUrl,
  FEEDBACK_CATEGORIES,
  FEEDBACK_DETAILS_MAX,
  FEEDBACK_MESSAGE_MAX,
  FEEDBACK_MESSAGE_MIN,
  validateFeedbackInput,
  type FeedbackCategory,
} from '../utils/feedback';

interface FeedbackModalProps {
  open: boolean;
  initialCategory?: FeedbackCategory;
  onClose: () => void;
}

export function FeedbackModal({
  open,
  initialCategory = 'bug_report',
  onClose,
}: FeedbackModalProps) {
  const { user, profile } = useAuth();
  const [category, setCategory] = useState<FeedbackCategory>(initialCategory);
  const [message, setMessage] = useState('');
  const [details, setDetails] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [mailtoFallback, setMailtoFallback] = useState('');
  const [lastFingerprint, setLastFingerprint] = useState('');
  const [emailReady, setEmailReady] = useState(true);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!open) return;
    setCategory(initialCategory);
    setError('');
    setSuccess('');
    setMailtoFallback('');
    let active = true;
    fetchFeedbackStatus()
      .then((st) => {
        if (active) setEmailReady(st.emailConfigured);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [open, initialCategory]);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    const focusTimer = window.setTimeout(() => {
      textareaRef.current?.focus();
    }, 40);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
      window.clearTimeout(focusTimer);
    };
  }, [open, onClose]);

  if (!open) return null;

  const selectedCategory =
    FEEDBACK_CATEGORIES.find((c) => c.id === category) || FEEDBACK_CATEGORIES[0];

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError('');
    setSuccess('');
    setMailtoFallback('');

    const validation = validateFeedbackInput({
      category,
      message,
      details,
      contactEmail: user ? undefined : contactEmail,
    });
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
        contactEmail: validation.contactEmail || undefined,
      });
      setLastFingerprint(fingerprint);
      const fallbackUrl = buildFeedbackMailtoUrl({
        category: validation.category,
        message: validation.message,
        details: validation.details,
      });
      setMessage('');
      setDetails('');
      setContactEmail('');

      if (result.emailStatus === 'sent') {
        setSuccess('Sent! Your feedback was delivered directly to our email inbox.');
      } else if (result.savedToDb) {
        setSuccess('Thanks! Your feedback was saved for the Whisper team.');
        setMailtoFallback(fallbackUrl);
      } else {
        setSuccess('Thanks for writing! Tap below to send this directly in your email app.');
        setMailtoFallback(fallbackUrl);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send your feedback right now.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-[#151326]/45 dark:bg-black/65 backdrop-blur-xs"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="feedback-modal-title"
        className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#171524] border border-[#E6E3F0] dark:border-[#2C2842] shadow-xl p-5 sm:p-6 space-y-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-10 w-10 rounded-xl bg-pink-100 text-pink-600 dark:bg-pink-500/15 dark:text-pink-300 flex items-center justify-center shrink-0">
              <MessageSquareHeart className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id="feedback-modal-title"
                className="font-display text-lg font-bold text-[#151326] dark:text-[#F5F3FF]"
              >
                Send Feedback
              </h2>
              <p className="text-xs text-[#5B5672] dark:text-[#A6A0C2]">
                Report a bug or suggest a feature for Whisper.
                {profile?.username ? ` Sending as @${profile.username}.` : ' No sign-in required.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close feedback modal"
            className="h-9 w-9 rounded-xl border border-[#E6E3F0] dark:border-[#2C2842] bg-[#F7F6FC] dark:bg-[#0F0E17] text-[#5B5672] dark:text-[#A6A0C2] hover:text-[#151326] dark:hover:text-[#F5F3FF] inline-flex items-center justify-center shrink-0 transition-colors"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Quick pickers for Bug Report / Feature Request */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              setCategory('bug_report');
              setError('');
              setSuccess('');
            }}
            aria-pressed={category === 'bug_report'}
            className={`h-10 px-3 rounded-xl border text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
              category === 'bug_report'
                ? 'border-rose-400 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                : 'border-[#E6E3F0] dark:border-[#2C2842] bg-[#F7F6FC] dark:bg-[#0F0E17] text-[#5B5672] dark:text-[#A6A0C2] hover:border-rose-300'
            }`}
          >
            <Bug className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Bug Report</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setCategory('feature_request');
              setError('');
              setSuccess('');
            }}
            aria-pressed={category === 'feature_request'}
            className={`h-10 px-3 rounded-xl border text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
              category === 'feature_request'
                ? 'border-violet-500 bg-violet-600/10 text-violet-700 dark:text-violet-300'
                : 'border-[#E6E3F0] dark:border-[#2C2842] bg-[#F7F6FC] dark:bg-[#0F0E17] text-[#5B5672] dark:text-[#A6A0C2] hover:border-violet-300'
            }`}
          >
            <Lightbulb className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Feature Request</span>
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-4">
          <label className="block">
            <span className="text-xs font-semibold text-[#5B5672] dark:text-[#A6A0C2]">
              All categories
            </span>
            <select
              value={category}
              onChange={(e) => {
                setCategory(e.target.value as FeedbackCategory);
                setError('');
                setSuccess('');
              }}
              aria-label="Feedback category"
              className="mt-1.5 w-full h-10 rounded-xl border border-[#E6E3F0] dark:border-[#2C2842] bg-[#F7F6FC] dark:bg-[#0F0E17] px-3 text-sm font-medium text-[#151326] dark:text-[#F5F3FF] focus:border-violet-500 focus:outline-none"
            >
              {FEEDBACK_CATEGORIES.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          {!user && (
            <label className="block">
              <span className="text-xs font-semibold text-[#5B5672] dark:text-[#A6A0C2]">
                Your email <span className="font-normal">(optional, if you want a reply)</span>
              </span>
              <input
                type="email"
                value={contactEmail}
                onChange={(e) => {
                  setContactEmail(e.target.value);
                  setError('');
                }}
                placeholder="you@example.com"
                autoComplete="email"
                className="mt-1.5 w-full h-10 rounded-xl border border-[#E6E3F0] dark:border-[#2C2842] bg-[#F7F6FC] dark:bg-[#0F0E17] px-3.5 text-sm text-[#151326] dark:text-[#F5F3FF] placeholder:text-[#86809E] focus:border-violet-500 focus:outline-none"
              />
            </label>
          )}

          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label
                htmlFor="feedback-modal-message"
                className="text-sm font-semibold text-[#151326] dark:text-[#F5F3FF]"
              >
                Message
              </label>
              <span className="text-xs font-mono tabular-nums text-[#5B5672] dark:text-[#A6A0C2]">
                {message.length}/{FEEDBACK_MESSAGE_MAX}
              </span>
            </div>
            <textarea
              ref={textareaRef}
              id="feedback-modal-message"
              value={message}
              onChange={(e) => {
                setMessage(e.target.value);
                setError('');
                setSuccess('');
              }}
              rows={4}
              maxLength={FEEDBACK_MESSAGE_MAX}
              placeholder={selectedCategory.placeholder}
              className="w-full rounded-xl border border-[#E6E3F0] dark:border-[#2C2842] bg-[#F7F6FC] dark:bg-[#0F0E17] px-3.5 py-2.5 text-sm text-[#151326] dark:text-[#F5F3FF] placeholder:text-[#86809E] focus:border-violet-500 focus:outline-none resize-none"
            />
            <p className="mt-1 text-xs text-[#5B5672] dark:text-[#A6A0C2]">
              Minimum {FEEDBACK_MESSAGE_MIN} characters. Please do not include passwords.
            </p>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label
                htmlFor="feedback-modal-details"
                className="text-sm font-semibold text-[#151326] dark:text-[#F5F3FF]"
              >
                Additional details{' '}
                <span className="font-normal text-[#5B5672] dark:text-[#A6A0C2]">(optional)</span>
              </label>
              <span className="text-xs font-mono tabular-nums text-[#5B5672] dark:text-[#A6A0C2]">
                {details.length}/{FEEDBACK_DETAILS_MAX}
              </span>
            </div>
            <textarea
              id="feedback-modal-details"
              value={details}
              onChange={(e) => {
                setDetails(e.target.value);
                setError('');
              }}
              rows={2}
              maxLength={FEEDBACK_DETAILS_MAX}
              placeholder="Steps to reproduce, device, or page (optional)"
              className="w-full rounded-xl border border-[#E6E3F0] dark:border-[#2C2842] bg-[#F7F6FC] dark:bg-[#0F0E17] px-3.5 py-2.5 text-sm text-[#151326] dark:text-[#F5F3FF] placeholder:text-[#86809E] focus:border-violet-500 focus:outline-none resize-none"
            />
          </div>

          {!emailReady && !success && (
            <p className="text-xs text-[#6E6887] dark:text-[#968FB0]">
              Direct inbox forwarding is waiting on email provider keys — your feedback will still be saved and you can also email us in one tap after sending.
            </p>
          )}

          {error && (
            <p
              role="alert"
              className="rounded-xl bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-900 px-3.5 py-2.5 text-sm font-medium text-rose-700 dark:text-rose-300"
            >
              {error}
            </p>
          )}

          {success && (
            <div
              role="status"
              className="rounded-xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-900 px-3.5 py-3 text-sm font-medium text-emerald-700 dark:text-emerald-300 space-y-2"
            >
              <p className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{success}</span>
              </p>
              {mailtoFallback && (
                <a
                  href={mailtoFallback}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-200 underline hover:opacity-80"
                >
                  <Mail className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Open in email app</span>
                </a>
              )}
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            {user ? (
              <Link
                to="/feedback"
                onClick={onClose}
                className="text-xs font-medium text-violet-600 dark:text-violet-400 hover:underline order-2 sm:order-1 text-center sm:text-left"
              >
                View my feedback history
              </Link>
            ) : (
              <span className="hidden sm:block" />
            )}

            <div className="flex items-center gap-2 order-1 sm:order-2">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 sm:flex-none h-10 px-4 rounded-xl border border-[#E6E3F0] dark:border-[#2C2842] text-sm font-medium text-[#5B5672] dark:text-[#A6A0C2] hover:bg-[#F0EEF8] dark:hover:bg-[#201D31] transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 sm:flex-none h-10 px-5 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-55 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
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
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
