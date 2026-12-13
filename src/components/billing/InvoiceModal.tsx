import React, { useEffect } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { useData } from '../../context/DataContext';
import { useAuth } from '../../context/AuthContext';
import { Invoice } from '../../types/clinic';
import { fromPaise } from '../../lib/financeMath';
import { formatPaise, getInvoiceFinancialBreakdownPaise } from '../../lib/financialAssistance';
import { isSafeLogoUrl } from '../../lib/clinicFormatting';
import {
  X,
  Printer,
  Receipt,
  CheckCircle2,
  Activity,
  Clock,
  BadgeIndianRupee,
  CalendarClock,
  ShieldCheck,
} from 'lucide-react';

interface InvoiceModalProps {
  invoice: Invoice | null;
  isOpen: boolean;
  onClose: () => void;
}

export const InvoiceModal: React.FC<InvoiceModalProps> = ({
  invoice,
  isOpen,
  onClose,
}) => {
  const { t } = useLanguage();
  const { currentUser } = useAuth();
  const {
    clinicSettings,
    diagnosticOrders,
    imagingOrders,
    paymentSupportRecords,
    insuranceClaims,
    canPerform,
    formatDate,
    formatTime,
    formatCurrency,
  } = useData();

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !invoice) return null;

  const handlePrint = () => {
    window.print();
  };

  const breakdown = getInvoiceFinancialBreakdownPaise(invoice);
  const grandTotalPaise = breakdown.netPatientPayablePaise;
  const paidPaise = breakdown.paidPaise;
  const balanceDuePaise = breakdown.balanceDuePaise;
  const refundedPaise = breakdown.refundedPaise;
  const activeSupportPlan = paymentSupportRecords.find(
    (p) =>
      p.id === invoice.paymentSupportId ||
      (p.invoiceId === invoice.id && (p.status === 'Active' || p.status === 'Requested'))
  );
  const canViewInsurance =
    currentUser?.role !== 'Pharmacist' && canPerform('insuranceClaims', 'view');
  const linkedInsuranceClaims = canViewInsurance
    ? insuranceClaims.filter((c) => c.invoiceId === invoice.id)
    : [];

  const linkedDiagnosticOrder = invoice.diagnosticOrderId
    ? diagnosticOrders.find((o) => o.id === invoice.diagnosticOrderId)
    : undefined;
  const linkedImagingOrder = invoice.imagingOrderId
    ? imagingOrders.find((o) => o.id === invoice.imagingOrderId)
    : undefined;

  const profileLabel =
    invoice.type === 'both'
      ? 'Unified (Consultation + Pharmacy)'
      : invoice.type === 'consultation_only'
      ? 'Doctor Consultation OPD'
      : invoice.type === 'diagnostic_only'
      ? 'Diagnostic & Laboratory Tests'
      : invoice.type === 'imaging_only'
      ? 'Radiology & Imaging'
      : invoice.type === 'consultation_plus_imaging'
      ? 'Consultation + Imaging'
      : invoice.type === 'vaccination_service'
      ? 'Vaccination & Immunization Service'
      : invoice.type === 'procedure_service' || invoice.type === 'other_income'
      ? invoice.serviceCategory || 'Clinical Procedure / Service'
      : 'Pharmacy Over-The-Counter Dispense';

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto print:static print:bg-white print:p-0"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t.billing.invoicePreview}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden my-6 animate-in fade-in zoom-in-95 print:my-0 print:border-0 print:shadow-none print:rounded-none print:max-w-none print:bg-white"
      >
        {/* Modal Top Actions */}
        <div className="px-6 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 flex flex-wrap items-center justify-between gap-2 print:hidden">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
            <Receipt className="w-4 h-4 text-teal-600" />
            <span>{t.billing.invoicePreview}</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="px-3 py-1.5 text-xs font-medium bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 text-white rounded-lg flex items-center gap-1.5 shadow-xs cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{t.billing.printReceipt}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close invoice preview"
              className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-md cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Printable Invoice Container */}
        <div className="p-6 sm:p-8 space-y-6 text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-900 print:bg-white print:text-slate-900 print:p-4">
          {/* Clinic Header */}
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
            <div>
              <div className="flex items-center gap-2">
                {clinicSettings.logoUrl && isSafeLogoUrl(clinicSettings.logoUrl) ? (
                  <img
                    src={clinicSettings.logoUrl}
                    alt={clinicSettings.clinicName}
                    decoding="async"
                    className="w-8 h-8 rounded-lg object-contain border border-slate-200 dark:border-slate-700 bg-white"
                  />
                ) : (
                  <div className="w-8 h-8 rounded-lg bg-slate-900 dark:bg-teal-600 text-white flex items-center justify-center font-bold">
                    <Activity className="w-5 h-5" />
                  </div>
                )}
                <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                  {clinicSettings.clinicName}
                </h2>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                {clinicSettings.tagline}
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                {clinicSettings.address} · Phone: {clinicSettings.phone}
              </p>
              <p className="text-[11px] text-slate-400 font-mono">
                GSTIN: {clinicSettings.gstin} · Drug License: {clinicSettings.drugLicense}
              </p>
            </div>

            <div className="text-right">
              <span className="text-xs font-bold uppercase tracking-wider text-teal-700 dark:text-teal-400 block">
                TAX INVOICE
              </span>
              <div className="text-sm font-mono font-bold text-slate-900 dark:text-white mt-1">
                {invoice.invoiceNumber}
              </div>
              <div className="text-xs text-slate-500 font-mono mt-0.5">
                Date: {formatDate(invoice.date)} {invoice.time ? formatTime(invoice.time) : ''}
              </div>
              <div
                className={`mt-2 inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded border ${
                  invoice.paymentStatus === 'Paid'
                    ? 'text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800'
                    : invoice.paymentStatus === 'Partial'
                    ? 'text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 border-blue-200 dark:border-blue-800'
                    : 'text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60 border-amber-200 dark:border-amber-800'
                }`}
              >
                {invoice.paymentStatus === 'Paid' ? (
                  <CheckCircle2 className="w-3 h-3" />
                ) : (
                  <Clock className="w-3 h-3" />
                )}
                <span>
                  {invoice.paymentStatus} ({invoice.paymentMode})
                </span>
              </div>
            </div>
          </div>

          {/* Billed To & Attending Doctor */}
          <div className="grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-4 text-xs bg-slate-50 dark:bg-slate-800/40 p-4 rounded-xl border border-slate-100 dark:border-slate-800">
            <div>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                Billed To (Patient)
              </span>
              <div className="font-bold text-sm text-slate-900 dark:text-white">
                {invoice.patientName}
              </div>
              <div className="text-slate-500 font-mono mt-0.5">
                Phone: {invoice.patientPhone}
              </div>
              <div className="text-slate-400 font-mono text-[11px]">
                Patient ID: {invoice.patientId}
              </div>
            </div>

            <div>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                Transaction Profile
              </span>
              <div className="font-medium text-slate-800 dark:text-slate-200">
                Type: {profileLabel}
              </div>
              {invoice.doctorName && (
                <div className="text-slate-600 dark:text-slate-400 mt-0.5">
                  Doctor: {invoice.doctorName}
                </div>
              )}
              <div className="text-slate-400 text-[11px] mt-0.5">
                Terminal Operator: {invoice.billedBy}
              </div>
            </div>
          </div>

          {/* Itemized Table */}
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto print:overflow-visible">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500 font-semibold">
                  <th className="py-2.5 px-3">Item Description</th>
                  <th className="py-2.5 px-3 font-mono">Batch</th>
                  <th className="py-2.5 px-3 text-center font-mono">Qty</th>
                  <th className="py-2.5 px-3 text-right font-mono">Rate (₹)</th>
                  <th className="py-2.5 px-3 text-right font-mono">Tax %</th>
                  <th className="py-2.5 px-3 text-right font-mono">Total (₹)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {invoice.consultationFee > 0 && (
                  <tr>
                    <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-white">
                      OPD Doctor Consultation Fee ({invoice.doctorName || 'Attending Physician'})
                    </td>
                    <td className="py-2.5 px-3 text-slate-400 font-mono">—</td>
                    <td className="py-2.5 px-3 text-center font-mono">1</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {invoice.consultationFee.toFixed(2)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-slate-400">0%</td>
                    <td className="py-2.5 px-3 text-right font-mono font-medium tabular-nums text-slate-900 dark:text-white">
                      {invoice.consultationFee.toFixed(2)}
                    </td>
                  </tr>
                )}

                {linkedDiagnosticOrder && linkedDiagnosticOrder.tests.length > 0 ? (
                  linkedDiagnosticOrder.tests.map((testLine, idx) => (
                    <tr key={`${testLine.testId}-${idx}`}>
                      <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-white">
                        {testLine.testName} ({linkedDiagnosticOrder.orderNumber})
                      </td>
                      <td className="py-2.5 px-3 text-slate-500 font-mono">{testLine.testCode}</td>
                      <td className="py-2.5 px-3 text-center font-mono">1</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {testLine.unitPrice.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {testLine.taxPercent}%
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-medium tabular-nums text-slate-900 dark:text-white">
                        {testLine.unitPrice.toFixed(2)}
                      </td>
                    </tr>
                  ))
                ) : linkedImagingOrder && linkedImagingOrder.studies.length > 0 ? (
                  linkedImagingOrder.studies.map((studyLine, idx) => (
                    <tr key={`${studyLine.testId}-${idx}`}>
                      <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-white">
                        {studyLine.testName} · {studyLine.modality} ({linkedImagingOrder.orderNumber})
                      </td>
                      <td className="py-2.5 px-3 text-slate-500 font-mono">{studyLine.testCode}</td>
                      <td className="py-2.5 px-3 text-center font-mono">1</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {studyLine.unitPrice.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {studyLine.taxPercent}%
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-medium tabular-nums text-slate-900 dark:text-white">
                        {studyLine.unitPrice.toFixed(2)}
                      </td>
                    </tr>
                  ))
                ) : (
                  invoice.serviceFee &&
                  invoice.serviceFee > 0 && (
                    <tr>
                      <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-white">
                        {invoice.serviceDescription || invoice.serviceCategory || 'Clinical Service'}
                      </td>
                      <td className="py-2.5 px-3 text-slate-400 font-mono">—</td>
                      <td className="py-2.5 px-3 text-center font-mono">1</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {invoice.serviceFee.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-slate-500">
                        {(invoice.taxAmount ?? 0) > 0 && invoice.items.length === 0
                          ? `${Math.round(((invoice.taxAmount ?? 0) / invoice.serviceFee) * 100)}%`
                          : '0%'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-medium tabular-nums text-slate-900 dark:text-white">
                        {invoice.serviceFee.toFixed(2)}
                      </td>
                    </tr>
                  )
                )}

                {invoice.items.map((it, idx) => (
                  <tr key={idx}>
                    <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-white">
                      {it.medicineName}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-500">{it.batch}</td>
                    <td className="py-2.5 px-3 text-center font-mono tabular-nums">{it.quantity}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {it.unitPrice.toFixed(2)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">{it.taxPercent}%</td>
                    <td className="py-2.5 px-3 text-right font-mono font-medium tabular-nums text-slate-900 dark:text-white">
                      {it.total.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Subtotal & Grand Total Breakdown */}
          <div className="flex justify-end text-xs">
            <div className="w-72 space-y-1.5 font-mono">
              <div className="flex justify-between text-slate-500">
                <span>Subtotal:</span>
                <span className="tabular-nums">{formatCurrency(invoice.subtotal)}</span>
              </div>
              {(invoice.discountAmount ?? 0) > 0 && (
                <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                  <span>Discount:</span>
                  <span className="tabular-nums">-{formatCurrency(invoice.discountAmount ?? 0)}</span>
                </div>
              )}
              <div className="flex justify-between text-slate-500">
                <span>GST Tax:</span>
                <span className="tabular-nums">+{formatCurrency(invoice.taxAmount ?? 0)}</span>
              </div>
              {breakdown.subsidyPaise > 0 && (
                <>
                  <div className="flex justify-between text-slate-600 dark:text-slate-300 pt-1 border-t border-slate-200 dark:border-slate-800">
                    <span>{t.financialAssistance.originalGrossTotal}:</span>
                    <span className="tabular-nums">
                      {formatCurrency(fromPaise(breakdown.grossTotalPaise))}
                    </span>
                  </div>
                  <div className="flex justify-between text-teal-700 dark:text-teal-400 font-semibold">
                    <span className="inline-flex items-center gap-1">
                      <BadgeIndianRupee className="w-3.5 h-3.5" />
                      {t.financialAssistance.approvedSubsidy}:
                    </span>
                    <span className="tabular-nums">
                      -{formatCurrency(fromPaise(breakdown.subsidyPaise))}
                    </span>
                  </div>
                  {invoice.subsidyBreakdownNote && (
                    <div className="text-[10px] text-teal-600 dark:text-teal-400 text-right font-sans">
                      {invoice.subsidyBreakdownNote}
                    </div>
                  )}
                </>
              )}
              <div className="border-t border-slate-200 dark:border-slate-800 pt-2 flex justify-between text-sm font-bold text-slate-900 dark:text-white">
                <span>
                  {breakdown.subsidyPaise > 0
                    ? `${t.financialAssistance.netPatientPayable}:`
                    : 'Grand Total:'}
                </span>
                <span className="tabular-nums text-teal-600 dark:text-teal-400">
                  {formatCurrency(fromPaise(grandTotalPaise))}
                </span>
              </div>
              <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                <span>Amount Paid:</span>
                <span className="tabular-nums">{formatCurrency(fromPaise(paidPaise))}</span>
              </div>
              {balanceDuePaise > 0 && (
                <div className="flex justify-between font-bold text-amber-600 dark:text-amber-400">
                  <span>Balance Due:</span>
                  <span className="tabular-nums">{formatCurrency(fromPaise(balanceDuePaise))}</span>
                </div>
              )}
              {refundedPaise > 0 && (
                <div className="flex justify-between text-rose-600 dark:text-rose-400">
                  <span>Refunded / Credit Note:</span>
                  <span className="tabular-nums">-{formatCurrency(fromPaise(refundedPaise))}</span>
                </div>
              )}
            </div>
          </div>

          {activeSupportPlan && (
            <div className="rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/30 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-blue-800 dark:text-blue-200 font-semibold">
                <CalendarClock className="w-4 h-4 shrink-0" />
                <span>
                  {t.financialAssistance.paymentPlanActive}: {activeSupportPlan.supportCode} ({activeSupportPlan.supportType} · {activeSupportPlan.status})
                </span>
              </div>
              <div className="text-[11px] font-mono text-blue-700 dark:text-blue-300">
                Remaining Plan Balance: {formatPaise(activeSupportPlan.remainingBalancePaise)}
                {activeSupportPlan.extendedDueDate ? ` · Due ${formatDate(activeSupportPlan.extendedDueDate)}` : ''}
              </div>
            </div>
          )}

          {linkedInsuranceClaims.length > 0 && (
            <div className="rounded-xl border border-teal-200 dark:border-teal-800 bg-teal-50/60 dark:bg-teal-950/25 p-3.5 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-semibold text-teal-800 dark:text-teal-200">
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>Linked Insurance / TPA Claims ({linkedInsuranceClaims.length})</span>
                </div>
                <span className="text-[10px] text-teal-700 dark:text-teal-300">
                  Read-only reference · Finalized invoice &amp; counter ledger unchanged
                </span>
              </div>
              <div className="space-y-1.5">
                {linkedInsuranceClaims.map((claim) => (
                  <div
                    key={claim.id}
                    className="rounded-lg bg-white/80 dark:bg-slate-900/80 border border-teal-100 dark:border-teal-800/70 px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div>
                      <span className="font-mono font-semibold text-slate-900 dark:text-white">
                        {claim.claimNumber}
                      </span>{' '}
                      <span className="text-slate-500">
                        · {claim.claimType} · {claim.providerName} ·{' '}
                        <strong className="text-teal-700 dark:text-teal-300">{claim.status}</strong>
                      </span>
                    </div>
                    <div className="text-[11px] font-mono text-slate-700 dark:text-slate-300">
                      Req {formatPaise(claim.requestedAmountPaise)} · Ins Appr{' '}
                      {formatPaise(claim.approvedAmountPaise)} · Settled{' '}
                      {formatPaise(claim.settledAmountPaise)} · Patient Balance{' '}
                      {formatPaise(claim.patientPayablePaise)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Notes & Clinic Footer */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-400 flex flex-col sm:flex-row items-center justify-between gap-2">
            <div>
              <span>Notes: {invoice.notes || 'Computer generated tax invoice. No signature required.'}</span>
            </div>
            <div className="text-[10px] font-mono text-slate-400">
              {clinicSettings.clinicName} · {clinicSettings.timezone}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
