import React, { useState } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { useData } from '../context/DataContext';
import { Medicine, MedicineCategory } from '../types/clinic';
import { daysBetweenIso } from '../lib/analyticsEngine';
import { resolveRecordBranchId } from '../lib/branchIsolation';
import { AddMedicineModal } from '../components/pharmacy/AddMedicineModal';
import {
  Search,
  Plus,
  Pill,
  Filter,
  AlertTriangle,
  Clock,
  CheckCircle2,
  Package,
  PlusCircle,
  MinusCircle,
  X,
} from 'lucide-react';

interface PharmacyPageProps {
  onNewBill?: () => void;
}

export const PharmacyPage: React.FC<PharmacyPageProps> = ({ onNewBill }) => {
  const { t } = useLanguage();
  const {
    medicines,
    medicineBatches,
    activeBranchId,
    activeBranch,
    adjustMedicineStock,
    getClinicToday,
  } = useData();
  const todayStr = getClinicToday();

  const getBranchUsableStock = (medicineId: string) =>
    medicineBatches
      .filter(
        (b) =>
          b.medicineId === medicineId &&
          resolveRecordBranchId(b.branchId) === activeBranchId &&
          !b.recalled &&
          !b.quarantined &&
          b.stock > 0
      )
      .reduce((sum, b) => sum + b.stock, 0);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [stockFilter, setStockFilter] = useState<'all' | 'in_stock' | 'low_stock' | 'expiring'>('all');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [stockError, setStockError] = useState<string | null>(null);

  // Filter logic
  const filteredMedicines = medicines.filter((med) => {
    const query = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !query ||
      med.name.toLowerCase().includes(query) ||
      med.genericName.toLowerCase().includes(query) ||
      med.batchNumber.toLowerCase().includes(query) ||
      med.manufacturer.toLowerCase().includes(query);

    const matchesCategory = selectedCategory === 'all' || med.category === selectedCategory;

    let matchesStock = true;
    if (stockFilter === 'low_stock') {
      matchesStock = med.stock <= med.reorderLevel;
    } else if (stockFilter === 'expiring') {
      matchesStock = daysBetweenIso(todayStr, med.expiryDate) <= 90;
    } else if (stockFilter === 'in_stock') {
      matchesStock = med.stock > med.reorderLevel;
    }

    return matchesSearch && matchesCategory && matchesStock;
  });

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
            {t.pharmacy.title}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {t.pharmacy.subtitle} · Catalogue Size: {medicines.length} SKUs · Active Branch: <span className="font-semibold text-teal-700 dark:text-teal-300">{activeBranch?.code || 'MAIN'}</span>
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            onClick={() => {
              const headers = ['Medicine ID', 'Name', 'Generic Name', 'Category', 'Manufacturer', 'Batch #', 'Expiry', 'MRP', 'Price', 'Stock', 'Reorder Level'];
              const rows = medicines.map((m) => [
                m.id,
                `"${m.name}"`,
                `"${m.genericName}"`,
                `"${m.category}"`,
                `"${m.manufacturer}"`,
                `"${m.batchNumber}"`,
                m.expiryDate,
                m.mrp,
                m.sellingPrice,
                m.stock,
                m.reorderLevel,
              ]);
              const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
              const encodedUri = encodeURI(csvContent);
              const link = document.createElement('a');
              link.setAttribute('href', encodedUri);
              link.setAttribute('download', `smartcare_pharmacy_stock_report_${Date.now()}.csv`);
              document.body.appendChild(link);
              link.click();
              document.body.removeChild(link);
            }}
            className="px-3.5 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
            title="Export CSV Stock Report"
          >
            <Package className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
            <span>Export Stock CSV</span>
          </button>
          {onNewBill && (
            <button
              onClick={onNewBill}
              className="px-3.5 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-800 dark:text-slate-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <span>Dispense / Bill</span>
            </button>
          )}
          <button
            onClick={() => setIsAddModalOpen(true)}
            className="px-4 py-2 bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 text-white rounded-lg text-xs font-semibold flex items-center gap-2 shadow-xs transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{t.pharmacy.addMedicine}</span>
          </button>
        </div>
      </div>

      {/* Search, Stock status tabs & Category filters */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 shadow-xs space-y-3">
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          {/* Search bar */}
          <div className="relative flex-1">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
              <Search className="w-4 h-4" />
            </div>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.pharmacy.searchPlaceholder}
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white placeholder-slate-400 focus:outline-hidden"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Category Dropdown */}
          <div className="flex items-center gap-2">
            <select
              aria-label="Filter by category"
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-700 dark:text-slate-300 focus:outline-hidden cursor-pointer"
            >
              <option value="all">All Drug Categories</option>
              <option value="Antibiotics">Antibiotics</option>
              <option value="Analgesics & Pain">Analgesics & Pain</option>
              <option value="Cardiovascular">Cardiovascular</option>
              <option value="Diabetes">Diabetes</option>
              <option value="Antacids & GI">Antacids & GI</option>
              <option value="Respiratory & Allergy">Respiratory & Allergy</option>
              <option value="Vitamins & Minerals">Vitamins & Minerals</option>
            </select>
          </div>
        </div>

        {/* Segmented stock filter tabs */}
        <div className="flex items-center gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800 overflow-x-auto">
          <button
            onClick={() => setStockFilter('all')}
            className={`px-3 py-1 text-xs rounded-md font-medium transition-colors cursor-pointer ${
              stockFilter === 'all'
                ? 'bg-slate-900 text-white dark:bg-teal-600'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            All Stock ({medicines.length})
          </button>
          <button
            onClick={() => setStockFilter('low_stock')}
            className={`px-3 py-1 text-xs rounded-md font-medium transition-colors cursor-pointer flex items-center gap-1.5 ${
              stockFilter === 'low_stock'
                ? 'bg-rose-600 text-white'
                : 'text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800'
            }`}
          >
            <AlertTriangle className="w-3 h-3" />
            <span>Low Stock (≤ Reorder)</span>
          </button>
          <button
            onClick={() => setStockFilter('expiring')}
            className={`px-3 py-1 text-xs rounded-md font-medium transition-colors cursor-pointer flex items-center gap-1.5 ${
              stockFilter === 'expiring'
                ? 'bg-amber-600 text-white'
                : 'text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800'
            }`}
          >
            <Clock className="w-3 h-3" />
            <span>Expiring Soon (&lt;90d)</span>
          </button>
          <button
            onClick={() => setStockFilter('in_stock')}
            className={`px-3 py-1 text-xs rounded-md font-medium transition-colors cursor-pointer ${
              stockFilter === 'in_stock'
                ? 'bg-slate-900 text-white dark:bg-teal-600'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            Optimal Stock
          </button>
        </div>
      </div>

      {stockError && (
        <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 flex items-center justify-between gap-2 text-xs text-rose-700 dark:text-rose-300">
          <span>{stockError}</span>
          <button type="button" onClick={() => setStockError(null)} className="text-rose-500">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Medicine Catalogue Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-50/75 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-semibold">
                <th className="py-3 px-4 font-semibold">{t.pharmacy.medicineName}</th>
                <th className="py-3 px-4 font-semibold">{t.pharmacy.category}</th>
                <th className="py-3 px-4 font-semibold">{t.pharmacy.manufacturer}</th>
                <th className="py-3 px-4 font-semibold">{t.pharmacy.batchNumber}</th>
                <th className="py-3 px-4 font-semibold">{t.pharmacy.expiryDate}</th>
                <th className="py-3 px-4 font-semibold">{t.pharmacy.sellingPrice}</th>
                <th className="py-3 px-4 font-semibold">{t.pharmacy.stock}</th>
                <th className="py-3 px-4 font-semibold text-right">Quick Stock Adjustment</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredMedicines.map((med) => {
                const isLowStock = med.stock <= med.reorderLevel;
                const daysToExpiry = daysBetweenIso(todayStr, med.expiryDate);
                const isExpired = daysToExpiry < 0;
                const isExpiring = !isExpired && daysToExpiry <= 90;

                return (
                  <tr
                    key={med.id}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50 transition-colors"
                  >
                    {/* Name & Generic */}
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                        <span>{med.name}</span>
                        {med.prescriptionRequired && (
                          <span
                            title="Prescription Required"
                            className="text-[10px] font-mono font-bold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950 px-1 rounded border border-rose-200 dark:border-rose-900"
                          >
                            Rx
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400 truncate max-w-xs">
                        {med.genericName}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {med.rackLocation} · {med.unit}
                      </div>
                    </td>

                    {/* Category */}
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {med.category}
                    </td>

                    {/* Manufacturer */}
                    <td className="py-3 px-4 text-slate-500 whitespace-nowrap">
                      {med.manufacturer}
                    </td>

                    {/* Batch Number */}
                    <td className="py-3 px-4 font-mono font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {med.batchNumber}
                    </td>

                    {/* Expiry Date */}
                    <td className="py-3 px-4 font-mono whitespace-nowrap">
                      <span
                        className={
                          isExpired
                            ? 'text-rose-600 dark:text-rose-400 font-bold'
                            : isExpiring
                              ? 'text-amber-600 dark:text-amber-400 font-semibold'
                              : 'text-slate-600 dark:text-slate-400'
                        }
                      >
                        {med.expiryDate}
                      </span>
                      {isExpired && (
                        <span className="ml-1.5 text-[10px] px-1 rounded bg-rose-50 dark:bg-rose-950 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800">
                          Expired
                        </span>
                      )}
                    </td>

                    {/* Pricing */}
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-mono font-bold text-slate-900 dark:text-white">
                        ₹{med.sellingPrice.toFixed(2)}
                      </div>
                      <div className="text-[10px] font-mono text-slate-400">
                        MRP: ₹{med.mrp.toFixed(2)}
                      </div>
                    </td>

                    {/* Stock Count */}
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <span
                          className={`font-mono font-bold tabular-nums text-xs ${
                            isLowStock
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-slate-900 dark:text-white'
                          }`}
                        >
                          {getBranchUsableStock(med.id)}
                        </span>
                        <span className="text-[10px] font-mono text-slate-400">
                          / {med.stock} net
                        </span>
                        {isLowStock && (
                          <span className="text-[10px] text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950 px-1 rounded border border-rose-200">
                            Low
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-400 font-mono">
                        Branch {activeBranch?.code || 'MAIN'} · Min: {med.reorderLevel}
                      </div>
                    </td>

                    {/* Quick Adjust Buttons */}
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg border border-slate-200 dark:border-slate-700">
                        <button
                          onClick={async () => {
                            setStockError(null);
                            try {
                              await adjustMedicineStock(med.id, -1);
                            } catch (err: unknown) {
                              setStockError(
                                err instanceof Error ? err.message : 'Stock adjustment failed'
                              );
                            }
                          }}
                          disabled={med.stock <= 0}
                          title="Dispense 1 unit"
                          className="p-1 text-slate-600 dark:text-slate-400 hover:text-slate-900 hover:bg-white dark:hover:bg-slate-700 rounded disabled:opacity-40"
                        >
                          <MinusCircle className="w-3.5 h-3.5" />
                        </button>
                        <span className="font-mono text-[11px] px-1.5 text-slate-700 dark:text-slate-300">
                          {med.stock}
                        </span>
                        <button
                          onClick={async () => {
                            setStockError(null);
                            try {
                              await adjustMedicineStock(med.id, 10);
                            } catch (err: unknown) {
                              setStockError(
                                err instanceof Error ? err.message : 'Stock adjustment failed'
                              );
                            }
                          }}
                          title="Restock +10 units"
                          className="p-1 text-slate-600 dark:text-slate-400 hover:text-teal-600 hover:bg-white dark:hover:bg-slate-700 rounded"
                        >
                          <PlusCircle className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Empty state */}
        {filteredMedicines.length === 0 && (
          <div className="py-12 px-4 text-center">
            <Pill className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
            <h4 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              {t.common.emptyTitle}
            </h4>
            <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1">
              No medicines match your search filters. Add a new drug formulation to the catalogue.
            </p>
            <button
              onClick={() => setIsAddModalOpen(true)}
              className="mt-4 px-3 py-1.5 text-xs bg-slate-900 dark:bg-teal-600 text-white rounded-lg font-medium inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t.pharmacy.addMedicine}</span>
            </button>
          </div>
        )}
      </div>

      {/* Add Medicine Modal */}
      <AddMedicineModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
      />
    </div>
  );
};
