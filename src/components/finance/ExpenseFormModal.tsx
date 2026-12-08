import React, { useState, useEffect } from 'react';
import { Expense, ExpenseCategory } from '../../types/clinic';
import { useData } from '../../context/DataContext';
import { DEFAULT_BRANCH_ID } from '../../lib/branchIsolation';
import { X, AlertCircle } from 'lucide-react';

export const EXPENSE_CATEGORIES_12: ExpenseCategory[] = [
  'Rent',
  'Electricity',
  'Water',
  'Internet',
  'Staff Salary',
  'Medical Supplies',
  'Office Supplies',
  'Maintenance',
  'Equipment',
  'Transportation',
  'Marketing',
  'Other Expenses',
];

interface ExpenseFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingDraft?: Expense | null;
  onSave: (
    payload: {
      title: string;
      category: ExpenseCategory;
      amount: number;
      paymentMode: Expense['paymentMode'];
      vendorPayee: string;
      receiptNumber: string;
      description: string;
      attachmentRef: string;
      branchId: string;
      saveAsDraft: boolean;
    },
    draftId?: string
  ) => Promise<void>;
}

export const ExpenseFormModal: React.FC<ExpenseFormModalProps> = ({
  isOpen,
  onClose,
  editingDraft,
  onSave,
}) => {
  const { branches, activeBranchId } = useData();
  const activeBranches = branches.filter((b) => b.active);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('Medical Supplies');
  const [amount, setAmount] = useState<number | ''>(1500);
  const [paymentMode, setPaymentMode] = useState<Expense['paymentMode']>('UPI');
  const [vendorPayee, setVendorPayee] = useState('');
  const [receiptNumber, setReceiptNumber] = useState('');
  const [description, setDescription] = useState('');
  const [attachmentRef, setAttachmentRef] = useState('');
  const [branchId, setBranchId] = useState<string>(activeBranchId || DEFAULT_BRANCH_ID);
  const [saveAsDraft, setSaveAsDraft] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (editingDraft) {
      setTitle(editingDraft.title);
      setCategory(editingDraft.category);
      setAmount(editingDraft.amount);
      setPaymentMode(editingDraft.paymentMode);
      setVendorPayee(editingDraft.vendorPayee || '');
      setReceiptNumber(editingDraft.receiptNumber || '');
      setDescription(editingDraft.description || '');
      setAttachmentRef(editingDraft.attachmentRef || '');
      setBranchId(editingDraft.branchId || activeBranchId || DEFAULT_BRANCH_ID);
      setSaveAsDraft(true);
    } else {
      setTitle('');
      setCategory('Medical Supplies');
      setAmount(1500);
      setPaymentMode('UPI');
      setVendorPayee('');
      setReceiptNumber('');
      setDescription('');
      setAttachmentRef('');
      setBranchId(activeBranchId || DEFAULT_BRANCH_ID);
      setSaveAsDraft(false);
    }
    setError(null);
  }, [editingDraft, isOpen, activeBranchId]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!title.trim() || amount === '' || Number(amount) <= 0) {
      setError('Please provide an expense title and an amount greater than ₹0.');
      return;
    }
    try {
      await onSave(
        {
          title: title.trim(),
          category,
          amount: Number(amount),
          paymentMode,
          vendorPayee: vendorPayee.trim(),
          receiptNumber: receiptNumber.trim() || `VCH-${Date.now().toString().slice(-4)}`,
          description: description.trim(),
          attachmentRef: attachmentRef.trim(),
          branchId,
          saveAsDraft,
        },
        editingDraft?.id
      );
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to save expense.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl p-6 my-6">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800 mb-4">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {editingDraft ? `Edit Draft Expense (${editingDraft.expenseId})` : 'Record Clinic Expense'}
            </h3>
            <p className="text-[11px] text-slate-500">
              All 12 clinic expense categories supported · Drafts can be edited before submission
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-600"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div className="mb-3 p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block font-semibold mb-1">Expense Title / Description *</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Biomedical waste disposal service bill"
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Clinic Branch *</label>
              <select
                value={branchId}
                onChange={(e) => setBranchId(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                {(activeBranches.length > 0 ? activeBranches : branches).map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.code})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Category *</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                {EXPENSE_CATEGORIES_12.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Amount (₹) *</label>
              <input
                type="number"
                min="1"
                step="0.01"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value === '' ? '' : Number(e.target.value))}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Vendor / Payee</label>
              <input
                type="text"
                value={vendorPayee}
                onChange={(e) => setVendorPayee(e.target.value)}
                placeholder="e.g. MSEDCL / Pune Surgical"
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Payment Mode</label>
              <select
                value={paymentMode}
                onChange={(e) => setPaymentMode(e.target.value as Expense['paymentMode'])}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <option value="Bank Transfer">Bank Transfer / NEFT</option>
                <option value="UPI">UPI / QR</option>
                <option value="Cash">Petty Cash</option>
                <option value="Card">Clinic Card</option>
                <option value="Cheque">Cheque</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Receipt / Voucher #</label>
              <input
                type="text"
                value={receiptNumber}
                onChange={(e) => setReceiptNumber(e.target.value)}
                placeholder="e.g. MSE-9821"
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Bill Attachment Ref</label>
              <input
                type="text"
                value={attachmentRef}
                onChange={(e) => setAttachmentRef(e.target.value)}
                placeholder="e.g. scan_bill_0307.pdf"
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold mb-1">Detailed Notes / Remarks</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Purpose, period covered, or meter reference..."
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            />
          </div>

          {!editingDraft && (
            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={saveAsDraft}
                onChange={(e) => setSaveAsDraft(e.target.checked)}
                className="rounded border-slate-300 text-teal-600"
              />
              <span>Save as Draft (Editable before submitting for approval)</span>
            </label>
          )}

          <div className="flex justify-end gap-2 pt-4 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 font-semibold text-white bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 rounded-lg shadow-xs cursor-pointer"
            >
              {editingDraft
                ? 'Update Draft'
                : saveAsDraft
                ? 'Save Draft'
                : 'Submit Expense'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
