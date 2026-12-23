import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  getDefaultFeatureFlags,
  isMonthlyGameEnabled,
  type MonthlyGameId,
} from '../config/monthlyGames';
import { fetchPublicFeatureFlags } from '../services/feedbackService';

interface FeatureFlagsContextValue {
  flags: Record<MonthlyGameId, boolean>;
  loading: boolean;
  isEnabled: (id: MonthlyGameId) => boolean;
  refreshFlags: () => Promise<void>;
}

const FeatureFlagsContext = createContext<FeatureFlagsContextValue>({
  flags: getDefaultFeatureFlags(),
  loading: false,
  isEnabled: (id) => isMonthlyGameEnabled(id),
  refreshFlags: async () => {},
});

export function FeatureFlagsProvider({ children }: { children: ReactNode }) {
  const [flags, setFlags] = useState<Record<MonthlyGameId, boolean>>(() =>
    getDefaultFeatureFlags()
  );
  const [loading, setLoading] = useState(true);

  const refreshFlags = useCallback(async () => {
    try {
      const next = await fetchPublicFeatureFlags();
      setFlags(next);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshFlags();
  }, [refreshFlags]);

  const isEnabled = useCallback(
    (id: MonthlyGameId) => isMonthlyGameEnabled(id, flags),
    [flags]
  );

  return (
    <FeatureFlagsContext.Provider value={{ flags, loading, isEnabled, refreshFlags }}>
      {children}
    </FeatureFlagsContext.Provider>
  );
}

export function useFeatureFlags() {
  return useContext(FeatureFlagsContext);
}
