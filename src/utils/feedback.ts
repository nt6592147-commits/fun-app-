export type FeedbackCategory =
  | 'general'
  | 'like'
  | 'dislike'
  | 'feature_request'
  | 'improvement'
  | 'bug_report';

export type FeedbackStatus = 'new' | 'reviewed' | 'resolved';

export type FeedbackEmailStatus = 'sent' | 'not_configured' | 'failed';

export interface FeedbackCategoryOption {
  id: FeedbackCategory;
  label: string;
  placeholder: string;
}

export const FEEDBACK_CATEGORIES: FeedbackCategoryOption[] = [
  {
    id: 'general',
    label: 'General Feedback',
    placeholder: 'Tell us how Whisper feels overall...',
  },
  {
    id: 'like',
    label: 'What I Like',
    placeholder: 'What parts of Whisper do you enjoy most?',
  },
  {
    id: 'dislike',
    label: 'What I Dislike',
    placeholder: 'What feels frustrating or needs rethinking?',
  },
  {
    id: 'feature_request',
    label: 'Feature Request',
    placeholder: 'What game or feature should we add next?',
  },
  {
    id: 'improvement',
    label: 'Improvement Suggestion',
    placeholder: 'How can we make an existing feature better?',
  },
  {
    id: 'bug_report',
    label: 'Bug Report',
    placeholder: 'What went wrong and what were you doing when it happened?',
  },
];

export const FEEDBACK_MESSAGE_MIN = 10;
export const FEEDBACK_MESSAGE_MAX = 2000;
export const FEEDBACK_DETAILS_MAX = 2000;
export const FEEDBACK_ADMIN_NOTE_MAX = 1000;
export const FEEDBACK_OFFICIAL_EMAIL = 'bignate09129607331@gmail.com';
export const FEEDBACK_EMAIL_SUBJECT = 'New Whisper User Feedback';

const CATEGORY_SET = new Set<string>(FEEDBACK_CATEGORIES.map((c) => c.id));
const STATUS_SET = new Set<string>(['new', 'reviewed', 'resolved']);
const EMAIL_BASIC_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function sanitizeHeaderEmail(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const cleaned = value.trim();
  if (!cleaned || cleaned.length > 254 || /[\r\n]/.test(cleaned)) return null;
  if (!EMAIL_BASIC_RE.test(cleaned)) return null;
  return cleaned;
}

export function isValidFeedbackCategory(value: unknown): value is FeedbackCategory {
  return typeof value === 'string' && CATEGORY_SET.has(value);
}

export function isValidFeedbackStatus(value: unknown): value is FeedbackStatus {
  return typeof value === 'string' && STATUS_SET.has(value);
}

export function getFeedbackCategoryLabel(category: string): string {
  return FEEDBACK_CATEGORIES.find((c) => c.id === category)?.label || 'General Feedback';
}

export function getFeedbackStatusLabel(status: FeedbackStatus): string {
  switch (status) {
    case 'reviewed':
      return 'Reviewed';
    case 'resolved':
      return 'Resolved';
    default:
      return 'New';
  }
}

export function buildFeedbackMailtoUrl(params: {
  category: FeedbackCategory;
  message: string;
  details?: string;
  recipient?: string;
}): string {
  const to = sanitizeHeaderEmail(params.recipient) || FEEDBACK_OFFICIAL_EMAIL;
  const categoryLabel = getFeedbackCategoryLabel(params.category);
  const subject = `[Whisper] ${categoryLabel}`;
  const bodyParts = [params.message.trim()];
  if (params.details && params.details.trim()) {
    bodyParts.push('', 'Additional details:', params.details.trim());
  }
  const query = new URLSearchParams({
    subject,
    body: bodyParts.join('\n'),
  });
  return `mailto:${to}?${query.toString().replace(/\+/g, '%20')}`;
}

export function validateFeedbackInput(raw: {
  category?: unknown;
  message?: unknown;
  details?: unknown;
  contactEmail?: unknown;
  senderName?: unknown;
}):
  | {
      ok: true;
      category: FeedbackCategory;
      message: string;
      details: string;
      contactEmail: string | null;
      senderName: string | null;
    }
  | {
      ok: false;
      error: string;
    } {
  if (!isValidFeedbackCategory(raw.category)) {
    return { ok: false, error: 'Please select a feedback category.' };
  }

  const message = typeof raw.message === 'string' ? raw.message.trim().replace(/\r\n/g, '\n') : '';
  if (message.length < FEEDBACK_MESSAGE_MIN) {
    return {
      ok: false,
      error: `Please write at least ${FEEDBACK_MESSAGE_MIN} characters so we can act on your feedback.`,
    };
  }
  if (message.length > FEEDBACK_MESSAGE_MAX) {
    return {
      ok: false,
      error: `Feedback message must be ${FEEDBACK_MESSAGE_MAX} characters or fewer.`,
    };
  }

  const details = typeof raw.details === 'string' ? raw.details.trim().replace(/\r\n/g, '\n') : '';
  if (details.length > FEEDBACK_DETAILS_MAX) {
    return {
      ok: false,
      error: `Additional details must be ${FEEDBACK_DETAILS_MAX} characters or fewer.`,
    };
  }

  let contactEmail: string | null = null;
  if (typeof raw.contactEmail === 'string' && raw.contactEmail.trim()) {
    const valid = sanitizeHeaderEmail(raw.contactEmail);
    if (!valid) {
      return { ok: false, error: 'Please enter a valid email address or leave it blank.' };
    }
    contactEmail = valid;
  }

  const rawName = typeof raw.senderName === 'string' ? raw.senderName.replace(/[\r\n\t]+/g, ' ').trim() : '';
  const senderName = rawName ? rawName.slice(0, 80) : null;

  return { ok: true, category: raw.category, message, details, contactEmail, senderName };
}

