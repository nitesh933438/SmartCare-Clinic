import React, { useMemo, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import {
  NotificationCategory,
  NotificationType,
  StaffRole,
} from '../../types/clinic';
import { ALL_NOTIFICATION_TYPES, ROLE_ALLOWED_CATEGORIES } from '../../lib/notifications';
import { ClinicModuleId } from '../../types/clinic';
import { NavModule } from '../layout/Sidebar';
import {
  Bell,
  CheckCheck,
  CheckCircle2,
  ExternalLink,
  Info,
  Plus,
  Send,
  X,
} from 'lucide-react';

interface NotificationCenterPanelProps {
  onNavigate?: (module: NavModule) => void;
  onClose?: () => void;
}

export const NotificationCenterPanel: React.FC<NotificationCenterPanelProps> = ({
  onNavigate,
  onClose,
}) => {
  const { currentUser } = useAuth();
  const {
    visibleNotifications,
    unreadNotificationsCount,
    markNotificationRead,
    markAllNotificationsRead,
    isNotificationRead,
    createNotification,
    canPerform,
    formatDateTime,
  } = useData();

  const isAdmin = currentUser?.role === 'Admin';
  const allowedCategories: NotificationCategory[] = currentUser?.role
    ? ROLE_ALLOWED_CATEGORIES[currentUser.role]
    : ['appointments', 'admin'];

  const [categoryFilter, setCategoryFilter] = useState<'all' | NotificationCategory>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | NotificationType>('all');
  const [unreadOnly, setUnreadOnly] = useState(false);

  // Admin operational broadcast composer
  const [showComposer, setShowComposer] = useState(false);
  const [alertTitle, setAlertTitle] = useState('');
  const [alertMessage, setAlertMessage] = useState('');
  const [alertRoles, setAlertRoles] = useState<StaffRole[]>(['Admin', 'Doctor', 'Receptionist']);
  const [composerFeedback, setComposerFeedback] = useState<string | null>(null);

  const filteredList = useMemo(() => {
    return visibleNotifications.filter((n) => {
      if (categoryFilter !== 'all' && n.category !== categoryFilter) return false;
      if (typeFilter !== 'all' && n.type !== typeFilter) return false;
      if (unreadOnly && isNotificationRead(n)) return false;
      return true;
    });
  }, [visibleNotifications, categoryFilter, typeFilter, unreadOnly, isNotificationRead]);

  const handleCreateBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!alertTitle.trim() || !alertMessage.trim()) return;
    try {
      await createNotification({
        recipientRoles: alertRoles,
        title: alertTitle,
        message: alertMessage,
        type: 'admin_alert',
        category: 'admin',
        priority: 'high',
      });
      setAlertTitle('');
      setAlertMessage('');
      setShowComposer(false);
      setComposerFeedback('Operational alert broadcast sent to selected roles (sanitized).');
      setTimeout(() => setComposerFeedback(null), 3500);
    } catch (err: any) {
      setComposerFeedback(err?.message || 'Unable to send broadcast.');
    }
  };

  const toggleAlertRole = (role: StaffRole) => {
    setAlertRoles((prev) =>
      prev.includes(role) ? prev.filter((r) => r !== role) : [...prev, role]
    );
  };

  const handleOpenModule = async (notifId: string, mod?: ClinicModuleId) => {
    await markNotificationRead(notifId);
    if (mod && onNavigate && canPerform(mod, 'view')) {
      onNavigate(mod as NavModule);
      if (onClose) onClose();
    }
  };

  return (
    <div className="space-y-4">
      {/* Free-tier notice + privacy note */}
      <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-start gap-2.5 text-[11px] text-slate-600 dark:text-slate-300">
        <Info className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
        <span>
          In-app role-scoped alerts only (SMS, WhatsApp, and Email delivery are disabled on the free tier). Notification messages automatically strip sensitive patient clinical details.
        </span>
      </div>

      {composerFeedback && (
        <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{composerFeedback}</span>
        </div>
      )}

      {/* Controls Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(['all', ...allowedCategories] as Array<'all' | NotificationCategory>).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium capitalize cursor-pointer ${
                  categoryFilter === cat
                    ? 'bg-slate-900 text-white dark:bg-teal-600'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isAdmin && (
              <button
                type="button"
                onClick={() => setShowComposer(!showComposer)}
                className="px-3 py-1.5 rounded-lg border border-teal-600 text-teal-700 dark:text-teal-300 text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Send Admin Alert</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => markAllNotificationsRead()}
              disabled={unreadNotificationsCount === 0}
              className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-teal-600 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              <span>Mark All as Read ({unreadNotificationsCount})</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 text-xs pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <label className="text-slate-500 dark:text-slate-400 font-medium">Type:</label>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as 'all' | NotificationType)}
              className="px-2.5 py-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs"
            >
              <option value="all">All Event Types</option>
              {ALL_NOTIFICATION_TYPES.filter(
                (t) => isAdmin || allowedCategories.includes(t.category)
              ).map((item) => (
                <option key={item.type} value={item.type}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>

          <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={unreadOnly}
              onChange={(e) => setUnreadOnly(e.target.checked)}
              className="rounded border-slate-300 text-teal-600"
            />
            <span>Unread Only</span>
          </label>
        </div>
      </div>

      {/* Admin Broadcast Composer */}
      {isAdmin && showComposer && (
        <form
          onSubmit={handleCreateBroadcast}
          className="bg-white dark:bg-slate-900 border border-teal-300 dark:border-teal-800 rounded-xl p-4 space-y-3 text-xs"
        >
          <div className="flex items-center justify-between">
            <h4 className="font-bold text-slate-900 dark:text-white">
              Broadcast Administrative Notice
            </h4>
            <button
              type="button"
              onClick={() => setShowComposer(false)}
              className="text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <input
            type="text"
            required
            value={alertTitle}
            onChange={(e) => setAlertTitle(e.target.value)}
            placeholder="Alert title (operational only — no patient clinical info)"
            className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
          />
          <textarea
            rows={2}
            required
            value={alertMessage}
            onChange={(e) => setAlertMessage(e.target.value)}
            placeholder="Operational message (e.g. Saturday morning inventory reconciliation at 08:30 AM)"
            className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {(['Admin', 'Doctor', 'Receptionist', 'Pharmacist', 'Accountant'] as StaffRole[]).map(
                (role) => (
                  <button
                    key={role}
                    type="button"
                    onClick={() => toggleAlertRole(role)}
                    className={`px-2 py-1 rounded border text-[11px] font-medium cursor-pointer ${
                      alertRoles.includes(role)
                        ? 'bg-slate-900 text-white border-slate-900 dark:bg-teal-600 dark:border-teal-600'
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {role}
                  </button>
                )
              )}
            </div>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-lg bg-teal-600 text-white font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Send Notice</span>
            </button>
          </div>
        </form>
      )}

      {/* Notifications List */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
        {filteredList.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400 space-y-2">
            <Bell className="w-6 h-6 mx-auto text-slate-300 dark:text-slate-600" />
            <p>No notifications match your active filters or role scope.</p>
          </div>
        ) : (
          filteredList.map((notif) => {
            const read = isNotificationRead(notif);
            const canOpenTarget = notif.actionModule && canPerform(notif.actionModule, 'view');
            return (
              <div
                key={notif.id}
                className={`p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3 text-xs transition-colors ${
                  read ? 'opacity-75' : 'bg-teal-50/25 dark:bg-teal-950/15'
                }`}
              >
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {!read && <span className="w-2 h-2 rounded-full bg-teal-500 shrink-0" />}
                    <span className="font-bold text-slate-900 dark:text-white">{notif.title}</span>
                    <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                      {notif.category}
                    </span>
                    {notif.priority === 'high' && (
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-950 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                        Priority
                      </span>
                    )}
                  </div>
                  <p className="text-slate-600 dark:text-slate-300">{notif.message}</p>
                  <div className="text-[11px] font-mono text-slate-400">
                    {formatDateTime(notif.createdAt)}
                    {notif.relatedRecordId ? ` · Ref: ${notif.relatedRecordId}` : ''}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {canOpenTarget && onNavigate && (
                    <button
                      type="button"
                      onClick={() => handleOpenModule(notif.id, notif.actionModule)}
                      className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:border-teal-500 text-slate-700 dark:text-slate-200 font-medium flex items-center gap-1 cursor-pointer"
                    >
                      <span>Open</span>
                      <ExternalLink className="w-3 h-3" />
                    </button>
                  )}
                  {!read && (
                    <button
                      type="button"
                      onClick={() => markNotificationRead(notif.id)}
                      className="px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-800 hover:bg-teal-600 hover:text-white text-slate-700 dark:text-slate-200 font-medium cursor-pointer"
                    >
                      Mark Read
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

interface NotificationCenterModalProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigate: (module: NavModule) => void;
}

export const NotificationCenterModal: React.FC<NotificationCenterModalProps> = ({
  isOpen,
  onClose,
  onNavigate,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-3xl w-full shadow-2xl overflow-hidden animate-in fade-in zoom-in-95">
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400 flex items-center justify-center">
              <Bell className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                SmartCare Notification Center
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Role-scoped operational, inventory &amp; financial alerts
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 max-h-[78vh] overflow-y-auto bg-slate-50/40 dark:bg-slate-950/30">
          <NotificationCenterPanel onNavigate={onNavigate} onClose={onClose} />
        </div>
      </div>
    </div>
  );
};
