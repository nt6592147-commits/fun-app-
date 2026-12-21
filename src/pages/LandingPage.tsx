import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Brain,
  Flame,
  HelpCircle,
  KeyRound,
  Orbit,
  PenLine,
  Plus,
  Send,
  Sparkles,
  User,
  Zap,
} from 'lucide-react';
import { PlatformIntroModal } from '../components/PlatformIntroModal';
import { PublicHeader } from '../components/PublicHeader';
import { useAuth } from '../contexts/AuthContext';
import { normalizeRoomCode } from '../utils/circles';

const CONNECT_CARDS = [
  {
    title: 'Anonymous Drops',
    description: 'Send and receive anonymous messages.',
    action: 'Explore',
    to: '/nathan',
    icon: Send,
    iconTint: 'text-pink-300 bg-pink-500/15 border-pink-400/25',
  },
  {
    title: 'Personal Link',
    description: 'Share one link and collect replies.',
    action: 'Explore',
    to: '/signup',
    icon: User,
    iconTint: 'text-blue-300 bg-blue-500/15 border-blue-400/25',
  },
];

const PLAY_CARDS = [
  {
    title: 'Truth or Dare',
    description: 'Spin the bottle, ask Truth or Dare, and complete the challenge.',
    action: 'Play',
    to: '/circles/new',
    icon: Sparkles,
    iconTint: 'text-violet-300 bg-violet-500/15 border-violet-400/25',
  },
  {
    title: 'Hot Seat',
    description: 'One player answers questions from the group.',
    action: 'Play',
    to: '/games/hot-seat',
    icon: Flame,
    iconTint: 'text-pink-300 bg-pink-500/15 border-pink-400/25',
  },
  {
    title: 'This or That',
    description: 'Choose between two options and compare answers.',
    action: 'Play',
    to: '/games/this-or-that',
    icon: Zap,
    iconTint: 'text-blue-300 bg-blue-500/15 border-blue-400/25',
  },
  {
    title: 'Guess Who?',
    description: 'Guess which friend matches a statement or clue.',
    action: 'Play',
    to: '/inbox',
    icon: HelpCircle,
    iconTint: 'text-violet-300 bg-violet-500/15 border-violet-400/25',
  },
  {
    title: 'Complete the Sentence',
    description: 'Finish a sentence with your own answer.',
    action: 'Play',
    to: '/games/sentences',
    icon: PenLine,
    iconTint: 'text-blue-300 bg-blue-500/15 border-blue-400/25',
  },
  {
    title: 'Who Knows Me Better?',
    description: 'Find out which friend knows you best.',
    action: 'Play',
    to: '/games/quiz',
    icon: Brain,
    iconTint: 'text-pink-300 bg-pink-500/15 border-pink-400/25',
  },
];

