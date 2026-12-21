import { Bell, BellOff, Send, Smartphone, Trash2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { usePushNotifications } from '../hooks/usePushNotifications';
import { formatRelativeTime } from '../utils/formatters';

export function NotificationSettingsSection() {
  const { user } = useAuth();
  const {
    support,
    currentEndpoint,
    isThisDeviceSubscribed,
    devices,
    preferences,
    loading,
    busy,
    error,
    notice,
    enable,
    disable,
    removeDevice,
    updatePreferences,
    sendTest,
  } = usePushNotifications(user?.uid ?? null);

  const permissionLabel =
    support.permission === 'granted'
      ? 'Allowed'
      : support.permission === 'denied'
        ? 'Blocked in browser'
        : support.permission === 'default'
          ? 'Not requested yet'
          : 'Not supported';

  return (
    <section
      id="notifications"
      className="rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] p-6 space-y-5 scroll-mt-24"
    >
      <div>
        <h2 className="font-display text-lg font-bold inline-flex items-center gap-2">
          <Bell className="h-5 w-5 text-violet-600 dark:text-violet-400" />
          <span>Phone alerts</span>
        </h2>
        <p className="mt-1.5 text-sm text-[#5C5570] dark:text-[#A69EC0] leading-relaxed">
          Get alerts on your phone or computer when a message arrives, even if HushDrop is closed. We never show private message text on your lock screen.
        </p>
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 px-4 py-3 text-sm font-medium text-rose-700 dark:text-rose-300"
        >
          {error}
        </p>
      )}
      {notice && (
        <p className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 px-4 py-3 text-sm font-medium text-emerald-700 dark:text-emerald-300">
          {notice}
        </p>
      )}

      {/* Browser status & primary action */}
      <div className="rounded-2xl bg-[#FAF9FC] dark:bg-[#0F0C18] border border-[#E7E2F2] dark:border-[#2A2440] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1 text-sm">
          <p className="font-semibold text-[#141122] dark:text-[#F4F2FA]">
            Browser support: {support.supported ? 'Supported' : 'Unavailable'}
          </p>
          <p className="text-[#5C5570] dark:text-[#A69EC0]">
            Permission: <span className="font-medium text-[#141122] dark:text-[#F4F2FA]">{permissionLabel}</span>
          </p>
          {support.reason && (
            <p className="text-xs text-[#5C5570] dark:text-[#A69EC0] pt-0.5">{support.reason}</p>
          )}
          {support.permission === 'denied' && (
            <p className="text-xs text-rose-600 dark:text-rose-400 pt-0.5">
              Open your browser&apos;s site settings to re-allow notifications for Hushdrop.
            </p>
          )}
        </div>

        <div className="flex flex-wrap gap-2 shrink-0">
          {support.supported && support.permission !== 'denied' && (
            isThisDeviceSubscribed ? (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void sendTest()}
                  className="h-10 px-4 rounded-xl border border-[#E7E2F2] dark:border-[#2A2440] bg-white dark:bg-[#161321] text-sm font-semibold inline-flex items-center gap-1.5 hover:bg-[#F3EFF9] dark:hover:bg-[#1F1A2F] disabled:opacity-50 transition-colors"
                >
                  <Send className="h-4 w-4" />
                  <span>Send test</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void disable()}
                  className="h-10 px-4 rounded-xl border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 text-sm font-semibold inline-flex items-center gap-1.5 hover:bg-rose-50 dark:hover:bg-rose-950/30 disabled:opacity-50 transition-colors"
                >
                  <BellOff className="h-4 w-4" />
                  <span>Disable</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => void enable()}
                className="h-11 px-5 rounded-xl bg-violet-600 hover:bg-violet-700 disabled:opacity-50 text-white text-sm font-bold inline-flex items-center gap-2 transition-colors"
              >
                <Bell className="h-4 w-4" />
                <span>{busy ? 'Enabling...' : 'Enable on this device'}</span>
              </button>
            )
          )}
        </div>
      </div>

      {/* Per-event delivery preferences */}
      <div className="pt-2 space-y-3 border-t border-[#EFEAF8] dark:border-[#241E38]">
        <p className="text-sm font-semibold text-[#141122] dark:text-[#F4F2FA]">Alert types</p>
        <div className="space-y-2.5">
          {[
            {
              key: 'pushEnabled' as const,
              label: 'All alerts',
              desc: 'Turn alerts on or off for all your devices at once.',
            },
            {
              key: 'notifyNewMessage' as const,
              label: 'New anonymous messages',
              desc: 'Alerts when someone sends a message to your link.',
            },
            {
              key: 'notifyReaction' as const,
              label: 'Reactions',
              desc: 'Alerts when someone reacts to your message.',
            },
            {
              key: 'notifyResponse' as const,
              label: 'Responses',
              desc: 'Alerts when a new response is posted.',
            },
            {
              key: 'notifyAccount' as const,
              label: 'Account updates',
              desc: 'Security, recovery, and account status notices.',
            },
          ].map((item) => {
            const disabled = item.key !== 'pushEnabled' && !preferences.pushEnabled;
            return (
              <label
                key={item.key}
                className={`flex items-center justify-between gap-4 ${disabled ? 'opacity-50' : 'cursor-pointer'}`}
              >
                <div>
                  <span className="text-sm font-medium text-[#141122] dark:text-[#F4F2FA]">{item.label}</span>
                  <p className="text-xs text-[#5C5570] dark:text-[#A69EC0]">{item.desc}</p>
                </div>
                <input
                  type="checkbox"
                  disabled={disabled}
                  checked={preferences[item.key]}
                  onChange={(e) => void updatePreferences({ [item.key]: e.target.checked })}
                  className="accent-violet-600 h-5 w-5 shrink-0"
                />
              </label>
            );
          })}
        </div>
      </div>

      {/* Registered devices list */}
      <div className="pt-2 space-y-3 border-t border-[#EFEAF8] dark:border-[#241E38]">
        <p className="text-sm font-semibold text-[#141122] dark:text-[#F4F2FA]">
          Your devices ({devices.length})
        </p>
        {loading ? (
          <p className="text-sm text-[#5C5570] dark:text-[#A69EC0]">Loading devices...</p>
        ) : devices.length === 0 ? (
          <p className="text-sm text-[#5C5570] dark:text-[#A69EC0]">
            No devices have alerts turned on yet.
          </p>
        ) : (
          <ul className="space-y-2">
            {devices.map((device) => {
              const isCurrent = device.endpoint === currentEndpoint;
              return (
                <li
                  key={device.id}
                  className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-[#F5F2FB] dark:bg-[#1D182C]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Smartphone className="h-4 w-4 text-violet-600 dark:text-violet-400 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#141122] dark:text-[#F4F2FA] truncate">
                        {device.deviceLabel}
                        {isCurrent ? ' (this device)' : ''}
                      </p>
                      <p className="text-xs text-[#5C5570] dark:text-[#A69EC0]">
                        Updated {formatRelativeTime(device.updatedAt)}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    aria-label={`Remove ${device.deviceLabel}`}
                    onClick={() => void removeDevice(device)}
                    className="h-9 w-9 rounded-xl inline-flex items-center justify-center text-[#5C5570] hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 shrink-0 disabled:opacity-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
