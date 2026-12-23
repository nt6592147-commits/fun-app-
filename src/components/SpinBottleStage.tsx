import { Crown, UserPlus } from 'lucide-react';
import type { CircleMember } from '../types/circles';
import type { CircleRoundStage } from '../utils/circles';

interface SpinBottleStageProps {
  players: CircleMember[];
  bottleAngle: number;
  selectedMemberId: string | null;
  questionerMemberId?: string | null;
  turnSpinnerMemberId?: string | null;
  roundStage?: CircleRoundStage;
  selectedChoice?: 'truth' | 'dare' | 'ai_surprise' | 'group' | null;
  isSpinning: boolean;
  canSpin: boolean;
  onSpin: () => void;
  previewOnly?: boolean;
  minSeats?: number;
  onInviteSeat?: (seatNumber: number) => void;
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
  roundStage = 'none',
  selectedChoice = null,
  isSpinning,
  canSpin,
  onSpin,
  previewOnly = false,
  minSeats = 0,
  onInviteSeat,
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
      <div className="relative mx-auto w-full max-w-[360px] sm:max-w-[430px] aspect-square select-none">
        {/* Vibrant Virtual Circular Table */}
        <div className="absolute inset-[7%] rounded-full border-2 border-violet-300/60 dark:border-violet-400/30 bg-gradient-to-br from-violet-100 via-fuchsia-50 to-sky-100 dark:from-[#211938] dark:via-[#1C1430] dark:to-[#132138] shadow-[inset_0_2px_24px_rgba(124,58,237,0.12),0_18px_45px_-22px_rgba(124,58,237,0.35)]" />
        <div className="absolute inset-[19%] rounded-full border border-dashed border-violet-400/40 dark:border-pink-400/25 bg-white/55 dark:bg-[#100B1C]/45" />
        <div className="absolute inset-[34%] rounded-full bg-gradient-to-br from-violet-500/12 to-pink-500/12 dark:from-violet-500/15 dark:to-pink-500/15 border border-violet-300/45 dark:border-violet-400/20" />

