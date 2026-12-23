import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { callTrustedBackend, isSupabaseConfigured } from '../lib/supabase';
import { syncPushSubscriptionIfGranted } from '../services/pushService';
import { detectDeviceLabel, resolveSafeDestination } from '../utils/pushHelpers';

/**
 * Listens for messages posted from the unified service worker:
 * - PUSHDROP_NAVIGATE: fallback SPA navigation when clicking a notification
 * - PUSHDROP_SUBSCRIPTION_CHANGE: syncs rotated browser push keys to Supabase
 * Also silently registers/syncs devices where browser permission is already granted.
 */
export function PushServiceWorkerBridge() {
  const navigate = useNavigate();
  const { user } = useAuth();

  useEffect(() => {
    if (!user?.uid) return;
    void syncPushSubscriptionIfGranted(user.uid);
  }, [user?.uid]);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
      return;
    }

    const handleMessage = (event: MessageEvent) => {
      const data = event.data as {
        type?: unknown;
        url?: unknown;
        oldEndpoint?: unknown;
        newSubscription?: { endpoint?: string; keys?: { p256dh?: string; auth?: string } } | null;
      } | null;
      if (!data || typeof data !== 'object') return;

      if (data.type === 'PUSHDROP_NAVIGATE') {
        const safePath = resolveSafeDestination(data.url, '/inbox');
        navigate(safePath);
        return;
      }

      if (data.type === 'PUSHDROP_SUBSCRIPTION_CHANGE' && user && isSupabaseConfigured) {
        if (typeof data.oldEndpoint === 'string' && data.oldEndpoint) {
          void callTrustedBackend({
            functionName: 'send-push',
            apiPath: '/api/push',
            body: { action: 'unsubscribe', endpoint: data.oldEndpoint },
          }).catch(() => {});
        }
        if (data.newSubscription?.endpoint && data.newSubscription.keys) {
          const ua = navigator.userAgent || '';
          void callTrustedBackend({
            functionName: 'send-push',
            apiPath: '/api/push',
            body: {
              action: 'subscribe',
              subscription: {
                endpoint: data.newSubscription.endpoint,
                keys: data.newSubscription.keys,
              },
              deviceLabel: detectDeviceLabel(ua),
              userAgent: ua.slice(0, 280),
            },
          }).catch(() => {});
        }
      }
    };

    navigator.serviceWorker.addEventListener('message', handleMessage);
    return () => {
      navigator.serviceWorker.removeEventListener('message', handleMessage);
    };
  }, [navigate, user]);

  return null;
}
