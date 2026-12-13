import React, { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import {
  ClinicModuleId,
  CommunicationDeliveryStatus,
  CommunicationHistoryCategory,
  CommunicationHistoryRecord,
  ConsentChannel,
  ConsentPurpose,
  NotificationCategory,
  NotificationType,
  StaffRole,
} from '../../types/clinic';
import { ALL_NOTIFICATION_TYPES, ROLE_ALLOWED_CATEGORIES } from '../../lib/notifications';
import {
  CONSENT_PURPOSE_CATALOG,
  canRoleCorrectCommunicationMetadata,
  canRoleManageAnnouncements,
  canRoleViewCommunicationHistory,
  canRoleViewConsentStatus,
  evaluatePatientCommunicationEligibility,
} from '../../lib/communicationConsent';
import { NavModule } from '../layout/Sidebar';
import {
  Bell,
  CheckCheck,
  CheckCircle2,
  ClipboardList,
  Edit3,
  ExternalLink,
  History,
  Info,
  Megaphone,
  Plus,
  Send,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';

interface NotificationCenterPanelProps {
  onNavigate?: (module: NavModule) => void;
  onClose?: () => void;
}

type PanelSubTab = 'alerts' | 'announcements' | 'history' | 'consents';

const CATEGORY_LABELS: Record<CommunicationHistoryCategory, string> = {
  appointment_reminder: 'Appointment Reminder',
  follow_up_reminder: 'Follow-up Reminder',
  prescription_ready: 'Prescription Ready',
  billing_payment: 'Billing & Payment',
  general_announcement: 'Clinic Announcement',
  account_security: 'Account Security',
};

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
    patientAccounts,
    patientCommPreferencesList,
    patientConsents,
    patientConsentHistory,
    visibleCommunicationHistory,
    sendPatientAnnouncement,
    recordPatientConsentChange,
    correctCommunicationHistoryMetadata,
    isDemoMode,
  } = useData();

  const role = currentUser?.role;
  const isAdmin = role === 'Admin';
  const canAnnouncements = canRoleManageAnnouncements(role);
  const canViewHistory = canRoleViewCommunicationHistory(role);
  const canViewConsents = canRoleViewConsentStatus(role);
  const canCorrectMetadata = canRoleCorrectCommunicationMetadata(role);

  const allowedCategories: NotificationCategory[] = role
    ? ROLE_ALLOWED_CATEGORIES[role]
    : ['appointments', 'admin'];

  const [subTab, setSubTab] = useState<PanelSubTab>('alerts');
  const [categoryFilter, setCategoryFilter] = useState<'all' | NotificationCategory>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | NotificationType>('all');
  const [unreadOnly, setUnreadOnly] = useState(false);

  // Admin operational broadcast composer
  const [showComposer, setShowComposer] = useState(false);
  const [alertTitle, setAlertTitle] = useState('');
  const [alertMessage, setAlertMessage] = useState('');
  const [alertRoles, setAlertRoles] = useState<StaffRole[]>(['Admin', 'Doctor', 'Receptionist']);
  const [composerFeedback, setComposerFeedback] = useState<string | null>(null);

  // Clinic announcement composer (Phase 29)
  const [annTargetUid, setAnnTargetUid] = useState<string>('all');
  const [annTitle, setAnnTitle] = useState('');
  const [annMessage, setAnnMessage] = useState('');
  const [annPriority, setAnnPriority] = useState<'normal' | 'high'>('normal');
  const [annBusy, setAnnBusy] = useState(false);
  const [annFeedback, setAnnFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Communication history filters + Admin metadata correction
  const [historyCatFilter, setHistoryCatFilter] = useState<'all' | CommunicationHistoryCategory>('all');
  const [historyStatusFilter, setHistoryStatusFilter] = useState<'all' | CommunicationDeliveryStatus>('all');
  const [historySearch, setHistorySearch] = useState('');
  const [correctionTarget, setCorrectionTarget] = useState<CommunicationHistoryRecord | null>(null);
  const [correctionField, setCorrectionField] = useState<'deliveryStatus' | 'notes'>('notes');
  const [correctionValue, setCorrectionValue] = useState('');
  const [correctionReason, setCorrectionReason] = useState('');
  const [correctionBusy, setCorrectionBusy] = useState(false);
  const [correctionFeedback, setCorrectionFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Staff consent withdrawal modal/inline form
  const [withdrawTarget, setWithdrawTarget] = useState<{
    patientUid: string;
    patientDocId: string;
    patientCode?: string;
    patientName: string;
    purpose: ConsentPurpose;
    purposeTitle: string;
    channel: ConsentChannel;
  } | null>(null);
  const [withdrawNotes, setWithdrawNotes] = useState('');
  const [withdrawBusy, setWithdrawBusy] = useState(false);
  const [consentTabFeedback, setConsentTabFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const filteredList = useMemo(() => {
    return visibleNotifications.filter((n) => {
      if (categoryFilter !== 'all' && n.category !== categoryFilter) return false;
      if (typeFilter !== 'all' && n.type !== typeFilter) return false;
      if (unreadOnly && isNotificationRead(n)) return false;
      return true;
    });
  }, [visibleNotifications, categoryFilter, typeFilter, unreadOnly, isNotificationRead]);

  const activeLinkedPatients = useMemo(() => {
    const linked = patientAccounts.filter((a) => a.status === 'active' && a.linkedPatientDocId);
    if (linked.length > 0) return linked;
    if (isDemoMode) {
      return [
        {
          uid: 'demo-patient-pat-1',
          email: 'aarav.mehta@example.com',
          name: 'Aarav Mehta',
          status: 'active' as const,
          linkedPatientDocId: 'pat-1',
          linkedPatientId: 'SC-2026-1041',
          createdAt: '2026-03-01T00:00:00.000Z',
        },
      ];
    }
    return [];
  }, [patientAccounts, isDemoMode]);

  const announcementEligibilitySummary = useMemo(() => {
    let optedIn = 0;
    let suppressed = 0;
    for (const acct of activeLinkedPatients) {
      const prefs = patientCommPreferencesList.find((p) => p.patientUid === acct.uid) || null;
      const consents = patientConsents.filter((c) => c.patientUid === acct.uid);
      const res = evaluatePatientCommunicationEligibility({
        type: 'patient_announcement',
        preferences: prefs,
        consents,
        patientUid: acct.uid,
      });
      if (res.allowed) optedIn += 1;
      else suppressed += 1;
    }
    return { total: activeLinkedPatients.length, optedIn, suppressed };
  }, [activeLinkedPatients, patientCommPreferencesList, patientConsents]);

  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return visibleCommunicationHistory.filter((item) => {
      if (historyCatFilter !== 'all' && item.category !== historyCatFilter) return false;
      if (historyStatusFilter !== 'all' && item.deliveryStatus !== historyStatusFilter) return false;
      if (q) {
        const hay = `${item.intendedRecipientLabel} ${item.title} ${item.preview} ${item.responsibleName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [visibleCommunicationHistory, historyCatFilter, historyStatusFilter, historySearch]);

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

  const handleSendAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (annBusy) return;
    setAnnBusy(true);
    setAnnFeedback(null);
    try {
      const res = await sendPatientAnnouncement({
        title: annTitle,
        message: annMessage,
        targetPatientUid: annTargetUid === 'all' ? undefined : annTargetUid,
        priority: annPriority,
      });
      setAnnTitle('');
      setAnnMessage('');
      setAnnFeedback({
        type: 'ok',
        text: `Processed in-app announcement: ${res.sentCount} created for opted-in patients, ${res.suppressedCount} suppressed (missing consent or disabled preference), ${res.duplicateSkippedCount} deduplicated.`,
      });
    } catch (err: any) {
      setAnnFeedback({
        type: 'err',
        text: err?.message || 'Unable to process patient announcement.',
      });
    } finally {
      setAnnBusy(false);
    }
  };

  const handleSubmitMetadataCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!correctionTarget || correctionBusy) return;
    setCorrectionBusy(true);
    setCorrectionFeedback(null);
    try {
      await correctCommunicationHistoryMetadata({
        commId: correctionTarget.id,
        field: correctionField,
        newValue: correctionValue,
        reason: correctionReason,
      });
      setCorrectionFeedback({
        type: 'ok',
        text: `Metadata correction audited on record ${correctionTarget.id}.`,
      });
      setCorrectionTarget(null);
      setCorrectionValue('');
      setCorrectionReason('');
    } catch (err: any) {
      setCorrectionFeedback({
        type: 'err',
        text: err?.message || 'Unable to correct communication metadata.',
      });
    } finally {
      setCorrectionBusy(false);
    }
  };

  const handleConfirmStaffWithdrawal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!withdrawTarget || withdrawBusy) return;
    setWithdrawBusy(true);
    setConsentTabFeedback(null);
    try {
      await recordPatientConsentChange({
        patientUid: withdrawTarget.patientUid,
        patientDocId: withdrawTarget.patientDocId,
        patientCode: withdrawTarget.patientCode,
        patientName: withdrawTarget.patientName,
        purpose: withdrawTarget.purpose,
        channel: withdrawTarget.channel,
        action: 'Withdrawn',
        notes: withdrawNotes.trim() || 'Patient-requested consent withdrawal recorded by clinic staff.',
      });
      setConsentTabFeedback({
        type: 'ok',
        text: `Recorded consent withdrawal for ${withdrawTarget.patientName} (${withdrawTarget.purposeTitle}).`,
      });
      setWithdrawTarget(null);
      setWithdrawNotes('');
    } catch (err: any) {
      setConsentTabFeedback({
        type: 'err',
        text: err?.message || 'Unable to record consent withdrawal.',
      });
    } finally {
      setWithdrawBusy(false);
    }
  };

  const toggleAlertRole = (r: StaffRole) => {
    setAlertRoles((prev) => (prev.includes(r) ? prev.filter((item) => item !== r) : [...prev, r]));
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
          In-app role- and consent-scoped notifications only (external SMS, WhatsApp, and Email providers are not integrated on the free tier). Notification messages automatically strip sensitive patient clinical details.
        </span>
      </div>

      {/* Role-scoped Panel Sub-Tabs */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2 flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => setSubTab('alerts')}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
            subTab === 'alerts'
              ? 'bg-slate-900 text-white dark:bg-teal-600'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Bell className="w-3.5 h-3.5" />
          <span>Staff Alerts ({visibleNotifications.length})</span>
        </button>

        {canAnnouncements && (
          <button
            type="button"
            onClick={() => setSubTab('announcements')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
              subTab === 'announcements'
                ? 'bg-slate-900 text-white dark:bg-teal-600'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Megaphone className="w-3.5 h-3.5" />
            <span>Patient Announcements</span>
          </button>
        )}

        {canViewHistory && (
          <button
            type="button"
            onClick={() => setSubTab('history')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
              subTab === 'history'
                ? 'bg-slate-900 text-white dark:bg-teal-600'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <ClipboardList className="w-3.5 h-3.5" />
            <span>Communication History ({visibleCommunicationHistory.length})</span>
          </button>
        )}

        {canViewConsents && (
          <button
            type="button"
            onClick={() => setSubTab('consents')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
              subTab === 'consents'
                ? 'bg-slate-900 text-white dark:bg-teal-600'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Patient Consents ({patientConsents.length})</span>
          </button>
        )}
      </div>

      {/* SUB-TAB 1: STAFF OPERATIONAL ALERTS */}
      {subTab === 'alerts' && (
        <div className="space-y-4">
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
                    {cat.replace(/_/g, ' ')}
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
                  aria-label="Close alert composer"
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
                    (r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => toggleAlertRole(r)}
                        className={`px-2 py-1 rounded border text-[11px] font-medium cursor-pointer ${
                          alertRoles.includes(r)
                            ? 'bg-slate-900 text-white border-slate-900 dark:bg-teal-600 dark:border-teal-600'
                            : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {r}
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
                        <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                          · {notif.category}
                          {notif.priority === 'high' ? ' · Priority' : ''}
                        </span>
                      </div>
                      <p className="text-slate-600 dark:text-slate-300">{notif.message}</p>
                      <div className="text-[11px] font-mono tabular-nums text-slate-400">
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
      )}

      {/* SUB-TAB 2: CONSENT-GATED PATIENT ANNOUNCEMENTS (ADMIN & RECEPTIONIST) */}
      {subTab === 'announcements' && canAnnouncements && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 text-xs">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Send Consent-Gated In-App Clinic Announcement
              </h3>
              <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                Announcements are delivered ONLY to active verified portal patients who have explicitly granted &ldquo;General Clinic Announcements&rdquo; consent and kept the preference enabled. Clinical diagnoses and prescriptions are strictly blocked.
              </p>
            </div>
            <div className="text-right font-mono tabular-nums text-[11px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2">
              <div className="text-slate-700 dark:text-slate-200 font-semibold">
                {announcementEligibilitySummary.optedIn} / {announcementEligibilitySummary.total} opted-in
              </div>
              <div className="text-slate-400">
                {announcementEligibilitySummary.suppressed} automatically suppressed
              </div>
            </div>
          </div>

          {annFeedback && (
            <div
              className={`p-3 rounded-lg border ${
                annFeedback.type === 'ok'
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                  : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
              }`}
            >
              {annFeedback.text}
            </div>
          )}

          <form onSubmit={handleSendAnnouncement} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">
                  Target Audience
                </label>
                <select
                  value={annTargetUid}
                  onChange={(e) => setAnnTargetUid(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  <option value="all">
                    All Opted-In Verified Patients ({announcementEligibilitySummary.total} linked)
                  </option>
                  {activeLinkedPatients.map((acct) => (
                    <option key={acct.uid} value={acct.uid}>
                      {acct.name} ({acct.linkedPatientId || acct.uid})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">
                  Priority
                </label>
                <select
                  value={annPriority}
                  onChange={(e) => setAnnPriority(e.target.value as 'normal' | 'high')}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  <option value="normal">Normal Announcement</option>
                  <option value="high">High Priority Operational Notice</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">
                Announcement Title *
              </label>
              <input
                type="text"
                required
                value={annTitle}
                onChange={(e) => setAnnTitle(e.target.value)}
                placeholder="e.g. Republic Day OPD Holiday Schedule"
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>

            <div>
              <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">
                Sanitized Message *
              </label>
              <textarea
                rows={3}
                required
                value={annMessage}
                onChange={(e) => setAnnMessage(e.target.value)}
                placeholder="e.g. Clinic OPD counters will operate from 09:00 AM to 01:00 PM this Saturday."
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={annBusy || activeLinkedPatients.length === 0}
                className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{annBusy ? 'Processing...' : 'Create In-App Announcement'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* SUB-TAB 3: ROLE-SCOPED COMMUNICATION HISTORY */}
      {subTab === 'history' && canViewHistory && (
        <div className="space-y-3 text-xs">
          {correctionFeedback && (
            <div
              className={`p-3 rounded-lg border ${
                correctionFeedback.type === 'ok'
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                  : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
              }`}
            >
              {correctionFeedback.text}
            </div>
          )}

          {/* Filters */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 flex flex-wrap items-center gap-2.5">
            <input
              type="text"
              value={historySearch}
              onChange={(e) => setHistorySearch(e.target.value)}
              placeholder="Search recipient, title or actor..."
              className="flex-1 min-w-[180px] px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            />
            <select
              value={historyCatFilter}
              onChange={(e) =>
                setHistoryCatFilter(e.target.value as 'all' | CommunicationHistoryCategory)
              }
              className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            >
              <option value="all">All Role-Scoped Categories</option>
              {(Object.keys(CATEGORY_LABELS) as CommunicationHistoryCategory[]).map((cat) => (
                <option key={cat} value={cat}>
                  {CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>
            <select
              value={historyStatusFilter}
              onChange={(e) =>
                setHistoryStatusFilter(e.target.value as 'all' | CommunicationDeliveryStatus)
              }
              className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            >
              <option value="all">All Delivery Statuses</option>
              <option value="In-App Created">In-App Created</option>
              <option value="Read by Recipient">Read by Recipient</option>
              <option value="Suppressed (No Consent)">Suppressed (No Consent)</option>
              <option value="Suppressed (Preference Disabled)">Suppressed (Preference Disabled)</option>
              <option value="Pending Provider Integration">Pending Provider Integration</option>
            </select>
          </div>

          {/* Admin Metadata Correction Modal/Inline Box */}
          {canCorrectMetadata && correctionTarget && (
            <form
              onSubmit={handleSubmitMetadataCorrection}
              className="bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-800 rounded-xl p-4 space-y-3"
            >
              <div className="flex items-center justify-between">
                <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Edit3 className="w-4 h-4 text-amber-600" />
                  <span>
                    Admin Metadata Correction — {correctionTarget.intendedRecipientLabel}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setCorrectionTarget(null)}
                  aria-label="Close metadata correction"
                  className="text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Field</label>
                  <select
                    value={correctionField}
                    onChange={(e) => {
                      const nextField = e.target.value as 'deliveryStatus' | 'notes';
                      setCorrectionField(nextField);
                      setCorrectionValue(
                        nextField === 'deliveryStatus'
                          ? correctionTarget.deliveryStatus
                          : correctionTarget.notes || ''
                      );
                    }}
                    className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    <option value="notes">Administrative Notes</option>
                    <option value="deliveryStatus">Delivery Status</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">New Value *</label>
                  {correctionField === 'deliveryStatus' ? (
                    <select
                      value={correctionValue}
                      onChange={(e) => setCorrectionValue(e.target.value)}
                      className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                    >
                      <option value="In-App Created">In-App Created</option>
                      <option value="Read by Recipient">Read by Recipient</option>
                      <option value="Suppressed (No Consent)">Suppressed (No Consent)</option>
                      <option value="Suppressed (Preference Disabled)">
                        Suppressed (Preference Disabled)
                      </option>
                      <option value="Pending Provider Integration">
                        Pending Provider Integration
                      </option>
                    </select>
                  ) : (
                    <input
                      type="text"
                      required
                      value={correctionValue}
                      onChange={(e) => setCorrectionValue(e.target.value)}
                      placeholder="Updated reconciliation note"
                      className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                    />
                  )}
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Audit Reason (min 5 chars) *</label>
                <input
                  type="text"
                  required
                  minLength={5}
                  value={correctionReason}
                  onChange={(e) => setCorrectionReason(e.target.value)}
                  placeholder="Explain why this communication log metadata requires correction"
                  className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCorrectionTarget(null)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={correctionBusy}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-teal-600 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  {correctionBusy ? 'Saving...' : 'Save Audited Correction'}
                </button>
              </div>
            </form>
          )}

          {/* Records List */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
            {filteredHistory.length === 0 ? (
              <div className="p-8 text-center text-slate-400">
                No communication history records visible for your role ({role}).
              </div>
            ) : (
              filteredHistory.map((item) => {
                const isSuppressed = item.deliveryStatus.startsWith('Suppressed');
                const isRead = item.deliveryStatus === 'Read by Recipient';
                return (
                  <div key={item.id} className="p-4 space-y-1.5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-0.5 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-slate-900 dark:text-white">
                            {item.intendedRecipientLabel}
                          </span>
                          <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                            · {CATEGORY_LABELS[item.category]} · {item.channel}
                          </span>
                        </div>
                        <div className="font-medium text-slate-800 dark:text-slate-200">
                          {item.title}
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-400">
                          {item.preview}
                        </p>
                      </div>

                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <span
                          className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${
                            isSuppressed
                              ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                              : isRead
                              ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                              : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          {item.deliveryStatus}
                        </span>
                        <span className="text-[11px] font-mono tabular-nums text-slate-400">
                          {formatDateTime(item.timestamp)}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-slate-500 dark:text-slate-400">
                      <div>
                        Actor: {item.responsibleName} ({item.responsibleRole}) · Consent at time:{' '}
                        <span className="font-semibold text-slate-700 dark:text-slate-300">
                          {item.consentStatusAtTime}
                        </span>
                        {item.notes ? ` · Note: ${item.notes}` : ''}
                      </div>

                      {canCorrectMetadata && (
                        <button
                          type="button"
                          onClick={() => {
                            setCorrectionTarget(item);
                            setCorrectionField('notes');
                            setCorrectionValue(item.notes || '');
                            setCorrectionReason('');
                          }}
                          className="text-teal-700 dark:text-teal-400 font-semibold hover:underline flex items-center gap-1 cursor-pointer"
                        >
                          <Edit3 className="w-3 h-3" />
                          <span>Correct Metadata</span>
                        </button>
                      )}
                    </div>

                    {item.metadataCorrections && item.metadataCorrections.length > 0 && (
                      <div className="mt-1.5 p-2 rounded bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300 space-y-0.5">
                        {item.metadataCorrections.map((mc, idx) => (
                          <div key={idx}>
                            <span className="font-semibold">{mc.correctedByName}</span> corrected{' '}
                            <span className="font-mono">{mc.field}</span> ({mc.previousValue || 'empty'}{' '}
                            &rarr; {mc.newValue}) · Reason: {mc.reason} ·{' '}
                            <span className="font-mono tabular-nums">
                              {formatDateTime(mc.correctedAt)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB 4: PATIENT CONSENT STATUS & PATIENT-REQUESTED WITHDRAWAL */}
      {subTab === 'consents' && canViewConsents && (
        <div className="space-y-4 text-xs">
          <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 flex items-start gap-2.5 text-[11px] text-amber-900 dark:text-amber-200">
            <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <span>
              <strong>Consent Governance Rule:</strong> Clinic staff can view patient communication consent status and record a <strong>patient-requested withdrawal</strong> (e.g. phone or front-desk request). Staff can never silently grant consent on a patient&apos;s behalf.
            </span>
          </div>

          {consentTabFeedback && (
            <div
              className={`p-3 rounded-lg border ${
                consentTabFeedback.type === 'ok'
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                  : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
              }`}
            >
              {consentTabFeedback.text}
            </div>
          )}

          {withdrawTarget && (
            <form
              onSubmit={handleConfirmStaffWithdrawal}
              className="bg-white dark:bg-slate-900 border border-rose-300 dark:border-rose-800 rounded-xl p-4 space-y-3"
            >
              <div className="flex items-center justify-between">
                <div className="font-bold text-slate-900 dark:text-white">
                  Record Patient-Requested Withdrawal — {withdrawTarget.patientName}
                </div>
                <button
                  type="button"
                  onClick={() => setWithdrawTarget(null)}
                  aria-label="Close withdrawal form"
                  className="text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-300">
                Purpose: <strong>{withdrawTarget.purposeTitle}</strong> ({withdrawTarget.channel})
              </p>
              <div>
                <label className="block font-semibold mb-1">
                  Desk / Phone Request Reference *
                </label>
                <input
                  type="text"
                  required
                  value={withdrawNotes}
                  onChange={(e) => setWithdrawNotes(e.target.value)}
                  placeholder="e.g. Patient called front desk requesting opt-out"
                  className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setWithdrawTarget(null)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={withdrawBusy}
                  className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  {withdrawBusy ? 'Recording...' : 'Confirm Withdrawal'}
                </button>
              </div>
            </form>
          )}

          {/* Linked Patient Consent Matrix */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
            {activeLinkedPatients.length === 0 ? (
              <div className="p-8 text-center text-slate-400">
                No verified patient portal accounts found.
              </div>
            ) : (
              activeLinkedPatients.map((acct) => {
                const patConsents = patientConsents.filter((c) => c.patientUid === acct.uid);
                return (
                  <div key={acct.uid} className="p-4 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-bold text-slate-900 dark:text-white">
                          {acct.name}
                        </span>
                        <span className="ml-2 text-[11px] font-mono text-slate-500">
                          {acct.linkedPatientId || acct.linkedPatientDocId}
                        </span>
                      </div>
                      <span className="text-[11px] text-slate-400 font-mono">{acct.email}</span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                      {CONSENT_PURPOSE_CATALOG.map((item) => {
                        const rec = patConsents.find((c) => c.purpose === item.purpose);
                        const status = rec ? rec.status : 'Not Recorded';
                        return (
                          <div
                            key={item.purpose}
                            className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                                {item.title}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                Status:{' '}
                                <span
                                  className={
                                    status === 'Granted'
                                      ? 'text-emerald-700 dark:text-emerald-300 font-semibold'
                                      : status === 'Withdrawn'
                                      ? 'text-rose-700 dark:text-rose-300 font-semibold'
                                      : 'text-slate-500'
                                  }
                                >
                                  {status}
                                </span>
                                {rec ? ` · ${rec.channel}` : ''}
                              </div>
                            </div>

                            {status === 'Granted' && rec && (
                              <button
                                type="button"
                                onClick={() => {
                                  setWithdrawTarget({
                                    patientUid: acct.uid,
                                    patientDocId: rec.patientDocId,
                                    patientCode: rec.patientCode,
                                    patientName: acct.name,
                                    purpose: item.purpose,
                                    purposeTitle: item.title,
                                    channel: rec.channel,
                                  });
                                  setWithdrawNotes('');
                                }}
                                className="shrink-0 px-2 py-1 rounded border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-[11px] font-semibold cursor-pointer"
                              >
                                Record Withdrawal
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Append-Only Consent Audit Log */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5">
            <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <History className="w-4 h-4 text-teal-600" />
              <span>Append-Only Consent Audit Trail ({patientConsentHistory.length})</span>
            </div>
            {patientConsentHistory.length === 0 ? (
              <p className="text-slate-400 py-4 text-center">No consent changes logged yet.</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-60 overflow-y-auto">
                {patientConsentHistory.map((h) => (
                  <div
                    key={h.id}
                    className="py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                  >
                    <div>
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {h.patientName}
                      </span>{' '}
                      · {h.purpose} · {h.previousStatus} &rarr;{' '}
                      <span
                        className={
                          h.action === 'Granted'
                            ? 'font-semibold text-emerald-700 dark:text-emerald-300'
                            : 'font-semibold text-rose-700 dark:text-rose-300'
                        }
                      >
                        {h.action}
                      </span>{' '}
                      · By {h.responsibleActorType} ({h.responsibleName})
                    </div>
                    <span className="font-mono tabular-nums text-slate-400">
                      {formatDateTime(h.timestamp)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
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
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="SmartCare Notification and Communication Center"
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-4xl w-full shadow-2xl overflow-hidden animate-in fade-in zoom-in-95"
      >
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
              <Bell className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                SmartCare Notification &amp; Communication Center
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Role-scoped alerts, consent-gated announcements &amp; communication audit log
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close notification center"
            className="p-1.5 rounded-md text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer shrink-0"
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