        {/* Animated dashed line connecting Questioner <-> Selected */}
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
              strokeWidth="1.2"
              strokeDasharray="2.4 2.2"
              opacity="0.9"
              className={
                roundStage === 'awaiting_question'
                  ? 'animate-hd-dash-reverse'
                  : 'animate-hd-dash-forward'
              }
            />
            <defs>
              <linearGradient id="hdPairGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#0EA5E9" />
                <stop
                  offset="100%"
                  stopColor={
                    selectedChoice === 'truth'
                      ? '#7C3AED'
                      : selectedChoice === 'dare'
                        ? '#EC4899'
                        : '#EC4899'
                  }
                />
              </linearGradient>
            </defs>
          </svg>
        )}

        {/* Seats around the virtual table (real players + clickable empty seats) */}
        {Array.from({ length: slotCount }).map((_, index) => {
          const player = players[index];
          const { x, y } = getSeatCoords(index, slotCount, radiusPct);

          if (!player) {
            const seatNumber = index + 1;
            if (onInviteSeat) {
              return (
                <button
                  key={`empty-${index}`}
                  type="button"
                  onClick={() => onInviteSeat(seatNumber)}
                  aria-label={`Invite a friend to seat ${seatNumber}`}
                  style={{ left: `${x}%`, top: `${y}%`, transform: 'translate(-50%, -50%)' }}
                  className="group absolute z-10 flex flex-col items-center gap-1 focus:outline-none"
                >
                  <span className="h-12 w-12 sm:h-14 sm:w-14 rounded-full border-2 border-dashed border-violet-400/70 dark:border-violet-400/50 bg-white/85 dark:bg-[#19132A]/85 group-hover:border-pink-500 group-hover:bg-pink-50 dark:group-hover:bg-pink-500/15 group-hover:scale-105 flex items-center justify-center text-violet-600 dark:text-violet-300 group-hover:text-pink-600 dark:group-hover:text-pink-300 shadow-xs transition-all">
                    <UserPlus className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden="true" />
                  </span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/90 dark:bg-[#1F1833] text-violet-700 dark:text-violet-200 border border-violet-200 dark:border-violet-500/30 group-hover:border-pink-400 transition-colors">
                    Invite
                  </span>
                </button>
              );
            }

            return (
              <div
                key={`empty-${index}`}
                style={{ left: `${x}%`, top: `${y}%`, transform: 'translate(-50%, -50%)' }}
                className="absolute z-10 flex flex-col items-center gap-1 opacity-65"
              >
                <div className="h-12 w-12 sm:h-14 sm:w-14 rounded-full border-2 border-dashed border-violet-300 dark:border-[#3B3058] bg-white/60 dark:bg-[#0D0A16] flex items-center justify-center text-xs font-mono text-[#766D8E] dark:text-[#8F84AA]">
                  +{seatNumber}
                </div>
                <span className="text-[10px] font-medium text-[#766D8E] dark:text-[#8F84AA]">Open</span>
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

          const isActiveTurn =
            (isSpinner && (roundStage === 'none' || roundStage === 'finished')) ||
            (isSelected && (roundStage === 'awaiting_selection' || roundStage === 'active_challenge')) ||
            (isQuestioner && roundStage === 'awaiting_question');

          const pulseColor = isQuestioner
            ? 'border-sky-400'
            : isSpinner
              ? 'border-amber-400'
              : selectedChoice === 'truth'
                ? 'border-violet-500'
                : 'border-pink-500';

          const selectedBadge =
            roundStage === 'awaiting_selection'
              ? { key: 'choosing', text: 'Choosing', cls: 'bg-pink-500 text-white', live: true }
              : selectedChoice === 'truth'
                ? { key: 'truth', text: 'Truth', cls: 'bg-violet-600 text-white', live: roundStage === 'active_challenge' }
                : selectedChoice === 'dare'
                  ? { key: 'dare', text: 'Dare', cls: 'bg-pink-500 text-white', live: roundStage === 'active_challenge' }
                  : selectedChoice === 'ai_surprise'
                    ? { key: 'surprise', text: 'Surprise', cls: 'bg-violet-600 text-white', live: roundStage === 'active_challenge' }
                    : { key: 'selected', text: 'Selected', cls: 'bg-pink-500 text-white', live: false };

          const questionerBadge =
            roundStage === 'awaiting_question'
              ? { key: 'asking', text: 'Asking', cls: 'bg-sky-500 text-white', live: true }
              : { key: 'questioner', text: 'Questioner', cls: 'bg-sky-500 text-white', live: false };

          const roleBadge = isSelected
            ? selectedBadge
            : isQuestioner
              ? questionerBadge
              : isSpinner
                ? { key: 'spinner', text: 'Spinner', cls: 'bg-amber-400 text-[#1F1602]', live: isActiveTurn }
                : null;

          const ringClass = isSelected
            ? selectedChoice === 'truth'
              ? 'border-violet-500 bg-violet-100 dark:bg-violet-600/35 shadow-lg shadow-violet-500/25 scale-110'
              : 'border-pink-500 bg-gradient-to-br from-violet-600 to-pink-500 text-white shadow-lg shadow-pink-500/30 scale-110'
            : isQuestioner
              ? 'border-sky-400 bg-sky-50 dark:bg-[#12263C] shadow-lg shadow-sky-500/25 scale-105'
              : isSpinner
                ? 'border-amber-400 bg-amber-50 dark:bg-[#231B0E] shadow-md shadow-amber-400/25 scale-105'
                : 'border-white dark:border-[#2E2E36] bg-white dark:bg-[#1C172C] shadow-sm';

          return (
            <div
              key={player.id}
              style={{ left: `${x}%`, top: `${y}%`, transform: 'translate(-50%, -50%)' }}
              className="absolute z-10 flex flex-col items-center gap-1 transition-all duration-300"
            >
              <div className="relative flex items-center justify-center">
                {isActiveTurn && (
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute inset-0 rounded-full border-2 ${pulseColor} animate-hd-turn-pulse`}
                  />
                )}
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
                      className="absolute -top-2 -right-1 h-5 w-5 rounded-full bg-amber-400 text-[#1F1602] flex items-center justify-center shadow-sm ring-2 ring-white dark:ring-[#161321]"
                    >
                      <Crown className="h-3 w-3" />
                    </span>
                  )}
                </div>
              </div>

              <span
                className={`text-[11px] sm:text-xs font-bold max-w-[82px] truncate px-2 py-0.5 rounded-full transition-colors duration-300 shadow-xs ${
                  isSelected
                    ? selectedChoice === 'truth'
                      ? 'bg-violet-600/15 dark:bg-violet-500/25 text-violet-800 dark:text-violet-100'
                      : 'bg-pink-500/15 dark:bg-pink-500/25 text-pink-800 dark:text-pink-100'
                    : isQuestioner
                      ? 'bg-sky-500/15 dark:bg-sky-500/25 text-sky-800 dark:text-sky-100'
                      : isSpinner
                        ? 'bg-amber-400/25 dark:bg-amber-400/20 text-amber-900 dark:text-amber-100'
                        : 'bg-white/85 dark:bg-[#1C172C]/90 text-[#1B1628] dark:text-[#E5E2EE]'
                }`}
              >
                {player.displayName}
              </span>

              {roleBadge && (
                <span
                  key={roleBadge.key}
                  className={`animate-hd-badge-pop inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full leading-none tracking-wide shadow-xs ${roleBadge.cls}`}
                >
                  {roleBadge.live && (
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 rounded-full bg-current animate-pulse"
                    />
                  )}
                  <span>{roleBadge.text}</span>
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
              className="h-full w-full drop-shadow-[0_6px_18px_rgba(124,58,237,0.38)]"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="hdBottleGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#F472B6" />
                  <stop offset="45%" stopColor="#8B5CF6" />
                  <stop offset="100%" stopColor="#0EA5E9" />
                </linearGradient>
                <linearGradient id="hdBottleShine" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.72" />
                  <stop offset="40%" stopColor="#FFFFFF" stopOpacity="0.1" />
                  <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
                </linearGradient>
              </defs>
              {/* Tip arrow pointing strictly UP (0 deg = Selected player) */}
              <polygon points="60,1 55,9 65,9" fill="#EC4899" />
              {/* Cap */}
              <rect x="53" y="9" width="14" height="6" rx="2.5" fill="#DB2777" />
              {/* Bottle body */}
              <path
                d="M54 15 L66 15 L66 36 C66 43 76 48 76 62 L76 92 C76 101 69 108 60 108 C51 108 44 101 44 92 L44 62 C44 48 54 43 54 36 Z"
                fill="url(#hdBottleGrad)"
                stroke="#FFFFFF"
                strokeWidth="1.8"
              />
              {/* Inner highlight */}
              <path
                d="M56 18 L59 18 L59 38 C59 44 50 49 50 62 L50 92 C50 96 52 100 54 102 C48 99 46 95 46 90 L46 62 C46 49 56 44 56 38 Z"
                fill="url(#hdBottleShine)"
              />
              {/* Base marker */}
              <circle cx="60" cy="113" r="4" fill="#0EA5E9" stroke="#E0F2FE" strokeWidth="1.2" />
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
              className="pointer-events-auto h-14 min-w-[94px] px-5 rounded-full bg-gradient-to-r from-violet-600 to-pink-500 hover:from-violet-500 hover:to-pink-400 border-2 border-white dark:border-[#161321] text-white text-sm font-extrabold tracking-wide shadow-lg disabled:opacity-45 disabled:grayscale disabled:cursor-not-allowed transition-all active:scale-95"
            >
              {isSpinning ? 'Spinning...' : canSpin ? 'Spin!' : 'Locked'}
            </button>
          </div>
        )}
      </div>

      {/* Compact color legend so roles are always unmistakable */}
      {!previewOnly && (
        <div className="flex items-center justify-center gap-4 text-[11px] font-semibold text-[#5F5872] dark:text-[#C0B6DA] flex-wrap">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-400" aria-hidden="true" />
            Spinner
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-sky-500" aria-hidden="true" />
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
