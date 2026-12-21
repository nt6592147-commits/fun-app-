import { Crown } from 'lucide-react';
import type { CircleMember } from '../types/circles';

interface SpinBottleStageProps {
  players: CircleMember[];
  bottleAngle: number;
  selectedMemberId: string | null;
  questionerMemberId?: string | null;
  turnSpinnerMemberId?: string | null;
  isSpinning: boolean;
  canSpin: boolean;
  onSpin: () => void;
  previewOnly?: boolean;
  minSeats?: number;
}

function getSeatCoords(index: number, count: number, radiusPct: number) {
  const angleDeg = (index / count) * 360 - 90;
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: 50 + radiusPct * Math.cos(rad),
    y: 50 + radiusPct * Math.sin(rad),
  };
}

export function SpinBottleStage({
  players,
  bottleAngle,
  selectedMemberId,
  questionerMemberId = null,
  turnSpinnerMemberId = null,
  isSpinning,
  canSpin,
  onSpin,
  previewOnly = false,
  minSeats = 0,
}: SpinBottleStageProps) {
  const slotCount = Math.max(players.length, minSeats, 1);
  const radiusPct = slotCount <= 4 ? 38 : slotCount <= 8 ? 41 : 43;

  const selectedIndex = selectedMemberId ? players.findIndex((p) => p.id === selectedMemberId) : -1;
  const questionerIndex = questionerMemberId
    ? players.findIndex((p) => p.id === questionerMemberId)
    : -1;

  const showPairingLine =
    !previewOnly &&
    !isSpinning &&
    selectedIndex >= 0 &&
    questionerIndex >= 0 &&
    selectedIndex !== questionerIndex;

  const selectedCoords = selectedIndex >= 0 ? getSeatCoords(selectedIndex, slotCount, radiusPct) : null;
  const questionerCoords = questionerIndex >= 0 ? getSeatCoords(questionerIndex, slotCount, radiusPct) : null;

  return (
    <div className="space-y-3">
      <div className="relative mx-auto w-full max-w-[360px] sm:max-w-[420px] aspect-square select-none">
        {/* Circular table & inner bottle mat */}
        <div className="absolute inset-[10%] rounded-full border border-violet-500/25 bg-radial from-violet-600/18 via-fuchsia-600/5 to-transparent" />
        <div className="absolute inset-[26%] rounded-full border border-dashed border-pink-500/20" />

        {/* Dashed line connecting Questioner (spinner) -> Selected (bottle tip) */}
        {showPairingLine && selectedCoords && questionerCoords && (
          <svg
            viewBox="0 0 100 100"
            className="absolute inset-0 h-full w-full pointer-events-none z-0"
            aria-hidden="true"
          >
            <line
              x1={questionerCoords.x}
              y1={questionerCoords.y}
              x2={selectedCoords.x}
              y2={selectedCoords.y}
              stroke="url(#hdPairGrad)"
              strokeWidth="0.9"
              strokeDasharray="2.2 2.2"
              opacity="0.7"
            />
            <defs>
              <linearGradient id="hdPairGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#38BDF8" />
                <stop offset="100%" stopColor="#F472B6" />
              </linearGradient>
            </defs>
          </svg>
        )}

        {/* Seats around the circle (real players + optional empty lobby placeholders) */}
        {Array.from({ length: slotCount }).map((_, index) => {
          const player = players[index];
          const { x, y } = getSeatCoords(index, slotCount, radiusPct);

          if (!player) {
            return (
              <div
                key={`empty-${index}`}
                style={{ left: `${x}%`, top: `${y}%`, transform: 'translate(-50%, -50%)' }}
                className="absolute z-10 flex flex-col items-center gap-1 opacity-55"
              >
                <div className="h-12 w-12 sm:h-14 sm:w-14 rounded-full border-2 border-dashed border-[#3B3058] bg-[#0D0A16] flex items-center justify-center text-xs font-mono text-[#8F84AA]">
                  +{index + 1}
                </div>
                <span className="text-[10px] font-medium text-[#8F84AA]">Open</span>
              </div>
            );
          }

          const isSelected = !previewOnly && !isSpinning && player.id === selectedMemberId;
          const isQuestioner = !previewOnly && !isSpinning && player.id === questionerMemberId && !isSelected;
          const isSpinner =
            !previewOnly &&
            !isSpinning &&
            player.id === turnSpinnerMemberId &&
            !isSelected &&
            !isQuestioner;

          const roleBadge = isSelected
            ? { text: 'Selected', cls: 'bg-pink-500 text-white' }
            : isQuestioner
              ? { text: 'Questioner', cls: 'bg-sky-500 text-[#07131D]' }
              : isSpinner
                ? { text: 'Spinner', cls: 'bg-amber-400 text-[#140E02]' }
                : null;

          const ringClass = isSelected
            ? 'border-pink-400 bg-gradient-to-br from-violet-600 to-pink-500 shadow-lg shadow-pink-500/35 scale-110'
            : isQuestioner
              ? 'border-sky-400 bg-[#112033] shadow-md shadow-sky-500/25 scale-105'
              : isSpinner
                ? 'border-amber-400 bg-[#231B0E] shadow-md shadow-amber-400/20'
                : 'border-[#32274B] bg-[#171224]';

          return (
            <div
              key={player.id}
              style={{ left: `${x}%`, top: `${y}%`, transform: 'translate(-50%, -50%)' }}
              className="absolute z-10 flex flex-col items-center gap-1 transition-all duration-300"
            >
              <div
                className={`relative h-12 w-12 sm:h-14 sm:w-14 rounded-full flex items-center justify-center text-xl sm:text-2xl border-2 transition-all duration-300 ${ringClass}`}
              >
                {player.avatarUrl ? (
                  <img
                    src={player.avatarUrl}
                    alt={player.displayName}
                    className="h-full w-full rounded-full object-cover"
                  />
                ) : (
                  <span aria-hidden="true">{player.avatarEmoji}</span>
                )}
                {player.role === 'host' && (
                  <span
                    aria-label="Host"
                    title="Host"
                    className="absolute -top-2 -right-1 h-5 w-5 rounded-full bg-amber-400 text-[#120D21] flex items-center justify-center shadow-xs"
                  >
                    <Crown className="h-3 w-3" />
                  </span>
                )}
              </div>

              <span
                className={`text-[11px] sm:text-xs font-semibold max-w-[76px] truncate px-1.5 py-0.5 rounded-md ${
                  isSelected
                    ? 'bg-pink-500/20 text-pink-200'
                    : isQuestioner
                      ? 'bg-sky-500/20 text-sky-200'
                      : isSpinner
                        ? 'bg-amber-400/20 text-amber-200'
                        : 'text-[#C0B6DA]'
                }`}
              >
                {player.displayName}
              </span>

              {roleBadge && (
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full leading-none tracking-wide ${roleBadge.cls}`}
                >
                  {roleBadge.text}
                </span>
              )}
            </div>
          );
        })}

        {/* Synchronized SVG Glass Bottle */}
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-10">
          <div
            style={{
              transform: `rotate(${bottleAngle}deg)`,
              transition: isSpinning
                ? 'transform 2800ms cubic-bezier(0.14, 0.85, 0.2, 1)'
                : 'transform 1600ms cubic-bezier(0.18, 0.82, 0.22, 1)',
              willChange: 'transform',
            }}
            className="h-36 w-36 sm:h-40 sm:w-40 flex items-center justify-center"
          >
            <svg
              viewBox="0 0 120 120"
              className="h-full w-full drop-shadow-[0_0_24px_rgba(168,85,247,0.45)]"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="hdBottleGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#F472B6" />
                  <stop offset="45%" stopColor="#A855F7" />
                  <stop offset="100%" stopColor="#38BDF8" />
                </linearGradient>
                <linearGradient id="hdBottleShine" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.65" />
                  <stop offset="40%" stopColor="#FFFFFF" stopOpacity="0.08" />
                  <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
                </linearGradient>
              </defs>
              {/* Tip arrow pointing strictly UP (0 deg = Selected player) */}
              <polygon points="60,1 55,9 65,9" fill="#F472B6" />
              {/* Cap */}
              <rect x="53" y="9" width="14" height="6" rx="2.5" fill="#EC4899" />
              {/* Bottle body */}
              <path
                d="M54 15 L66 15 L66 36 C66 43 76 48 76 62 L76 92 C76 101 69 108 60 108 C51 108 44 101 44 92 L44 62 C44 48 54 43 54 36 Z"
                fill="url(#hdBottleGrad)"
                stroke="#E9D5FF"
                strokeWidth="1.8"
              />
              {/* Inner highlight */}
              <path
                d="M56 18 L59 18 L59 38 C59 44 50 49 50 62 L50 92 C50 96 52 100 54 102 C48 99 46 95 46 90 L46 62 C46 49 56 44 56 38 Z"
                fill="url(#hdBottleShine)"
              />
              {/* Base marker */}
              <circle cx="60" cy="113" r="4" fill="#38BDF8" stroke="#E0F2FE" strokeWidth="1.2" />
            </svg>
          </div>
        </div>

        {/* Center Spin trigger (hidden in lobby preview; enabled ONLY for the designated spinner) */}
        {!previewOnly && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-20">
            <button
              type="button"
              disabled={!canSpin || isSpinning}
              onClick={onSpin}
              className="pointer-events-auto h-14 min-w-[92px] px-5 rounded-full bg-[#090710]/92 hover:bg-[#161028] border border-violet-400/55 text-white text-sm font-bold tracking-wide shadow-lg disabled:opacity-45 disabled:cursor-not-allowed transition-transform active:scale-95"
            >
              {isSpinning ? 'Spinning...' : canSpin ? 'Spin' : 'Locked'}
            </button>
          </div>
        )}
      </div>

      {/* Compact color legend so roles are always unmistakable */}
      {!previewOnly && (
        <div className="flex items-center justify-center gap-4 text-[11px] font-semibold text-[#C0B6DA] flex-wrap">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-400" aria-hidden="true" />
            Spinner
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-sky-400" aria-hidden="true" />
            Questioner
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-pink-500" aria-hidden="true" />
            Selected
          </span>
        </div>
      )}
    </div>
  );
}
