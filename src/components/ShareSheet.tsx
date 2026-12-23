import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Share2, X } from 'lucide-react';
import type { ProfileThemeId } from '../types';
import {
  DEFAULT_SHARE_MESSAGE,
  buildPersonalLink,
  buildPlatformShareUrl,
} from '../utils/formatters';
import {
  SHARE_CARD_THEMES,
  STATUS_SHARE_TEMPLATES,
  getShareCardFilename,
  renderShareCardToCanvas,
} from '../utils/shareCardGenerator';
import { renderResponseCardToCanvas } from '../utils/responseCard';
import {
  buildReplyShareCaption,
  detectShareCapabilities,
  shareReplyWithCapabilities,
} from '../utils/replyShare';
import { getShareCardCopy, type ShareCardKind } from '../utils/games';
import {
  FacebookIcon,
  InstagramIcon,
  SnapchatIcon,
  TelegramIcon,
  WhatsAppIcon,
  XIcon,
} from './SocialIcons';

export interface ReplyShareCardData {
  question: string;
  response: string;
  displayName: string;
  aspect?: 'story' | 'square';
  profileTheme?: ProfileThemeId;
}

interface ShareSheetProps {
  open: boolean;
  username: string;
  promptText?: string;
  shareUrl?: string;
  cardKind?: ShareCardKind;
  headline?: string;
  subtitle?: string;
  ctaLabel?: string;
  badgeText?: string;
  initialMessage?: string;
  initialThemeId?: string;
  replyCard?: ReplyShareCardData;
  customImageUrl?: string | null;
  customImageFilename?: string;
  customAspect?: 'story' | 'square';
  onClose: () => void;
}

type PlatformAction =
  | 'whatsapp'
  | 'instagram'
  | 'snapchat'
  | 'x'
  | 'facebook'
  | 'telegram'
  | 'native';

type FeedbackTone = 'neutral' | 'success' | 'warning' | 'error';

export function mapProfileThemeToShareThemeId(theme?: ProfileThemeId): string {
  switch (theme) {
    case 'midnight':
    case 'obsidian':
      return 'midnight-ink';
    case 'sunset':
      return 'plum-dusk';
    case 'lavender':
      return 'violet-blue';
    case 'violet':
    default:
      return SHARE_CARD_THEMES[0].id;
  }
}

async function dataUrlToBlob(dataUrl: string): Promise<Blob | null> {
  try {
    const res = await fetch(dataUrl);
    return await res.blob();
  } catch {
    return null;
  }
}