export function LandingPage() {
  const { user, authReady } = useAuth();
  const navigate = useNavigate();
  const [roomCode, setRoomCode] = useState('');
  const [tourOpen, setTourOpen] = useState(false);

  const handleJoinCircle = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = normalizeRoomCode(roomCode);
    if (cleaned.length < 4) return;
    navigate(`/circles/${cleaned}`);
  };

  return (
    <div className="min-h-screen bg-[#07060B] text-[#F6F3FF] flex flex-col overflow-x-clip">
      <PublicHeader />
      <PlatformIntroModal autoOpen={false} forceOpen={tourOpen} onClose={() => setTourOpen(false)} />

      <main className="flex-1">
        {/* Compact Hero */}
        <section
          id="explore"
          className="relative max-w-6xl mx-auto px-5 pt-12 pb-10 sm:pt-16 sm:pb-12 scroll-mt-20"
        >
          <div className="pointer-events-none absolute -top-24 left-1/3 h-[340px] w-[460px] rounded-full bg-violet-600/18 blur-[120px]" />
          <div className="pointer-events-none absolute top-0 right-1/4 h-[260px] w-[320px] rounded-full bg-blue-600/12 blur-[110px]" />

          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            className="relative text-center max-w-4xl mx-auto"
          >
            <h1 className="font-display font-bold tracking-tight leading-[1.06] text-[clamp(2.3rem,5vw,3.85rem)] text-white">
              Connect. Play.{' '}
              <span className="whitespace-nowrap bg-gradient-to-r from-violet-400 via-blue-400 to-pink-400 bg-clip-text text-transparent">
                Have Fun.
              </span>
            </h1>

            <p className="mt-3.5 text-base sm:text-lg text-[#C0B6DA]">
              Send anonymous messages, play games, and have fun with friends.
            </p>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <Link
                to={authReady && user ? '/dashboard' : '/signup'}
                className="h-12 px-7 rounded-2xl bg-gradient-to-r from-violet-600 via-blue-600 to-pink-500 hover:opacity-95 text-white text-sm font-bold inline-flex items-center gap-2 transition-opacity whitespace-nowrap"
              >
                <span>{authReady && user ? 'Open App' : 'Get Started'}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                to="/circles/new"
                className="h-12 px-6 rounded-2xl border border-white/15 bg-white/5 hover:bg-white/10 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Create a Circle</span>
              </Link>
              <button
                type="button"
                onClick={() => setTourOpen(true)}
                className="h-12 px-5 rounded-2xl border border-white/10 text-[#C0B6DA] hover:text-white hover:bg-white/8 text-sm font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <HelpCircle className="h-4 w-4" aria-hidden="true" />
                <span>Quick Tour</span>
              </button>
            </div>
          </motion.div>
        </section>

        <div className="max-w-6xl mx-auto px-5 space-y-10 pb-16">
          {/* 1. CONNECT */}
          <section className="space-y-3">
            <div className="flex items-baseline justify-between gap-4">
              <h2 className="font-display text-xl font-bold text-white">Connect</h2>
              <span className="text-xs text-[#A89DC4]">Profile, links &amp; anonymous drops</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {CONNECT_CARDS.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.title}
                    to={item.to}
                    className="group rounded-2xl bg-[#110E1A] border border-white/10 hover:border-violet-400/50 p-5 flex items-center justify-between gap-4 transition-colors"
                  >
                    <div className="flex items-center gap-4 min-w-0">
                      <div
                        className={`h-11 w-11 rounded-xl border inline-flex items-center justify-center shrink-0 ${item.iconTint}`}
                      >
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-display text-base font-bold text-white">{item.title}</h3>
                        <p className="text-sm text-[#B4AACD] leading-snug">{item.description}</p>
                      </div>
                    </div>
                    <span className="text-sm font-semibold text-violet-300 group-hover:text-pink-300 inline-flex items-center gap-1 shrink-0">
                      {item.action}
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </span>
                  </Link>
                );
              })}
            </div>
          </section>

          {/* 2. PLAY */}
          <section id="games" className="space-y-3 scroll-mt-20">
            <div className="flex items-baseline justify-between gap-4">
              <h2 className="font-display text-xl font-bold text-white">Play</h2>
              <span className="text-xs text-[#A89DC4]">Quick games with friends</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {PLAY_CARDS.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.title}
                    to={item.to}
                    className="group rounded-2xl bg-[#110E1A] border border-white/10 hover:border-violet-400/50 p-5 flex flex-col justify-between gap-4 transition-colors"
                  >
                    <div className="space-y-3">
                      <div
                        className={`h-10 w-10 rounded-xl border inline-flex items-center justify-center ${item.iconTint}`}
                      >
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <div>
                        <h3 className="font-display text-base font-bold text-white">{item.title}</h3>
                        <p className="mt-1 text-sm text-[#B4AACD] leading-snug">{item.description}</p>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1 text-sm font-semibold text-violet-300 group-hover:text-pink-300">
                      {item.action}
                      <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                    </span>
                  </Link>
                );
              })}
            </div>
          </section>

          {/* 3. HANG OUT */}
          <section id="circles" className="space-y-3 scroll-mt-20">
            <div className="flex items-baseline justify-between gap-4">
              <h2 className="font-display text-xl font-bold text-white">Hang Out</h2>
              <span className="text-xs text-[#A89DC4]">HushDrop Circles</span>
            </div>
            <div className="rounded-2xl bg-[#110E1A] border border-white/10 p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-5">
              <div className="flex items-start gap-3.5 min-w-0">
                <div className="h-11 w-11 rounded-xl bg-gradient-to-br from-violet-600/25 via-blue-500/20 to-pink-500/25 border border-white/12 text-white flex items-center justify-center shrink-0">
                  <Orbit className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-display text-lg font-bold text-white">HushDrop Circles</h3>
                  <p className="text-sm text-[#B4AACD]">
                    Create a room, invite your friends, and play together.
                  </p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5 w-full md:w-auto">
                <form onSubmit={handleJoinCircle} className="flex gap-2 flex-1">
                  <label className="relative flex-1 sm:w-44">
                    <span className="sr-only">Room code</span>
                    <KeyRound className="h-4 w-4 text-white/50 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={roomCode}
                      onChange={(e) => setRoomCode(normalizeRoomCode(e.target.value))}
                      placeholder="Room code"
                      maxLength={12}
                      className="w-full h-11 pl-10 pr-3 rounded-xl bg-[#090710] border border-white/15 text-white placeholder:text-white/45 font-mono text-sm uppercase tracking-wider focus:border-violet-400 focus:outline-none"
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={roomCode.trim().length < 4}
                    className="h-11 px-4 rounded-xl bg-white text-[#120D21] hover:bg-violet-50 disabled:bg-white/10 disabled:text-white/40 disabled:cursor-not-allowed text-sm font-bold whitespace-nowrap transition-colors"
                  >
                    Join
                  </button>
                </form>
                <Link
                  to="/circles"
                  className="h-11 px-4 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-white text-sm font-semibold inline-flex items-center justify-center whitespace-nowrap"
                >
                  Explore
                </Link>
              </div>
            </div>
          </section>
        </div>
      </main>

      <footer className="border-t border-white/10 bg-[#0A0810] py-7">
        <div className="max-w-6xl mx-auto px-5 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-white/60">
          <p>© {new Date().getFullYear()} HushDrop</p>
          <div className="flex flex-wrap items-center justify-center gap-6">
            <Link to="/circles" className="hover:text-white transition-colors">
              Circles
            </Link>
            <Link to="/safety" className="hover:text-white transition-colors">
              Safety &amp; Privacy
            </Link>
            <Link to="/login" className="hover:text-white transition-colors">
              Sign In
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
