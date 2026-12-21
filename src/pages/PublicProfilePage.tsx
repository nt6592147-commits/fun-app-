import { useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Lock, RotateCcw, Send } from 'lucide-react';
import { PublicHeader } from '../components/PublicHeader';
import { Avatar } from '../components/Avatar';
import { getPublicProfileByUsername } from '../services/userService';
import { sendAnonymousMessage } from '../services/messageService';
import type { PublicProfile } from '../types';
import { MESSAGE_MAX_LENGTH } from '../utils/moderation';
import { pickSuccessMessage } from '../utils/successMessages';

export function PublicProfilePage() {
  const { username = '' } = useParams();
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [isDemo, setIsDemo] = useState(false);
  const [loading, setLoading] = useState(true);

  const [message, setMessage] = useState('');
  const [honeypot, setHoneypot] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [successHeadline, setSuccessHeadline] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setSubmitted(false);
    setError('');
    getPublicProfileByUsername(username).then((profileRes) => {
      if (!active) return;
      setProfile(profileRes.profile);
      setIsDemo(profileRes.isDemo);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [username]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile || !message.trim()) return;
    setSending(true);
    setError('');
    try {
      await sendAnonymousMessage({
        recipientId: profile.ownerId,
        recipientUsername: profile.username,
        content: message,
        category: 'general',
        promptText: profile.promptText || 'Send an anonymous message.',
        isDemoProfile: isDemo,
        honeypot,
      });
      setMessage('');
      setSuccessHeadline((prev) => pickSuccessMessage(prev));
      setSubmitted(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send your message right now.');
    } finally {
      setSending(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAF9FC] dark:bg-[#0D0B14] flex flex-col">
        <PublicHeader />
        <main className="flex-1 flex items-start sm:items-center justify-center px-5 py-8 sm:py-14">
          <div className="max-w-md w-full rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] overflow-hidden shadow-xs animate-pulse">
            <div className="bg-violet-600/80 px-6 py-7 flex flex-col items-center">
              <div className="h-16 w-16 rounded-full bg-white/30" />
              <div className="mt-4 h-6 w-44 rounded-lg bg-white/30" />
              <div className="mt-2 h-4 w-52 rounded-lg bg-white/20" />
            </div>
            <div className="p-6 sm:p-7 space-y-4">
              <div className="h-32 w-full rounded-2xl bg-[#F3EFF9] dark:bg-[#1F1A2F]" />
              <div className="h-14 w-full rounded-2xl bg-violet-200/70 dark:bg-violet-950/50" />
            </div>
          </div>
        </main>
      </div>
    );
  }

  if (!profile || profile.isSuspended) {
    return (
      <div className="min-h-screen bg-[#FAF9FC] dark:bg-[#0D0B14] text-[#141122] dark:text-[#F4F2FA] flex flex-col">
        <PublicHeader />
        <main className="flex-1 flex items-center justify-center p-5">
          <div className="max-w-md w-full rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] p-8 text-center">
            <h1 className="font-display text-2xl font-bold">Profile not found</h1>
            <p className="mt-2.5 text-base text-[#5C5570] dark:text-[#A69EC0]">
              {profile?.isSuspended
                ? 'This link is currently paused.'
                : `We could not find a link for @${username}.`}
            </p>
            <Link
              to="/signup"
              className="mt-6 inline-flex items-center justify-center h-13 px-6 rounded-2xl bg-violet-600 hover:bg-violet-700 text-white text-base font-bold transition-colors"
            >
              Create my link
            </Link>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF9FC] dark:bg-[#0D0B14] text-[#141122] dark:text-[#F4F2FA] flex flex-col">
      <PublicHeader />

      <main className="flex-1 flex items-start sm:items-center justify-center px-5 py-8 sm:py-14">
        <div className="max-w-md w-full space-y-6">
          <section className="rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] overflow-hidden shadow-xs">
            {/* Simple Profile Header */}
            <div className="bg-violet-600 text-white px-6 py-7 text-center">
              <div className="flex justify-center">
                <Avatar
                  src={profile.avatarUrl}
                  name={profile.displayName}
                  size="lg"
                  className="ring-4 ring-white/30"
                />
              </div>
              <h1 className="mt-4 font-display text-2xl font-bold tracking-tight">
                {profile.displayName}&apos;s profile
              </h1>
              <p className="mt-1 text-base text-white/90">
                Send an anonymous message.
              </p>
            </div>

            <div className="p-6 sm:p-7">
              {!profile.acceptingMessages ? (
                <div className="py-8 text-center">
                  <p className="font-display text-xl font-bold">Messages are paused</p>
                  <p className="mt-2 text-base text-[#5C5570] dark:text-[#A69EC0]">
                    {profile.displayName} is not accepting messages right now.
                  </p>
                </div>
              ) : submitted ? (
                <div className="py-4 text-center space-y-6 animate-hd-pop-in">
                  <div className="mx-auto h-16 w-16 rounded-full bg-emerald-100 dark:bg-emerald-950/55 flex items-center justify-center">
                    <CheckCircle2 className="h-9 w-9 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 className="font-display text-2xl sm:text-[26px] font-bold leading-tight text-balance">
                      {successHeadline || 'Ooh! Your secret is safe with us.'}
                    </h2>
                    <p className="mt-2 text-sm sm:text-base text-[#5C5570] dark:text-[#A69EC0]">
                      Your identity stays completely hidden from @{profile.username}.
                    </p>
                  </div>

                  {/* Prominent Primary Action: Get My Link */}
                  <div className="rounded-2xl bg-violet-50 dark:bg-violet-950/40 border border-violet-200/80 dark:border-violet-800/70 p-4 space-y-3">
                    <p className="text-sm font-semibold text-[#141122] dark:text-[#F4F2FA]">
                      Get your own anonymous link
                    </p>
                    <Link
                      to="/signup"
                      className="w-full h-14 rounded-2xl bg-violet-600 hover:bg-violet-700 text-white text-base font-bold inline-flex items-center justify-center gap-2 shadow-sm transition-colors"
                    >
                      <span>Get My Link</span>
                      <ArrowRight className="h-5 w-5" aria-hidden="true" />
                    </Link>
                  </div>

                  {/* Secondary Action: Send Another Message */}
                  <div className="pt-1 space-y-2.5">
                    <p className="text-sm text-[#5C5570] dark:text-[#A69EC0]">
                      Want to send another?
                    </p>
                    <button
                      type="button"
                      onClick={() => setSubmitted(false)}
                      className="w-full h-12 rounded-2xl border border-[#E7E2F2] dark:border-[#2A2440] text-sm font-semibold text-[#141122] dark:text-[#F4F2FA] inline-flex items-center justify-center gap-2 hover:bg-[#F3EFF9] dark:hover:bg-[#1F1A2F] transition-colors"
                    >
                      <RotateCcw className="h-4 w-4" aria-hidden="true" />
                      <span>Send Another Message</span>
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
                  {/* Invisible honeypot field for bot spam prevention */}
                  <input
                    type="text"
                    tabIndex={-1}
                    autoComplete="off"
                    aria-hidden="true"
                    value={honeypot}
                    onChange={(e) => setHoneypot(e.target.value)}
                    className="hidden"
                  />

                  <label className="block">
                    <span className="sr-only">Write your message</span>
                    <textarea
                      value={message}
                      onChange={(e) => {
                        setMessage(e.target.value);
                        setError('');
                      }}
                      rows={5}
                      maxLength={MESSAGE_MAX_LENGTH}
                      required
                      placeholder="Write your message here..."
                      className="w-full rounded-2xl border-2 border-[#E7E2F2] dark:border-[#2A2440] bg-[#FAF9FC] dark:bg-[#0F0C18] px-4 py-4 text-base sm:text-lg text-[#141122] dark:text-[#F4F2FA] placeholder:text-[#8E86A3] focus:border-violet-600 focus:outline-none resize-none leading-relaxed"
                    />
                  </label>

                  <div className="flex items-center justify-between text-sm text-[#5C5570] dark:text-[#A69EC0]">
                    <span className="inline-flex items-center gap-1.5">
                      <Lock className="h-4 w-4 text-violet-600 dark:text-violet-400 shrink-0" />
                      <span>No account needed</span>
                    </span>
                    <span className="tabular-nums">
                      {message.length}/{MESSAGE_MAX_LENGTH}
                    </span>
                  </div>

                  {error && (
                    <p role="alert" className="text-sm font-medium text-rose-600 dark:text-rose-400">
                      {error}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={sending || !message.trim()}
                    className="w-full h-14 rounded-2xl bg-violet-600 hover:bg-violet-700 disabled:opacity-60 disabled:cursor-not-allowed text-white text-base font-bold tracking-wide inline-flex items-center justify-center gap-2.5 transition-colors"
                  >
                    <Send className="h-5 w-5" />
                    <span>{sending ? 'Sending...' : 'SEND MESSAGE'}</span>
                  </button>
                </form>
              )}
            </div>
          </section>

          {!submitted && (
            <p className="text-center text-sm text-[#5C5570] dark:text-[#A69EC0]">
              Want your own link?{' '}
              <Link to="/signup" className="font-semibold text-violet-700 dark:text-violet-300 hover:underline">
                Create one free
              </Link>
            </p>
          )}
        </div>
      </main>
    </div>
  );
}