export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildFeedbackFingerprint(category: string, message: string, details = ''): string {
  const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');
  return `${norm(category)}|${norm(message)}|${norm(details)}`;
}

export function buildFeedbackEmailContent(params: {
  id: string;
  category: FeedbackCategory;
  message: string;
  details?: string;
  displayName?: string | null;
  username?: string | null;
  userEmail?: string | null;
  createdAt: string;
}): { subject: string; text: string; html: string } {
  const categoryLabel = getFeedbackCategoryLabel(params.category);
  const safeName = (params.displayName || '').trim();
  const safeUsername = (params.username || '').trim();
  const who =
    safeName && safeUsername
      ? `${safeName} (@${safeUsername})`
      : safeUsername
        ? `@${safeUsername}`
        : safeName || 'Whisper User';
  const emailDisplay = (params.userEmail || '').trim() || 'Not provided';
  const submittedAt = new Date(params.createdAt);
  const dateDisplay = Number.isNaN(submittedAt.getTime())
    ? params.createdAt
    : submittedAt.toUTCString();
  const detailsText = (params.details || '').trim();

  const textLines = [
    FEEDBACK_EMAIL_SUBJECT,
    '----------------------------------------',
    `Feedback ID: ${params.id}`,
    `Category: ${categoryLabel}`,
    `User: ${who}`,
    `User Email: ${emailDisplay}`,
    `Submitted: ${dateDisplay}`,
    '',
    'Message:',
    params.message,
  ];
  if (detailsText) {
    textLines.push('', 'Additional Details:', detailsText);
  }

  const html = `
<div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #151326; background: #F7F6FC; padding: 24px;">
  <div style="max-width: 560px; margin: 0 auto; background: #FFFFFF; border: 1px solid #E6E3F0; border-radius: 16px; padding: 24px;">
    <h2 style="margin: 0 0 16px; font-size: 20px; color: #7C3AED;">${escapeHtml(FEEDBACK_EMAIL_SUBJECT)}</h2>
    <table style="width: 100%; border-collapse: collapse; font-size: 14px; margin-bottom: 18px;">
      <tr><td style="padding: 6px 0; color: #5B5672; width: 130px;">Category</td><td style="padding: 6px 0; font-weight: 600;">${escapeHtml(categoryLabel)}</td></tr>
      <tr><td style="padding: 6px 0; color: #5B5672;">User</td><td style="padding: 6px 0;">${escapeHtml(who)}</td></tr>
      <tr><td style="padding: 6px 0; color: #5B5672;">User Email</td><td style="padding: 6px 0;">${escapeHtml(emailDisplay)}</td></tr>
      <tr><td style="padding: 6px 0; color: #5B5672;">Submitted</td><td style="padding: 6px 0;">${escapeHtml(dateDisplay)}</td></tr>
      <tr><td style="padding: 6px 0; color: #5B5672;">Feedback ID</td><td style="padding: 6px 0; font-family: monospace; font-size: 12px;">${escapeHtml(params.id)}</td></tr>
    </table>
    <div style="background: #F7F6FC; border: 1px solid #E6E3F0; border-radius: 12px; padding: 14px 16px;">
      <p style="margin: 0 0 6px; font-size: 12px; font-weight: 600; color: #5B5672; text-transform: uppercase;">Message</p>
      <p style="margin: 0; font-size: 15px; line-height: 1.5; white-space: pre-wrap;">${escapeHtml(params.message)}</p>
    </div>
    ${
      detailsText
        ? `<div style="margin-top: 12px; background: #F7F6FC; border: 1px solid #E6E3F0; border-radius: 12px; padding: 14px 16px;">
      <p style="margin: 0 0 6px; font-size: 12px; font-weight: 600; color: #5B5672; text-transform: uppercase;">Additional Details</p>
      <p style="margin: 0; font-size: 14px; line-height: 1.5; white-space: pre-wrap;">${escapeHtml(detailsText)}</p>
    </div>`
        : ''
    }
  </div>
</div>`.trim();

  return {
    subject: FEEDBACK_EMAIL_SUBJECT,
    text: textLines.join('\n'),
    html,
  };
}
