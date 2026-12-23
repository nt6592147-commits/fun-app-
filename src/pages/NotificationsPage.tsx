import { Link } from 'react-router-dom';
import { Bell, CheckCheck, Heart, MessageSquare, Shield, Trash2, Users } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { CircleInvitesCard } from '../components/CircleInvitesCard';
import { useAuth } from '../contexts/AuthContext';
import {
  deleteNotification,
  markAllNotificationsRead,
  markNotificationRead,
} from '../services/notificationService';
import { formatRelativeTime } from '../utils/formatters';
import type { NotificationType } from '../types';

function iconForType(type: NotificationType) {
  switch (type) {
    case 'new_message':
      return MessageSquare;
    case 'reaction':
      return Heart;
    case 'response':
      return MessageSquare;
    case 'circle_invite':
      return Users;
    case 'moderation':
      return Shield;
    default:
      return Bell;
  }
}

export function NotificationsPage() {
  const { notifications, unreadNotificationsCount } = useAuth();

  return (
    <AppShell
      title="Notifications"
      actions={
        <div className="flex items-center gap-2 shrink-0">
          <Link
            to="/settings#notifications"
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl border border-[#E7E2F2] dark:border-[#2A2440] text-xs font-medium hover:bg-[#F3EFF9] dark:hover:bg-[#1F1A2F] whitespace-nowrap shrink-0"
          >
            <Bell className="h-3.5 w-3.5" />
            <span>Alert settings</span>
          </Link>
          {unreadNotificationsCount > 0 && (
            <button
              type="button"
              onClick={() => void markAllNotificationsRead(notifications)}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl border border-[#E7E2F2] dark:border-[#2A2440] text-xs font-medium hover:bg-[#F3EFF9] dark:hover:bg-[#1F1A2F] whitespace-nowrap shrink-0"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              <span>Mark all read</span>
            </button>
          )}
        </div>
      }
    >
      <div className="space-y-5">
        <CircleInvitesCard />
        <section className="rounded-3xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] overflow-hidden">
        {notifications.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <Bell className="h-9 w-9 text-[#8E86A3] mx-auto" />
            <h2 className="mt-4 font-display text-lg font-semibold">All caught up</h2>
            <p className="mt-1.5 text-sm text-[#5C5570] dark:text-[#A69EC0]">
              You will see updates here when new messages arrive or visitors react to your shared reply cards.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-[#E7E2F2] dark:divide-[#2A2440]">
            {notifications.map((item) => {
              const Icon = iconForType(item.type);
              return (
                <li
                  key={item.id}
                  className={`p-5 flex items-start gap-4 transition-colors ${
                    !item.isRead
                      ? 'bg-violet-50/40 dark:bg-violet-950/20'
                      : 'hover:bg-[#FAF8FD] dark:hover:bg-[#1B162A]'
                  }`}
                >
                  <div className="h-10 w-10 rounded-xl bg-[#EFEAF8] dark:bg-[#231B38] text-violet-700 dark:text-violet-300 flex items-center justify-center shrink-0">
                    <Icon className="h-4 w-4" />
                  </div>
                  <Link
                    to={item.linkPath || '/dashboard'}
                    onClick={() => {
                      if (!item.isRead) void markNotificationRead(item.id);
                    }}
                    className="flex-1 min-w-0"
                  >
                    <p className={`text-sm ${!item.isRead ? 'font-semibold' : 'font-medium'}`}>
                      {item.title}
                    </p>
                    <p className="mt-1 text-sm text-[#5C5570] dark:text-[#A69EC0] line-clamp-2">
                      {item.body}
                    </p>
                    <p className="mt-1.5 text-xs text-[#5C5570] dark:text-[#A69EC0]">
                      {item.isRead ? 'Read' : 'Unread'} · {formatRelativeTime(item.createdAt)}
                    </p>
                  </Link>
                  <button
                    type="button"
                    aria-label="Delete notification"
                    onClick={() => void deleteNotification(item.id)}
                    className="h-9 w-9 rounded-xl inline-flex items-center justify-center text-[#5C5570] hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 shrink-0"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
      </div>
    </AppShell>
  );
}
