import React, { useState } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { useData } from '../context/DataContext';
import { AddMedicineModal } from '../components/pharmacy/AddMedicineModal';
import {
  Package,
  Plus,
  Search,
  AlertTriangle,
  Clock,
  DollarSign,
  Boxes,
  Layers,
  ArrowUpDown,
} from 'lucide-react';

export const InventoryPage: React.FC = () => {
  const { t } = useLanguage();
  const { medicines, lowStockMedicines, expiringMedicines } = useData();

  const [searchQuery, setSearchQuery] = useState('');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);

  // Valuations
  const totalPurchaseValue = medicines.reduce((sum, m) => sum + m.stock * m.purchasePrice, 0);
  const totalSellingValue = medicines.reduce((sum, m) => sum + m.stock * m.sellingPrice, 0);
  const totalUnits = medicines.reduce((sum, m) => sum + m.stock, 0);

  const filtered = medicines.filter((m) => {
    const q = searchQuery.trim().toLowerCase();
    return (
      !q ||
      m.name.toLowerCase().includes(q) ||
      m.batchNumber.toLowerCase().includes(q) ||
      m.rackLocation.toLowerCase().includes(q) ||
      m.manufacturer.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
            {t.nav.medicineInventory}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Warehouse Lots, Batch Expiry Audits & Stock Asset Valuation
          </p>
        </div>

        <button
          onClick={() => setIsAddModalOpen(true)}
          className="px-4 py-2 bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 text-white rounded-lg text-xs font-semibold flex items-center gap-2 shadow-xs transition-colors cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Add New Stock Lot</span>
        </button>
      </div>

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

      {/* Search Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 shadow-xs">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search lot by batch #, formulation, rack location or manufacturer..."
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
          />
        </div>
      </div>

      {/* Lots Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-50/75 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500 font-semibold">
                <th className="py-3 px-4">Batch Number</th>
                <th className="py-3 px-4">Medicine & Unit</th>
                <th className="py-3 px-4">Rack Bin</th>
                <th className="py-3 px-4">Expiry Date</th>
                <th className="py-3 px-4 text-right">Cost (₹)</th>
                <th className="py-3 px-4 text-right">Sell (₹)</th>
                <th className="py-3 px-4 text-center">Available Stock</th>
                <th className="py-3 px-4 text-right">Lot Valuation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.map((m) => {
                const lotValuation = m.stock * m.sellingPrice;
                const isLow = m.stock <= m.reorderLevel;

                return (
                  <tr key={m.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50">
                    <td className="py-3 px-4 font-mono font-bold text-slate-900 dark:text-white whitespace-nowrap">
                      {m.batchNumber}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-semibold text-slate-900 dark:text-white">{m.name}</div>
                      <div className="text-[10px] text-slate-400">{m.unit} · {m.manufacturer}</div>
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {m.rackLocation}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {m.expiryDate}
                    </td>
                    <td className="py-3 px-4 font-mono text-right tabular-nums whitespace-nowrap text-slate-500">
                      ₹{m.purchasePrice.toFixed(2)}
                    </td>
                    <td className="py-3 px-4 font-mono text-right tabular-nums whitespace-nowrap font-medium text-slate-800 dark:text-slate-200">
                      ₹{m.sellingPrice.toFixed(2)}
                    </td>
                    <td className="py-3 px-4 text-center font-mono font-bold tabular-nums whitespace-nowrap">
                      <span className={isLow ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white'}>
                        {m.stock}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-right font-semibold tabular-nums text-teal-600 dark:text-teal-400 whitespace-nowrap">
                      ₹{lotValuation.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <AddMedicineModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
      />
    </div>
  );
};
