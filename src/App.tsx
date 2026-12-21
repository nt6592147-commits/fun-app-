import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ThemeProvider } from './contexts/ThemeContext';
import { AuthProvider } from './contexts/AuthContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ProtectedRoute } from './components/ProtectedRoute';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PushServiceWorkerBridge } from './components/PushServiceWorkerBridge';

const LandingPage = lazy(() =>
  import('./pages/LandingPage').then((m) => ({ default: m.LandingPage }))
);
const SignUpPage = lazy(() =>
  import('./pages/SignUpPage').then((m) => ({ default: m.SignUpPage }))
);
const LoginPage = lazy(() =>
  import('./pages/LoginPage').then((m) => ({ default: m.LoginPage }))
);
const UsernamePage = lazy(() =>
  import('./pages/UsernamePage').then((m) => ({ default: m.UsernamePage }))
);
const DashboardPage = lazy(() =>
  import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage }))
);
const InboxPage = lazy(() =>
  import('./pages/InboxPage').then((m) => ({ default: m.InboxPage }))
);
const MessageDetailPage = lazy(() =>
  import('./pages/MessageDetailPage').then((m) => ({ default: m.MessageDetailPage }))
);
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);
const ProfilePage = lazy(() =>
  import('./pages/ProfilePage').then((m) => ({ default: m.ProfilePage }))
);
const NotificationsPage = lazy(() =>
  import('./pages/NotificationsPage').then((m) => ({ default: m.NotificationsPage }))
);
const SafetyPage = lazy(() =>
  import('./pages/SafetyPage').then((m) => ({ default: m.SafetyPage }))
);
const AdminDashboardPage = lazy(() =>
  import('./pages/AdminDashboardPage').then((m) => ({ default: m.AdminDashboardPage }))
);
const PublicProfilePage = lazy(() =>
  import('./pages/PublicProfilePage').then((m) => ({ default: m.PublicProfilePage }))
);
const GamesPage = lazy(() =>
  import('./pages/GamesPage').then((m) => ({ default: m.GamesPage }))
);
const DiscoverPage = lazy(() =>
  import('./pages/DiscoverPage').then((m) => ({ default: m.DiscoverPage }))
);
const DailyDropPage = lazy(() =>
  import('./pages/DailyDropPage').then((m) => ({ default: m.DailyDropPage }))
);
const HotSeatPage = lazy(() =>
  import('./pages/HotSeatPage').then((m) => ({ default: m.HotSeatPage }))
);
const ThisOrThatPage = lazy(() =>
  import('./pages/ThisOrThatPage').then((m) => ({ default: m.ThisOrThatPage }))
);
const CompleteSentencePage = lazy(() =>
  import('./pages/CompleteSentencePage').then((m) => ({ default: m.CompleteSentencePage }))
);
const PersonalityQuizPage = lazy(() =>
  import('./pages/PersonalityQuizPage').then((m) => ({ default: m.PersonalityQuizPage }))
);
const RateMePage = lazy(() =>
  import('./pages/RateMePage').then((m) => ({ default: m.RateMePage }))
);
const PublicHotSeatPage = lazy(() =>
  import('./pages/PublicGamePages').then((m) => ({ default: m.PublicHotSeatPage }))
);
const PublicPollPage = lazy(() =>
  import('./pages/PublicGamePages').then((m) => ({ default: m.PublicPollPage }))
);
const PublicSentencePage = lazy(() =>
  import('./pages/PublicGamePages').then((m) => ({ default: m.PublicSentencePage }))
);
const PublicQuizPage = lazy(() =>
  import('./pages/PublicGamePages').then((m) => ({ default: m.PublicQuizPage }))
);
const PublicRateMePage = lazy(() =>
  import('./pages/PublicGamePages').then((m) => ({ default: m.PublicRateMePage }))
);
const CirclesPage = lazy(() =>
  import('./pages/CirclesPage').then((m) => ({ default: m.CirclesPage }))
);
const CreateCirclePage = lazy(() =>
  import('./pages/CreateCirclePage').then((m) => ({ default: m.CreateCirclePage }))
);
const CircleRoomPage = lazy(() =>
  import('./pages/CircleRoomPage').then((m) => ({ default: m.CircleRoomPage }))
);

