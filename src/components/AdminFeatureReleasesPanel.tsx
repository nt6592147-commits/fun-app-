import { useEffect, useState } from 'react';
import { Loader2, Lock, Rocket } from 'lucide-react';
import { useFeatureFlags } from '../contexts/FeatureFlagsContext';
import {
  adminFetchFeatureFlags,
  adminToggleFeatureFlag,
  type FeatureFlagItem,
} from '../services/feedbackService';
import type { MonthlyGameId } from '../config/monthlyGames';

export function AdminFeatureReleasesPanel() {
  const { refreshFlags } = useFeatureFlags();
  const [features, setFeatures] = useState<FeatureFlagItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [migrationRequired, setMigrationRequired] = useState(false);
  const [busyId, setBusyId] = useState<MonthlyGameId | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    adminFetchFeatureFlags()
      .then((res) => {
        if (!active) return;
        setFeatures(res.features);
        setMigrationRequired(res.migrationRequired);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Could not load feature releases.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleToggle = async (item: FeatureFlagItem) => {
    setBusyId(item.id);
    setError('');
    setNotice('');
    try {
      const nextEnabled = !item.enabled;
      const updated = await adminToggleFeatureFlag(item.id, nextEnabled);
      setFeatures((prev) =>
        prev.map((f) =>
          f.id === item.id
            ? { ...f, enabled: updated.enabled, updatedAt: updated.updatedAt }
            : f
        )
      );
      await refreshFlags();
      setNotice(
        updated.enabled
          ? `${item.title} is now live for all users.`
          : `${item.title} is now hidden from users.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not change feature visibility.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="p-5 sm:p-6 space-y-5">
      <div>
        <h3 className="font-display text-base font-bold text-[#151326] dark:text-[#F4F4F5]">
          Feature releases
        </h3>
        <p className="mt-1 text-xs text-[#5B5672] dark:text-[#9CA3AF]">
          Anonymous Messaging and Truth or Dare are always live. Preserved games stay hidden until an
          admin manually switches them on (planned cadence: roughly every 5 months, no automatic timer).
        </p>
      </div>

      {migrationRequired && (
        <p className="rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800 px-4 py-3 text-xs text-amber-800 dark:text-amber-300">
          The feature release table is not created yet. Run Supabase migration 0009 to enable live toggles.
        </p>
      )}

      {error && (
        <p className="rounded-xl bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-900 px-4 py-3 text-xs text-rose-700 dark:text-rose-300">
          {error}
        </p>
      )}

      {notice && (
        <p className="rounded-xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-900 px-4 py-3 text-xs text-emerald-700 dark:text-emerald-300">
          {notice}
        </p>
      )}

      {loading ? (
        <div className="py-10 flex justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-violet-600" aria-hidden="true" />
        </div>
      ) : (
        <div className="divide-y divide-[#E6E3F0] dark:divide-[#26262C] -mx-5 sm:-mx-6">
          {features.map((item) => (
            <div
              key={item.id}
              className="px-5 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-display text-sm font-bold text-[#151326] dark:text-[#F4F4F5]">
                    {item.title}
                  </p>
                  <span
                    className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md border ${
                      item.enabled
                        ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25'
                        : 'bg-[#F7F6FC] dark:bg-[#0C0C0E] text-[#5B5672] dark:text-[#9CA3AF] border-[#E6E3F0] dark:border-[#26262C]'
                    }`}
                  >
                    {item.enabled ? (
                      <>
                        <Rocket className="h-3 w-3" aria-hidden="true" />
                        Live
                      </>
                    ) : (
                      <>
                        <Lock className="h-3 w-3" aria-hidden="true" />
                        Hidden
                      </>
                    )}
                  </span>
                </div>
                <p className="text-xs text-[#5B5672] dark:text-[#9CA3AF]">{item.description}</p>
                <p className="text-[11px] text-[#86809E] dark:text-[#7E7A94]">{item.releaseWindow}</p>
              </div>

              <button
                type="button"
                disabled={busyId === item.id || migrationRequired}
                onClick={() => void handleToggle(item)}
                className={`h-9 px-3.5 rounded-xl text-xs font-semibold shrink-0 transition-colors disabled:opacity-50 ${
                  item.enabled
                    ? 'border border-[#E6E3F0] dark:border-[#26262C] text-[#151326] dark:text-[#F4F4F5] hover:bg-[#EFECF7] dark:hover:bg-[#1C1C21]'
                    : 'bg-violet-600 hover:bg-violet-500 text-white'
                }`}
              >
                {busyId === item.id
                  ? 'Saving...'
                  : item.enabled
                    ? 'Hide game'
                    : 'Release game'}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
