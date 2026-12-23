export const DEFAULT_REPLY_SHARE_INVITE = 'Send me something on Whisper \u{1F440}';

export interface ReplyShareCaption {
  inviteLine: string;
  url: string;
  /** Combined caption sent with the image (NEVER includes the anonymous message or reply). */
  caption: string;
}

/**
 * Builds the sharing caption containing ONLY the invitation and the user's real personal link.
 * The anonymous message and reply belong strictly inside the generated image.
 */
export function buildReplyShareCaption(
  personalUrl: string,
  inviteLine: string = DEFAULT_REPLY_SHARE_INVITE
): ReplyShareCaption {
  const cleanInvite = inviteLine.trim() || DEFAULT_REPLY_SHARE_INVITE;
  const cleanUrl = personalUrl.trim();
  const caption = cleanUrl ? `${cleanInvite}\n${cleanUrl}` : cleanInvite;
  return {
    inviteLine: cleanInvite,
    url: cleanUrl,
    caption,
  };
}

/**
 * Wraps message or reply copy cleanly in quotation marks without doubling existing outer quotes.
 */
export function formatQuotedCardText(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return '';
  let inner = trimmed;
  if (
    inner.length >= 2 &&
    ((inner.startsWith('"') && inner.endsWith('"')) ||
      (inner.startsWith('\u201C') && inner.endsWith('\u201D')))
  ) {
    inner = inner.slice(1, -1).trim();
  }
  return inner ? `\u201C${inner}\u201D` : '';
}

export function getReplyCardFilename(username: string, mimeType = 'image/png'): string {
  const clean = username.toLowerCase().replace(/[^a-z0-9_]/g, '') || 'me';
  const ext = mimeType === 'image/jpeg' ? 'jpg' : 'png';
  return `whisper-${clean}-reply.${ext}`;
}

export function createTemporaryReplyFile(blob: Blob, username: string): File {
  const type = blob.type || 'image/png';
  return new File([blob], getReplyCardFilename(username, type), {
    type,
    lastModified: Date.now(),
  });
}

export function wrapParagraphsWithHardBreak(
  text: string,
  maxWidth: number,
  measure: (candidate: string) => number
): string[] {
  const paragraphs = text.replace(/\r\n/g, '\n').split('\n');
  const lines: string[] = [];

  for (const rawPara of paragraphs) {
    const trimmedPara = rawPara.trim();
    if (!trimmedPara) continue;
    const words = trimmedPara.split(/\s+/).filter(Boolean);
    let current = '';

    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (measure(candidate) <= maxWidth) {
        current = candidate;
        continue;
      }

      if (current) {
        lines.push(current);
        current = '';
      }

      // Single word wider than maxWidth: break cleanly by character so nothing overflows horizontally
      if (measure(word) > maxWidth) {
        let chunk = '';
        for (const ch of Array.from(word)) {
          const next = chunk + ch;
          if (chunk && measure(next) > maxWidth) {
            lines.push(chunk);
            chunk = ch;
          } else {
            chunk = next;
          }
        }
        current = chunk;
      } else {
        current = word;
      }
    }

    if (current) {
      lines.push(current);
    }
  }

  return lines;
}

export interface NavigatorShareLike {
  share?: (data: ShareData) => Promise<void>;
  canShare?: (data?: ShareData) => boolean;
}

export function detectShareCapabilities(
  nav: NavigatorShareLike | undefined = typeof navigator !== 'undefined' ? navigator : undefined,
  file?: File
): {
  supportsWebShare: boolean;
  supportsFileShare: boolean;
} {
  if (!nav || typeof nav.share !== 'function') {
    return { supportsWebShare: false, supportsFileShare: false };
  }
  if (!file || typeof nav.canShare !== 'function') {
    return { supportsWebShare: true, supportsFileShare: false };
  }
  try {
    return {
      supportsWebShare: true,
      supportsFileShare: Boolean(nav.canShare({ files: [file] })),
    };
  } catch {
    return { supportsWebShare: true, supportsFileShare: false };
  }
}

export type ShareAttemptStatus =
  | 'shared_file_and_caption'
  | 'shared_file_only'
  | 'cancelled'
  | 'unsupported'
  | 'error';

export interface ShareAttemptResult {
  status: ShareAttemptStatus;
  errorMessage?: string;
}

function getErrorName(err: unknown): string {
  if (!err || typeof err !== 'object') return '';
  const name = (err as { name?: unknown }).name;
  return typeof name === 'string' ? name : '';
}

function isAbortError(err: unknown): boolean {
  return getErrorName(err) === 'AbortError';
}

/**
 * Attempts a single native share action carrying ONLY the temporary image File and link caption.
 * Omits `title` and `url` so Android/WhatsApp never injects duplicate text or a separate link preview.
 * Never downloads files automatically to the device gallery.
 */
export async function shareReplyWithCapabilities(params: {
  file: File;
  caption: string;
  nav?: NavigatorShareLike;
}): Promise<ShareAttemptResult> {
  const nav = params.nav ?? (typeof navigator !== 'undefined' ? navigator : undefined);
  const capabilities = detectShareCapabilities(nav, params.file);

  if (!capabilities.supportsFileShare || !nav?.share) {
    return { status: 'unsupported' };
  }

  const cleanCaption = params.caption.trim();
  const withCaptionPayload: ShareData = cleanCaption
    ? {
        files: [params.file],
        text: cleanCaption,
      }
    : {
        files: [params.file],
      };

  // Prefer passing image + caption together in one single share call
  let canShareCombined = true;
  if (cleanCaption && typeof nav.canShare === 'function') {
    try {
      canShareCombined = Boolean(nav.canShare(withCaptionPayload));
    } catch {
      canShareCombined = false;
    }
  }

  if (canShareCombined) {
    try {
      await nav.share(withCaptionPayload);
      return { status: cleanCaption ? 'shared_file_and_caption' : 'shared_file_only' };
    } catch (err) {
      if (isAbortError(err)) {
        return { status: 'cancelled' };
      }
      // Do NOT open a second share dialog after a real share attempt failed
      // (avoids duplicate dialogs on InvalidStateError/NotAllowedError/platform quirks).
      return {
        status: 'error',
        errorMessage: err instanceof Error ? err.message : 'Unable to open share menu right now.',
      };
    }
  }

  // Browser explicitly reported it cannot bundle text+files together:
  // perform ONE file-only share call and report honestly that caption wasn't attached.
  try {
    await nav.share({ files: [params.file] });
    return { status: 'shared_file_only' };
  } catch (err) {
    if (isAbortError(err)) {
      return { status: 'cancelled' };
    }
    return {
      status: 'error',
      errorMessage: err instanceof Error ? err.message : 'Unable to open share menu right now.',
    };
  }
}

export function describeShareOutcome(
  status: ShareAttemptStatus,
  platformLabel?: string
): string {
  const target = platformLabel || 'WhatsApp or another app';
  switch (status) {
    case 'shared_file_and_caption':
      return `Share menu opened with your image and link caption. Pick ${target} to confirm posting.`;
    case 'shared_file_only':
      return `Your browser sent the image without the caption. Your link has been copied if you want to add it.`;
    case 'cancelled':
      return '';
    case 'unsupported':
      return 'This browser does not support direct image sharing. Open Whisper on your phone to share the image and caption in one tap.';
    case 'error':
      return 'Could not open your device share sheet. Try again in a moment.';
  }
}
