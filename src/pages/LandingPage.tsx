import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Gamepad2,
  KeyRound,
  Link2,
  MessageSquareHeart,
  Orbit,
  Send,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { AppInstallShowcase } from '../components/AppInstallShowcase';
import { PublicHeader } from '../components/PublicHeader';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { WhisperLogo } from '../components/WhisperLogo';
import { useAuth } from '../contexts/AuthContext';
import { useFeedbackModal } from '../contexts/FeedbackModalContext';
import { normalizeRoomCode } from '../utils/circles';

interface PreviewPalette {
  id: string;
  label: string;
  gradient: string;
  swatch: string;
  whisper: string;
  reply: string;
  handle: string;
}

const PREVIEW_PALETTES: readonly PreviewPalette[] = [
  {
    id: 'aurora',
    label: 'Aurora',
    gradient: 'from-[#5B21B6] via-[#7C3AED] to-[#DB2777]',
    swatch: 'bg-gradient-to-br from-violet-600 to-pink-500',
    whisper: 'What is something you secretly wish people knew about you?',
    reply: 'Honestly? That I remember every small kindness.',
    handle: 'bluee',
  },
  {
    id: 'electric',
    label: 'Electric',
    gradient: 'from-[#1E3A8A] via-[#2563EB] to-[#7C3AED]',
    swatch: 'bg-gradient-to-br from-blue-600 to-violet-600',
    whisper: 'Who was your very first crush and why?',
    reply: 'Nice try stranger — maybe in Truth or Dare.',
    handle: 'maya',
  },
  {
    id: 'sunset',
    label: 'Sunset',
    gradient: 'from-[#9D174D] via-[#EC4899] to-[#7C3AED]',
    swatch: 'bg-gradient-to-br from-pink-500 to-purple-600',
    whisper: 'Drop your honest first impression of me.',
    reply: 'Quiet at first, hilarious once you open up.',
    handle: 'nathan',
  },
];

const HOW_IT_WORKS = [
  {
    step: '01',
    title: 'Share your link',
    body: 'Post your personal Whisper Link to WhatsApp Status, Instagram Stories, or group chats.',
    icon: Link2,
  },
  {
    step: '02',
    title: 'Receive honest whispers',
    body: 'Anyone can send you a message right away — no account or app download required to send.',
    icon: Send,
  },
  {
    step: '03',
    title: 'Reply & post cards',
    body: 'Turn any whisper into a vibrant reply card and send the image plus your link in one tap.',
    icon: Sparkles,
  },
];