export function ShareSheet({
  open,
  username,
  shareUrl,
  cardKind = 'profile',
  headline,
  subtitle,
  ctaLabel,
  badgeText,
  initialMessage,
  initialThemeId,
  replyCard,
  customImageUrl,
  customImageFilename,
  customAspect = 'story',
  onClose,
}: ShareSheetProps) {
  const cardCopy = useMemo(() => getShareCardCopy(cardKind, subtitle), [cardKind, subtitle]);
  const defaultMessage = useMemo(() => {
    if (initialMessage && initialMessage.trim()) return initialMessage.trim();
    if (replyCard) return DEFAULT_SHARE_MESSAGE;
    if (cardKind !== 'profile') return headline || cardCopy.headline;
    if (headline && headline.trim()) return headline.trim();
    return DEFAULT_SHARE_MESSAGE;
  }, [initialMessage, replyCard, cardKind, headline, cardCopy.headline]);

  const resolvedInitialTheme = useMemo(() => {
    if (initialThemeId && SHARE_CARD_THEMES.some((t) => t.id === initialThemeId)) {
      return initialThemeId;
    }
    if (replyCard?.profileTheme) {
      return mapProfileThemeToShareThemeId(replyCard.profileTheme);
    }
    return SHARE_CARD_THEMES[0].id;
  }, [initialThemeId, replyCard?.profileTheme]);

  const [message, setMessage] = useState(defaultMessage);
  const [selectedTheme, setSelectedTheme] = useState<string>(resolvedInitialTheme);
  const [copied, setCopied] = useState(false);
  const [busyAction, setBusyAction] = useState<PlatformAction | null>(null);
  const [feedback, setFeedback] = useState<{ text: string; tone: FeedbackTone } | null>(null);
  const [fallbackLink, setFallbackLink] = useState<{ label: string; href: string } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const blobCacheRef = useRef<{ key: string; blob: Blob } | null>(null);
  const shareLockRef = useRef(false);

  const url = useMemo(() => shareUrl || buildPersonalLink(username), [shareUrl, username]);
  const cleanMessage = message.trim() || defaultMessage;
  const captionData = useMemo(
    () => buildReplyShareCaption(url, cleanMessage),
    [url, cleanMessage]
  );

  const cardHeadline =
    cardKind === 'profile' && !headline
      ? cleanMessage
      : headline || cardCopy.headline;
  const cardSubtitle =
    cardKind === 'profile' && !subtitle
      ? STATUS_SHARE_TEMPLATES[0].subtitle
      : subtitle || cardCopy.subtitle;
  const finalCtaLabel = ctaLabel || cardCopy.ctaLabel;
  const finalBadgeText = badgeText || cardCopy.badgeText;

  const isReplyCard = Boolean(replyCard);
  const effectiveAspect = replyCard?.aspect || customAspect || 'story';

  const baseFilename = useMemo(() => {
    if (customImageFilename) return customImageFilename;
    if (isReplyCard) {
      const clean = username.toLowerCase().replace(/[^a-z0-9_]/g, '') || 'me';
      return `whisper-${clean}-reply.jpg`;
    }
    return getShareCardFilename(cardKind === 'profile' ? username : `${username}-${cardKind}`).replace(
      /\.png$/i,
      '.jpg'
    );
  }, [customImageFilename, isReplyCard, username, cardKind]);

  const cacheKey = isReplyCard && replyCard
    ? `reply:${username}|${url}|${selectedTheme}|${effectiveAspect}|${replyCard.displayName}|${replyCard.question}|${replyCard.response}`
    : customImageUrl
      ? `custom:${customImageUrl.length}:${customImageUrl.slice(0, 64)}`
      : `status:${username}|${url}|${selectedTheme}|${cardHeadline}|${cardSubtitle}|${finalBadgeText}`;

  const whatsappUrl = useMemo(
    () => buildPlatformShareUrl('whatsapp', cleanMessage, url),
    [cleanMessage, url]
  );
  const xUrl = useMemo(
    () => buildPlatformShareUrl('x', cleanMessage, url),
    [cleanMessage, url]
  );
  const facebookUrl = useMemo(
    () => buildPlatformShareUrl('facebook', cleanMessage, url),
    [cleanMessage, url]
  );
  const telegramUrl = useMemo(
    () => buildPlatformShareUrl('telegram', cleanMessage, url),
    [cleanMessage, url]
  );

  // Reset state cleanly on open and release temporary cached blobs on close/unmount
  useEffect(() => {
    if (open) {
      setMessage(defaultMessage);
      setSelectedTheme(resolvedInitialTheme);
      setFeedback(null);
      setFallbackLink(null);
      setBusyAction(null);
      setCopied(false);
    } else {
      blobCacheRef.current = null;
      shareLockRef.current = false;
    }
  }, [open, defaultMessage, resolvedInitialTheme]);

  useEffect(() => {
    return () => {
      blobCacheRef.current = null;
      shareLockRef.current = false;
    };
  }, []);

  // Render live canvas preview for both reply cards and profile/game status cards
  useEffect(() => {
    if (!open || (!isReplyCard && customImageUrl) || !canvasRef.current) return;
    let active = true;

    const draw = () => {
      if (!active || !canvasRef.current) return;
      if (isReplyCard && replyCard) {
        renderResponseCardToCanvas(canvasRef.current, {
          question: replyCard.question,
          response: replyCard.response,
          username,
          displayName: replyCard.displayName,
          theme: replyCard.profileTheme || 'violet',
          shareThemeId: selectedTheme,
          aspect: effectiveAspect,
          personalUrl: url,
        });
      } else {
        renderShareCardToCanvas(canvasRef.current, {
          username,
          url,
          themeId: selectedTheme,
          headline: cardHeadline,
          subtitle: cardSubtitle,
          ctaLabel: finalCtaLabel,
          badgeText: finalBadgeText,
        });
      }
    };

    draw();
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      void document.fonts.ready.then(draw).catch(() => undefined);
    }

    return () => {
      active = false;
    };
  }, [
    open,
    isReplyCard,
    replyCard?.question,
    replyCard?.response,
    replyCard?.displayName,
    replyCard?.profileTheme,
    customImageUrl,
    username,
    url,
    selectedTheme,
    effectiveAspect,
    cardHeadline,
    cardSubtitle,
    finalCtaLabel,
    finalBadgeText,
  ]);

  // Close with Escape
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const copyText = async (text: string): Promise<boolean> => {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      try {
        const el = document.createElement('textarea');
        el.value = text;
        el.setAttribute('readonly', 'true');
        el.style.position = 'fixed';
        el.style.opacity = '0';
        document.body.appendChild(el);
        el.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(el);
        return ok;
      } catch {
        return false;
      }
    }
  };

  const getOrCreateBlob = async (): Promise<Blob | null> => {
    if (blobCacheRef.current?.key === cacheKey) {
      return blobCacheRef.current.blob;
    }

    if (typeof document !== 'undefined' && document.fonts?.ready) {
      try {
        await Promise.race([
          document.fonts.ready,
          new Promise((resolve) => setTimeout(resolve, 450)),
        ]);
      } catch {
        // Proceed with loaded fonts
      }
    }

    let blob: Blob | null = null;
    if (!isReplyCard && customImageUrl) {
      blob = await dataUrlToBlob(customImageUrl);
    } else if (canvasRef.current) {
      if (isReplyCard && replyCard) {
        renderResponseCardToCanvas(canvasRef.current, {
          question: replyCard.question,
          response: replyCard.response,
          username,
          displayName: replyCard.displayName,
          theme: replyCard.profileTheme || 'violet',
          shareThemeId: selectedTheme,
          aspect: effectiveAspect,
          personalUrl: url,
        });
      } else {
        renderShareCardToCanvas(canvasRef.current, {
          username,
          url,
          themeId: selectedTheme,
          headline: cardHeadline,
          subtitle: cardSubtitle,
          ctaLabel: finalCtaLabel,
          badgeText: finalBadgeText,
        });
      }
      blob = await new Promise<Blob | null>((resolve) =>
        canvasRef.current?.toBlob((b) => resolve(b), 'image/jpeg', 0.92)
      );
    }

    if (blob) {
      blobCacheRef.current = { key: cacheKey, blob };
    }
    return blob;
  };

  const createTemporaryFile = (blob: Blob): File => {
    const type = blob.type || 'image/jpeg';
    const name =
      type === 'image/png'
        ? baseFilename.replace(/\.jpe?g$/i, '.png')
        : baseFilename.replace(/\.png$/i, '.jpg');
    return new File([blob], name, { type, lastModified: Date.now() });
  };

  const handleCopyLink = async () => {
    const ok = await copyText(url);
    if (ok) {
      setCopied(true);
      setFeedback({ text: 'Personal link copied.', tone: 'neutral' });
      window.setTimeout(() => setCopied(false), 2000);
    } else {
      setFeedback({ text: 'Select and copy your link above.', tone: 'warning' });
    }
  };

  const getFallbackUrlForAction = (action: PlatformAction): string | null => {
    switch (action) {
      case 'whatsapp':
        return whatsappUrl;
      case 'x':
        return xUrl;
      case 'facebook':
        return facebookUrl;
      case 'telegram':
        return telegramUrl;
      default:
        return null;
    }
  };

  const handlePlatformShare = async (action: PlatformAction, label: string) => {
    if (shareLockRef.current || busyAction !== null) return;
    shareLockRef.current = true;
    setBusyAction(action);
    setFeedback(null);
    setFallbackLink(null);

    try {
      const blob = await getOrCreateBlob();
      const caption = captionData.caption;

      if (blob) {
        const file = createTemporaryFile(blob);
        const caps = detectShareCapabilities(undefined, file);
        if (caps.supportsFileShare) {
          const result = await shareReplyWithCapabilities({ file, caption });
          if (result.status === 'cancelled') {
            return;
          }
          if (result.status === 'shared_file_and_caption') {
            setFeedback({
              text:
                action === 'whatsapp'
                  ? 'Share menu opened with your image and caption. Choose WhatsApp, then pick My Status or a contact to send.'
                  : action === 'native'
                    ? 'Share menu opened with your image and caption. Choose an app to finish posting.'
                    : `Share menu opened with your image and caption. Pick ${label} to confirm posting.`,
              tone: 'success',
            });
            return;
          }
          if (result.status === 'shared_file_only') {
            await copyText(caption);
            setFeedback({
              text: 'Your browser sent the image without the caption. Your invitation and link were copied so you can paste them into the caption.',
              tone: 'warning',
            });
            return;
          }
          setFeedback({
            text: result.errorMessage || 'Could not open your device share sheet. Please try again.',
            tone: 'error',
          });
          return;
        }
      }

      // Honest fallback when this browser does not support Web Share API with image files.
      // Never auto-downloads images and never sends a separate text message behind the user's back.
      await copyText(caption);
      const webHref = getFallbackUrlForAction(action);
      if (webHref) {
        setFallbackLink({ label: `Open ${label} with link only`, href: webHref });
      }
      setFeedback({
        text: `This browser cannot attach generated images directly to ${label === 'More' ? 'other apps' : label}. Open Whisper in Android Chrome or a supported mobile browser to send the image and caption together in one tap. Your link caption has been copied.`,
        tone: 'warning',
      });
    } finally {
      shareLockRef.current = false;
      setBusyAction(null);
    }
  };

  const tileBase =
    'w-[23%] min-w-[72px] flex flex-col items-center justify-center gap-1.5 rounded-xl py-2.5 px-1 text-[#111113] dark:text-[#F4F4F5] hover:bg-[#F2F2F6] dark:hover:bg-[#1C1C21] transition-colors disabled:opacity-50';
  const iconWrap =
    'h-11 w-11 rounded-2xl flex items-center justify-center border border-black/5 dark:border-white/8 transition-transform active:scale-95';

  const feedbackClass =
    feedback?.tone === 'success'
      ? 'text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800/60'
      : feedback?.tone === 'warning'
        ? 'text-amber-900 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800/60'
        : feedback?.tone === 'error'
          ? 'text-rose-800 dark:text-rose-200 bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800/60'
          : 'text-[#3F3A52] dark:text-[#D4D0E5] bg-[#F6F3FC] dark:bg-[#1C172C] border-[#E2DAF0] dark:border-[#2F2847]';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-sheet-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-xs p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-md max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#161321] border-t sm:border border-[#E7E2F2] dark:border-[#2A2440] overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-5 pt-2.5 pb-3 sm:pt-4 sm:pb-3 border-b border-[#EFEAF8] dark:border-[#2A2440] shrink-0">
          <div className="w-9 h-1 rounded-full bg-[#DDD5EC] dark:bg-[#332C4A] mx-auto mb-2 sm:hidden" />
          <div className="flex items-center justify-between gap-3">
            <h2
              id="share-sheet-title"
              className="font-display text-lg font-bold text-[#151326] dark:text-[#F5F3FF]"
            >
              Share
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close share menu"
              className="h-9 w-9 inline-flex items-center justify-center rounded-xl text-[#64646F] dark:text-[#9CA3AF] hover:bg-[#F2F2F6] dark:hover:bg-[#1C1C21] transition-colors"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 pb-safe space-y-4">
          {/* Image preview + caption input + background colour swatches (no Save button) */}
          <div className="flex items-stretch gap-3.5">
            <div
              className={`shrink-0 rounded-xl overflow-hidden border border-[#E5E5EC] dark:border-[#26262C] bg-[#3B1D8F] shadow-sm ${
                effectiveAspect === 'square' ? 'w-[96px] h-[96px] self-center' : 'w-[84px] aspect-[9/16]'
              }`}
            >
              {!isReplyCard && customImageUrl ? (
                <img
                  src={customImageUrl}
                  alt={`Share card preview for @${username}`}
                  className="w-full h-full object-cover"
                />
              ) : (
                <canvas
                  ref={canvasRef}
                  data-testid="share-card-canvas"
                  aria-label={
                    isReplyCard
                      ? `Share card preview with anonymous message and reply for @${username}`
                      : `9:16 share card preview for @${username}`
                  }
                  className="w-full h-full block object-cover"
                />
              )}
            </div>

            <div className="flex-1 min-w-0 flex flex-col justify-between gap-3">
              <div>
                <label
                  htmlFor="share-message-input"
                  className="block text-[11px] font-semibold uppercase tracking-wide text-[#6E6684] dark:text-[#9F96B8] mb-1.5"
                >
                  Caption
                </label>
                <textarea
                  id="share-message-input"
                  rows={2}
                  maxLength={140}
                  value={message}
                  onChange={(e) => {
                    setMessage(e.target.value);
                    setFeedback(null);
                    setFallbackLink(null);
                  }}
                  placeholder={DEFAULT_SHARE_MESSAGE}
                  className="w-full resize-none rounded-xl bg-[#F4F4F8] dark:bg-[#0C0C0E] border border-[#E5E5EC] dark:border-[#26262C] focus:border-violet-500 focus:outline-none px-3 py-2 text-sm text-[#111113] dark:text-[#F4F4F5] placeholder:text-[#8E8E98] leading-snug"
                />
                {isReplyCard && (
                  <p className="mt-1 text-[11px] text-[#7A728F] dark:text-[#9890AE] leading-tight">
                    Your link attaches automatically below the image.
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <span className="block text-[11px] font-semibold uppercase tracking-wide text-[#6E6684] dark:text-[#9F96B8]">
                  Background
                </span>
                <div className="flex items-center gap-2.5" role="radiogroup" aria-label="Background colour">
                  {SHARE_CARD_THEMES.map((theme) => {
                    const active = theme.id === selectedTheme;
                    return (
                      <button
                        key={theme.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        aria-label={theme.name}
                        title={theme.name}
                        onClick={() => {
                          setSelectedTheme(theme.id);
                          setFeedback(null);
                          setFallbackLink(null);
                        }}
                        className={`h-7 w-7 rounded-full bg-gradient-to-br ${theme.swatchClass} transition-transform ${
                          active
                            ? 'ring-2 ring-offset-2 ring-violet-500 dark:ring-offset-[#161321] scale-110'
                            : 'opacity-75 hover:opacity-100'
                        }`}
                      />
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Personal Whisper link & Copy bar */}
          <div className="flex items-center gap-2 rounded-2xl bg-[#F6F3FC] dark:bg-[#100D19] border border-[#E2DAF0] dark:border-[#2F2847] p-1.5 pl-3">
            <span className="font-mono text-xs sm:text-sm text-[#151326] dark:text-[#F5F3FF] truncate flex-1">
              {url}
            </span>
            <button
              type="button"
              onClick={() => void handleCopyLink()}
              className="h-9 px-3.5 rounded-xl bg-gradient-to-r from-violet-600 to-pink-500 hover:from-violet-500 hover:to-pink-400 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all shadow-xs"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
          </div>

          {/* Platform Icon Grid */}
          <div className="flex flex-wrap justify-center gap-1.5" aria-label="Share platforms">
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handlePlatformShare('whatsapp', 'WhatsApp')}
              className={tileBase}
            >
              <span className={`${iconWrap} bg-[#25D366] text-white`}>
                <WhatsAppIcon className="h-5 w-5" />
              </span>
              <span className="text-[11px] font-medium">
                {busyAction === 'whatsapp' ? 'Opening...' : 'WhatsApp'}
              </span>
            </button>

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handlePlatformShare('instagram', 'Instagram')}
              className={tileBase}
            >
              <span className={`${iconWrap} bg-gradient-to-tr from-[#F58529] via-[#DD2A7B] to-[#8134AF] text-white`}>
                <InstagramIcon className="h-5 w-5" />
              </span>
              <span className="text-[11px] font-medium">
                {busyAction === 'instagram' ? 'Opening...' : 'Instagram'}
              </span>
            </button>

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handlePlatformShare('snapchat', 'Snapchat')}
              className={tileBase}
            >
              <span className={`${iconWrap} bg-[#FFFC00] text-[#111113]`}>
                <SnapchatIcon className="h-5 w-5" />
              </span>
              <span className="text-[11px] font-medium">
                {busyAction === 'snapchat' ? 'Opening...' : 'Snapchat'}
              </span>
            </button>

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handlePlatformShare('x', 'X')}
              className={tileBase}
            >
              <span className={`${iconWrap} bg-[#111113] dark:bg-[#26262C] text-white`}>
                <XIcon className="h-[18px] w-[18px]" />
              </span>
              <span className="text-[11px] font-medium">
                {busyAction === 'x' ? 'Opening...' : 'X'}
              </span>
            </button>

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handlePlatformShare('facebook', 'Facebook')}
              className={tileBase}
            >
              <span className={`${iconWrap} bg-[#1877F2] text-white`}>
                <FacebookIcon className="h-5 w-5" />
              </span>
              <span className="text-[11px] font-medium">
                {busyAction === 'facebook' ? 'Opening...' : 'Facebook'}
              </span>
            </button>

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handlePlatformShare('telegram', 'Telegram')}
              className={tileBase}
            >
              <span className={`${iconWrap} bg-[#229ED9] text-white`}>
                <TelegramIcon className="h-5 w-5" />
              </span>
              <span className="text-[11px] font-medium">
                {busyAction === 'telegram' ? 'Opening...' : 'Telegram'}
              </span>
            </button>

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handlePlatformShare('native', 'More')}
              className={tileBase}
            >
              <span className={`${iconWrap} bg-[#ECECF2] dark:bg-[#1C1C21] text-[#111113] dark:text-[#F4F4F5]`}>
                <Share2 className="h-5 w-5" />
              </span>
              <span className="text-[11px] font-medium">
                {busyAction === 'native' ? 'Opening...' : 'More'}
              </span>
            </button>
          </div>

          {feedback ? (
            <div role="status" className={`border rounded-xl px-3 py-2.5 text-center space-y-2 ${feedbackClass}`}>
              <p className="text-xs font-medium leading-relaxed">{feedback.text}</p>
              {fallbackLink && (
                <a
                  href={fallbackLink.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center h-8 px-3 rounded-lg bg-white/80 dark:bg-black/25 border border-current/20 text-xs font-semibold hover:opacity-90 transition-opacity"
                >
                  {fallbackLink.label}
                </a>
              )}
            </div>
          ) : (
            <p className="text-[11px] text-center text-[#7A728F] dark:text-[#9890AE]">
              One image + your link caption sent together. Confirm posting inside the app.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
