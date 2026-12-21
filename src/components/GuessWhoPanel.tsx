import { useEffect, useState, type FormEvent } from 'react';
import { Eye, HelpCircle, Lock, Sparkles } from 'lucide-react';
import { GameIntroCard } from './GameIntroCard';
import { fetchMessageGuesses, submitMessageGuess } from '../services/gamesService';
import type { GuessCategory, MessageGuess, MessageRevealStatus } from '../types/games';
import { GUESS_CATEGORIES } from '../utils/games';

interface GuessWhoPanelProps {
  messageId: string;
}

export function GuessWhoPanel({ messageId }: GuessWhoPanelProps) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<GuessCategory | null>(null);
  const [note, setNote] = useState('');
  const [guesses, setGuesses] = useState<MessageGuess[]>([]);
  const [reveal, setReveal] = useState<MessageRevealStatus>({ hasReveal: false });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    fetchMessageGuesses(messageId)
      .then((res) => {
        if (!active) return;
        setGuesses(res.guesses);
        setReveal(res.reveal);
      })
      .catch(() => {
        // Non-blocking if migration 0007 isn't applied yet
      });
    return () => {
      active = false;
    };
  }, [messageId]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await submitMessageGuess(messageId, selected, note.trim());
      setGuesses((prev) => [res.guess, ...prev]);
      setNote('');
      setSelected(null);
      setNotice(
        res.unlocked.length > 0
          ? `Guess saved! Badge unlocked: ${res.unlocked.join(', ')}`
          : 'Guess locked in!'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save your guess right now.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] p-6 space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold inline-flex items-center gap-2 text-[#141122] dark:text-[#F4F2FA]">
            <HelpCircle className="h-5 w-5 text-violet-600 dark:text-violet-400" aria-hidden="true" />
            <span>Guess Who?</span>
          </h2>
          <p className="mt-1 text-sm text-[#5C5570] dark:text-[#A69EC0]">
            Guess which friend matches a statement or clue.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="h-10 px-4 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-sm font-semibold whitespace-nowrap shrink-0 transition-colors"
        >
          {open ? 'Close' : 'Guess Who?'}
        </button>
      </div>

      <GameIntroCard
        introKey="guess_who"
        icon={<HelpCircle className="h-5 w-5" aria-hidden="true" />}
      />

      {/* Voluntary sender reveal status (if sender voluntarily revealed themselves) */}
      {reveal.hasReveal && (
        <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-800/60 p-4 space-y-1">
          <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1.5">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            <span>The sender voluntarily revealed themselves</span>
          </p>
          {reveal.revealedName && (
            <p className="font-display text-lg font-bold text-[#141122] dark:text-[#F4F2FA]">
              {reveal.revealedName}
            </p>
          )}
          {reveal.revealedHint && (
            <p className="text-sm text-[#5C5570] dark:text-[#C4BFE0]">{reveal.revealedHint}</p>
          )}
        </div>
      )}

      {open && (
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 pt-2 border-t border-[#EFEAF8] dark:border-[#241E38]">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {GUESS_CATEGORIES.map((cat) => {
              const active = selected === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelected(cat.id)}
                  className={`min-h-[54px] px-4 py-3 rounded-2xl border text-left transition-colors ${
                    active
                      ? 'border-violet-600 bg-violet-50 dark:bg-violet-950/45 text-violet-900 dark:text-violet-200'
                      : 'border-[#E7E2F2] dark:border-[#2A2440] hover:bg-[#F7F4FC] dark:hover:bg-[#1F1A2F]'
                  }`}
                >
                  <p className="text-sm font-semibold">
                    <span className="mr-1.5" aria-hidden="true">{cat.emoji}</span>
                    {cat.label}
                  </p>
                </button>
              );
            })}
          </div>

          <label className="block">
            <span className="text-xs font-semibold text-[#5C5570] dark:text-[#A69EC0]">
              Who is your suspect? (optional private note)
            </span>
            <input
              type="text"
              maxLength={120}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Definitely sounds like Sam..."
              className="mt-1.5 w-full h-11 rounded-xl border border-[#E7E2F2] dark:border-[#2A2440] bg-[#FAF9FC] dark:bg-[#0F0C18] px-3.5 text-sm focus:border-violet-600 focus:outline-none"
            />
          </label>

          <p className="text-xs text-[#5C5570] dark:text-[#A69EC0] inline-flex items-start gap-2">
            <Lock className="h-3.5 w-3.5 mt-0.5 shrink-0 text-violet-600 dark:text-violet-400" aria-hidden="true" />
            <span>
              Just for fun: HushDrop never reveals sender identity, IP addresses, or device info. A sender can only appear here if they voluntarily reveal themselves.
            </span>
          </p>

          {error && <p role="alert" className="text-sm font-medium text-rose-600 dark:text-rose-400">{error}</p>}
          {notice && <p className="text-sm font-medium text-emerald-700 dark:text-emerald-400">{notice}</p>}

          <button
            type="submit"
            disabled={!selected || busy}
            className="w-full h-12 rounded-2xl bg-violet-600 hover:bg-violet-700 disabled:opacity-50 text-white text-sm font-bold transition-colors"
          >
            {busy ? 'Saving guess...' : 'Submit my guess'}
          </button>
        </form>
      )}

      {guesses.length > 0 && (
        <div className="pt-3 border-t border-[#EFEAF8] dark:border-[#241E38] space-y-2">
          <p className="text-xs font-semibold text-[#5C5570] dark:text-[#A69EC0] inline-flex items-center gap-1.5">
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Your saved guesses</span>
          </p>
          <ul className="space-y-1.5">
            {guesses.map((g) => {
              const cat = GUESS_CATEGORIES.find((c) => c.id === g.guessCategory);
              return (
                <li
                  key={g.id}
                  className="text-sm rounded-xl bg-[#F5F2FB] dark:bg-[#1D182C] px-3.5 py-2.5 text-[#141122] dark:text-[#F4F2FA]"
                >
                  <span className="font-semibold">{cat ? `${cat.emoji} ${cat.label}` : g.guessCategory}</span>
                  {g.suspectNote && (
                    <span className="text-[#5C5570] dark:text-[#A69EC0]"> · {g.suspectNote}</span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
