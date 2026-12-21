import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Download, ExternalLink, Flag, Loader2, Sparkles, Trash2 } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { ResponseCardPreview } from '../components/ResponseCardPreview';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ReportModal } from '../components/ReportModal';
import { GuessWhoPanel } from '../components/GuessWhoPanel';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';
import {
  deleteMessage,
  getMessageById,
  markMessageRead,
  saveMessageResponse,
} from '../services/messageService';
import { reportMessage } from '../services/reportService';
import { uploadResponseCardImage } from '../services/userService';
import type { AnonymousMessage, ProfileThemeId, ReportReason } from '../types';
import { THEME_LIST } from '../utils/themes';
import { buildPersonalLink, buildWhatsAppShareUrl, formatFullDate } from '../utils/formatters';
import { downloadDataUrl, renderResponseCardToDataUrl } from '../utils/responseCard';

export function MessageDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { user, profile, messages } = useAuth();

  const cached = messages.find((m) => m.id === id) || null;
  const [message, setMessage] = useState<AnonymousMessage | null>(cached);
  const [loading, setLoading] = useState(!cached);
  const [responseText, setResponseText] = useState(cached?.responseText || '');
  const [themeId, setThemeId] = useState<ProfileThemeId>(cached?.responseTheme || profile?.theme || 'violet');
  const [aspect, setAspect] = useState<'story' | 'square'>('story');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [aiSuggestions, setAiSuggestions] = useState<string[]>([]);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (cached) {
        setMessage(cached);
        setLoading(false);
        if (!cached.isRead) {
          void markMessageRead(cached.id, true);
        }
        return;
      }
      setLoading(true);
      try {
        const fetched = await getMessageById(id);
        if (!active) return;
        setMessage(fetched);
        if (fetched) {
          setResponseText(fetched.responseText || '');
          setThemeId(fetched.responseTheme || profile?.theme || 'violet');
          if (!fetched.isRead) {
            void markMessageRead(fetched.id, true);
          }
        }
      } catch {
        if (active) setMessage(null);
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [id, cached, profile?.theme]);

  const handleSaveReply = async (e: FormEvent) => {
    e.preventDefault();
    if (!message || !profile) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      let cardImageUrl: string | undefined;
      const cardDataUrl = renderResponseCardToDataUrl({
        question: message.content,
        response: responseText.trim(),
        username: message.recipientUsername,
        displayName: profile.displayName,
        theme: themeId,
        aspect,
      });
      if (cardDataUrl && user) {
        try {
          cardImageUrl = await uploadResponseCardImage(user.uid, cardDataUrl);
        } catch {
          // Non-blocking: reply saves even if Storage bucket isn't ready yet
        }
      }
      await saveMessageResponse(message, profile.displayName, responseText, themeId, true, cardImageUrl);
      setMessage({ ...message, responseText: responseText.trim(), responseTheme: themeId, isRead: true });
      setNotice('Your reply is saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save reply.');
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadCard = () => {
    if (!message || !profile) return;
    const dataUrl = renderResponseCardToDataUrl({
      question: message.content,
      response: responseText.trim() || 'Thanks for the message!',
      username: message.recipientUsername,
      displayName: profile.displayName,
      theme: themeId,
      aspect,
    });
    if (dataUrl) {
      downloadDataUrl(dataUrl, `hushdrop-${message.recipientUsername}-${aspect}.png`);
    }
  };

  const handleDelete = async () => {
    if (!message) return;
    await deleteMessage(message.id);
    navigate('/inbox');
  };

  const handleReport = async (reason: ReportReason, details: string) => {
    if (!message || !user) return;
    await reportMessage({
      messageId: message.id,
      reporterId: user.uid,
      reportedUsername: message.recipientUsername,
      reason,
      details,
    });
    setMessage({ ...message, isReported: true });
    setNotice('Report sent.');
  };

  const handleSuggestReplies = async () => {
    if (!message || aiLoading) return;
    setAiLoading(true);
    setAiError('');
    try {
      const sessionRes = supabase ? await supabase.auth.getSession() : null;
      const token = sessionRes?.data.session?.access_token;
      const res = await fetch('/api/ai/reply-suggestions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ messageContent: message.content }),
      });
      const data = (await res.json().catch(() => ({}))) as { suggestions?: string[]; error?: string };
      if (!res.ok || !Array.isArray(data.suggestions)) {
        setAiError(data.error || 'Could not generate suggestions right now.');
        return;
      }
      setAiSuggestions(data.suggestions.slice(0, 4));
    } catch {
      setAiError('Could not load reply ideas right now. Please try again.');
    } finally {
      setAiLoading(false);
    }
  };

  if (loading) {
    return (
      <AppShell title="Reply">
        <div className="py-20 flex justify-center">
          <div className="h-9 w-9 rounded-full border-3 border-violet-600 border-t-transparent animate-spin" />
        </div>
      </AppShell>
    );
  }

  if (!message) {
    return (
      <AppShell title="Reply">
        <div className="max-w-md mx-auto rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] p-10 text-center">
          <h2 className="font-display text-xl font-bold">Message not found</h2>
          <Link
            to="/inbox"
            className="mt-5 inline-flex items-center justify-center h-12 px-6 rounded-2xl bg-violet-600 text-white text-base font-semibold"
          >
            Back to messages
          </Link>
        </div>
      </AppShell>
    );
  }

  const shareText = `Anonymous message: "${message.content}"\nMy reply: "${responseText || '...'}"\nSend me one: ${buildPersonalLink(message.recipientUsername)}`;

  return (
    <AppShell
      title="Reply & Share"
      actions={
        <Link
          to="/inbox"
          className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl border border-[#E7E2F2] dark:border-[#2A2440] bg-white dark:bg-[#161321] text-sm font-medium hover:bg-[#F3EFF9] dark:hover:bg-[#1F1A2F]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back</span>
        </Link>
      }
    >
      <div className="max-w-4xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-6 space-y-5">
          <div className="rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] p-6">
            <p className="text-sm text-[#5C5570] dark:text-[#A69EC0]">
              {formatFullDate(message.createdAt)}
            </p>
            <p className="mt-3 font-display text-xl sm:text-2xl font-bold leading-snug">
              “{message.content}”
            </p>
            <div className="mt-5 pt-4 border-t border-[#EFEAF8] dark:border-[#241E38] flex items-center gap-2">
              <button
                type="button"
                onClick={() => setReportOpen(true)}
                className="h-10 px-4 rounded-xl border border-[#E7E2F2] dark:border-[#2A2440] text-sm font-medium text-[#5C5570] dark:text-[#A69EC0] hover:text-rose-600 inline-flex items-center gap-1.5"
              >
                <Flag className="h-4 w-4" />
                <span>Report</span>
              </button>
              <button
                type="button"
                onClick={() => setDeleteOpen(true)}
                className="h-10 px-4 rounded-xl border border-[#E7E2F2] dark:border-[#2A2440] text-sm font-medium text-[#5C5570] dark:text-[#A69EC0] hover:text-rose-600 inline-flex items-center gap-1.5"
              >
                <Trash2 className="h-4 w-4" />
                <span>Delete</span>
              </button>
            </div>
          </div>

          <GuessWhoPanel messageId={message.id} />

          <form
            onSubmit={(e) => void handleSaveReply(e)}
            className="rounded-3xl bg-white dark:bg-[#110E1A] border border-[#E5DCF7] dark:border-[#28203C] p-6 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="reply-textarea" className="text-base font-bold">
                Write your reply
              </label>
              <button
                type="button"
                disabled={aiLoading}
                onClick={() => void handleSuggestReplies()}
                className="h-9 px-3.5 rounded-xl border border-violet-500/35 bg-violet-500/10 hover:bg-violet-500/20 text-violet-700 dark:text-pink-300 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-60"
              >
                {aiLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{aiLoading ? 'Thinking...' : 'Reply ideas'}</span>
              </button>
            </div>

            {aiError && (
              <p className="text-xs font-medium text-rose-500">{aiError}</p>
            )}

            {aiSuggestions.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs text-[#5D5375] dark:text-[#A89DC4]">Tap a suggestion to use it:</p>
                <div className="flex flex-col gap-1.5">
                  {aiSuggestions.map((idea) => (
                    <button
                      key={idea}
                      type="button"
                      onClick={() => setResponseText(idea)}
                      className="text-left text-sm px-3.5 py-2.5 rounded-xl bg-[#F4F0FC] dark:bg-[#191426] border border-[#E5DCF7] dark:border-[#28203C] hover:border-violet-500/60 dark:hover:border-pink-500/50 transition-colors"
                    >
                      {idea}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <textarea
              id="reply-textarea"
              value={responseText}
              onChange={(e) => setResponseText(e.target.value)}
              rows={4}
              maxLength={500}
              required
              placeholder="Write your reply here..."
              className="w-full rounded-2xl border border-[#E5DCF7] dark:border-[#28203C] bg-[#FAF8FF] dark:bg-[#090710] px-4 py-3 text-base focus:border-violet-500 focus:outline-none resize-none"
            />

            <div>
              <span className="text-sm font-semibold text-[#5C5570] dark:text-[#A69EC0]">
                Card color
              </span>
              <div className="mt-2 flex flex-wrap gap-2">
                {THEME_LIST.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setThemeId(t.id)}
                    className={`h-10 px-3.5 rounded-xl text-sm font-medium inline-flex items-center gap-2 transition-colors ${
                      themeId === t.id
                        ? 'bg-violet-600 text-white'
                        : 'bg-[#F3EFF9] dark:bg-[#211B33] text-[#5C5570] dark:text-[#A69EC0]'
                    }`}
                  >
                    <span className={`h-3 w-3 rounded-full bg-gradient-to-br ${t.gradientClass}`} />
                    <span>{t.name.split(' ')[0]}</span>
                  </button>
                ))}
              </div>
            </div>

            {error && <p className="text-sm font-medium text-rose-600 dark:text-rose-400">{error}</p>}
            {notice && <p className="text-sm font-medium text-emerald-700 dark:text-emerald-400">{notice}</p>}

            <button
              type="submit"
              disabled={saving}
              className="w-full h-14 rounded-2xl bg-violet-600 hover:bg-violet-700 text-white text-base font-bold transition-colors disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save reply'}
            </button>
          </form>
        </section>

        <section className="lg:col-span-6 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <h2 className="font-display text-lg font-bold">Share card</h2>
            <div className="flex items-center gap-1 p-1 rounded-xl bg-[#EFEAF8] dark:bg-[#1B1629]">
              <button
                type="button"
                onClick={() => setAspect('story')}
                className={`h-9 px-3 rounded-lg text-sm font-medium ${
                  aspect === 'story'
                    ? 'bg-white dark:bg-[#2A2242] text-[#141122] dark:text-[#F4F2FA]'
                    : 'text-[#5C5570] dark:text-[#A69EC0]'
                }`}
              >
                Story
              </button>
              <button
                type="button"
                onClick={() => setAspect('square')}
                className={`h-9 px-3 rounded-lg text-sm font-medium ${
                  aspect === 'square'
                    ? 'bg-white dark:bg-[#2A2242] text-[#141122] dark:text-[#F4F2FA]'
                    : 'text-[#5C5570] dark:text-[#A69EC0]'
                }`}
              >
                Square
              </button>
            </div>
          </div>

          <ResponseCardPreview
            question={message.content}
            response={responseText}
            username={message.recipientUsername}
            displayName={profile?.displayName || message.recipientUsername}
            theme={themeId}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={handleDownloadCard}
              className="h-14 px-5 rounded-2xl bg-[#141122] dark:bg-white text-white dark:text-[#141122] text-base font-bold inline-flex items-center justify-center gap-2 hover:opacity-90 transition-opacity"
            >
              <Download className="h-5 w-5" />
              <span>Save image</span>
            </button>
            <a
              href={buildWhatsAppShareUrl(shareText)}
              target="_blank"
              rel="noopener noreferrer"
              className="h-14 px-5 rounded-2xl border border-[#E7E2F2] dark:border-[#2A2440] bg-white dark:bg-[#161321] text-base font-bold inline-flex items-center justify-center gap-2 hover:bg-[#F3EFF9] dark:hover:bg-[#1F1A2F] transition-colors"
            >
              <span>WhatsApp</span>
              <ExternalLink className="h-5 w-5" />
            </a>
          </div>
        </section>
      </div>

      <ConfirmDialog
        open={deleteOpen}
        title="Delete message?"
        description="This message will be permanently deleted from your inbox."
        confirmLabel="Delete"
        destructive
        onCancel={() => setDeleteOpen(false)}
        onConfirm={() => void handleDelete()}
      />

      <ReportModal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        onSubmit={handleReport}
      />
    </AppShell>
  );
}
