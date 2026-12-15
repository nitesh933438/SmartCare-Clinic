import React, { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { useLanguage } from '../../context/LanguageContext';
import { NavModule } from '../layout/Sidebar';
import {
  ClinicAutomationControlSettings,
  ExpenseApprovalPolicy,
} from '../../types/clinic';
import { DEFAULT_CLINIC_AUTOMATION_SETTINGS } from '../../lib/clinicAutomation';
import {
  Activity,
  AlertCircle,
  ArrowUpRight,
  Bell,
  CalendarClock,
  Check,
  CheckCircle2,
  Database,
  IndianRupee,
  Loader2,
  Pill,
  Play,
  RotateCcw,
  Server,
  ShieldCheck,
  Sparkles,
  Stethoscope,
} from 'lucide-react';

interface ToggleRowProps {
  id: string;
  label: string;
  description: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
}

const AutomationToggleRow: React.FC<ToggleRowProps> = ({
  id,
  label,
  description,
  checked,
  disabled = false,
  onChange,
}) => (
  <div className="flex items-start justify-between gap-4 py-3 border-b border-slate-100 dark:border-slate-800 last:border-b-0">
    <div className="min-w-0 flex-1">
      <label
        htmlFor={id}
        className="text-xs font-semibold text-slate-900 dark:text-white block cursor-pointer"
      >
        {label}
      </label>
      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
        {description}
      </p>
    </div>
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed mt-0.5 ${
        checked
          ? 'bg-teal-600 border-teal-600 dark:bg-teal-500 dark:border-teal-500'
          : 'bg-slate-200 border-slate-300 dark:bg-slate-800 dark:border-slate-700'
      }`}
    >
      <span
        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
          checked ? 'translate-x-5' : 'translate-x-1'
        }`}
      />
    </button>
  </div>
);

interface AutomationControlTabProps {
  onNavigate?: (module: NavModule) => void;
}

