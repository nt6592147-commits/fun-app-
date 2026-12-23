import { useEffect, useRef, useState, type FormEvent } from 'react';
import { MessageCircle, Send, SmilePlus, X } from 'lucide-react';
import type { CircleChatMessage, CircleTypingUser } from '../types/circles';
import {
  CIRCLE_CHAT_MAX_LENGTH,
  CIRCLE_CHAT_REACTIONS,
  CIRCLE_TYPING_IDLE_MS,
  formatTypingLabel,
  summarizeChatReactions,
} from '../utils/circles';
import { formatRelativeTime } from '../utils/formatters';

interface CircleChatPanelProps {
  open: boolean;
  messages: CircleChatMessage[];
  myMemberId: string | null;
  typingUsers?: CircleTypingUser[];
  disabled?: boolean;
  sending: boolean;
  error?: string;
  onClose: () => void;
  onSend: (text: string) => Promise<boolean>;
  onReact?: (messageId: string, emoji: string) => void;
  onTypingChange?: (isTyping: boolean) => void;
}

export function CircleChatPanel({
  open,
  messages,
  myMemberId,
  typingUsers = [],
  disabled = false,
  sending,
  error = '',
  onClose,
  onSend,
  onReact,
  onTypingChange,
}: CircleChatPanelProps) {
  const [draft, setDraft] = useState('');
  const [pickerMessageId, setPickerMessageId] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const idleTimerRef = useRef<number | null>(null);
  const onCloseRef = useRef(onClose);
  const onTypingChangeRef = useRef(onTypingChange);
  const pickerMessageIdRef = useRef<string | null>(null);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    onTypingChangeRef.current = onTypingChange;
  }, [onTypingChange]);

  const clearIdleTimer = () => {
    if (idleTimerRef.current !== null) {
      window.clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    }
  };

  const stopTyping = () => {
    clearIdleTimer();
    onTypingChangeRef.current?.(false);
  };

  const typingLabel = formatTypingLabel(typingUsers);

  // Auto-scroll to newest message when opening or when a message arrives
  useEffect(() => {
    if (!open) return;
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [open, messages.length]);

  useEffect(() => {
    pickerMessageIdRef.current = pickerMessageId;
  }, [pickerMessageId]);

  useEffect(() => {
    if (!pickerMessageId) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-chat-reaction-ui]')) return;
      setPickerMessageId(null);
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [pickerMessageId]);

  useEffect(() => {
    if (!open) {
      setPickerMessageId(null);
      clearIdleTimer();
      onTypingChangeRef.current?.(false);
      return;
    }
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 120);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (pickerMessageIdRef.current) {
          setPickerMessageId(null);
          return;
        }
        clearIdleTimer();
        onTypingChangeRef.current?.(false);
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      clearIdleTimer();
      onTypingChangeRef.current?.(false);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  if (!open) return null;

  const handleClose = () => {
    stopTyping();
    onClose();
  };

  const handleDraftChange = (nextValue: string) => {
    setDraft(nextValue);
    if (disabled || !onTypingChange) return;
    if (!nextValue.trim()) {
      stopTyping();
      return;
    }
    onTypingChange(true);
    clearIdleTimer();
    idleTimerRef.current = window.setTimeout(() => {
      idleTimerRef.current = null;
      onTypingChange(false);
    }, CIRCLE_TYPING_IDLE_MS);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || sending || disabled) return;
    stopTyping();
    const ok = await onSend(trimmed);
    if (ok) {
      setDraft('');
      inputRef.current?.focus();
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-end sm:items-stretch sm:justify-end bg-black/45 sm:bg-black/25 backdrop-blur-[1px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Room chat"
    >
      <aside className="animate-hd-stage-in w-full sm:w-[360px] h-[64vh] sm:h-full max-h-[560px] sm:max-h-none flex flex-col rounded-t-3xl sm:rounded-none sm:border-l border-t sm:border-t-0 border-[#26262C] bg-[#141417] text-[#F4F4F5] shadow-2xl">
        {/* Header */}
        <div className="px-4 pt-2.5 pb-3 sm:pt-4 sm:pb-3.5 border-b border-[#222228] shrink-0">
          <div className="w-9 h-1 rounded-full bg-[#32323A] mx-auto mb-2 sm:hidden" />
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <MessageCircle className="h-4 w-4 text-violet-400" aria-hidden="true" />
              <h2 className="font-display text-base font-bold">Room chat</h2>
            </div>
            <button
              type="button"
              onClick={handleClose}
              aria-label="Close room chat"
              className="h-8 w-8 rounded-lg text-[#9CA3AF] hover:bg-[#1C1C21] hover:text-white inline-flex items-center justify-center transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Messages */}
        <div
          ref={scrollRef}
          className="flex-1 overflow-y-auto px-4 py-3 space-y-2.5"
        >
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-4">
              <MessageCircle className="h-7 w-7 text-[#3F3F46] mb-2" aria-hidden="true" />
              <p className="text-sm font-medium text-[#A1A1AA]">No messages yet</p>
              <p className="mt-0.5 text-xs text-[#71717A]">
                Say hi or react while you play.
              </p>
            </div>
          ) : (
            messages.map((msg, msgIndex) => {
              const isMine = Boolean(myMemberId && msg.memberId === myMemberId);
              const createdDate = msg.createdAt ? new Date(msg.createdAt) : null;
              const timeLabel =
                createdDate && !Number.isNaN(createdDate.getTime())
                  ? formatRelativeTime(createdDate)
                  : '';
              const reactionSummary = summarizeChatReactions(msg.reactions, myMemberId);
              const pickerOpen = pickerMessageId === msg.id;
              const canReact = !disabled && Boolean(onReact);

              const handlePickReaction = (emoji: string) => {
                if (!canReact || !onReact) return;
                onReact(msg.id, emoji);
                setPickerMessageId(null);
              };

              return (
                <div
                  key={msg.id}
                  className={`animate-hd-pop-in group relative flex flex-col ${
                    pickerOpen ? 'z-30' : 'z-0'
                  } ${isMine ? 'items-end' : 'items-start'}`}
                >
                  {!isMine && (
                    <span className="mb-1 px-1 text-[11px] font-medium text-[#9CA3AF] flex items-center gap-1">
                      <span aria-hidden="true">{msg.avatarEmoji}</span>
                      <span className="truncate max-w-[180px]">{msg.authorName}</span>
                    </span>
                  )}

                  <div
                    className={`relative flex items-end gap-1.5 max-w-full ${
                      isMine ? 'flex-row-reverse' : 'flex-row'
                    }`}
                    data-chat-reaction-ui={pickerOpen ? '' : undefined}
                  >
                    <div
                      className={`max-w-[82%] sm:max-w-[260px] rounded-2xl px-3.5 py-2 text-sm leading-snug break-words ${
                        isMine
                          ? 'bg-violet-600 text-white rounded-br-sm'
                          : 'bg-[#1E1E24] border border-[#2A2A32] text-[#F4F4F5] rounded-bl-sm'
                      }`}
                    >
                      {msg.text}
                    </div>

                    {canReact && (
                      <div className="shrink-0" data-chat-reaction-ui>
                        <button
                          type="button"
                          onClick={() => setPickerMessageId(pickerOpen ? null : msg.id)}
                          aria-label={`React to message from ${msg.authorName}`}
                          aria-expanded={pickerOpen}
                          className={`h-7 w-7 rounded-full inline-flex items-center justify-center transition-colors ${
                            pickerOpen
                              ? 'bg-[#26262C] text-violet-300'
                              : 'text-[#71717A] hover:bg-[#1E1E24] hover:text-[#E4E4E7]'
                          }`}
                        >
                          <SmilePlus className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    )}

                    {canReact && pickerOpen && (
                      <div
                        role="toolbar"
                        aria-label="Quick reactions"
                        data-chat-reaction-ui
                        className={`animate-hd-pop-in absolute z-20 flex items-center gap-0.5 rounded-full border border-[#2E2E36] bg-[#1A1A20] px-1.5 py-1 shadow-xl ${
                          msgIndex === 0 ? 'top-full mt-1.5' : 'bottom-full mb-1.5'
                        } ${isMine ? 'right-0' : 'left-0'}`}
                      >
                        {CIRCLE_CHAT_REACTIONS.map((emoji) => {
                          const active = Boolean(
                            myMemberId && msg.reactions?.[emoji]?.includes(myMemberId)
                          );
                          return (
                            <button
                              key={emoji}
                              type="button"
                              onClick={() => handlePickReaction(emoji)}
                              aria-label={`React with ${emoji}`}
                              aria-pressed={active}
                              className={`h-8 w-8 rounded-full text-base leading-none inline-flex items-center justify-center transition-transform hover:scale-110 active:scale-95 ${
                                active
                                  ? 'bg-violet-600/30 ring-1 ring-violet-500/60'
                                  : 'hover:bg-[#26262E]'
                              }`}
                            >
                              {emoji}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {reactionSummary.length > 0 && (
                    <div
                      className={`mt-1 flex flex-wrap gap-1 ${
                        isMine ? 'justify-end' : 'justify-start'
                      }`}
                    >
                      {reactionSummary.map((item) => (
                        <button
                          key={item.emoji}
                          type="button"
                          disabled={!canReact}
                          onClick={() => onReact?.(msg.id, item.emoji)}
                          aria-label={`${item.emoji} ${item.count}${item.reactedByMe ? ', remove your reaction' : ', add your reaction'}`}
                          aria-pressed={item.reactedByMe}
                          className={`animate-hd-badge-pop inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors disabled:cursor-default ${
                            item.reactedByMe
                              ? 'border-violet-500/60 bg-violet-600/25 text-violet-100 hover:bg-violet-600/35'
                              : 'border-[#2A2A32] bg-[#1A1A20] text-[#D4D4D8] hover:border-[#3A3A44] hover:bg-[#222229]'
                          }`}
                        >
                          <span aria-hidden="true" className="text-xs leading-none">
                            {item.emoji}
                          </span>
                          <span className="tabular-nums">{item.count}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  {timeLabel && (
                    <span className="mt-0.5 px-1 text-[10px] text-[#71717A]">
                      {timeLabel}
                    </span>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Real-time typing indicator */}
        {typingLabel && (
          <div
            aria-live="polite"
            className="animate-hd-stage-in px-4 py-1.5 border-t border-[#1F1F25] bg-[#141417] flex items-center gap-2 text-xs text-[#A1A1AA] shrink-0"
          >
            <span className="inline-flex items-center gap-0.5 shrink-0" aria-hidden="true">
              <span
                className="h-1.5 w-1.5 rounded-full bg-violet-400 animate-hd-typing-dot"
                style={{ animationDelay: '0ms' }}
              />
              <span
                className="h-1.5 w-1.5 rounded-full bg-violet-400 animate-hd-typing-dot"
                style={{ animationDelay: '180ms' }}
              />
              <span
                className="h-1.5 w-1.5 rounded-full bg-violet-400 animate-hd-typing-dot"
                style={{ animationDelay: '360ms' }}
              />
            </span>
            <span className="truncate">{typingLabel}</span>
          </div>
        )}

        {/* Input */}
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="px-3.5 py-3 pb-safe border-t border-[#222228] bg-[#141417] shrink-0 space-y-2"
        >
          {error && (
            <p role="alert" className="text-xs text-rose-400 px-1">
              {error}
            </p>
          )}
          <div className="flex items-center gap-2">
            <input
              ref={inputRef}
              type="text"
              maxLength={CIRCLE_CHAT_MAX_LENGTH}
              disabled={disabled || sending}
              value={draft}
              onChange={(e) => handleDraftChange(e.target.value)}
              placeholder={disabled ? 'Chat closed' : 'Message the room...'}
              className="flex-1 h-10 rounded-xl border border-[#26262C] bg-[#0C0C0E] px-3 text-sm text-[#F4F4F5] placeholder:text-[#71717A] focus:border-violet-500 focus:outline-none disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={disabled || sending || !draft.trim()}
              aria-label="Send message"
              className="h-10 w-10 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-45 text-white inline-flex items-center justify-center shrink-0 transition-colors"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </form>
      </aside>
    </div>
  );
}
