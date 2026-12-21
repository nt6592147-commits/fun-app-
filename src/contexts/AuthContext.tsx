import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { User } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { AnonymousMessage, AppNotification, UserProfile } from '../types';
import { getUserProfile } from '../services/userService';
import { subscribeInboxMessages } from '../services/messageService';
import { subscribeNotifications } from '../services/notificationService';

interface AuthContextUser {
  uid: string;
  user: User;
}

interface AuthContextValue {
  user: AuthContextUser | null;
  profile: UserProfile | null;
  authReady: boolean;
  isAdmin: boolean;
  messages: AnonymousMessage[];
  notifications: AppNotification[];
  unreadMessagesCount: number;
  unreadNotificationsCount: number;
  refreshProfile: (overrideUid?: string) => Promise<void>;
  applyAuthenticatedUser: (nextUser: User) => Promise<void>;
  setLocalProfile: (updater: (prev: UserProfile | null) => UserProfile | null) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthContextUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [messages, setMessages] = useState<AnonymousMessage[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setAuthReady(true);
      return;
    }

    let mounted = true;

    const loadSession = async () => {
      try {
        const { data } = await supabase.auth.getSession();
        const sessionUser = data.session?.user ?? null;
        if (!mounted) return;

        if (sessionUser) {
          setUser({ uid: sessionUser.id, user: sessionUser });
          const fetched = await getUserProfile(sessionUser.id).catch(() => null);
          if (mounted) setProfile(fetched);
        } else {
          setUser(null);
          setProfile(null);
        }
      } finally {
        if (mounted) setAuthReady(true);
      }
    };

    void loadSession();

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      const nextUser = session?.user ?? null;
      if (!nextUser) {
        setUser(null);
        setProfile(null);
        setMessages([]);
        setNotifications([]);
        setAuthReady(true);
        return;
      }

      setUser({ uid: nextUser.id, user: nextUser });
      void getUserProfile(nextUser.id)
        .then((fetched) => {
          if (mounted) setProfile(fetched);
        })
        .catch(() => {
          // Non-fatal
        })
        .finally(() => {
          if (mounted) setAuthReady(true);
        });
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const uid = user?.uid ?? null;

  useEffect(() => {
    if (!authReady || !uid || !isSupabaseConfigured) {
      setMessages([]);
      setNotifications([]);
      return;
    }

    const unsubMessages = subscribeInboxMessages(uid, (items) => {
      setMessages(items);
    });
    const unsubNotifications = subscribeNotifications(uid, (items) => {
      setNotifications(items);
    });

    return () => {
      unsubMessages();
      unsubNotifications();
    };
  }, [authReady, uid]);

  const refreshProfile = useCallback(
    async (overrideUid?: string) => {
      const targetUid = overrideUid || uid;
      if (!targetUid || !isSupabaseConfigured) return;
      const latest = await getUserProfile(targetUid).catch(() => null);
      if (latest) {
        setProfile(latest);
      }
    },
    [uid]
  );

  const applyAuthenticatedUser = useCallback(async (nextUser: User) => {
    setUser({ uid: nextUser.id, user: nextUser });
    setAuthReady(true);
    if (!isSupabaseConfigured) return;
    const latest = await getUserProfile(nextUser.id).catch(() => null);
    if (latest) {
      setProfile(latest);
    }
  }, []);

  // Admin role comes strictly from PostgreSQL profiles.role (never client flags or hardcoded emails)
  const isAdmin = Boolean(user && profile?.role === 'admin' && !profile?.isSuspended);

  const unreadMessagesCount = useMemo(
    () => messages.reduce((sum, m) => sum + (m.isRead ? 0 : 1), 0),
    [messages]
  );
  const unreadNotificationsCount = useMemo(
    () => notifications.reduce((sum, n) => sum + (n.isRead ? 0 : 1), 0),
    [notifications]
  );

  const contextValue = useMemo<AuthContextValue>(
    () => ({
      user,
      profile,
      authReady,
      isAdmin,
      messages,
      notifications,
      unreadMessagesCount,
      unreadNotificationsCount,
      refreshProfile,
      applyAuthenticatedUser,
      setLocalProfile: setProfile,
    }),
    [
      user,
      profile,
      authReady,
      isAdmin,
      messages,
      notifications,
      unreadMessagesCount,
      unreadNotificationsCount,
      refreshProfile,
      applyAuthenticatedUser,
    ]
  );

  return <AuthContext.Provider value={contextValue}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