export function LandingPage() {
  const { user, authReady } = useAuth();
  const { openFeedbackModal } = useFeedbackModal();
  const navigate = useNavigate();
  const [roomCode, setRoomCode] = useState('');
  const [activePreviewId, setActivePreviewId] = useState<string>(PREVIEW_PALETTES[0].id);

  const activePreview =
    PREVIEW_PALETTES.find((p) => p.id === activePreviewId) || PREVIEW_PALETTES[0];

  const handleJoinCircle = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = normalizeRoomCode(roomCode);
    if (cleaned.length < 4) return;
    navigate(`/circles/${cleaned}`);
  };

  return (
    <div className="min-h-screen bg-[#F7F6FC] dark:bg-[#0F0E17] text-[#151326] dark:text-[#F5F3FF] flex flex-col overflow-x-clip">
      <PublicHeader />

      <main className="flex-1">
        {/* Asymmetric Hero Split — full desktop presence, crisp mobile stack */}
        <section
          id="explore"
          className="max-w-6xl mx-auto px-5 pt-10 pb-14 sm:pt-16 sm:pb-20 scroll-mt-20"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Left Copy Column */}
            <div className="lg:col-span-7 space-y-6 text-center lg:text-left">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-violet-700 dark:text-violet-300">
                <WhisperLogo size={22} />
                <span>Anonymous whispers &amp; live party games</span>
              </div>

              <h1 className="font-display font-bold tracking-tight leading-[1.06] text-[clamp(2.4rem,5vw,3.9rem)] text-[#151326] dark:text-[#F5F3FF] [text-wrap:balance]">
                Say it quietly.{' '}
                <span className="hd-gradient-text">Hear it honest.</span>
              </h1>

              <p className="text-base sm:text-lg text-[#5B5672] dark:text-[#A6A0C2] max-w-xl mx-auto lg:mx-0 leading-relaxed">
                Get one personal link for anonymous whispers, turn replies into story cards, and host live Truth or Dare rooms with friends.
              </p>

              <div className="flex flex-wrap items-center justify-center lg:justify-start gap-3 pt-1">
                <Link
                  to={authReady && user ? '/dashboard' : '/signup'}
                  className="h-12 px-6 rounded-xl bg-gradient-to-r from-violet-600 to-pink-500 hover:brightness-105 text-white text-sm font-semibold inline-flex items-center gap-2 transition-all active:scale-[0.98] shadow-[0_12px_28px_-14px_rgba(124,58,237,0.7)] whitespace-nowrap"
                >
                  <span>{authReady && user ? 'Open App' : 'Get your Whisper Link'}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <PWAInstallButton
                  variant="subtle"
                  label="Install App"
                  className="h-12 px-5 rounded-xl bg-white dark:bg-[#171524] border border-[#E6E3F0] dark:border-[#2C2842] text-[#151326] dark:text-[#F5F3FF] hover:bg-[#F0EEF8] dark:hover:bg-[#201D31]"
                />
              </div>

              <p className="text-xs sm:text-sm text-[#6E6887] dark:text-[#968FB0] flex flex-wrap items-center justify-center lg:justify-start gap-x-2.5 gap-y-1">
                <span>Free to use</span>
                <span aria-hidden="true">·</span>
                <span>No sign-up needed to send</span>
                <span aria-hidden="true" className="hidden sm:inline">·</span>
                <span className="w-full sm:w-auto">Private inbox controls</span>
              </p>
            </div>

            {/* Right Interactive Whisper Story Card Showcase */}
            <div className="lg:col-span-5 flex flex-col items-center">
              <div
                className={`w-full max-w-[360px] rounded-[2rem] bg-gradient-to-br ${activePreview.gradient} p-6 sm:p-7 text-white shadow-[0_26px_60px_-24px_rgba(109,40,217,0.58)] transition-all duration-300`}
              >
                <div className="flex items-center justify-between gap-2 mb-5">
                  <div className="flex items-center gap-2">
                    <WhisperLogo size={26} />
                    <span className="font-display text-sm font-bold tracking-tight text-white">
                      Whisper
                    </span>
                  </div>
                  <span className="font-mono text-xs text-white/80">
                    @{activePreview.handle}
                  </span>
                </div>

                {/* Incoming anonymous whisper */}
                <div className="rounded-2xl bg-white text-[#151326] p-4 shadow-md">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-violet-600 mb-1.5">
                    Anonymous whisper
                  </p>
                  <p className="font-display text-base sm:text-lg font-bold leading-snug">
                    &ldquo;{activePreview.whisper}&rdquo;
                  </p>
                </div>

                {/* Reply bubble */}
                <div className="mt-3 rounded-2xl bg-white/16 border border-white/25 backdrop-blur-xs p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-white/80 mb-1">
                    {activePreview.handle} replied
                  </p>
                  <p className="text-sm sm:text-[15px] font-medium text-white leading-snug">
                    &ldquo;{activePreview.reply}&rdquo;
                  </p>
                </div>

                <div className="mt-5 flex items-center justify-between gap-3">
                  <span className="font-mono text-xs text-white/90 truncate">
                    whisper.app/{activePreview.handle}
                  </span>
                  <Link
                    to={authReady && user ? '/dashboard' : '/signup'}
                    className="h-8 px-3.5 rounded-lg bg-white text-violet-700 text-xs font-bold inline-flex items-center gap-1 hover:bg-white/90 transition-colors whitespace-nowrap shrink-0"
                  >
                    <span>Try it</span>
                    <ArrowRight className="h-3 w-3" aria-hidden="true" />
                  </Link>
                </div>
              </div>

              {/* Interactive Card Color Swatch Switcher */}
              <div className="mt-4 flex items-center gap-3">
                <span className="text-xs font-medium text-[#6E6887] dark:text-[#968FB0]">
                  Preview theme
                </span>
                <div className="flex items-center gap-2" role="group" aria-label="Preview card theme">
                  {PREVIEW_PALETTES.map((palette) => {
                    const selected = palette.id === activePreview.id;
                    return (
                      <button
                        key={palette.id}
                        type="button"
                        aria-label={`${palette.label} theme`}
                        aria-pressed={selected}
                        onClick={() => setActivePreviewId(palette.id)}
                        className={`h-7 w-7 rounded-full ${palette.swatch} transition-transform ${
                          selected
                            ? 'ring-2 ring-offset-2 ring-violet-600 dark:ring-offset-[#0F0E17] scale-110'
                            : 'opacity-75 hover:opacity-100'
                        }`}
                      />
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Asymmetric Capabilities Bento */}
        <section id="games" className="max-w-6xl mx-auto px-5 pb-14 sm:pb-16 scroll-mt-20 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#151326] dark:text-[#F5F3FF]">
                Made for real conversations
              </h2>
              <p className="mt-1 text-sm sm:text-base text-[#5B5672] dark:text-[#A6A0C2]">
                Honest anonymous messages and live multiplayer games in one bright space.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
            {/* Marquee 2-col card: Anonymous Whispers */}
            <div className="md:col-span-2 rounded-3xl bg-white dark:bg-[#171524] border border-[#E6E3F0] dark:border-[#2C2842] p-6 sm:p-8 flex flex-col justify-between gap-6">
              <div className="space-y-3 max-w-lg">
                <div className="h-11 w-11 rounded-xl bg-sky-100 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300 inline-flex items-center justify-center">
                  <Send className="h-5 w-5" aria-hidden="true" />
                </div>
                <h3 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[#151326] dark:text-[#F5F3FF]">
                  Anonymous Whispers &amp; Story Cards
                </h3>
                <p className="text-sm sm:text-base text-[#5B5672] dark:text-[#A6A0C2] leading-relaxed">
                  Share your link once. Read every whisper privately in your Inbox, filter out unwanted words, and share replies as vibrant cards with your link attached automatically.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-[#EFEAF8] dark:border-[#25203A]">
                <Link
                  to="/nathan"
                  className="text-sm font-semibold text-violet-700 dark:text-violet-300 hover:underline inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <span>Send a sample whisper</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <span aria-hidden="true" className="text-[#C8C2DA] dark:text-[#3A3356]">·</span>
                <Link
                  to="/safety"
                  className="text-sm font-medium text-[#5B5672] dark:text-[#A6A0C2] hover:text-[#151326] dark:hover:text-[#F5F3FF] inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  <span>Safety controls</span>
                </Link>
              </div>
            </div>

            {/* Secondary vibrant card: Truth or Dare */}
            <div className="rounded-3xl bg-gradient-to-br from-violet-600 via-fuchsia-600 to-pink-500 text-white p-6 sm:p-7 flex flex-col justify-between gap-6 shadow-[0_18px_40px_-22px_rgba(219,39,119,0.55)]">
              <div className="space-y-3">
                <div className="h-11 w-11 rounded-xl bg-white/18 border border-white/25 text-white inline-flex items-center justify-center">
                  <Gamepad2 className="h-5 w-5" aria-hidden="true" />
                </div>
                <h3 className="font-display text-xl sm:text-2xl font-bold tracking-tight">
                  Truth or Dare
                </h3>
                <p className="text-sm text-white/90 leading-relaxed">
                  Open a live Circle room, invite friends by link or code, and spin the bottle in real time.
                </p>
              </div>
              <Link
                to="/circles/new"
                className="h-11 px-4 rounded-xl bg-white text-violet-700 hover:bg-white/92 text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
              >
                <span>Start a room</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </section>

        {/* How It Works — Clean Editorial Strip */}
        <section
          id="how-it-works"
          className="border-y border-[#E6E3F0] dark:border-[#2C2842] bg-white/65 dark:bg-[#131120]/70 py-14 sm:py-16 scroll-mt-20"
        >
          <div className="max-w-6xl mx-auto px-5 space-y-8">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#151326] dark:text-[#F5F3FF]">
              How Whisper works
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              {HOW_IT_WORKS.map(({ step, title, body, icon: Icon }) => (
                <div key={step} className="space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-mono text-sm font-semibold tabular-nums text-violet-600 dark:text-violet-400">
                      {step}.
                    </span>
                    <Icon className="h-4 w-4 text-[#8C86A3] dark:text-[#7E769B]" aria-hidden="true" />
                  </div>
                  <h3 className="font-display text-lg font-bold text-[#151326] dark:text-[#F5F3FF]">
                    {title}
                  </h3>
                  <p className="text-sm text-[#5B5672] dark:text-[#A6A0C2] leading-relaxed">
                    {body}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <div className="max-w-6xl mx-auto px-5 py-14 sm:py-16 space-y-8">
          {/* Join a Live Circle */}
          <section id="circles" className="scroll-mt-20">
            <div className="rounded-3xl bg-white dark:bg-[#171524] border border-[#E6E3F0] dark:border-[#2C2842] p-6 flex flex-col md:flex-row md:items-center justify-between gap-5">
              <div className="flex items-center gap-4 min-w-0">
                <div className="h-12 w-12 rounded-2xl bg-sky-100 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300 flex items-center justify-center shrink-0">
                  <Orbit className="h-6 w-6" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-display text-lg font-bold text-[#151326] dark:text-[#F5F3FF]">
                    Have a Circle room code?
                  </h2>
                  <p className="text-sm text-[#5B5672] dark:text-[#A6A0C2]">
                    Jump straight into a friend&rsquo;s live Truth or Dare room.
                  </p>
                </div>
              </div>

              <form onSubmit={handleJoinCircle} className="flex gap-2 w-full md:w-auto">
                <label className="relative flex-1 sm:w-48">
                  <span className="sr-only">Room code</span>
                  <KeyRound className="h-4 w-4 text-[#8C86A3] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={roomCode}
                    onChange={(e) => setRoomCode(normalizeRoomCode(e.target.value))}
                    placeholder="Room code"
                    maxLength={12}
                    className="w-full h-11 pl-9 pr-3 rounded-xl bg-[#F7F6FC] dark:bg-[#0F0E17] border border-[#E6E3F0] dark:border-[#2C2842] text-[#151326] dark:text-[#F5F3FF] placeholder:text-[#8C86A3] font-mono text-sm uppercase tracking-wider focus:border-violet-500 focus:outline-none"
                  />
                </label>
                <button
                  type="submit"
                  disabled={roomCode.trim().length < 4}
                  className="h-11 px-5 rounded-xl bg-violet-600 hover:bg-violet-700 disabled:bg-[#E6E3F0] dark:disabled:bg-[#242136] disabled:text-[#8C86A3] disabled:cursor-not-allowed text-white text-sm font-semibold whitespace-nowrap transition-colors"
                >
                  Join room
                </button>
              </form>
            </div>
          </section>

          {/* Install App */}
          <AppInstallShowcase />

          {/* Direct Feedback Invitation */}
          <section className="rounded-3xl bg-white dark:bg-[#171524] border border-[#E6E3F0] dark:border-[#2C2842] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="h-11 w-11 rounded-2xl bg-pink-100 text-pink-600 dark:bg-pink-500/15 dark:text-pink-300 flex items-center justify-center shrink-0">
                <MessageSquareHeart className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h2 className="font-display text-base sm:text-lg font-bold text-[#151326] dark:text-[#F5F3FF]">
                  Got feedback or an idea?
                </h2>
                <p className="text-sm text-[#5B5672] dark:text-[#A6A0C2]">
                  Send a message directly to the Whisper team in real time.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => openFeedbackModal('general')}
              className="h-10 px-4 rounded-xl border border-pink-300 dark:border-pink-500/35 bg-pink-50 dark:bg-pink-500/12 hover:bg-pink-100 dark:hover:bg-pink-500/20 text-pink-700 dark:text-pink-300 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0"
            >
              <MessageSquareHeart className="h-4 w-4" aria-hidden="true" />
              <span>Send feedback</span>
            </button>
          </section>
        </div>
      </main>

      <footer className="border-t border-[#E6E3F0] dark:border-[#2C2842] py-7">
        <div className="max-w-6xl mx-auto px-5 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#5B5672] dark:text-[#A6A0C2]">
          <div className="flex items-center gap-2">
            <WhisperLogo size={20} />
            <span>© {new Date().getFullYear()} Whisper</span>
          </div>
          <div className="flex items-center gap-5">
            <Link to="/circles" className="hover:text-[#151326] dark:hover:text-[#F5F3FF] transition-colors">
              Circles
            </Link>
            <Link to="/safety" className="hover:text-[#151326] dark:hover:text-[#F5F3FF] transition-colors">
              Safety
            </Link>
            <button
              type="button"
              onClick={() => openFeedbackModal('general')}
              className="hover:text-[#151326] dark:hover:text-[#F5F3FF] transition-colors"
            >
              Send feedback
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
