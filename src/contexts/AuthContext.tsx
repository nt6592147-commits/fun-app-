import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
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
  refreshProfile: () => Promise<void>;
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

  const refreshProfile = useCallback(async () => {
    if (!uid || !isSupabaseConfigured) return;
    const latest = await getUserProfile(uid);
    if (latest) {
      setProfile(latest);
    }
  }, [uid]);

  // Admin role comes strictly from PostgreSQL profiles.role (never client flags or hardcoded emails)
  const isAdmin = Boolean(user && profile?.role === 'admin' && !profile?.isSuspended);

  const unreadMessagesCount = messages.filter((m) => !m.isRead).length;
  const unreadNotificationsCount = notifications.filter((n) => !n.isRead).length;

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        authReady,
        isAdmin,
        messages,
        notifications,
        unreadMessagesCount,
        unreadNotificationsCount,
        refreshProfile,
        setLocalProfile: setProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
