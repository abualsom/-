import { Bell, Check, CheckCheck, Clock, Sparkles, Trash2, Trophy, X } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { useBackHandler } from '../lib/backNavigation';

export function NotificationsDrawer({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const {
    state,
    unreadNotificationsCount,
    markNotificationRead,
    markAllNotificationsRead,
    deleteNotification,
    clearAllNotifications,
    updateProfile,
  } = useAppState();

  useBackHandler(open, onClose, 30);

  if (!open) return null;

  const toggleBrowserNotifications = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      updateProfile({ browserNotificationsEnabled: !state.profile.browserNotificationsEnabled });
      return;
    }
    if (!state.profile.browserNotificationsEnabled && Notification.permission !== 'granted') {
      const perm = await Notification.requestPermission();
      if (perm === 'granted') {
        updateProfile({ browserNotificationsEnabled: true });
        new Notification('نتحدى بقرآننا', {
          body: `تم تفعيل التذكير اليومي الساعة ${state.profile.reminderTime}`,
        });
      }
      return;
    }
    updateProfile({ browserNotificationsEnabled: !state.profile.browserNotificationsEnabled });
  };

  const getIcon = (type: string) => {
    switch (type) {
      case 'achievement':
        return <Sparkles className="h-4 w-4 text-[var(--text-gold-bright)]" />;
      case 'rank':
        return <Trophy className="h-4 w-4 text-[var(--text-gold-bright)]" />;
      default:
        return <Bell className="h-4 w-4 text-[var(--text-gold-bright)]" />;
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 p-0 sm:p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88dvh] w-full max-w-lg flex-col rounded-t-3xl sm:rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--bg-gold-soft)] text-[var(--text-gold-bright)]">
              <Bell className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-[var(--text-primary)]">التنبيهات والتذكير</h2>
              <p className="text-xs text-[var(--text-secondary)]">
                {state.notifications.length === 0
                  ? 'لا توجد تنبيهات'
                  : unreadNotificationsCount > 0
                    ? `${unreadNotificationsCount} تنبيهات غير مقروءة`
                    : 'كل التنبيهات مقروءة'}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {state.notifications.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={markAllNotificationsRead}
                  disabled={unreadNotificationsCount === 0}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-[var(--border-accent)] bg-[var(--bg-accent-soft)] px-2.5 py-1.5 text-xs font-bold text-[var(--text-accent)] hover:bg-[var(--bg-accent-soft-hover)] disabled:opacity-45 cursor-pointer disabled:cursor-default"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  <span>اعتبار الكل مقروءًا</span>
                </button>
                <button
                  type="button"
                  onClick={() => void clearAllNotifications()}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-[var(--border-danger)] bg-[var(--bg-danger-soft)] px-2.5 py-1.5 text-xs font-bold text-[var(--text-danger)] hover:bg-[var(--bg-danger-hover)] cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>حذف الكل</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق التنبيهات"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-5 py-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Clock className="h-4 w-4 text-[var(--text-accent)]" />
              <div>
                <p className="text-xs font-bold text-[var(--text-primary)]">موعد التذكير اليومي</p>
                <p className="text-[11px] text-[var(--text-secondary)]">تذكير لطيف للورد دون ضغط</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="time"
                value={state.profile.reminderTime}
                onChange={(e) => updateProfile({ reminderTime: e.target.value })}
                className="min-h-[38px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs font-bold text-[var(--text-primary)] tabular-nums"
              />
              <button
                type="button"
                onClick={toggleBrowserNotifications}
                className={`min-h-[38px] rounded-xl px-3 text-xs font-bold transition cursor-pointer ${
                  state.profile.browserNotificationsEnabled
                    ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                    : 'border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                {state.profile.browserNotificationsEnabled ? 'مفعّل' : 'تفعيل التنبيه'}
              </button>
            </div>
          </div>
        </div>

        <div className="flex-1 space-y-2.5 overflow-y-auto p-5">
          {state.notifications.length === 0 ? (
            <p className="py-10 text-center text-sm text-[var(--text-secondary)]">لا توجد تنبيهات حاليًا.</p>
          ) : (
            state.notifications.map((item) => (
              <div
                key={item.id}
                className={`flex items-start gap-2.5 rounded-2xl border p-3.5 transition ${
                  item.unread
                    ? 'border-[var(--border-gold)] bg-[var(--bg-gold-tint)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => markNotificationRead(item.id)}
                  className="flex min-w-0 flex-1 items-start gap-3 text-right cursor-pointer"
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
                    {getIcon(item.type)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-bold text-[var(--text-primary)]">{item.title}</p>
                      <span className="text-[11px] text-[var(--text-secondary)] shrink-0">{item.timeLabel}</span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">{item.body}</p>
                  </div>
                </button>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    disabled={!item.unread}
                    onClick={() => markNotificationRead(item.id)}
                    aria-label={item.unread ? 'اعتباره مقروءًا' : 'تمت قراءته'}
                    title={item.unread ? 'اعتباره مقروءًا' : 'مقروء'}
                    className={`flex h-8 w-8 items-center justify-center rounded-xl transition ${
                      item.unread
                        ? 'bg-[var(--bg-accent-soft)] text-[var(--text-accent)] hover:bg-[var(--bg-accent-soft-hover)] cursor-pointer'
                        : 'text-[var(--text-muted)] opacity-55 cursor-default'
                    }`}
                  >
                    <Check className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void deleteNotification(item.id)}
                    aria-label="حذف الإشعار"
                    title="حذف هذا الإشعار"
                    className="flex h-8 w-8 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:bg-[var(--bg-danger-soft)] hover:text-[var(--text-danger)] cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
