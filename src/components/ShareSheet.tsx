import { useState } from 'react';
import { Check, Copy, ExternalLink, Share2, X } from 'lucide-react';
import {
  buildPersonalLink,
  buildTelegramShareUrl,
  buildWhatsAppShareUrl,
  buildXShareUrl,
} from '../utils/formatters';

interface ShareSheetProps {
  open: boolean;
  username: string;
  promptText: string;
  onClose: () => void;
}

export function ShareSheet({ open, username, promptText, onClose }: ShareSheetProps) {
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const url = buildPersonalLink(username);
  const shareMessage = `${promptText} Send me an anonymous message on Hushdrop: ${url}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback
    }
  };

  const handleNativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Send @${username} an anonymous message`,
          text: promptText,
          url,
        });
      } catch {
        // User dismissed share dialog
      }
    } else {
      await handleCopy();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-sheet-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4"
    >
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#161321] border-t sm:border border-[#E7E2F2] dark:border-[#2A2440] p-6 pb-8 sm:pb-6">
        <div className="w-10 h-1 rounded-full bg-[#DED8EC] dark:bg-[#322B4B] mx-auto mb-4 sm:hidden" />
        <div className="flex items-center justify-between gap-4">
          <h2 id="share-sheet-title" className="font-display text-lg font-semibold text-[#141122] dark:text-[#F4F2FA]">
            Share your link
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share sheet"
            className="h-9 w-9 inline-flex items-center justify-center rounded-xl text-[#5C5570] dark:text-[#A69EC0] hover:bg-[#F3EFF9] dark:hover:bg-[#1F1A2F]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-2 text-sm text-[#5C5570] dark:text-[#A69EC0]">
          Paste your link on Instagram Stories, WhatsApp Status, X, or your bio so anyone can message you privately.
        </p>

        <div className="mt-4 flex items-center gap-2 rounded-2xl bg-[#F6F3FB] dark:bg-[#1D182C] border border-[#E7E2F2] dark:border-[#2A2440] p-2 pl-4">
          <span className="font-mono text-xs sm:text-sm text-[#141122] dark:text-[#F4F2FA] truncate flex-1">
            {url}
          </span>
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="h-10 px-4 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3">
          <a
            href={buildWhatsAppShareUrl(shareMessage)}
            target="_blank"
            rel="noopener noreferrer"
            className="h-12 px-4 rounded-2xl bg-[#F6F3FB] dark:bg-[#1D182C] hover:bg-[#ECE5F8] dark:hover:bg-[#27203B] text-[#141122] dark:text-[#F4F2FA] text-sm font-medium inline-flex items-center justify-between transition-colors"
          >
            <span>WhatsApp</span>
            <ExternalLink className="h-4 w-4 text-[#5C5570] dark:text-[#A69EC0]" />
          </a>
          <a
            href={buildXShareUrl(promptText, url)}
            target="_blank"
            rel="noopener noreferrer"
            className="h-12 px-4 rounded-2xl bg-[#F6F3FB] dark:bg-[#1D182C] hover:bg-[#ECE5F8] dark:hover:bg-[#27203B] text-[#141122] dark:text-[#F4F2FA] text-sm font-medium inline-flex items-center justify-between transition-colors"
          >
            <span>Post on X</span>
            <ExternalLink className="h-4 w-4 text-[#5C5570] dark:text-[#A69EC0]" />
          </a>
          <a
            href={buildTelegramShareUrl(promptText, url)}
            target="_blank"
            rel="noopener noreferrer"
            className="h-12 px-4 rounded-2xl bg-[#F6F3FB] dark:bg-[#1D182C] hover:bg-[#ECE5F8] dark:hover:bg-[#27203B] text-[#141122] dark:text-[#F4F2FA] text-sm font-medium inline-flex items-center justify-between transition-colors"
          >
            <span>Telegram</span>
            <ExternalLink className="h-4 w-4 text-[#5C5570] dark:text-[#A69EC0]" />
          </a>
          <button
            type="button"
            onClick={() => void handleNativeShare()}
            className="h-12 px-4 rounded-2xl bg-[#F6F3FB] dark:bg-[#1D182C] hover:bg-[#ECE5F8] dark:hover:bg-[#27203B] text-[#141122] dark:text-[#F4F2FA] text-sm font-medium inline-flex items-center justify-between transition-colors"
          >
            <span>More apps</span>
            <Share2 className="h-4 w-4 text-[#5C5570] dark:text-[#A69EC0]" />
          </button>
        </div>

        <p className="mt-4 text-xs text-[#5C5570] dark:text-[#A69EC0]">
          Tip for Instagram Stories: copy the link above, open Stories, tap the Sticker icon, and select Link.
        </p>
      </div>
    </div>
  );
}
