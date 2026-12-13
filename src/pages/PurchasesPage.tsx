import React, { useState } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import { addDaysToIso } from '../lib/analyticsEngine';
import { PurchaseOrder, POStatus } from '../types/clinic';
import {
  ShoppingBag,
  Plus,
  Search,
  CheckCircle2,
  Clock,
  Truck,
  X,
  FileSpreadsheet,
  PackageCheck,
  ArrowRight,
  ShieldAlert,
  Printer,
} from 'lucide-react';

export const PurchasesPage: React.FC = () => {
  const { t } = useLanguage();
  const { purchases, suppliers, medicines, addPurchaseOrder, updatePOStatus, receiveGoods, purchaseInvoices, getClinicToday } = useData();
  const { currentUser } = useAuth();
  const todayStr = getClinicToday();

  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'po' | 'invoices'>('po');
  const [isNewModalOpen, setIsNewModalOpen] = useState(false);
  const [receivingPo, setReceivingPo] = useState<PurchaseOrder | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // New PO form state
  const [selectedSupplierId, setSelectedSupplierId] = useState(suppliers[0]?.id || '');
  const [expectedDate, setExpectedDate] = useState(addDaysToIso(todayStr, 7));
  const [poItems, setPoItems] = useState([
    { medicineId: medicines[0]?.id || 'med-1', medicineName: medicines[0]?.name || 'Augmentin 625', quantity: 50, estimatedPrice: 152 },
  ]);

  // GRN Receiving form state
  const [supplierInvoiceRef, setSupplierInvoiceRef] = useState('SINV-9941');
  const [batchNumber, setBatchNumber] = useState('BCH-8821');
  const [expiryDate, setExpiryDate] = useState(addDaysToIso(todayStr, 365));
  const [mfgDate, setMfgDate] = useState(addDaysToIso(todayStr, -30));
  const [receivedQty, setReceivedQty] = useState(50);
  const [freeQty, setFreeQty] = useState(5);
  const [purchaseRate, setPurchaseRate] = useState(150);
  const [mrp, setMrp] = useState(204);
  const [sellingPrice, setSellingPrice] = useState(195);

  const filtered = purchases.filter((po) => {
    const q = searchQuery.trim().toLowerCase();
    return (
      !q ||
      po.orderNumber.toLowerCase().includes(q) ||
      po.supplierName.toLowerCase().includes(q)
    );
  });

  const filteredInvoices = purchaseInvoices.filter((inv) => {
    const q = searchQuery.trim().toLowerCase();
    return (
      !q ||
      inv.invoiceNumber.toLowerCase().includes(q) ||
      inv.supplierName.toLowerCase().includes(q) ||
      (inv.receiptRef || '').toLowerCase().includes(q)
    );
  });

  const handleAddItemRow = () => {
    setPoItems((prev) => [
      ...prev,
      {
        medicineId: medicines[1]?.id || 'med-2',
        medicineName: medicines[1]?.name || 'Calpol 650',
        quantity: 100,
        estimatedPrice: 22,
      },
    ]);
  };

  const handleCreatePO = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setModalError(null);
    const sup = suppliers.find((s) => s.id === selectedSupplierId) || suppliers[0];
    if (!sup) {
      setModalError('Please select a supplier before creating a purchase order.');
      return;
    }

    const total = poItems.reduce((acc, i) => acc + i.quantity * i.estimatedPrice, 0);

    setIsSubmitting(true);
    try {
      await addPurchaseOrder({
        supplierId: sup.id,
        supplierName: sup.name,
        expectedDeliveryDate: expectedDate,
        items: poItems.map((i) => ({ ...i, receivedQuantity: 0 })),
        discount: 0,
        tax: total * 0.05,
        totalAmount: total * 1.05,
        itemsCount: poItems.length,
        paymentStatus: 'Credit',
        createdBy: currentUser?.name || 'Clinic Staff',
      });
      setIsNewModalOpen(false);
    } catch (err: unknown) {
      setModalError(err instanceof Error ? err.message : 'Failed to create purchase order.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleApprovePO = async (poId: string) => {
    if (isSubmitting) return;
    setActionError(null);
    setIsSubmitting(true);
    try {
      await updatePOStatus(poId, 'Approved');
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Failed to approve purchase order.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReceiveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!receivingPo || isSubmitting) return;
    setModalError(null);
    setIsSubmitting(true);
    try {
      await receiveGoods(receivingPo.id, {
        poId: receivingPo.id,
        supplierId: receivingPo.supplierId,
        supplierName: receivingPo.supplierName,
        supplierInvoiceRef: supplierInvoiceRef.trim() || 'SINV-001',
        receivedDate: getClinicToday(),
        receivedBy: currentUser?.name || 'Clinic Staff',
        items: receivingPo.items.map((it) => ({
          medicineId: it.medicineId,
          medicineName: it.medicineName,
          batchNumber: batchNumber.trim(),
          mfgDate,
          expiryDate,
          receivedQty: Number(receivedQty) || it.quantity,
          freeQty: Number(freeQty) || 0,
          purchaseRate: Number(purchaseRate) || it.estimatedPrice,
          mrp: Number(mrp) || 200,
          sellingPrice: Number(sellingPrice) || 190,
          taxPercent: 5,
        })),
      });
      setReceivingPo(null);
    } catch (err: unknown) {
      setModalError(err instanceof Error ? err.message : 'Failed to post Goods Receipt Note.');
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
            {t.nav.purchases}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Procurement Orders, Goods Receipt Notes (GRN), Supplier Invoices & Atomic Inventory Receiving
          </p>
        </div>

        <button
          onClick={() => {
            setModalError(null);
            setIsNewModalOpen(true);
          }}
          className="px-4 py-2 bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 text-white rounded-lg text-xs font-semibold flex items-center gap-2 shadow-xs transition-colors cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>New Purchase Order</span>
        </button>
      </div>

      {actionError && (
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between">
          <span>{actionError}</span>
          <button type="button" onClick={() => setActionError(null)} className="text-rose-500 hover:text-rose-700">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3 text-xs font-semibold">
        <button
          onClick={() => setActiveTab('po')}
          className={`px-4 py-2 rounded-lg transition-colors cursor-pointer ${
            activeTab === 'po'
              ? 'bg-slate-900 dark:bg-teal-600 text-white'
              : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-800'
          }`}
        >
          Purchase Orders ({purchases.length})
        </button>
        <button
          onClick={() => setActiveTab('invoices')}
          className={`px-4 py-2 rounded-lg transition-colors cursor-pointer ${
            activeTab === 'invoices'
              ? 'bg-slate-900 dark:bg-teal-600 text-white'
              : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-800'
          }`}
        >
          Supplier Invoices ({purchaseInvoices.length})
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
            placeholder="Search by PO #, invoice # or supplier name..."
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
          />
        </div>
      </div>

      {/* Main Content Area */}
      {activeTab === 'po' ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-50/75 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500 font-semibold">
                  <th className="py-3 px-4">PO Number</th>
                  <th className="py-3 px-4">Supplier Distributor</th>
                  <th className="py-3 px-4 font-mono">Date / Expected</th>
                  <th className="py-3 px-4 text-center">Items Count</th>
                  <th className="py-3 px-4">Delivery Status</th>
                  <th className="py-3 px-4">Payment Terms</th>
                  <th className="py-3 px-4 text-right">PO Total (₹)</th>
                  <th className="py-3 px-4 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 px-4 text-center text-xs text-slate-400">
                      {searchQuery.trim()
                        ? `No purchase orders matching "${searchQuery.trim()}".`
                        : 'No purchase orders recorded yet.'}
                    </td>
                  </tr>
                ) : (
                  filtered.map((po) => (
                  <tr key={po.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50">
                    <td className="py-3 px-4 font-mono font-bold text-slate-900 dark:text-white whitespace-nowrap">
                      {po.orderNumber}
                    </td>
                    <td className="py-3 px-4 font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                      {po.supplierName}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-500 whitespace-nowrap">
                      {po.date} <span className="text-[10px] text-slate-400">({po.expectedDeliveryDate || 'N/A'})</span>
                    </td>
                    <td className="py-3 px-4 text-center font-mono whitespace-nowrap">
                      {po.itemsCount} SKUs
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                          po.status === 'Received'
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200'
                            : po.status === 'Approved'
                            ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200'
                            : po.status === 'Cancelled'
                            ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200'
                            : 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200'
                        }`}
                      >
                        {po.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap text-slate-600 dark:text-slate-400">
                      {po.paymentStatus}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold tabular-nums text-slate-900 dark:text-white whitespace-nowrap">
                      ₹{po.totalAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td className="py-3 px-4 text-center space-x-2 whitespace-nowrap">
                      {po.status === 'Pending Approval' && (
                        <button
                          type="button"
                          disabled={isSubmitting}
                          onClick={() => handleApprovePO(po.id)}
                          className="px-2.5 py-1 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded font-medium shadow-xs"
                        >
                          Approve
                        </button>
                      )}
                      {(po.status === 'Approved' || po.status === 'Pending Approval') && (
                        <button
                          type="button"
                          disabled={isSubmitting}
                          onClick={() => {
                            setModalError(null);
                            setReceivingPo(po);
                          }}
                          className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded font-medium shadow-xs flex items-center gap-1 inline-flex"
                        >
                          <PackageCheck className="w-3 h-3" />
                          <span>Receive GRN</span>
                        </button>
                      )}
                      {po.status === 'Received' && (
                        <span className="text-[11px] font-mono text-emerald-600 font-medium">
                          {po.receiptRef || 'GRN Confirmed'}
                        </span>
                      )}
                    </td>
                  </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-50/75 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500 font-semibold">
                  <th className="py-3 px-4">Invoice #</th>
                  <th className="py-3 px-4">Supplier Distributor</th>
                  <th className="py-3 px-4 font-mono">Date / Ref</th>
                  <th className="py-3 px-4 text-right">Subtotal (₹)</th>
                  <th className="py-3 px-4 text-right">Tax & Freight (₹)</th>
                  <th className="py-3 px-4 text-right">Grand Total (₹)</th>
                  <th className="py-3 px-4 text-right">Outstanding (₹)</th>
                  <th className="py-3 px-4 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredInvoices.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 px-4 text-center text-xs text-slate-400">
                      {searchQuery.trim()
                        ? `No supplier invoices matching "${searchQuery.trim()}".`
                        : 'No supplier invoices recorded yet.'}
                    </td>
                  </tr>
                ) : (
                  filteredInvoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50">
                    <td className="py-3 px-4 font-mono font-bold text-slate-900 dark:text-white whitespace-nowrap">
                      {inv.invoiceNumber}
                    </td>
                    <td className="py-3 px-4 font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                      {inv.supplierName}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-500 whitespace-nowrap">
                      {inv.date} <span className="text-[10px] text-slate-400">({inv.receiptRef || 'Direct'})</span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-slate-700 dark:text-slate-300">
                      ₹{inv.subtotal.toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-slate-500">
                      ₹{(inv.taxAmount + inv.freight).toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-slate-900 dark:text-white">
                      ₹{inv.grandTotal.toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-rose-600">
                      ₹{inv.outstandingAmount.toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                        inv.paymentStatus === 'Paid'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-amber-50 text-amber-700 border border-amber-200'
                      }`}>
                        {inv.paymentStatus}
                      </span>
                    </td>
                  </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Goods Receipt Note (GRN) Receiving Modal */}
      {receivingPo && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl shadow-2xl p-6">
            <div className="flex items-center justify-between pb-3 border-b mb-4">
              <div>
                <span className="text-xs font-mono text-teal-600 dark:text-teal-400">PO Ref: {receivingPo.orderNumber}</span>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Goods Receipt Note (GRN) & Batch Inward
                </h3>
              </div>
              <button
                onClick={() => setReceivingPo(null)}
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

            <form onSubmit={handleReceiveSubmit} className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Supplier Distributor</label>
                  <input
                    type="text"
                    disabled
                    value={receivingPo.supplierName}
                    className="w-full px-3 py-2 bg-slate-100 dark:bg-slate-800 border rounded-lg text-slate-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Supplier Invoice Ref *</label>
                  <input
                    type="text"
                    required
                    value={supplierInvoiceRef}
                    onChange={(e) => setSupplierInvoiceRef(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-lg font-mono"
                  />
                </div>
              </div>

              <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-3 bg-slate-50/50 dark:bg-slate-800/40 space-y-3">
                <h4 className="font-bold text-slate-800 dark:text-slate-200">Items Inward & Batch Assignment</h4>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold mb-1">Batch Number *</label>
                    <input
                      type="text"
                      required
                      value={batchNumber}
                      onChange={(e) => setBatchNumber(e.target.value)}
                      className="w-full px-3 py-2 bg-white dark:bg-slate-900 border rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Expiry Date *</label>
                    <input
                      type="date"
                      required
                      value={expiryDate}
                      onChange={(e) => setExpiryDate(e.target.value)}
                      className="w-full px-3 py-2 bg-white dark:bg-slate-900 border rounded-lg font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold mb-1">Received Qty</label>
                    <input
                      type="number"
                      min="1"
                      required
                      value={receivedQty}
                      onChange={(e) => setReceivedQty(Number(e.target.value))}
                      className="w-full px-3 py-2 bg-white dark:bg-slate-900 border rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Free Qty</label>
                    <input
                      type="number"
                      min="0"
                      value={freeQty}
                      onChange={(e) => setFreeQty(Number(e.target.value))}
                      className="w-full px-3 py-2 bg-white dark:bg-slate-900 border rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Purchase Rate (₹)</label>
                    <input
                      type="number"
                      step="0.01"
                      required
                      value={purchaseRate}
                      onChange={(e) => setPurchaseRate(Number(e.target.value))}
                      className="w-full px-3 py-2 bg-white dark:bg-slate-900 border rounded-lg font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold mb-1">MRP (₹)</label>
                    <input
                      type="number"
                      step="0.01"
                      required
                      value={mrp}
                      onChange={(e) => setMrp(Number(e.target.value))}
                      className="w-full px-3 py-2 bg-white dark:bg-slate-900 border rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Selling Price (₹)</label>
                    <input
                      type="number"
                      step="0.01"
                      required
                      value={sellingPrice}
                      onChange={(e) => setSellingPrice(Number(e.target.value))}
                      className="w-full px-3 py-2 bg-white dark:bg-slate-900 border rounded-lg font-mono"
                    />
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-4 border-t">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setReceivingPo(null)}
                  className="px-4 py-2 font-medium text-slate-600 hover:bg-slate-100 rounded-lg disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 font-semibold text-white bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 rounded-lg shadow-xs flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{isSubmitting ? 'Posting GRN...' : 'Confirm GRN & Update Inventory'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* New PO Modal */}
      {isNewModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl p-6">
            <div className="flex items-center justify-between pb-3 border-b mb-4">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Create Purchase Order
              </h3>
              <button
                onClick={() => setIsNewModalOpen(false)}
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

            <form onSubmit={handleCreatePO} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold mb-1">Select Supplier Distributor</label>
                <select
                  value={selectedSupplierId}
                  onChange={(e) => setSelectedSupplierId(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-lg"
                >
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.creditDays} days credit)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold mb-1">Expected Delivery Date</label>
                <input
                  type="date"
                  value={expectedDate}
                  onChange={(e) => setExpectedDate(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-lg font-mono"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="font-semibold">Medicine Items</label>
                  <button
                    type="button"
                    onClick={handleAddItemRow}
                    className="text-teal-600 font-medium hover:underline flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" /> Add Item
                  </button>
                </div>
                {poItems.map((item, idx) => (
                  <div key={idx} className="flex gap-2 items-center">
                    <select
                      value={item.medicineId}
                      onChange={(e) => {
                        const m = medicines.find((x) => x.id === e.target.value);
                        if (!m) return;
                        setPoItems((prev) =>
                          prev.map((it, i) => (i === idx ? { ...it, medicineId: m.id, medicineName: m.name, estimatedPrice: m.purchasePrice || 50 } : it))
                        );
                      }}
                      className="flex-1 px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-lg"
                    >
                      {medicines.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name} (Stock: {m.stock})
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min="1"
                      value={item.quantity}
                      onChange={(e) => {
                        const q = Number(e.target.value);
                        setPoItems((prev) => prev.map((it, i) => (i === idx ? { ...it, quantity: q } : it)));
                      }}
                      placeholder="Qty"
                      className="w-20 px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-lg font-mono"
                    />
                  </div>
                ))}
              </div>

              <div className="flex justify-end gap-2 pt-4 border-t">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setIsNewModalOpen(false)}
                  className="px-4 py-2 font-medium text-slate-600 hover:bg-slate-100 rounded-lg disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 font-semibold text-white bg-slate-900 dark:bg-teal-600 disabled:opacity-50 rounded-lg shadow-xs"
                >
                  {isSubmitting ? 'Submitting PO...' : 'Submit PO for Approval'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
