import { type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

export function ProtectedRoute({
  children,
  requireUsername = true,
  requireAdmin = false,
}: {
  children: ReactNode;
  requireUsername?: boolean;
  requireAdmin?: boolean;
}) {
  const { user, profile, authReady, isAdmin } = useAuth();
  const location = useLocation();

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAF9FC] dark:bg-[#0D0B14]">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 rounded-full border-2 border-violet-600 border-t-transparent animate-spin" />
          <p className="text-sm text-[#5C5570] dark:text-[#A69EC0]">Loading your workspace...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    const returnTo = `${location.pathname}${location.search}${location.hash}`;
    return <Navigate to="/login" state={{ from: returnTo }} replace />;
  }

  if (requireUsername && profile && !profile.username && location.pathname !== '/onboarding') {
    return <Navigate to="/onboarding" replace />;
  }

  if (requireAdmin && !isAdmin) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAF9FC] dark:bg-[#0D0B14] p-6">
        <div className="max-w-md w-full rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] p-8 text-center">
          <h1 className="font-display text-xl font-semibold">Admin access required</h1>
          <p className="mt-2 text-sm text-[#5C5570] dark:text-[#A69EC0]">
            This area is restricted to authorized Whisper administrators.
          </p>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
