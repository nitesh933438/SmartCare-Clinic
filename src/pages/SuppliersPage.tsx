import React, { useState } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import { Supplier } from '../types/clinic';
import {
  Truck,
  Plus,
  Search,
  Phone,
  Mail,
  MapPin,
  Building2,
  X,
  CreditCard,
  FileText,
  DollarSign,
  ShieldCheck,
  ArrowUpRight,
  Printer,
} from 'lucide-react';

export const SuppliersPage: React.FC = () => {
  const { t } = useLanguage();
  const { suppliers, addSupplier, supplierLedger, addSupplierPayment } = useData();
  const { currentUser } = useAuth();

  const [searchQuery, setSearchQuery] = useState('');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [selectedSupplier, setSelectedSupplier] = useState<Supplier | null>(null);
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const liveSelectedSupplier = selectedSupplier
    ? suppliers.find((s) => s.id === selectedSupplier.id) || selectedSupplier
    : null;

  // Add Supplier Form
  const [name, setName] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [phone, setPhone] = useState('+91 ');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [gstin, setGstin] = useState('');
  const [drugLicenseNo, setDrugLicenseNo] = useState('');
  const [creditDays, setCreditDays] = useState(30);
  const [openingBalance, setOpeningBalance] = useState(0);
  const [notes, setNotes] = useState('');

  // Payment Form
  const [paymentAmount, setPaymentAmount] = useState<number>(10000);
  const [paymentMethod, setPaymentMethod] = useState<'Bank Transfer' | 'Cash' | 'UPI' | 'Cheque' | 'Other'>('Bank Transfer');
  const [paymentRef, setPaymentRef] = useState('');
  const [payNotes, setPayNotes] = useState('');

  const filtered = suppliers.filter((s) => {
    const q = searchQuery.trim().toLowerCase();
    return (
      !q ||
      s.name.toLowerCase().includes(q) ||
      s.contactPerson.toLowerCase().includes(q) ||
      s.gstin.toLowerCase().includes(q)
    );
  });

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || isSubmitting) return;
    setModalError(null);
    setIsSubmitting(true);
    try {
      await addSupplier({
        name: name.trim(),
        contactPerson: contactPerson.trim() || 'Vendor Rep',
        phone: phone.trim(),
        email: email.trim() || 'orders@pharma.com',
        address: address.trim() || 'Industrial Estate, Pune',
        gstin: gstin.trim() || '27AAAAA0000A1Z5',
        drugLicenseNo: drugLicenseNo.trim() || 'MH-DL-2023-991',
        creditDays: Number(creditDays) || 30,
        openingBalance: Number(openingBalance) || 0,
        notes: notes.trim(),
        status: 'Active',
      });

      setName('');
      setContactPerson('');
      setEmail('');
      setAddress('');
      setGstin('');
      setDrugLicenseNo('');
      setOpeningBalance(0);
      setNotes('');
      setIsAddModalOpen(false);
    } catch (err: unknown) {
      setModalError(err instanceof Error ? err.message : 'Failed to register supplier.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!liveSelectedSupplier || paymentAmount <= 0 || isSubmitting) return;
    setModalError(null);
    setIsSubmitting(true);
    try {
      await addSupplierPayment({
        supplierId: liveSelectedSupplier.id,
        supplierName: liveSelectedSupplier.name,
        amount: Number(paymentAmount),
        paymentMethod,
        paymentRef: paymentRef.trim() || 'UTR-982134',
        recordedBy: currentUser?.name || 'Clinic Staff',
        notes: payNotes.trim(),
      });

      setIsPaymentModalOpen(false);
      setPaymentAmount(10000);
      setPaymentRef('');
      setPayNotes('');
    } catch (err: unknown) {
      setModalError(err instanceof Error ? err.message : 'Failed to record supplier payment.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
            {t.nav.suppliers}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Pharmaceutical Distributors, Drug Wholesalers, Vendor Credit & Accounts Ledger
          </p>
        </div>

        <button
          onClick={() => {
            setModalError(null);
            setIsAddModalOpen(true);
          }}
          className="px-4 py-2 bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 text-white rounded-lg text-xs font-semibold flex items-center gap-2 shadow-xs transition-colors cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Register New Supplier</span>
        </button>
      </div>

      {/* Search Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 shadow-xs">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search suppliers by agency name, contact person or GSTIN..."
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
          />
        </div>
      </div>

      {/* Supplier Cards Grid */}
      {filtered.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-xs text-slate-400">
          {searchQuery.trim()
            ? `No suppliers matching "${searchQuery.trim()}".`
            : 'No suppliers registered yet.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {filtered.map((s) => (
          <button
            type="button"
            key={s.id}
            onClick={() => setSelectedSupplier(s)}
            className="w-full text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-xs flex flex-col justify-between space-y-4 hover:border-slate-400 dark:hover:border-teal-500 transition-all cursor-pointer"
          >
            <div className="w-full">
              <div className="flex items-start justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <div>
                  <span className="text-[10px] font-mono text-slate-400">{s.supplierId}</span>
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                    {s.name}
                  </h3>
                  <p className="text-xs text-slate-500">Contact: {s.contactPerson}</p>
                </div>
                <span className="text-[10px] font-medium px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200">
                  {s.status}
                </span>
              </div>

              <div className="mt-3 space-y-2 text-xs text-slate-600 dark:text-slate-300">
                <div className="flex items-center gap-2 font-mono">
                  <Phone className="w-3.5 h-3.5 text-slate-400" />
                  <span>{s.phone}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Mail className="w-3.5 h-3.5 text-slate-400" />
                  <span className="truncate">{s.email}</span>
                </div>
                <div className="flex items-start gap-2 text-[11px] text-slate-400">
                  <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>{s.address}</span>
                </div>
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] font-mono text-slate-500">
                  GST: {s.gstin} · DL: {s.drugLicenseNo}
                </div>
              </div>
            </div>

            <div className="w-full pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
              <span className="text-slate-500 font-mono">{s.creditDays} Days Credit</span>
              <div className="text-right">
                <span className="text-[10px] text-slate-400 block">Payable Balance</span>
                <span className="font-bold font-mono text-slate-900 dark:text-white">
                  ₹{s.balanceDue.toLocaleString()}
                </span>
              </div>
            </div>
          </button>
          ))}
        </div>
      )}

      {/* Supplier Ledger Modal / Detail View */}
      {liveSelectedSupplier && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedSupplier(null);
          }}
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`${liveSelectedSupplier.name} Ledger and Account Details`}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-4xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800">
              <div>
                <span className="text-xs font-mono text-teal-600 dark:text-teal-400">{liveSelectedSupplier.supplierId}</span>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  {liveSelectedSupplier.name} Ledger & Account Details
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setModalError(null);
                    setIsPaymentModalOpen(true);
                  }}
                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-xs cursor-pointer"
                >
                  <DollarSign className="w-3.5 h-3.5" />
                  <span>Record Payment</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedSupplier(null)}
                  aria-label="Close supplier ledger modal"
                  className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-6 overflow-y-auto space-y-6 text-xs flex-1">
              {/* Supplier Info Summary */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4 bg-slate-50 dark:bg-slate-800/50 p-4 rounded-xl border border-slate-200 dark:border-slate-700">
                <div>
                  <span className="text-slate-400 block text-[11px]">Contact Person</span>
                  <span className="font-semibold text-slate-900 dark:text-white">{liveSelectedSupplier.contactPerson}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[11px]">Phone & Email</span>
                  <span className="font-mono text-slate-800 dark:text-slate-200">{liveSelectedSupplier.phone}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[11px]">GSTIN / Drug Licence</span>
                  <span className="font-mono text-slate-800 dark:text-slate-200">{liveSelectedSupplier.gstin}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[11px]">Current Balance Due</span>
                  <span className="font-bold font-mono text-rose-600 text-sm">₹{liveSelectedSupplier.balanceDue.toLocaleString()}</span>
                </div>
              </div>

              {/* Ledger Table */}
              <div>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 mb-3">
                  <h3 className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <FileText className="w-4 h-4 text-slate-500" />
                    <span>Statement of Account Ledger</span>
                  </h3>
                  <span className="text-[11px] text-slate-500">
                    Opening balance: ₹{liveSelectedSupplier.openingBalance.toLocaleString()} · Recorded movements below
                  </span>
                </div>
                <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
                  <table className="w-full text-left">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-800 text-slate-500 font-semibold border-b border-slate-200 dark:border-slate-700">
                        <th className="py-2.5 px-3">Date</th>
                        <th className="py-2.5 px-3">Transaction Type</th>
                        <th className="py-2.5 px-3">Reference #</th>
                        <th className="py-2.5 px-3 text-right">Debit (₹)</th>
                        <th className="py-2.5 px-3 text-right">Credit (₹)</th>
                        <th className="py-2.5 px-3">Notes</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {(() => {
                        const ledgerRows = supplierLedger.filter(
                          (l) => l.supplierId === liveSelectedSupplier.id
                        );
                        if (ledgerRows.length === 0) {
                          return (
                            <tr>
                              <td colSpan={6} className="py-8 px-3 text-center text-slate-400">
                                No ledger movements recorded for this supplier yet.
                              </td>
                            </tr>
                          );
                        }
                        return ledgerRows.map((entry) => (
                          <tr key={entry.id} className="hover:bg-slate-50/50">
                            <td className="py-2.5 px-3 font-mono text-slate-500">{entry.date}</td>
                            <td className="py-2.5 px-3 font-semibold text-slate-800 dark:text-slate-200">
                              {entry.type}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-slate-600">{entry.referenceNumber}</td>
                            <td className="py-2.5 px-3 text-right font-mono text-slate-900 dark:text-white">
                              {entry.debit > 0 ? `₹${entry.debit.toLocaleString()}` : '-'}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono text-emerald-600">
                              {entry.credit > 0 ? `₹${entry.credit.toLocaleString()}` : '-'}
                            </td>
                            <td className="py-2.5 px-3 text-slate-500">{entry.notes}</td>
                          </tr>
                        ));
                      })()}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Record Payment Modal */}
      {isPaymentModalOpen && liveSelectedSupplier && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl p-6">
            <div className="flex items-center justify-between pb-3 border-b mb-4">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Record Supplier Payment
              </h3>
              <button
                onClick={() => setIsPaymentModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {modalError && (
              <div className="mb-3 p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
                {modalError}
              </div>
            )}

            <form onSubmit={handlePaymentSubmit} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold mb-1">Supplier</label>
                <input
                  type="text"
                  disabled
                  value={liveSelectedSupplier.name}
                  className="w-full px-3 py-2 bg-slate-100 dark:bg-slate-800 border rounded-lg text-slate-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Payment Amount (₹) *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={paymentAmount}
                    onChange={(e) => setPaymentAmount(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Payment Method</label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as any)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-lg"
                  >
                    <option value="Bank Transfer">Bank Transfer (NEFT/RTGS)</option>
                    <option value="UPI">UPI QR</option>
                    <option value="Cheque">Account Cheque</option>
                    <option value="Cash">Cash</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Reference / UTR Number</label>
                <input
                  type="text"
                  value={paymentRef}
                  onChange={(e) => setPaymentRef(e.target.value)}
                  placeholder="e.g. UTRIN20260307992"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-lg font-mono"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Notes / Remarks</label>
                <input
                  type="text"
                  value={payNotes}
                  onChange={(e) => setPayNotes(e.target.value)}
                  placeholder="Settlement against invoice..."
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-4 border-t">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setIsPaymentModalOpen(false)}
                  className="px-4 py-2 font-medium text-slate-600 hover:bg-slate-100 rounded-lg disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 font-semibold text-white bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 rounded-lg shadow-xs"
                >
                  {isSubmitting ? 'Posting Payment...' : 'Confirm & Pay'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Supplier Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl p-6">
            <div className="flex items-center justify-between pb-3 border-b mb-4">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Register Supplier Agency
              </h3>
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {modalError && (
              <div className="mb-3 p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
                {modalError}
              </div>
            )}

            <form onSubmit={handleAddSubmit} className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Agency / Distributor Name *</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Apex Health Distribution"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Contact Person</label>
                  <input
                    type="text"
                    value={contactPerson}
                    onChange={(e) => setContactPerson(e.target.value)}
                    placeholder="Name"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Phone</label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Email</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="orders@agency.com"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold mb-1">GSTIN Number</label>
                  <input
                    type="text"
                    value={gstin}
                    onChange={(e) => setGstin(e.target.value)}
                    placeholder="27AAXXX..."
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Credit Limit (Days)</label>
                  <input
                    type="number"
                    value={creditDays}
                    onChange={(e) => setCreditDays(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Opening Balance (₹)</label>
                  <input
                    type="number"
                    value={openingBalance}
                    onChange={(e) => setOpeningBalance(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-lg font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Warehouse Address</label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Plot / Gala, Industrial Area, City"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-4 border-t">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 font-medium text-slate-600 hover:bg-slate-100 rounded-lg disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 font-semibold text-white bg-slate-900 dark:bg-teal-600 disabled:opacity-50 rounded-lg shadow-xs"
                >
                  {isSubmitting ? 'Saving...' : 'Save Supplier'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
