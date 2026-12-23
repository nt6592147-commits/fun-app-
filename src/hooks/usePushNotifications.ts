import { useCallback, useEffect, useState } from 'react';
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  fetchNotificationPreferences,
  getCurrentBrowserEndpoint,
  getPushSupportInfo,
  listRegisteredDevices,
  removeRegisteredDevice,
  saveNotificationPreferences,
  setDeviceOptedOutByUser,
  subscribeCurrentDevice,
  triggerSelfPushEvent,
  unsubscribeCurrentDevice,
  type PushSupportInfo,
} from '../services/pushService';
import type { NotificationPreferences, PushSubscriptionRecord } from '../types';

export function usePushNotifications(userId: string | null) {
  const [support, setSupport] = useState<PushSupportInfo>(() => getPushSupportInfo());
  const [currentEndpoint, setCurrentEndpoint] = useState<string | null>(null);
  const [devices, setDevices] = useState<PushSubscriptionRecord[]>([]);
  const [preferences, setPreferences] = useState<NotificationPreferences>({
    ...DEFAULT_NOTIFICATION_PREFERENCES,
  });
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const refresh = useCallback(async () => {
    setSupport(getPushSupportInfo());
    if (!userId) {
      setDevices([]);
      setCurrentEndpoint(null);
      return;
    }
    setLoading(true);
    try {
      const [endpoint, list, prefs] = await Promise.all([
        getCurrentBrowserEndpoint(),
        listRegisteredDevices(),
        fetchNotificationPreferences(),
      ]);
      setCurrentEndpoint(endpoint);
      setDevices(list);
      setPreferences(prefs);
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const isThisDeviceSubscribed = Boolean(
    currentEndpoint && devices.some((d) => d.endpoint === currentEndpoint)
  );

  const enable = useCallback(async () => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const saved = await subscribeCurrentDevice(userId ?? undefined);
      setSupport(getPushSupportInfo());
      setCurrentEndpoint(saved.endpoint);
      setDevices((prev) => [saved, ...prev.filter((d) => d.endpoint !== saved.endpoint)]);
      if (!preferences.pushEnabled) {
        const nextPrefs = await saveNotificationPreferences({ ...preferences, pushEnabled: true });
        setPreferences(nextPrefs);
      }
      setNotice('Notifications are enabled on this device.');
      return true;
    } catch (err) {
      setSupport(getPushSupportInfo());
      setError(err instanceof Error ? err.message : 'Could not enable notifications.');
      return false;
    } finally {
      setBusy(false);
    }
  }, [preferences, userId]);

  const disable = useCallback(async () => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const oldEndpoint = currentEndpoint;
      await unsubscribeCurrentDevice();
      if (userId) {
        setDeviceOptedOutByUser(userId, true);
      }
      setCurrentEndpoint(null);
      if (oldEndpoint) {
        setDevices((prev) => prev.filter((d) => d.endpoint !== oldEndpoint));
      }
      setNotice('Notifications turned off for this device.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not turn off notifications.');
    } finally {
      setBusy(false);
    }
  }, [currentEndpoint, userId]);

  const removeDevice = useCallback(
    async (record: PushSubscriptionRecord) => {
      setBusy(true);
      setError('');
      setNotice('');
      try {
        await removeRegisteredDevice(record.id, record.endpoint);
        setDevices((prev) => prev.filter((d) => d.id !== record.id));
        if (record.endpoint === currentEndpoint) {
          setCurrentEndpoint(null);
        }
        setNotice('Device removed.');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not remove device.');
      } finally {
        setBusy(false);
      }
    },
    [currentEndpoint]
  );

  const updatePreferences = useCallback(async (patch: Partial<NotificationPreferences>) => {
    setError('');
    setNotice('');
    const previous = preferences;
    const optimistic = { ...preferences, ...patch };
    setPreferences(optimistic);
    try {
      const saved = await saveNotificationPreferences(optimistic);
      setPreferences(saved);
    } catch (err) {
      setPreferences(previous);
      setError(err instanceof Error ? err.message : 'Could not update preference.');
    }
  }, [preferences]);

  const sendTest = useCallback(async () => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await triggerSelfPushEvent('test');
      if (result.skipped === 'not_configured') {
        setNotice('Server VAPID keys are not configured yet.');
      } else if (result.skipped === 'disabled_by_user') {
        setNotice('Push notifications are paused in your preferences.');
      } else if (result.skipped === 'no_subscriptions' || result.sent === 0) {
        setNotice('No active device received the test notification.');
      } else {
        setNotice(`Test notification sent to ${result.sent} device${result.sent === 1 ? '' : 's'}.`);
      }
      if (result.removed > 0) {
        void refresh();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send test notification.');
    } finally {
      setBusy(false);
    }
  }, [refresh]);

  return {
    support,
    currentEndpoint,
    isThisDeviceSubscribed,
    devices,
    preferences,
    loading,
    busy,
    error,
    notice,
    refresh,
    enable,
    disable,
    removeDevice,
    updatePreferences,
    sendTest,
  };
}
