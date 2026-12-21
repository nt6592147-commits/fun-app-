import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  MessageCircle,
  Share2,
  X,
} from 'lucide-react';
import {
  buildPersonalLink,
  buildWhatsAppShareUrl,
} from '../utils/formatters';
import {
  SHARE_CARD_THEMES,
  STATUS_SHARE_TEMPLATES,
  buildWhatsAppDirectText,
  generateShareCardBlob,
  getShareCardFilename,
  getStatusShareTemplate,
  renderShareCardToCanvas,
} from '../utils/shareCardGenerator';
import { getShareCardCopy, type ShareCardKind } from '../utils/games';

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
  onClose: () => void;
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
  onClose,
}: ShareSheetProps) {
  const [selectedTheme, setSelectedTheme] = useState<string>(SHARE_CARD_THEMES[0].id);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(STATUS_SHARE_TEMPLATES[0].id);
  const [copied, setCopied] = useState(false);
  const [busyAction, setBusyAction] = useState<'status' | 'download' | 'native' | null>(null);
  const [feedback, setFeedback] = useState<string>('');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const blobCacheRef = useRef<{ key: string; blob: Blob } | null>(null);

  const showTemplates = cardKind === 'profile' && !headline;
  const activeTemplate = useMemo(
    () => getStatusShareTemplate(selectedTemplateId),
    [selectedTemplateId]
  );
  const cardCopy = useMemo(() => getShareCardCopy(cardKind, subtitle), [cardKind, subtitle]);

  const finalHeadline = showTemplates ? activeTemplate.headline : headline || cardCopy.headline;
  const finalSubtitle = showTemplates ? activeTemplate.subtitle : subtitle || cardCopy.subtitle;
  const finalCtaLabel = ctaLabel || cardCopy.ctaLabel;
  const finalBadgeText = badgeText || cardCopy.badgeText;

  const url = useMemo(() => shareUrl || buildPersonalLink(username), [shareUrl, username]);
  const waDirectText = useMemo(
    () =>
      cardKind === 'profile'
        ? selectedTemplateId === 'default' && !headline
          ? buildWhatsAppDirectText(url)
          : `${finalHeadline}\n\n${url}`
        : `${finalHeadline}\n\n${url}`,
    [cardKind, selectedTemplateId, headline, finalHeadline, url]
  );
  const waDirectUrl = useMemo(() => buildWhatsAppShareUrl(waDirectText), [waDirectText]);
  const filename = useMemo(
    () => getShareCardFilename(cardKind === 'profile' ? username : `${username}-${cardKind}`),
    [username, cardKind]
  );
  const cacheKey = `${username}|${url}|${selectedTheme}|${finalHeadline}|${finalSubtitle}|${finalBadgeText}`;

  // Draw crisp live preview on canvas whenever sheet opens, template changes, or style changes
  useEffect(() => {
    if (!open || !canvasRef.current) return;
    let active = true;

    const draw = () => {
      if (!active || !canvasRef.current) return;
      renderShareCardToCanvas(canvasRef.current, {
        username,
        url,
        themeId: selectedTheme,
        headline: finalHeadline,
        subtitle: finalSubtitle,
        ctaLabel: finalCtaLabel,
        badgeText: finalBadgeText,
      });
    };

    draw();
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      void document.fonts.ready.then(draw).catch(() => undefined);
    }

    return () => {
      active = false;
    };
  }, [open, username, url, selectedTheme, finalHeadline, finalSubtitle, finalCtaLabel, finalBadgeText]);

  // Allow closing with Escape and reset transient status feedback when closed
  useEffect(() => {
    if (!open) {
      setFeedback('');
      setBusyAction(null);
      return;
    }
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

  const getOrCreatePngBlob = async (): Promise<Blob | null> => {
    if (blobCacheRef.current?.key === cacheKey) {
      return blobCacheRef.current.blob;
    }

    let blob: Blob | null = null;
    if (canvasRef.current) {
      renderShareCardToCanvas(canvasRef.current, {
        username,
        url,
        themeId: selectedTheme,
        headline: finalHeadline,
        subtitle: finalSubtitle,
        ctaLabel: finalCtaLabel,
        badgeText: finalBadgeText,
      });
      blob = await new Promise<Blob | null>((resolve) =>
        canvasRef.current?.toBlob((b) => resolve(b), 'image/png', 1.0)
      );
    }
    if (!blob) {
      blob = await generateShareCardBlob({
        username,
        url,
        themeId: selectedTheme,
        headline: finalHeadline,
        subtitle: finalSubtitle,
        ctaLabel: finalCtaLabel,
        badgeText: finalBadgeText,
      });
    }
    if (blob) {
      blobCacheRef.current = { key: cacheKey, blob };
    }
    return blob;
  };

  const triggerDownload = (blob: Blob) => {
    const objectUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objectUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  };

  const canShareFiles = (file: File): boolean => {
    if (typeof navigator === 'undefined' || !navigator.share || !navigator.canShare) {
      return false;
    }
    try {
      return navigator.canShare({ files: [file] });
    } catch {
      return false;
    }
  };

  const handleCopy = async () => {
    const ok = await copyText(url);
    if (ok) {
      setCopied(true);
      setFeedback('Link copied. Paste it as a link or caption in WhatsApp Status.');
      window.setTimeout(() => setCopied(false), 2200);
    } else {
      setFeedback('Select and copy the link shown above.');
    }
  };

  const handleDownload = async () => {
    setBusyAction('download');
    setFeedback('');
    try {
      const blob = await getOrCreatePngBlob();
      if (!blob) {
        setFeedback('Could not generate the image on this browser. Try copying your link.');
        return;
      }
      triggerDownload(blob);
      setFeedback('Status image saved! Open WhatsApp Status, pick the image, and add your link.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleWhatsAppStatus = async () => {
    setBusyAction('status');
    setFeedback('');
    try {
      const blob = await getOrCreatePngBlob();
      if (blob) {
        const file = new File([blob], filename, { type: 'image/png' });
        if (canShareFiles(file)) {
          try {
            await navigator.share({
              files: [file],
              title: finalHeadline,
              text: waDirectText,
            });
            setFeedback(
              'Share sheet opened. Choose WhatsApp, add your link if needed, and confirm posting to your Status.'
            );
            return;
          } catch (err) {
            if (err instanceof DOMException && err.name === 'AbortError') {
              return;
            }
          }
        }
        triggerDownload(blob);
      }
      await copyText(waDirectText);
      setFeedback(
        'Status image downloaded and caption copied! Open WhatsApp Status, select the image, paste your link, and post.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleNativeShare = async () => {
    setBusyAction('native');
    setFeedback('');
    try {
      const blob = await getOrCreatePngBlob();
      if (blob) {
        const file = new File([blob], filename, { type: 'image/png' });
        if (canShareFiles(file)) {
          try {
            await navigator.share({
              files: [file],
              title: finalHeadline,
              text: waDirectText,
            });
            return;
          } catch (err) {
            if (err instanceof DOMException && err.name === 'AbortError') {
              return;
            }
          }
        }
      }

      if (typeof navigator !== 'undefined' && navigator.share) {
        try {
          await navigator.share({
            title: finalHeadline,
            text: waDirectText,
            url,
          });
          return;
        } catch (err) {
          if (err instanceof DOMException && err.name === 'AbortError') {
            return;
          }
        }
      }

      await handleCopy();
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-sheet-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-xs p-0 sm:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-3xl max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#141020] border-t sm:border border-[#E5DCF7] dark:border-[#28203C] overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-5 pt-2.5 pb-3 sm:pt-4 sm:pb-3.5 sm:px-6 border-b border-[#EFEAF8] dark:border-[#241E38] shrink-0">
          <div className="w-10 h-1 rounded-full bg-[#DED8EC] dark:bg-[#322B4B] mx-auto mb-2.5 sm:hidden" />
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <h2
                id="share-sheet-title"
                className="font-display text-lg sm:text-xl font-bold text-[#120D21] dark:text-[#F6F3FF]"
              >
                Share to WhatsApp Status
              </h2>
              <p className="text-xs sm:text-sm text-[#5D5375] dark:text-[#A89DC4]">
                Pick a message and share your 9:16 status image with friends.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close share sheet"
              className="h-11 w-11 inline-flex items-center justify-center rounded-xl text-[#5D5375] dark:text-[#A89DC4] hover:bg-[#F3EFF9] dark:hover:bg-[#1F1A2F] shrink-0"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Content: Stacked on mobile, 2-column balanced preview + controls on desktop */}
        <div className="flex-1 overflow-y-auto px-5 py-3.5 sm:px-6 sm:py-4 sm:pb-5">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 sm:gap-6 items-start">
            {/* Live 9:16 Status Preview */}
            <div className="sm:col-span-5 flex flex-col items-center">
              <div className="w-full max-w-[205px] sm:max-w-[250px] aspect-[9/16] rounded-[22px] overflow-hidden shadow-xl border border-[#E5DCF7] dark:border-[#28203C] bg-[#3B1D8F]">
                <canvas
                  ref={canvasRef}
                  data-testid="share-card-canvas"
                  aria-label={`9:16 WhatsApp Status preview for @${username}`}
                  className="w-full h-full block object-contain"
                />
              </div>
              <p className="mt-2 text-xs text-[#5D5375] dark:text-[#A89DC4] text-center">
                1080 × 1920 · Ready for Status &amp; Stories
              </p>
            </div>

            {/* Customization & Sharing Controls */}
            <div className="sm:col-span-7 space-y-3.5">
              {/* Message Templates */}
              {showTemplates && (
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-[#5D5375] dark:text-[#A89DC4]">
                    Message template
                  </p>
                  <div
                    className="grid grid-cols-2 gap-2"
                    role="radiogroup"
                    aria-label="Choose a status message"
                  >
                    {STATUS_SHARE_TEMPLATES.map((template) => {
                      const active = template.id === selectedTemplateId;
                      return (
                        <button
                          key={template.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => {
                            setSelectedTemplateId(template.id);
                            setFeedback('');
                          }}
                          className={`min-h-[46px] px-3 py-1.5 rounded-2xl border text-left transition-colors ${
                            active
                              ? 'border-violet-600 bg-violet-500/12 text-[#120D21] dark:text-white'
                              : 'border-[#E5DCF7] dark:border-[#28203C] bg-[#FAF8FF] dark:bg-[#0D0A15] text-[#5D5375] dark:text-[#A89DC4] hover:border-violet-400/60'
                          }`}
                        >
                          <span className="block text-xs font-bold leading-snug line-clamp-2">
                            {template.headline}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Gradient Style Selector */}
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-[#5D5375] dark:text-[#A89DC4]">
                  Background style
                </p>
                <div
                  className="flex items-center gap-2 flex-wrap"
                  role="radiogroup"
                  aria-label="Select background style"
                >
                  {SHARE_CARD_THEMES.map((theme) => {
                    const active = theme.id === selectedTheme;
                    return (
                      <button
                        key={theme.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => {
                          setSelectedTheme(theme.id);
                          setFeedback('');
                        }}
                        className={`h-11 px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap ${
                          active
                            ? 'border-violet-600 bg-violet-500/12 text-violet-800 dark:text-violet-100'
                            : 'border-[#E5DCF7] dark:border-[#28203C] text-[#5D5375] dark:text-[#A89DC4] hover:bg-[#F3EFF9] dark:hover:bg-[#1F1A2F]'
                        }`}
                      >
                        <span
                          className={`h-4 w-4 rounded-full bg-gradient-to-br ${theme.swatchClass} ring-1 ring-black/15 shrink-0`}
                          aria-hidden="true"
                        />
                        <span>{theme.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Personal Link Copy Bar */}
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-[#5D5375] dark:text-[#A89DC4]">
                  Your personal link
                </p>
                <div className="flex items-center gap-2 rounded-2xl bg-[#F4F0FC] dark:bg-[#0B0814] border border-[#E5DCF7] dark:border-[#28203C] p-1.5 pl-3.5">
                  <span className="font-mono text-xs sm:text-sm text-[#120D21] dark:text-[#F6F3FF] truncate flex-1">
                    {url}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopy()}
                    className="h-10 px-4 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                  >
                    {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copied ? 'Copied!' : 'Copy link'}</span>
                  </button>
                </div>
              </div>

              {/* Primary (desktop) + Secondary Share Actions */}
              <div className="space-y-2 pt-0.5">
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void handleWhatsAppStatus()}
                  className="hidden sm:inline-flex w-full h-12 px-5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-bold items-center justify-center gap-2.5 shadow-sm transition-colors whitespace-nowrap"
                >
                  <MessageCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <span>
                    {busyAction === 'status' ? 'Preparing image...' : 'Share to WhatsApp Status'}
                  </span>
                </button>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void handleDownload()}
                    className="h-11 px-4 rounded-2xl border border-[#E5DCF7] dark:border-[#28203C] bg-[#FAF8FF] dark:bg-[#191426] hover:bg-[#EFEAF8] dark:hover:bg-[#241D36] text-[#120D21] dark:text-[#F6F3FF] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                  >
                    <Download className="h-4 w-4 text-violet-600 dark:text-violet-400 shrink-0" aria-hidden="true" />
                    <span>{busyAction === 'download' ? 'Saving...' : 'Save image'}</span>
                  </button>

                  <a
                    href={waDirectUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-11 px-4 rounded-2xl border border-[#E5DCF7] dark:border-[#28203C] bg-[#FAF8FF] dark:bg-[#191426] hover:bg-[#EFEAF8] dark:hover:bg-[#241D36] text-[#120D21] dark:text-[#F6F3FF] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                  >
                    <MessageCircle className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                    <span>WhatsApp Chat</span>
                  </a>
                </div>

                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void handleNativeShare()}
                  className="w-full h-11 px-4 rounded-2xl border border-[#E5DCF7] dark:border-[#28203C] text-[#120D21] dark:text-[#F6F3FF] hover:bg-[#F3EFF9] dark:hover:bg-[#1F1A2F] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                >
                  <Share2 className="h-4 w-4 text-violet-600 dark:text-violet-400 shrink-0" aria-hidden="true" />
                  <span>{busyAction === 'native' ? 'Opening share...' : 'More share options'}</span>
                </button>
              </div>

              <p className="text-xs text-[#5D5375] dark:text-[#A89DC4] leading-snug">
                Your phone opens the share menu so you can select WhatsApp and confirm posting to your Status.
              </p>

              {feedback && (
                <p
                  role="status"
                  className="hidden sm:block text-xs font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-800/60 rounded-2xl px-3.5 py-2.5"
                >
                  {feedback}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Mobile Sticky Primary Action Footer */}
        <div className="sm:hidden shrink-0 border-t border-[#EFEAF8] dark:border-[#241E38] bg-white/95 dark:bg-[#141020]/95 backdrop-blur-xs px-5 py-3 pb-safe space-y-2">
          {feedback && (
            <p
              role="status"
              className="text-xs font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-800/60 rounded-xl px-3 py-2"
            >
              {feedback}
            </p>
          )}
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => void handleWhatsAppStatus()}
            className="w-full h-12 px-5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-bold inline-flex items-center justify-center gap-2.5 shadow-sm transition-colors whitespace-nowrap"
          >
            <MessageCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>
              {busyAction === 'status' ? 'Preparing image...' : 'Share to WhatsApp Status'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
