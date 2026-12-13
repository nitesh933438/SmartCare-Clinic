import React, { useState } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { AddMedicineModal } from '../components/pharmacy/AddMedicineModal';
import { resolveRecordBranchId } from '../lib/branchIsolation';
import { daysBetweenIso } from '../lib/analyticsEngine';
import {
  Plus,
  Search,
  AlertTriangle,
  ArrowLeftRight,
  X,
  CheckCircle2,
} from 'lucide-react';

export const InventoryPage: React.FC = () => {
  const { t } = useLanguage();
  const { currentUser } = useAuth();
  const {
    medicines,
    medicineBatches,
    stockTransfers,
    branches,
    activeBranchId,
    lowStockMedicines,
    expiringMedicines,
    transferBranchStock,
    toggleBatchRecallOrQuarantine,
    getClinicToday,
  } = useData();

  const todayStr = getClinicToday();
  const canTransfer = currentUser?.role === 'Admin' || currentUser?.role === 'Pharmacist';

  const [searchQuery, setSearchQuery] = useState('');
  const [branchFilter, setBranchFilter] = useState<string>('all');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);

  // Branch stock transfer modal state
  const [isTransferOpen, setIsTransferOpen] = useState(false);
  const [sourceBranchId, setSourceBranchId] = useState(activeBranchId);
  const [destinationBranchId, setDestinationBranchId] = useState(
    branches.find((b) => b.id !== activeBranchId && b.active)?.id || ''
  );
  const [transferBatchId, setTransferBatchId] = useState('');
  const [transferQty, setTransferQty] = useState<number>(1);
  const [transferReason, setTransferReason] = useState('');
  const [transferBusy, setTransferBusy] = useState(false);
  const [transferError, setTransferError] = useState<string | null>(null);
  const [transferSuccess, setTransferSuccess] = useState<string | null>(null);

  // Batch recall/quarantine safety modal state
  const [safetyTargetId, setSafetyTargetId] = useState<string | null>(null);
  const [safetyMode, setSafetyMode] = useState<'recall' | 'quarantine' | 'clear'>('recall');
  const [safetyReason, setSafetyReason] = useState('');
  const [safetyBusy, setSafetyBusy] = useState(false);
  const [safetyError, setSafetyError] = useState<string | null>(null);

  const visibleBatches = medicineBatches.filter((b) => {
    if (branchFilter !== 'all' && resolveRecordBranchId(b.branchId) !== branchFilter) return false;
    const q = searchQuery.trim().toLowerCase();
    return (
      !q ||
      b.medicineName.toLowerCase().includes(q) ||
      b.batchNumber.toLowerCase().includes(q) ||
      (b.rackLocation || '').toLowerCase().includes(q)
    );
  });

  // Valuations (branch-aware based on active filter)
  const totalPurchaseValue = visibleBatches.reduce((sum, b) => sum + b.stock * b.purchasePrice, 0);
  const totalSellingValue = visibleBatches.reduce((sum, b) => sum + b.stock * b.sellingPrice, 0);
  const totalUnits = visibleBatches.reduce((sum, b) => sum + b.stock, 0);

  const eligibleSourceBatches = medicineBatches.filter(
    (b) =>
      resolveRecordBranchId(b.branchId) === sourceBranchId &&
      b.stock > 0 &&
      !b.recalled &&
      !b.quarantined &&
      daysBetweenIso(todayStr, b.expiryDate) >= 0
  );

  const openTransferModal = () => {
    const src = activeBranchId;
    const dst = branches.find((b) => b.id !== src && b.active)?.id || '';
    setSourceBranchId(src);
    setDestinationBranchId(dst);
    const firstBatch = medicineBatches.find(
      (b) =>
        resolveRecordBranchId(b.branchId) === src &&
        b.stock > 0 &&
        !b.recalled &&
        !b.quarantined &&
        daysBetweenIso(todayStr, b.expiryDate) >= 0
    );
    setTransferBatchId(firstBatch?.id || '');
    setTransferQty(1);
    setTransferReason('');
    setTransferError(null);
    setIsTransferOpen(true);
  };

  const handleTransferSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTransferError(null);
    const chosenBatch = medicineBatches.find((b) => b.id === transferBatchId);
    if (!chosenBatch) {
      setTransferError('Please select a valid unexpired source batch.');
      return;
    }
    setTransferBusy(true);
    try {
      const tr = await transferBranchStock({
        sourceBranchId,
        destinationBranchId,
        medicineId: chosenBatch.medicineId,
        batchNumber: chosenBatch.batchNumber,
        quantity: transferQty,
        reason: transferReason.trim() || undefined,
      });
      setIsTransferOpen(false);
      setTransferSuccess(
        `Transferred ${tr.quantity} units of ${tr.medicineName} (${tr.batchNumber}) — Ref ${tr.transferNumber}.`
      );
      setTimeout(() => setTransferSuccess(null), 5000);
    } catch (err: any) {
      setTransferError(err?.message || 'Inter-branch stock transfer failed.');
    } finally {
      setTransferBusy(false);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
            {t.nav.medicineInventory}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Branch-Isolated Lots, Batch Expiry Audits &amp; Controlled Inter-Branch Stock Transfers
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          {canTransfer && branches.length > 1 && (
            <button
              type="button"
              onClick={openTransferModal}
              className="px-3.5 py-2 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
            >
              <ArrowLeftRight className="w-3.5 h-3.5 text-teal-600" />
              <span>Branch Stock Transfer</span>
            </button>
          )}
          <button
            onClick={() => setIsAddModalOpen(true)}
            className="px-4 py-2 bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 text-white rounded-lg text-xs font-semibold flex items-center gap-2 shadow-xs transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add New Stock Lot</span>
          </button>
        </div>
      </div>

      {transferSuccess && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200 flex items-center justify-between">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            {transferSuccess}
          </span>
          <button type="button" onClick={() => setTransferSuccess(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Asset Valuation Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs">
          <span className="text-xs text-slate-500 font-medium">Stock Asset (Cost Value)</span>
          <div className="text-xl font-bold font-mono text-slate-900 dark:text-white mt-1">
            ₹{totalPurchaseValue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <span className="text-[11px] text-slate-400 mt-0.5 block">Purchase acquisition cost</span>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs">
          <span className="text-xs text-slate-500 font-medium">Retail Realizable Value</span>
          <div className="text-xl font-bold font-mono text-teal-600 dark:text-teal-400 mt-1">
            ₹{totalSellingValue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <span className="text-[11px] text-emerald-600 mt-0.5 block">
            Projected margin: +₹{(totalSellingValue - totalPurchaseValue).toLocaleString()}
          </span>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs">
          <span className="text-xs text-slate-500 font-medium">Total Physical Units</span>
          <div className="text-xl font-bold font-mono text-slate-900 dark:text-white mt-1">
            {totalUnits.toLocaleString()} Units
          </div>
          <span className="text-[11px] text-slate-400 mt-0.5 block">Across {medicines.length} formulations</span>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs">
          <span className="text-xs text-slate-500 font-medium">Alerted Lots</span>
          <div className="text-xl font-bold font-mono text-rose-600 dark:text-rose-400 mt-1">
            {lowStockMedicines.length + expiringMedicines.length} Lots
          </div>
          <span className="text-[11px] text-amber-600 mt-0.5 block">
            {lowStockMedicines.length} low stock, {expiringMedicines.length} expiring
          </span>
        </div>
      </div>

      {/* Search & Branch Filter Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search lot by batch #, medicine, or rack location..."
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
          />
        </div>
        <div className="flex items-center gap-2">
          <select
            aria-label="Filter inventory by branch"
            value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value)}
            className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-700 dark:text-slate-300 cursor-pointer"
          >
            <option value="all">All Branches ({medicineBatches.length} batches)</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.code} · {b.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Lots Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-50/75 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500 font-semibold">
                <th className="py-3 px-4">Branch</th>
                <th className="py-3 px-4">Batch Number</th>
                <th className="py-3 px-4">Medicine &amp; Unit</th>
                <th className="py-3 px-4">Rack Bin</th>
                <th className="py-3 px-4">Expiry Date</th>
                <th className="py-3 px-4 text-right">Cost (₹)</th>
                <th className="py-3 px-4 text-right">Sell (₹)</th>
                <th className="py-3 px-4 text-center">Available Stock</th>
                <th className="py-3 px-4 text-right">Lot Valuation</th>
                {canTransfer && <th className="py-3 px-4 text-right">Safety Flag</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {visibleBatches.map((batch) => {
                const med = medicines.find((m) => m.id === batch.medicineId);
                const lotValuation = batch.stock * batch.sellingPrice;
                const isLow = batch.stock <= (med?.reorderLevel ?? 20);
                const expired = daysBetweenIso(todayStr, batch.expiryDate) < 0;
                const branchObj = branches.find((b) => b.id === resolveRecordBranchId(batch.branchId));

                return (
                  <tr key={batch.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50">
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className="font-mono text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                        {branchObj?.code || resolveRecordBranchId(batch.branchId)}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono font-bold text-slate-900 dark:text-white whitespace-nowrap">
                      <span>{batch.batchNumber}</span>
                      {(batch.recalled || batch.quarantined) && (
                        <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-rose-100 text-rose-700">
                          {batch.recalled ? 'Recalled' : 'Quarantined'}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-semibold text-slate-900 dark:text-white">{batch.medicineName}</div>
                      <div className="text-[10px] text-slate-400">{batch.unit || med?.unit}</div>
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {batch.rackLocation || 'Main Shelf'}
                    </td>
                    <td className="py-3 px-4 font-mono whitespace-nowrap">
                      <span className={expired ? 'text-rose-600 font-bold' : 'text-slate-600 dark:text-slate-400'}>
                        {batch.expiryDate}
                      </span>
                      {expired && (
                        <span className="ml-1.5 text-[10px] px-1 rounded bg-rose-50 text-rose-600 border border-rose-200">
                          Expired
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 font-mono text-right tabular-nums whitespace-nowrap text-slate-500">
                      ₹{batch.purchasePrice.toFixed(2)}
                    </td>
                    <td className="py-3 px-4 font-mono text-right tabular-nums whitespace-nowrap font-medium text-slate-800 dark:text-slate-200">
                      ₹{batch.sellingPrice.toFixed(2)}
                    </td>
                    <td className="py-3 px-4 text-center font-mono font-bold tabular-nums whitespace-nowrap">
                      <span className={isLow ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white'}>
                        {batch.stock}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-right font-semibold tabular-nums text-teal-600 dark:text-teal-400 whitespace-nowrap">
                      ₹{lotValuation.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    {canTransfer && (
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {batch.recalled || batch.quarantined ? (
                          <button
                            type="button"
                            onClick={() => {
                              setSafetyTargetId(batch.id);
                              setSafetyMode('clear');
                              setSafetyReason('');
                            }}
                            className="px-2 py-1 rounded border border-emerald-300 text-emerald-700 hover:bg-emerald-50 text-[10px] font-semibold cursor-pointer"
                          >
                            Clear Flag
                          </button>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setSafetyTargetId(batch.id);
                                setSafetyMode('recall');
                                setSafetyReason('');
                              }}
                              className="px-2 py-1 rounded border border-rose-300 text-rose-700 hover:bg-rose-50 text-[10px] font-semibold cursor-pointer"
                            >
                              Recall
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setSafetyTargetId(batch.id);
                                setSafetyMode('quarantine');
                                setSafetyReason('');
                              }}
                              className="px-2 py-1 rounded border border-amber-300 text-amber-700 hover:bg-amber-50 text-[10px] font-semibold cursor-pointer"
                            >
                              Quarantine
                            </button>
                          </div>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Controlled Inter-Branch Stock Transfer Audit Ledger */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
            Inter-Branch Stock Transfer History ({stockTransfers.length})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-50/75 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500 font-semibold">
                <th className="py-2.5 px-4">Transfer #</th>
                <th className="py-2.5 px-4">Route (Source &rarr; Destination)</th>
                <th className="py-2.5 px-4">Medicine &amp; Batch</th>
                <th className="py-2.5 px-4 text-right">Qty</th>
                <th className="py-2.5 px-4">Actor</th>
                <th className="py-2.5 px-4">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {stockTransfers.map((tr) => (
                <tr key={tr.id}>
                  <td className="py-2.5 px-4 font-mono font-semibold text-slate-900 dark:text-white">
                    {tr.transferNumber}
                  </td>
                  <td className="py-2.5 px-4">
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      {tr.sourceBranchName || tr.sourceBranchId}
                    </span>
                    <span className="mx-1.5 text-teal-600">&rarr;</span>
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      {tr.destinationBranchName || tr.destinationBranchId}
                    </span>
                  </td>
                  <td className="py-2.5 px-4">
                    <div>{tr.medicineName}</div>
                    <div className="text-[10px] font-mono text-slate-400">
                      Batch {tr.batchNumber} · Exp {tr.expiryDate}
                    </div>
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono font-bold tabular-nums">
                    {tr.quantity}
                  </td>
                  <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">
                    {tr.initiatedByName}
                  </td>
                  <td className="py-2.5 px-4 font-mono text-[11px] text-slate-500">
                    {tr.createdAt.slice(0, 16).replace('T', ' ')}
                  </td>
                </tr>
              ))}
              {stockTransfers.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-slate-400">
                    No inter-branch stock transfers recorded yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Controlled Branch Stock Transfer Modal */}
      {isTransferOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleTransferSubmit}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden text-xs"
          >
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <ArrowLeftRight className="w-4 h-4 text-teal-600" />
                Atomic Branch-to-Branch Stock Transfer
              </h3>
              <button type="button" onClick={() => setIsTransferOpen(false)} className="text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              {transferError && (
                <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{transferError}</span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Source Branch *</label>
                  <select
                    value={sourceBranchId}
                    onChange={(e) => {
                      const nextSrc = e.target.value;
                      setSourceBranchId(nextSrc);
                      const firstEligible = medicineBatches.find(
                        (b) =>
                          resolveRecordBranchId(b.branchId) === nextSrc &&
                          b.stock > 0 &&
                          !b.recalled &&
                          !b.quarantined &&
                          daysBetweenIso(todayStr, b.expiryDate) >= 0
                      );
                      setTransferBatchId(firstEligible?.id || '');
                    }}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    {branches.filter((b) => b.active).map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.code} · {b.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Destination Branch *</label>
                  <select
                    value={destinationBranchId}
                    onChange={(e) => setDestinationBranchId(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    {branches
                      .filter((b) => b.active && b.id !== sourceBranchId)
                      .map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.code} · {b.name}
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Unexpired Source Batch *</label>
                <select
                  value={transferBatchId}
                  onChange={(e) => setTransferBatchId(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  {eligibleSourceBatches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.medicineName} · {b.batchNumber} (Stock: {b.stock} · Exp: {b.expiryDate})
                    </option>
                  ))}
                  {eligibleSourceBatches.length === 0 && (
                    <option value="">No transferable unexpired batches at source branch</option>
                  )}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Transfer Quantity *</label>
                  <input
                    type="number"
                    min={1}
                    step={1}
                    required
                    value={transferQty}
                    onChange={(e) => setTransferQty(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Transfer Reason</label>
                  <input
                    type="text"
                    value={transferReason}
                    onChange={(e) => setTransferReason(e.target.value)}
                    placeholder="Branch stock balancing"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>
            </div>

            <div className="px-6 py-4 bg-slate-50 dark:bg-slate-900/90 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsTransferOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={transferBusy || !transferBatchId || !destinationBranchId}
                className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-teal-600 text-white font-semibold cursor-pointer disabled:opacity-50"
              >
                {transferBusy ? 'Transferring...' : 'Execute Atomic Transfer'}
              </button>
            </div>
          </form>
        </div>
      )}

      {safetyTargetId && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (safetyBusy) return;
              setSafetyError(null);
              setSafetyBusy(true);
              try {
                const updated = await toggleBatchRecallOrQuarantine({
                  batchId: safetyTargetId,
                  recalled: safetyMode === 'recall',
                  quarantined: safetyMode === 'quarantine',
                  recallReason: safetyMode === 'clear' ? '' : safetyReason,
                });
                setSafetyTargetId(null);
                setSafetyReason('');
                setTransferSuccess(
                  `Batch ${updated.batchNumber} safety flag updated (${
                    updated.recalled ? 'Recalled' : updated.quarantined ? 'Quarantined' : 'Cleared'
                  }).`
                );
              } catch (err: any) {
                setSafetyError(err?.message || 'Unable to update batch safety status.');
              } finally {
                setSafetyBusy(false);
              }
            }}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full shadow-2xl overflow-hidden text-xs"
          >
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {safetyMode === 'clear'
                  ? 'Clear Batch Safety Flag'
                  : safetyMode === 'recall'
                  ? 'Flag Batch Recall'
                  : 'Quarantine Batch Lot'}
              </h3>
              <button
                type="button"
                onClick={() => setSafetyTargetId(null)}
                className="text-slate-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-3">
              {safetyError && (
                <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
                  {safetyError}
                </div>
              )}
              {safetyMode !== 'clear' ? (
                <div>
                  <label className="block font-semibold mb-1">Safety Reason *</label>
                  <input
                    type="text"
                    required
                    value={safetyReason}
                    onChange={(e) => setSafetyReason(e.target.value)}
                    placeholder="e.g. Cold-chain excursion or supplier recall notice"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
              ) : (
                <p className="text-slate-600 dark:text-slate-300">
                  Clear recall and quarantine restrictions for this inventory batch?
                </p>
              )}
            </div>
            <div className="px-6 py-4 bg-slate-50 dark:bg-slate-900/90 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-2">
              <button
                type="button"
                disabled={safetyBusy}
                onClick={() => {
                  setSafetyError(null);
                  setSafetyTargetId(null);
                }}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={safetyBusy}
                className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-teal-600 text-white font-semibold cursor-pointer disabled:opacity-50"
              >
                {safetyBusy ? 'Updating...' : 'Confirm'}
              </button>
            </div>
          </form>
        </div>
      )}

      <AddMedicineModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
      />
    </div>
  );
};
