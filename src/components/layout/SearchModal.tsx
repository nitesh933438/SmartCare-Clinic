import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { useLanguage } from '../../context/LanguageContext';
import { canAccessQaCase } from '../../lib/clinicalQa';
import { canAccessWorkflowTask, maskPatientReferenceForViewer } from '../../lib/workflowTasks';
import { NavModule } from './Sidebar';
import {
  Search,
  X,
  Users,
  Pill,
  Receipt,
  Calendar,
  ArrowRight,
  FlaskConical,
  AlertOctagon,
  ClipboardCheck,
  ListTodo,
  BookOpenCheck,
  ShieldAlert,
  ArrowLeftRight,
  Siren,
  Gauge,
  Truck,
} from 'lucide-react';

interface SearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigate: (module: NavModule) => void;
}

export const SearchModal: React.FC<SearchModalProps> = ({
  isOpen,
  onClose,
  onNavigate,
}) => {
  const { currentUser } = useAuth();
  const { patients, medicines, invoices, appointments, diagnosticOrders, clinicalSafetyObservations, clinicalQaCases, workflowTasks, clinicalKnowledgeDocs, patientSafetyIncidents, clinicalHandovers, patientSafetyAlerts, clinicalQualityIndicatorDefs, clinicalQualityAudits, clinicalQualityImprovementPlans, transportRequests, departments, staff, canPerform } = useData();
  const { t } = useLanguage();
  const [query, setQuery] = useState('');
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      previousFocusRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
    } else if (previousFocusRef.current) {
      previousFocusRef.current.focus();
      previousFocusRef.current = null;
    }
  }, [isOpen]);

  // Keyboard listener for 'Escape' while open
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const trimmed = query.trim().toLowerCase();

  const filteredPatients = query
    ? patients.filter(
        (p) =>
          p.name.toLowerCase().includes(trimmed) ||
          p.patientId.toLowerCase().includes(trimmed) ||
          p.phone.includes(trimmed)
      ).slice(0, 4)
    : [];

  const filteredMedicines = query
    ? medicines.filter(
        (m) =>
          m.name.toLowerCase().includes(trimmed) ||
          m.genericName.toLowerCase().includes(trimmed) ||
          m.batchNumber.toLowerCase().includes(trimmed)
      ).slice(0, 4)
    : [];

  const filteredInvoices = query
    ? invoices.filter(
        (i) =>
          i.invoiceNumber.toLowerCase().includes(trimmed) ||
          i.patientName.toLowerCase().includes(trimmed)
      ).slice(0, 3)
    : [];

  const filteredAppointments = query
    ? appointments.filter(
        (a) =>
          a.patientName.toLowerCase().includes(trimmed) ||
          a.doctorName.toLowerCase().includes(trimmed)
      ).slice(0, 3)
    : [];

  const filteredLabOrders = query
    ? diagnosticOrders
        .filter(
          (o) =>
            o.orderNumber.toLowerCase().includes(trimmed) ||
            o.patientName.toLowerCase().includes(trimmed) ||
            o.tests.some(
              (test) =>
                test.testCode.toLowerCase().includes(trimmed) ||
                test.testName.toLowerCase().includes(trimmed)
            )
        )
        .slice(0, 3)
    : [];

  const filteredSafetyObs =
    query && canPerform('clinicalSafety', 'view')
      ? clinicalSafetyObservations
          .filter(
            (s) =>
              s.safetyReference.toLowerCase().includes(trimmed) ||
              s.patientName.toLowerCase().includes(trimmed) ||
              s.patientCode.toLowerCase().includes(trimmed) ||
              s.category.toLowerCase().includes(trimmed)
          )
          .slice(0, 3)
      : [];

  const qaActor = currentUser
    ? {
        uid: currentUser.id,
        name: currentUser.name,
        role: currentUser.role,
        status: currentUser.status,
        branchId: currentUser.branchId,
        branchIds: currentUser.branchIds,
        clinicalAuditorAuthorized: currentUser.clinicalAuditorAuthorized,
        auditScopeBranchIds: currentUser.auditScopeBranchIds,
      }
    : null;

  const filteredQaCases =
    query && canPerform('clinicalQa', 'view')
      ? clinicalQaCases
          .filter((q) => canAccessQaCase(qaActor, q))
          .filter(
            (q) =>
              q.caseReference.toLowerCase().includes(trimmed) ||
              q.recordReference.toLowerCase().includes(trimmed) ||
              q.patientCode.toLowerCase().includes(trimmed) ||
              q.reviewCategory.toLowerCase().includes(trimmed)
          )
          .slice(0, 3)
      : [];

  const matchedStaffForTasks = currentUser
    ? staff.find((s) => s.uid === currentUser.id || s.id === currentUser.id)
    : undefined;
  const taskActor = currentUser
    ? {
        uid: currentUser.uid || currentUser.id,
        name: currentUser.name,
        role: currentUser.role,
        status: currentUser.status,
        branchId: currentUser.branchId || matchedStaffForTasks?.branchId,
        branchIds: currentUser.branchIds || matchedStaffForTasks?.branchIds,
        department: currentUser.department || matchedStaffForTasks?.department,
        departmentIds: matchedStaffForTasks?.departmentIds,
      }
    : null;
  const canViewPatientsForTaskSearch =
    canPerform('patients', 'view') && currentUser?.role !== 'Accountant';

  const filteredTasks =
    query && canPerform('tasks', 'view')
      ? workflowTasks
          .filter((tk) => canAccessWorkflowTask(taskActor, tk, departments))
          .filter((tk) => {
            const masked = maskPatientReferenceForViewer(
              taskActor,
              tk,
              canViewPatientsForTaskSearch
            );
            return (
              tk.taskReference.toLowerCase().includes(trimmed) ||
              tk.title.toLowerCase().includes(trimmed) ||
              tk.category.toLowerCase().includes(trimmed) ||
              (masked.patientCode && masked.patientCode.toLowerCase().includes(trimmed)) ||
              (masked.sourceSummary && masked.sourceSummary.toLowerCase().includes(trimmed))
            );
          })
          .slice(0, 3)
      : [];

  const filteredKnowledgeDocs =
    query && canPerform('clinicalKnowledgeBase', 'view')
      ? clinicalKnowledgeDocs
          .filter(
            (kb) =>
              kb.status !== 'Archived' &&
              kb.status !== 'Rejected' &&
              (kb.documentCode.toLowerCase().includes(trimmed) ||
                kb.title.toLowerCase().includes(trimmed) ||
                kb.department.toLowerCase().includes(trimmed) ||
                kb.category.toLowerCase().includes(trimmed) ||
                kb.tags.some((tg) => tg.toLowerCase().includes(trimmed)))
          )
          .slice(0, 3)
      : [];

  const filteredSafetyIncidents =
    query &&
    canPerform('patientSafetyIncidents', 'view') &&
    currentUser?.role !== 'Accountant'
      ? patientSafetyIncidents
          .filter(
            (psi) =>
              psi.incidentReference.toLowerCase().includes(trimmed) ||
              psi.title.toLowerCase().includes(trimmed) ||
              psi.category.toLowerCase().includes(trimmed) ||
              psi.department.toLowerCase().includes(trimmed)
          )
          .slice(0, 3)
      : [];

  const filteredHandovers =
    query &&
    canPerform('clinicalHandovers', 'view') &&
    currentUser?.role !== 'Accountant'
      ? clinicalHandovers
          .filter(
            (h) =>
              h.handoverReference.toLowerCase().includes(trimmed) ||
              h.handoverType.toLowerCase().includes(trimmed) ||
              h.sourceDepartment.toLowerCase().includes(trimmed) ||
              h.destinationDepartment.toLowerCase().includes(trimmed) ||
              h.sourceStaffName.toLowerCase().includes(trimmed) ||
              h.receivingStaffName.toLowerCase().includes(trimmed)
          )
          .slice(0, 3)
      : [];

  const filteredSafetyAlerts =
    query &&
    canPerform('patientSafetyAlerts', 'view') &&
    currentUser?.role !== 'Accountant'
      ? patientSafetyAlerts
          .filter(
            (psa) =>
              psa.alertReference.toLowerCase().includes(trimmed) ||
              (psa.patientCode || '').toLowerCase().includes(trimmed) ||
              psa.title.toLowerCase().includes(trimmed) ||
              psa.category.toLowerCase().includes(trimmed) ||
              psa.severity.toLowerCase().includes(trimmed) ||
              (currentUser?.role !== 'Receptionist' &&
                psa.patientName.toLowerCase().includes(trimmed))
          )
          .slice(0, 3)
      : [];

  const filteredCqiIndicators =
    query && canPerform('clinicalQualityIndicators', 'view')
      ? clinicalQualityIndicatorDefs
          .filter(
            (ind) =>
              ind.indicatorCode.toLowerCase().includes(trimmed) ||
              ind.name.toLowerCase().includes(trimmed) ||
              ind.category.toLowerCase().includes(trimmed)
          )
          .slice(0, 3)
      : [];

  const filteredCqiAudits =
    query &&
    canPerform('clinicalQualityIndicators', 'view') &&
    currentUser?.role !== 'Accountant'
      ? clinicalQualityAudits
          .filter(
            (a) =>
              a.auditCode.toLowerCase().includes(trimmed) ||
              a.title.toLowerCase().includes(trimmed) ||
              a.auditType.toLowerCase().includes(trimmed) ||
              a.department.toLowerCase().includes(trimmed)
          )
          .slice(0, 3)
      : [];

  const filteredCqiPlans =
    query &&
    canPerform('clinicalQualityIndicators', 'view') &&
    currentUser?.role !== 'Accountant'
      ? clinicalQualityImprovementPlans
          .filter(
            (p) =>
              p.planCode.toLowerCase().includes(trimmed) ||
              p.title.toLowerCase().includes(trimmed) ||
              p.pdsaStage.toLowerCase().includes(trimmed) ||
              p.department.toLowerCase().includes(trimmed)
          )
          .slice(0, 3)
      : [];

  const filteredTransportRequests =
    query &&
    canPerform('patientTransport', 'view') &&
    (currentUser?.role !== 'Pharmacist' || currentUser?.transportStaffAuthorized)
      ? transportRequests
          .filter(
            (tr) =>
              tr.transportCode.toLowerCase().includes(trimmed) ||
              (tr.patientCode || '').toLowerCase().includes(trimmed) ||
              tr.purpose.toLowerCase().includes(trimmed) ||
              tr.status.toLowerCase().includes(trimmed) ||
              (tr.assignedVehicleRef || '').toLowerCase().includes(trimmed) ||
              (currentUser?.role !== 'Accountant' &&
                tr.patientName.toLowerCase().includes(trimmed))
          )
          .slice(0, 3)
      : [];

  const hasResults =
    filteredPatients.length > 0 ||
    filteredMedicines.length > 0 ||
    filteredInvoices.length > 0 ||
    filteredAppointments.length > 0 ||
    filteredLabOrders.length > 0 ||
    filteredSafetyObs.length > 0 ||
    filteredQaCases.length > 0 ||
    filteredTasks.length > 0 ||
    filteredKnowledgeDocs.length > 0 ||
    filteredSafetyIncidents.length > 0 ||
    filteredHandovers.length > 0 ||
    filteredSafetyAlerts.length > 0 ||
    filteredCqiIndicators.length > 0 ||
    filteredCqiAudits.length > 0 ||
    filteredCqiPlans.length > 0 ||
    filteredTransportRequests.length > 0;

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-start justify-center pt-16 sm:pt-24 px-4 animate-in fade-in"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t.topbar.searchPlaceholder}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden"
      >
        {/* Search Input Bar */}
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center gap-3">
          <Search className="w-5 h-5 text-slate-400 shrink-0" />
          <input
            type="text"
            autoFocus
            aria-label={t.common.search}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Type patient name, phone, medicine name, batch or invoice #..."
            className="w-full bg-transparent text-sm sm:text-base text-slate-900 dark:text-white placeholder-slate-400 focus:outline-hidden"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label={t.common.clearFilters}
              className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer rounded"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label={t.shell.closeModal}
            className="px-2 py-1 text-xs text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md cursor-pointer"
          >
            ESC
          </button>
        </div>

        {/* Results Area */}
        <div className="max-h-96 overflow-y-auto p-4 space-y-4">
          {!query && (
            <div className="text-center py-8 text-xs text-slate-400 dark:text-slate-500">
              <p>Quick lookup across clinical database</p>
              <p className="mt-1">Try typing &ldquo;Mehta&rdquo;, &ldquo;Augmentin&rdquo;, &ldquo;INV-2026&rdquo;, or &ldquo;Sharma&rdquo;</p>
            </div>
          )}

          {query && !hasResults && (
            <div className="text-center py-8 text-xs text-slate-500">
              No matching records found for &ldquo;{query}&rdquo;
            </div>
          )}

          {/* Patients Section */}
          {filteredPatients.length > 0 && (
            <div>
              <div className="text-[11px] font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-teal-600" />
                {t.nav.patients} ({filteredPatients.length})
              </div>
              <div className="space-y-1">
                {filteredPatients.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => {
                      onNavigate('patients');
                      onClose();
                    }}
                    className="w-full text-left p-2.5 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/60 flex items-center justify-between group transition-colors"
                  >
                    <div>
                      <div className="text-xs font-semibold text-slate-900 dark:text-white">
                        {p.name}{' '}
                        <span className="text-[11px] font-normal text-slate-400">
                          ({p.age}y / {p.gender})
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono">
                        {p.patientId} · {p.phone}
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-teal-600 opacity-0 group-hover:opacity-100 transition-all" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Medicines Section */}
          {filteredMedicines.length > 0 && (
            <div>
              <div className="text-[11px] font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                <Pill className="w-3.5 h-3.5 text-teal-600" />
                {t.nav.pharmacy} ({filteredMedicines.length})
              </div>
              <div className="space-y-1">
                {filteredMedicines.map((m) => (
                  <button
                    key={m.id}
                    onClick={() => {
                      onNavigate('pharmacy');
                      onClose();
                    }}
                    className="w-full text-left p-2.5 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/60 flex items-center justify-between group transition-colors"
                  >
                    <div>
                      <div className="text-xs font-semibold text-slate-900 dark:text-white">
                        {m.name}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {m.genericName} · Batch {m.batchNumber}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-xs font-mono font-semibold text-slate-800 dark:text-slate-200">
                        ₹{m.sellingPrice.toFixed(2)}
                      </div>
                      <span className="text-[10px] text-slate-400 font-mono">
                        {m.stock} {m.unit}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Invoices Section */}
          {filteredInvoices.length > 0 && (
            <div>
              <div className="text-[11px] font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                <Receipt className="w-3.5 h-3.5 text-teal-600" />
                {t.nav.salesBilling} ({filteredInvoices.length})
              </div>
              <div className="space-y-1">
                {filteredInvoices.map((inv) => (
                  <button
                    key={inv.id}
                    onClick={() => {
                      onNavigate('salesBilling');
                      onClose();
                    }}
                    className="w-full text-left p-2.5 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/60 flex items-center justify-between group transition-colors"
                  >
                    <div>
                      <div className="text-xs font-semibold text-slate-900 dark:text-white font-mono">
                        {inv.invoiceNumber}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {inv.patientName} · {inv.date}
                      </div>
                    </div>
                    <div className="text-right font-mono text-xs font-semibold text-teal-600 dark:text-teal-400">
                      ₹{inv.grandTotal.toFixed(2)}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Appointments Section */}
          {filteredAppointments.length > 0 && (
            <div>
              <div className="text-[11px] font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-teal-600" />
                {t.nav.appointments} ({filteredAppointments.length})
              </div>
              <div className="space-y-1">
                {filteredAppointments.map((a) => (
                  <button
                    key={a.id}
                    onClick={() => {
                      onNavigate('appointments');
                      onClose();
                    }}
                    className="w-full text-left p-2.5 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/60 flex items-center justify-between group transition-colors"
                  >
                    <div>
                      <div className="text-xs font-semibold text-slate-900 dark:text-white">
                        Token #{a.tokenNumber}: {a.patientName}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {a.doctorName} · {a.time} ({a.status})
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Diagnostic Lab Orders Section */}
          {filteredLabOrders.length > 0 && (
            <div>
              <div className="text-[11px] font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                <FlaskConical className="w-3.5 h-3.5 text-teal-600" />
                {t.nav.laboratory} ({filteredLabOrders.length})
              </div>
              <div className="space-y-1">
                {filteredLabOrders.map((ord) => (
                  <button
                    key={ord.id}
                    onClick={() => {
                      onNavigate('laboratory');
                      onClose();
                    }}
                    className="w-full text-left p-2.5 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/60 flex items-center justify-between group transition-colors"
                  >
                    <div>
                      <div className="text-xs font-semibold text-slate-900 dark:text-white font-mono">
                        {ord.orderNumber} · {ord.patientName}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {ord.tests.map((test) => test.testName).join(', ')} ({ord.status})
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-teal-600 opacity-0 group-hover:opacity-100 transition-all" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Clinical Safety Observations Section */}
          {filteredSafetyObs.length > 0 && (
            <div>
              <div className="text-[11px] font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                <AlertOctagon className="w-3.5 h-3.5 text-teal-600" />
                {t.nav.clinicalSafety} ({filteredSafetyObs.length})
              </div>
              <div className="space-y-1">
                {filteredSafetyObs.map((s) => (
                  <button
                    key={s.id}
                    onClick={() => {
                      onNavigate('clinicalSafety');
                      onClose();
                    }}
                    className="w-full text-left p-2.5 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/60 flex items-center justify-between group transition-colors"
                  >
                    <div>
                      <div className="text-xs font-semibold text-slate-900 dark:text-white font-mono">
                        {s.safetyReference} · {s.patientName}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {s.category} · {s.status}
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-teal-600 opacity-0 group-hover:opacity-100 transition-all" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Clinical QA Review Cases Section */}
          {filteredQaCases.length > 0 && (
            <div>
              <div className="text-[11px] font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                <ClipboardCheck className="w-3.5 h-3.5 text-teal-600" />
                {t.nav.clinicalQa} ({filteredQaCases.length})
              </div>
              <div className="space-y-1">
                {filteredQaCases.map((q) => (
                  <button
                    key={q.id}
                    onClick={() => {
                      onNavigate('clinicalQa');
                      onClose();
                    }}
                    className="w-full text-left p-2.5 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/60 flex items-center justify-between group transition-colors"
                  >
                    <div>
                      <div className="text-xs font-semibold text-slate-900 dark:text-white font-mono">
                        {q.caseReference} · {q.recordReference}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {q.reviewCategory} · {q.status}
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-teal-600 opacity-0 group-hover:opacity-100 transition-all" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Operational Workflow Tasks Section */}
          {filteredTasks.length > 0 && (
            <div>
              <div className="text-[11px] font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                <ListTodo className="w-3.5 h-3.5 text-teal-600" />
                {t.nav.tasks} ({filteredTasks.length})
              </div>
              <div className="space-y-1">
                {filteredTasks.map((tk) => (
                  <button
                    key={tk.id}
                    onClick={() => {
                      onNavigate('tasks');
                      onClose();
                    }}
                    className="w-full text-left p-2.5 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/60 flex items-center justify-between group transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 dark:text-white font-mono truncate">
                        {tk.taskReference} · {tk.title}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {tk.category} · {tk.priority} · {tk.status}
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-teal-600 opacity-0 group-hover:opacity-100 transition-all shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Clinical Knowledge Base Section */}
          {filteredKnowledgeDocs.length > 0 && (
            <div>
              <div className="text-[11px] font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                <BookOpenCheck className="w-3.5 h-3.5 text-teal-600" />
                {t.nav.clinicalKnowledgeBase} ({filteredKnowledgeDocs.length})
              </div>
              <div className="space-y-1">
                {filteredKnowledgeDocs.map((kb) => (
                  <button
                    key={kb.id}
                    onClick={() => {
                      onNavigate('clinicalKnowledgeBase');
                      onClose();
                    }}
                    className="w-full text-left p-2.5 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/60 flex items-center justify-between group transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 dark:text-white font-mono truncate">
                        {kb.documentCode} · {kb.title}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {kb.documentType} · {kb.department} · v{kb.versionNumber} ({kb.status})
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-teal-600 opacity-0 group-hover:opacity-100 transition-all shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Patient Safety Incidents & Near Misses Section */}
          {filteredSafetyIncidents.length > 0 && (
            <div>
              <div className="text-[11px] font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                <ShieldAlert className="w-3.5 h-3.5 text-teal-600" />
                {t.nav.patientSafetyIncidents} ({filteredSafetyIncidents.length})
              </div>
              <div className="space-y-1">
                {filteredSafetyIncidents.map((psi) => (
                  <button
                    key={psi.id}
                    onClick={() => {
                      onNavigate('patientSafetyIncidents');
                      onClose();
                    }}
                    className="w-full text-left p-2.5 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/60 flex items-center justify-between group transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 dark:text-white font-mono truncate">
                        {psi.incidentReference} · {psi.title}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {psi.reportType} · {psi.category} · {psi.status}
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-teal-600 opacity-0 group-hover:opacity-100 transition-all shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Clinical Handovers Section (Privacy-Safe: Ref/Type/Dept/Status only) */}
          {filteredHandovers.length > 0 && (
            <div>
              <div className="text-[11px] font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                <ArrowLeftRight className="w-3.5 h-3.5 text-teal-600" />
                {t.nav.clinicalHandovers} ({filteredHandovers.length})
              </div>
              <div className="space-y-1">
                {filteredHandovers.map((h) => (
                  <button
                    key={h.id}
                    onClick={() => {
                      onNavigate('clinicalHandovers');
                      onClose();
                    }}
                    className="w-full text-left p-2.5 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/60 flex items-center justify-between group transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 dark:text-white font-mono truncate">
                        {h.handoverReference} · {h.handoverType}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {h.sourceDepartment} -&gt; {h.destinationDepartment} · {h.status}
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-teal-600 opacity-0 group-hover:opacity-100 transition-all shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Patient Safety Alerts & Clinical Warnings Section */}
          {filteredSafetyAlerts.length > 0 && (
            <div>
              <div className="text-[11px] font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                <Siren className="w-3.5 h-3.5 text-teal-600" />
                {t.nav.patientSafetyAlerts} ({filteredSafetyAlerts.length})
              </div>
              <div className="space-y-1">
                {filteredSafetyAlerts.map((psa) => (
                  <button
                    key={psa.id}
                    onClick={() => {
                      onNavigate('patientSafetyAlerts');
                      onClose();
                    }}
                    className="w-full text-left p-2.5 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/60 flex items-center justify-between group transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 dark:text-white font-mono truncate">
                        {psa.alertReference} · {psa.patientCode} · {psa.title}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {psa.category} · {psa.severity} · {psa.status}
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-teal-600 opacity-0 group-hover:opacity-100 transition-all shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          )}
          {/* Clinical Quality Indicators, Audits & PDSA Plans (Zero PII) */}
          {(filteredCqiIndicators.length > 0 ||
            filteredCqiAudits.length > 0 ||
            filteredCqiPlans.length > 0) && (
            <div>
              <div className="text-[11px] font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                <Gauge className="w-3.5 h-3.5 text-teal-600" />
                {t.nav.clinicalQualityIndicators} (
                {filteredCqiIndicators.length + filteredCqiAudits.length + filteredCqiPlans.length})
              </div>
              <div className="space-y-1">
                {filteredCqiIndicators.map((ind) => (
                  <button
                    key={ind.id}
                    onClick={() => {
                      onNavigate('clinicalQualityIndicators');
                      onClose();
                    }}
                    className="w-full text-left p-2.5 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/60 flex items-center justify-between group transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 dark:text-white font-mono truncate">
                        {ind.indicatorCode} · {ind.name}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {ind.category} · Target {ind.targetValue}
                        {ind.unit === '%' ? '%' : ''}
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-teal-600 opacity-0 group-hover:opacity-100 transition-all shrink-0" />
                  </button>
                ))}
                {filteredCqiAudits.map((aud) => (
                  <button
                    key={aud.id}
                    onClick={() => {
                      onNavigate('clinicalQualityIndicators');
                      onClose();
                    }}
                    className="w-full text-left p-2.5 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/60 flex items-center justify-between group transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 dark:text-white font-mono truncate">
                        {aud.auditCode} · {aud.title}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {aud.auditType} · {aud.department} · {aud.status}
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-teal-600 opacity-0 group-hover:opacity-100 transition-all shrink-0" />
                  </button>
                ))}
                {filteredCqiPlans.map((plan) => (
                  <button
                    key={plan.id}
                    onClick={() => {
                      onNavigate('clinicalQualityIndicators');
                      onClose();
                    }}
                    className="w-full text-left p-2.5 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/60 flex items-center justify-between group transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 dark:text-white font-mono truncate">
                        {plan.planCode} · {plan.title}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        PDSA: {plan.pdsaStage} · Due {plan.dueDate} · {plan.status}
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-teal-600 opacity-0 group-hover:opacity-100 transition-all shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Patient Transport & Medical Transfers Section (Role-Restricted, Privacy-Safe) */}
          {filteredTransportRequests.length > 0 && (
            <div>
              <div className="text-[11px] font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                <Truck className="w-3.5 h-3.5 text-teal-600" />
                {t.nav.patientTransport} ({filteredTransportRequests.length})
              </div>
              <div className="space-y-1">
                {filteredTransportRequests.map((tr) => (
                  <button
                    key={tr.id}
                    onClick={() => {
                      onNavigate('patientTransport');
                      onClose();
                    }}
                    className="w-full text-left p-2.5 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/60 flex items-center justify-between group transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 dark:text-white font-mono truncate">
                        {tr.transportCode} · {tr.patientCode || tr.patientId} · {tr.status}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {tr.purpose} · {tr.priority}
                        {tr.assignedVehicleRef ? ` · ${tr.assignedVehicleRef}` : ''}
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-teal-600 opacity-0 group-hover:opacity-100 transition-all shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer shortcuts */}
        <div className="p-3 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 flex items-center justify-between">
          <span>Search spans OPD patients, medicines, invoices, and doctors</span>
          <span>Press ESC to dismiss</span>
        </div>
      </div>
    </div>
  );
};
