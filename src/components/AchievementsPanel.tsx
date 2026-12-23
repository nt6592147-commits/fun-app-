import { useEffect, useState } from 'react';
import { Award, Flame, Lock } from 'lucide-react';
import type { MonthlyGameId } from '../config/monthlyGames';
import { useFeatureFlags } from '../contexts/FeatureFlagsContext';
import { fetchUserProgress } from '../services/gamesService';
import type { UserAchievement, UserStreak } from '../types/games';
import { ACHIEVEMENT_CATALOG } from '../utils/games';

const ACHIEVEMENT_GAME_GATE: Record<string, MonthlyGameId | undefined> = {
  hot_seat_regular: 'hot_seat',
  quiz_master: 'quiz',
  daily_player: 'daily_drop',
  mystery_hunter: 'guess_who',
};

export function AchievementsPanel() {
  const { isEnabled } = useFeatureFlags();
  const [streak, setStreak] = useState<UserStreak | null>(null);
  const [unlocked, setUnlocked] = useState<UserAchievement[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetchUserProgress()
      .then((res) => {
        if (!active) return;
        setStreak(res.streak);
        setUnlocked(res.achievements);
      })
      .catch(() => {
        // Non-blocking if migration 0007 is not yet applied
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const unlockedKeys = new Set(unlocked.map((a) => a.badgeKey));

  return (
    <section className="rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold inline-flex items-center gap-2">
            <Award className="h-5 w-5 text-violet-600 dark:text-violet-400" aria-hidden="true" />
            <span>Streaks &amp; Achievements</span>
          </h2>
          <p className="mt-1 text-sm text-[#5C5570] dark:text-[#A69EC0]">
            Earned through Truth or Dare and messages.
          </p>
        </div>

        <div className="flex items-center gap-5 text-right">
          <div>
            <p className="text-xs text-[#5C5570] dark:text-[#A69EC0]">Streak</p>
            <p className="font-display text-2xl font-bold tabular-nums inline-flex items-center gap-1 text-violet-700 dark:text-violet-300">
              <Flame className="h-5 w-5 text-amber-500" aria-hidden="true" />
              {streak?.currentStreak || 0}d
            </p>
          </div>
          <div>
            <p className="text-xs text-[#5C5570] dark:text-[#A69EC0]">Best</p>
            <p className="font-display text-2xl font-bold tabular-nums">
              {streak?.longestStreak || 0}d
            </p>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="h-24 rounded-2xl bg-[#F5F2FB] dark:bg-[#1D182C] animate-pulse" />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {ACHIEVEMENT_CATALOG.filter((def) => {
            const gate = ACHIEVEMENT_GAME_GATE[def.badgeKey];
            return !gate || isEnabled(gate);
          }).map((def) => {
            const isUnlocked = unlockedKeys.has(def.badgeKey);
            const currentVal = streak ? streak[def.metric] || 0 : 0;
            const pct = Math.min(100, Math.round((currentVal / def.goal) * 100));
            return (
              <div
                key={def.badgeKey}
                className={`rounded-2xl border p-4 space-y-2 ${
                  isUnlocked
                    ? 'border-violet-300 dark:border-violet-700 bg-violet-50/70 dark:bg-violet-950/35'
                    : 'border-[#E7E2F2] dark:border-[#2A2440] bg-[#FAF9FC] dark:bg-[#110E1A]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-bold text-[#141122] dark:text-[#F4F2FA]">{def.title}</p>
                  {isUnlocked ? (
                    <Award className="h-4 w-4 text-violet-600 dark:text-violet-400 shrink-0" aria-hidden="true" />
                  ) : (
                    <Lock className="h-4 w-4 text-[#8E86A3] shrink-0" aria-hidden="true" />
                  )}
                </div>
                <p className="text-xs text-[#5C5570] dark:text-[#A69EC0]">{def.description}</p>
                {def.unlockedTheme && (
                  <p className="text-xs font-medium text-violet-700 dark:text-violet-300">
                    Unlocks {def.unlockedTheme} theme
                  </p>
                )}
                <div className="pt-1 space-y-1">
                  <div className="h-2 rounded-full bg-[#EAE4F5] dark:bg-[#231D36] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-violet-600 transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <p className="text-[11px] font-mono tabular-nums text-[#5C5570] dark:text-[#A69EC0]">
                    {Math.min(currentVal, def.goal)}/{def.goal}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