function RouteSkeleton() {
  return (
    <div
      className="min-h-screen bg-[#FAF9FC] dark:bg-[#0D0B14] flex flex-col"
      aria-busy="true"
      aria-label="Loading page"
    >
      <div className="h-14 border-b border-[#E7E2F2] dark:border-[#2A2440] bg-white/80 dark:bg-[#161321]/80 px-5 flex items-center">
        <div className="h-5 w-24 rounded-md bg-[#EAE4F5] dark:bg-[#231D36] animate-pulse" />
      </div>
      <div className="flex-1 flex items-start sm:items-center justify-center px-5 py-10">
        <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] p-7 space-y-4 animate-pulse">
          <div className="h-7 w-2/3 mx-auto rounded-lg bg-[#EAE4F5] dark:bg-[#231D36]" />
          <div className="h-4 w-5/6 mx-auto rounded-md bg-[#F2EDF9] dark:bg-[#1C172C]" />
          <div className="h-24 w-full rounded-2xl bg-[#F2EDF9] dark:bg-[#1C172C]" />
          <div className="h-13 w-full rounded-2xl bg-violet-200/70 dark:bg-violet-950/50" />
        </div>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <AuthProvider>
          <BrowserRouter>
            <Suspense fallback={<RouteSkeleton />}>
              <Routes>
                <Route path="/" element={<LandingPage />} />
                <Route path="/signup" element={<SignUpPage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/safety" element={<SafetyPage />} />
                <Route
                  path="/onboarding"
                  element={
                    <ProtectedRoute requireUsername={false}>
                      <UsernamePage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/dashboard"
                  element={
                    <ProtectedRoute>
                      <DashboardPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/inbox"
                  element={
                    <ProtectedRoute>
                      <InboxPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/messages/:id"
                  element={
                    <ProtectedRoute>
                      <MessageDetailPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/profile"
                  element={
                    <ProtectedRoute>
                      <ProfilePage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/settings"
                  element={
                    <ProtectedRoute>
                      <SettingsPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/notifications"
                  element={
                    <ProtectedRoute>
                      <NotificationsPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin"
                  element={
                    <ProtectedRoute requireAdmin requireUsername={false}>
                      <AdminDashboardPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/games"
                  element={
                    <ProtectedRoute>
                      <GamesPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/games/hot-seat"
                  element={
                    <ProtectedRoute>
                      <HotSeatPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/games/this-or-that"
                  element={
                    <ProtectedRoute>
                      <ThisOrThatPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/games/sentences"
                  element={
                    <ProtectedRoute>
                      <CompleteSentencePage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/games/quiz"
                  element={
                    <ProtectedRoute>
                      <PersonalityQuizPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/games/rate-me"
                  element={
                    <ProtectedRoute>
                      <RateMePage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/discover"
                  element={
                    <ProtectedRoute>
                      <DiscoverPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/daily-drop"
                  element={
                    <ProtectedRoute>
                      <DailyDropPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/play"
                  element={
                    <ProtectedRoute>
                      <GamesPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/circles"
                  element={
                    <ProtectedRoute>
                      <CirclesPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/circles/new"
                  element={
                    <ProtectedRoute>
                      <CreateCirclePage />
                    </ProtectedRoute>
                  }
                />
                {/* Circles room links allow guests with nickname + invite code */}
                <Route path="/circles/:code" element={<CircleRoomPage />} />
                <Route path="/join/:code" element={<CircleRoomPage />} />
                {/* Public no-signup game share links */}
                <Route path="/hot-seat/:code" element={<PublicHotSeatPage />} />
                <Route path="/poll/:code" element={<PublicPollPage />} />
                <Route path="/sentence/:code" element={<PublicSentencePage />} />
                <Route path="/quiz/:code" element={<PublicQuizPage />} />
                <Route path="/rate/:code" element={<PublicRateMePage />} />
                {/* Public anonymous profile & dedicated submission route */}
                <Route path="/:username" element={<PublicProfilePage />} />
                <Route path="/:username/send" element={<PublicProfilePage />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
            <PushServiceWorkerBridge />
            <OfflineIndicator />
          </BrowserRouter>
        </AuthProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