export const AutomationControlTab: React.FC<AutomationControlTabProps> = ({ onNavigate }) => {
  const { currentUser } = useAuth();
  const { language } = useLanguage();
  const {
    automationSettings,
    automationLastRunSummary,
    isAutomationRunning,
    updateAutomationSettings,
    runMasterAutomationCycle,
    workflowAutomationRules,
    saveWorkflowAutomationRule,
    expensePolicy,
    updateExpensePolicy,
    formatDateTime,
    canPerform,
  } = useData();

  const isHi = language === 'hi';
  const isAdmin = currentUser?.role === 'Admin' || canPerform('settings', 'edit');

  const [form, setForm] = useState<ClinicAutomationControlSettings>(automationSettings);
  const [expForm, setExpForm] = useState<ExpenseApprovalPolicy>(expensePolicy);
  const [saving, setSaving] = useState(false);
  const [savingExpense, setSavingExpense] = useState(false);
  const [ruleBusyId, setRuleBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    setForm(automationSettings);
  }, [automationSettings]);

  useEffect(() => {
    setExpForm(expensePolicy);
  }, [expensePolicy]);

  const handleSaveControls = async () => {
    if (!isAdmin) return;
    setNotice(null);
    setSaving(true);
    try {
      await updateAutomationSettings(form);
      setNotice({
        type: 'ok',
        text: isHi
          ? 'सभी ऑटोमेशन नियंत्रण सफलतापूर्वक सहेजे गए।'
          : 'All clinic automation controls saved and synced to Firestore.',
      });
      setTimeout(() => setNotice(null), 4000);
    } catch (err: any) {
      setNotice({
        type: 'err',
        text: err?.message || 'Failed to save automation settings.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefaults = () => {
    if (!isAdmin) return;
    setForm({
      ...DEFAULT_CLINIC_AUTOMATION_SETTINGS,
      updatedAt: form.updatedAt,
      updatedByName: form.updatedByName,
    });
  };

  const handleRunNow = async () => {
    setNotice(null);
    try {
      const summary = await runMasterAutomationCycle('manual');
      if (summary) {
        setNotice({
          type: 'ok',
          text: isHi
            ? `ऑटोमेशन जांच पूर्ण: ${summary.totalTriggeredCount} नए अलर्ट/कार्य बनाए गए।`
            : `Automation cycle completed: ${summary.totalTriggeredCount} new item(s) triggered across ${summary.modules.filter((m) => m.status === 'executed').length} active module(s).`,
        });
      }
    } catch (err: any) {
      setNotice({
        type: 'err',
        text: err?.message || 'Automation cycle failed.',
      });
    }
  };

  const handleToggleWorkflowRule = async (ruleId: string, enabled: boolean) => {
    if (!isAdmin) return;
    const existing = workflowAutomationRules.find((r) => r.id === ruleId);
    if (!existing) return;
    setRuleBusyId(ruleId);
    setNotice(null);
    try {
      await saveWorkflowAutomationRule({ ...existing, enabled });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to update workflow trigger.' });
    } finally {
      setRuleBusyId(null);
    }
  };

  const handleSaveExpensePolicy = async () => {
    if (!isAdmin) return;
    setSavingExpense(true);
    setNotice(null);
    try {
      await updateExpensePolicy(
        {
          ...expForm,
          autoApproveLimit: Math.max(0, Number(expForm.autoApproveLimit) || 0),
          accountantLimit: Math.max(0, Number(expForm.accountantLimit) || 0),
        },
        currentUser?.name || 'Admin'
      );
      setNotice({
        type: 'ok',
        text: isHi
          ? 'खर्च ऑटो-अनुमोदन सीमा सहेजी गई।'
          : 'Expense auto-approval threshold policy saved.',
      });
      setTimeout(() => setNotice(null), 4000);
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Failed to update expense policy.' });
    } finally {
      setSavingExpense(false);
    }
  };

  return (
    <div className="space-y-5">
      {notice && (
        <div
          role="status"
          className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
            notice.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
          }`}
        >
          {notice.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      {/* 1. Master Automation Engine & Live Run Controls */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3.5">
          <div className="flex items-start gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-teal-50 dark:bg-teal-950/70 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {isHi
                  ? 'मास्टर क्लिनिक ऑटोमेशन इंजन और नियंत्रण'
                  : 'Master Clinic Automation Engine & Cadence'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {isHi
                  ? 'लॉगिन और सक्रिय सत्र के दौरान सभी स्वीकृत स्वचालित कार्य, अलर्ट और जाँचें सुरक्षित रूप से चलती हैं।'
                  : 'Automatically runs enabled clinic checks on session start & periodic intervals using idempotent deduplication.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isAutomationRunning}
            onClick={handleRunNow}
            className="min-h-[40px] px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 shrink-0"
          >
            {isAutomationRunning ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Play className="w-3.5 h-3.5" />
            )}
            <span>
              {isAutomationRunning
                ? isHi
                  ? 'जांच चल रही है...'
                  : 'Running Checks...'
                : isHi
                  ? 'अभी सभी ऑटोमेशन चलाएं'
                  : 'Run Enabled Checks Now'}
            </span>
          </button>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          <AutomationToggleRow
            id="auto-master-switch"
            label={isHi ? 'मास्टर ऑटोमेशन सक्रिय करें' : 'Enable Master Clinic Automation'}
            description={
              isHi
                ? 'बंद करने पर सभी पृष्ठभूमि स्वचालित जाँचें और ऑटो-रूम असाइनमेंट तुरंत रुक जाएंगे।'
                : 'Global kill-switch for all automatic session checks, alert dispatches, and smart queue room assignment.'
            }
            checked={form.masterAutomationEnabled}
            disabled={!isAdmin}
            onChange={(val) => setForm({ ...form, masterAutomationEnabled: val })}
          />
          <AutomationToggleRow
            id="auto-session-start"
            label={isHi ? 'लॉगिन/सत्र शुरू होते ही स्वतः चलाएं' : 'Auto-Run Checks on Staff Session Start'}
            description={
              isHi
                ? 'स्टाफ डैशबोर्ड खुलने पर कूलडाउन समय के अनुसार स्वचालित कार्य व अलर्ट जाँचता है।'
                : 'Automatically executes enabled checks after sign-in once the quota-safe cooldown window elapses.'
            }
            checked={form.autoRunOnSessionStart}
            disabled={!isAdmin || !form.masterAutomationEnabled}
            onChange={(val) => setForm({ ...form, autoRunOnSessionStart: val })}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-2 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              {isHi ? 'बैकग्राउंड जांच कूलडाउन (मिनट)' : 'Background Check Cooldown (minutes)'}
            </label>
            <input
              type="number"
              min={5}
              max={1440}
              disabled={!isAdmin}
              value={form.backgroundCheckCooldownMinutes}
              onChange={(e) =>
                setForm({
                  ...form,
                  backgroundCheckCooldownMinutes: Math.max(5, Math.min(1440, Number(e.target.value) || 15)),
                })
              }
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono tabular-nums"
            />
            <span className="text-[11px] text-slate-400 mt-1 block">
              Min 5 mins · Prevents duplicate Firestore reads/writes
            </span>
          </div>

          <div className="sm:col-span-2 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-lg p-3 flex flex-col justify-center">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                {isHi ? 'अंतिम स्वचालित चक्र स्थिति' : 'Latest Automation Run Diagnostics'}
              </span>
              {automationLastRunSummary && (
                <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {formatDateTime(automationLastRunSummary.executedAt)} · {automationLastRunSummary.mode.toUpperCase()}
                </span>
              )}
            </div>
            {automationLastRunSummary ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 mt-2">
                {automationLastRunSummary.modules.map((m) => (
                  <div
                    key={m.moduleId}
                    className="flex items-center justify-between gap-2 text-[11px] px-2 py-1 rounded bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700/70"
                  >
                    <span className="truncate font-medium text-slate-700 dark:text-slate-200">
                      {m.label}
                    </span>
                    <span
                      className={`font-mono text-[10px] shrink-0 ${
                        m.status === 'executed'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : m.status === 'error'
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-slate-400'
                      }`}
                      title={m.detail}
                    >
                      {m.status === 'executed' ? `+${m.triggeredCount}` : m.status}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                {isHi
                  ? 'अभी इस सत्र में कोई जांच नहीं चली — ऊपर दिए बटन से तुरंत जांचें।'
                  : 'No cycle recorded yet in this browser tab. Checks trigger automatically or via "Run Enabled Checks Now".'}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* 2. Clinical Workflow & Operational Task Triggers */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-teal-600 dark:text-teal-400" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {isHi ? 'क्लिनिकल वर्कफ़्लो और कार्य नियम' : 'Clinical Workflow & Task Automation'}
            </h3>
          </div>
          {onNavigate && canPerform('tasks', 'view') && (
            <button
              type="button"
              onClick={() => onNavigate('tasks')}
              className="text-xs font-semibold text-teal-600 dark:text-teal-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <span>{isHi ? 'कार्य नियम खोलें' : 'Open Tasks & Rules'}</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <AutomationToggleRow
          id="auto-workflow-sweep"
          label={isHi ? 'ऑटोमैटिक टास्क ट्रिगर स्वीप' : 'Auto-Evaluate Workflow Task Triggers'}
          description={
            isHi
              ? 'केयर प्लान समीक्षा, एक्सपायरी बैच, QA सुधार और दस्तावेज़ जांच से स्वतः कार्य बनाता है।'
              : 'Automatically generates tasks for care-plan reviews, inventory expiries, missed follow-ups, and QA corrections.'
          }
          checked={form.workflowAutoSweepEnabled}
          disabled={!isAdmin || !form.masterAutomationEnabled}
          onChange={(val) => setForm({ ...form, workflowAutoSweepEnabled: val })}
        />
        <AutomationToggleRow
          id="auto-workflow-due"
          label={isHi ? 'देय एवं विलंबित कार्य सूचनाएं' : 'Auto-Send Due & Overdue Task Escalations'}
          description={
            isHi
              ? 'कार्य की अंतिम तिथि निकट आने या निकल जाने पर संबंधित स्टाफ व एडमिन को अलर्ट भेजता है।'
              : 'Notifies assigned staff and admins when operational tasks are due within 24h or overdue.'
          }
          checked={form.workflowDueAlertsEnabled}
          disabled={!isAdmin || !form.masterAutomationEnabled}
          onChange={(val) => setForm({ ...form, workflowDueAlertsEnabled: val })}
        />

        {/* Quick Rule Toggles */}
        {workflowAutomationRules.length > 0 && (
          <div className="pt-2">
            <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-2">
              {isHi ? 'सक्रिय वर्कफ़्लो ट्रिगर (तुरंत चालू/बंद करें)' : 'Active Workflow Trigger Rules'}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {workflowAutomationRules.map((rule) => (
                <div
                  key={rule.id}
                  className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                      {rule.name}
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                      {rule.targetAssigneeRole} · +{rule.dueDaysOffset}d due · {rule.defaultPriority}
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={rule.enabled}
                    disabled={!isAdmin || ruleBusyId === rule.id}
                    onClick={() => void handleToggleWorkflowRule(rule.id, !rule.enabled)}
                    className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors cursor-pointer disabled:opacity-50 ${
                      rule.enabled
                        ? 'bg-teal-600 border-teal-600'
                        : 'bg-slate-200 border-slate-300 dark:bg-slate-700 dark:border-slate-600'
                    }`}
                  >
                    <span
                      className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                        rule.enabled ? 'translate-x-4' : 'translate-x-0.5'
                      }`}
                    />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 3. Pharmacy & Inventory + 4. OPD Queue & Follow-Ups */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Pharmacy & Stock Safety */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
            <Pill className="w-4 h-4 text-teal-600 dark:text-teal-400" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {isHi ? 'फार्मेसी स्टॉक और एक्सपायरी नियंत्रण' : 'Pharmacy Stock & Expiry Controls'}
            </h3>
          </div>

          <AutomationToggleRow
            id="auto-stock-alerts"
            label={isHi ? 'कम स्टॉक व एक्सपायरी ऑटो-अलर्ट' : 'Auto Low-Stock & Expiry Alerts'}
            description={
              isHi
                ? 'कम स्टॉक या एक्सपायरी के करीब दवाओं की दैनिक सूचना फार्मासिस्ट और एडमिन को भेजता है।'
                : 'Dispatches daily deduplicated stock & expiry notifications to Pharmacist and Admin.'
            }
            checked={form.stockAutoAlertsEnabled}
            disabled={!isAdmin || !form.masterAutomationEnabled}
            onChange={(val) => setForm({ ...form, stockAutoAlertsEnabled: val })}
          />

          <div className="pt-1 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {isHi ? 'एक्सपायरी चेतावनी दिन (Lead Days)' : 'Expiry Alert Lead Window (days)'}
              </label>
              <input
                type="number"
                min={7}
                max={180}
                disabled={!isAdmin}
                value={form.expiryAlertLeadDays}
                onChange={(e) =>
                  setForm({
                    ...form,
                    expiryAlertLeadDays: Math.max(7, Math.min(180, Number(e.target.value) || 90)),
                  })
                }
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono tabular-nums"
              />
            </div>

            <div className="p-2.5 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <div className="text-[11px] text-emerald-900 dark:text-emerald-200">
                <span className="font-semibold block">Expired Batch Dispense Block</span>
                Always enforced by FEFO pharmacy safety guard.
              </div>
            </div>
          </div>
        </div>

        {/* OPD Queue & Follow-ups */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
            <Stethoscope className="w-4 h-4 text-teal-600 dark:text-teal-400" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {isHi ? 'OPD कतार, रूम और फॉलो-अप' : 'OPD Queue, Room & Follow-Up Controls'}
            </h3>
          </div>

          <AutomationToggleRow
            id="auto-queue-room"
            label={isHi ? 'टोकन कॉल पर ऑटो रूम सुझाव' : 'Auto-Assign Available Room on Queue Call'}
            description={
              isHi
                ? 'अगला मरीज़ बुलाते समय खाली परामर्श कक्ष स्वतः असाइन करता है।'
                : 'Automatically assigns an available branch consultation room when calling the next waiting token.'
            }
            checked={form.queueAutoAssignAvailableRoom}
            disabled={!isAdmin || !form.masterAutomationEnabled}
            onChange={(val) => setForm({ ...form, queueAutoAssignAvailableRoom: val })}
          />
          <AutomationToggleRow
            id="auto-followup-alerts"
            label={isHi ? 'फॉलो-अप ओवरड्यू रीकॉल अलर्ट' : 'Auto Follow-Up & Recall Alerts'}
            description={
              isHi
                ? 'मरीज़ की फॉलो-अप तिथि बीतने पर रिसेप्शन व डॉक्टर को स्वतः अलर्ट भेजता है।'
                : 'Alerts reception and doctors when scheduled follow-ups pass grace window.'
            }
            checked={form.followUpAutoAlertsEnabled}
            disabled={!isAdmin || !form.masterAutomationEnabled}
            onChange={(val) => setForm({ ...form, followUpAutoAlertsEnabled: val })}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-1">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {isHi ? 'वेटिंग स्क्रीन रिफ्रेश (सेकंड)' : 'Waiting Display Refresh (sec)'}
              </label>
              <input
                type="number"
                min={10}
                max={300}
                disabled={!isAdmin}
                value={form.waitingDisplayRefreshSeconds}
                onChange={(e) =>
                  setForm({
                    ...form,
                    waitingDisplayRefreshSeconds: Math.max(10, Math.min(300, Number(e.target.value) || 30)),
                  })
                }
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {isHi ? 'फॉलो-अप ग्रेस दिन' : 'Follow-Up Grace Period (days)'}
              </label>
              <input
                type="number"
                min={0}
                max={30}
                disabled={!isAdmin}
                value={form.followUpOverdueGraceDays}
                onChange={(e) =>
                  setForm({
                    ...form,
                    followUpOverdueGraceDays: Math.max(0, Math.min(30, Number(e.target.value) || 0)),
                  })
                }
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono tabular-nums"
              />
            </div>
          </div>
        </div>
      </div>

      {/* 5. Governance, IT, Service Quality, Workforce & Backup + Finance Auto-Approval */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Ops, IT, Workforce & Backup */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
            <Server className="w-4 h-4 text-teal-600 dark:text-teal-400" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {isHi ? 'IT, शिकायत SLA, शिफ्ट और बैकअप अलर्ट' : 'IT, SLA, Workforce & Backup Alerts'}
            </h3>
          </div>

          <AutomationToggleRow
            id="auto-it-expiry"
            label={isHi ? 'IT वारंटी व लाइसेंस रिमाइंडर' : 'Auto IT Warranty & License Reminders'}
            description="Automatically dispatches deduplicated IT asset warranty & software renewal notices."
            checked={form.itAutoExpiryRemindersEnabled}
            disabled={!isAdmin || !form.masterAutomationEnabled}
            onChange={(val) => setForm({ ...form, itAutoExpiryRemindersEnabled: val })}
          />
          <AutomationToggleRow
            id="auto-complaint-sla"
            label={isHi ? 'शिकायत SLA ओवरड्यू अलर्ट' : 'Auto Service Quality Complaint SLA Watch'}
            description="Highlights patient complaints approaching or exceeding SLA resolution thresholds."
            checked={form.complaintSlaAutoAlertEnabled}
            disabled={!isAdmin || !form.masterAutomationEnabled}
            onChange={(val) => setForm({ ...form, complaintSlaAutoAlertEnabled: val })}
          />
          <AutomationToggleRow
            id="auto-workforce-shift"
            label={isHi ? 'स्टाफ शिफ्ट कवरेज अलर्ट' : 'Auto Workforce Shift Coverage Alerts'}
            description="Detects unfilled shifts or upcoming duty reminders on roster schedules."
            checked={form.workforceAutoShiftAlertEnabled}
            disabled={!isAdmin || !form.masterAutomationEnabled}
            onChange={(val) => setForm({ ...form, workforceAutoShiftAlertEnabled: val })}
          />
          <AutomationToggleRow
            id="auto-backup-reminder"
            label={isHi ? 'बैकअप निर्यात रिमाइंडर' : 'Auto Clinic Backup Export Reminder'}
            description="Alerts Clinic Admins when no verified JSON backup export has been recorded within interval."
            checked={form.backupReminderEnabled}
            disabled={!isAdmin || !form.masterAutomationEnabled}
            onChange={(val) => setForm({ ...form, backupReminderEnabled: val })}
          />

          <div className="pt-1 text-xs">
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              <Database className="w-3.5 h-3.5 inline mr-1 text-teal-600" />
              {isHi ? 'बैकअप रिमाइंडर अंतराल (दिन)' : 'Backup Reminder Interval (days)'}
            </label>
            <input
              type="number"
              min={1}
              max={90}
              disabled={!isAdmin}
              value={form.backupReminderIntervalDays}
              onChange={(e) =>
                setForm({
                  ...form,
                  backupReminderIntervalDays: Math.max(1, Math.min(90, Number(e.target.value) || 7)),
                })
              }
              className="w-full sm:w-48 px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono tabular-nums"
            />
          </div>
        </div>

        {/* Expense Auto-Approval Thresholds */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <IndianRupee className="w-4 h-4 text-teal-600 dark:text-teal-400" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {isHi ? 'खर्च ऑटो-अनुमोदन सीमा (Expense Policy)' : 'Expense Auto-Approval Controls'}
              </h3>
            </div>
            {onNavigate && canPerform('expenses', 'view') && (
              <button
                type="button"
                onClick={() => onNavigate('expenses')}
                className="text-xs font-semibold text-teal-600 dark:text-teal-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Expenses</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Auto-Approve Up To (₹)
              </label>
              <input
                type="number"
                min={0}
                disabled={!isAdmin}
                value={expForm.autoApproveLimit}
                onChange={(e) =>
                  setExpForm({ ...expForm, autoApproveLimit: Math.max(0, Number(e.target.value) || 0) })
                }
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Accountant Approval Cap (₹)
              </label>
              <input
                type="number"
                min={0}
                disabled={!isAdmin}
                value={expForm.accountantLimit}
                onChange={(e) =>
                  setExpForm({ ...expForm, accountantLimit: Math.max(0, Number(e.target.value) || 0) })
                }
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono tabular-nums"
              />
            </div>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            <AutomationToggleRow
              id="exp-rec-submit"
              label="Allow Receptionist Expense Submissions"
              description="Receptionists can submit front-desk petty expenses subject to auto-approval & audit rules."
              checked={expForm.allowReceptionistSubmit}
              disabled={!isAdmin}
              onChange={(val) => setExpForm({ ...expForm, allowReceptionistSubmit: val })}
            />
            <AutomationToggleRow
              id="exp-pharm-submit"
              label="Allow Pharmacist Expense Submissions"
              description="Pharmacists can log dispensary supply expenses up to policy limits."
              checked={expForm.allowPharmacistSubmit}
              disabled={!isAdmin}
              onChange={(val) => setExpForm({ ...expForm, allowPharmacistSubmit: val })}
            />
            <AutomationToggleRow
              id="exp-doc-submit"
              label="Allow Doctor Expense Submissions"
              description="Doctors can submit clinical equipment or CME expenses for review."
              checked={expForm.allowDoctorSubmit}
              disabled={!isAdmin}
              onChange={(val) => setExpForm({ ...expForm, allowDoctorSubmit: val })}
            />
          </div>

          {isAdmin && (
            <div className="flex justify-end pt-1">
              <button
                type="button"
                disabled={savingExpense}
                onClick={handleSaveExpensePolicy}
                className="min-h-[40px] px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Check className="w-3.5 h-3.5 text-teal-600" />
                <span>{savingExpense ? 'Saving Policy...' : 'Save Expense Policy'}</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Save Action Footer */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="text-xs text-slate-500 dark:text-slate-400">
          {!isAdmin
            ? isHi
              ? 'केवल एडमिन ही ऑटोमेशन नियंत्रण बदल सकते हैं।'
              : 'Read-only view: only Clinic Admins can modify automation settings.'
            : form.updatedAt
              ? `Last updated ${formatDateTime(form.updatedAt)}${form.updatedByName ? ` by ${form.updatedByName}` : ''}`
              : 'Changes take effect immediately across all connected devices.'}
        </div>

        {isAdmin && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={handleResetDefaults}
              className="min-h-[40px] px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{isHi ? 'डिफ़ॉल्ट पर रीसेट करें' : 'Reset Defaults'}</span>
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSaveControls}
              className="min-h-[40px] px-4 py-2 rounded-lg bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <Check className="w-3.5 h-3.5" />
              <span>
                {saving
                  ? isHi
                    ? 'सहेज रहे हैं...'
                    : 'Saving...'
                  : isHi
                    ? 'ऑटोमेशन नियंत्रण सहेजें'
                    : 'Save Automation Controls'}
              </span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
