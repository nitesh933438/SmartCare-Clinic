import React, { useEffect, useState } from 'react';
import { useData } from '../../context/DataContext';
import { ClinicSettings, CurrencyCode } from '../../types/clinic';
import { isSafeLogoUrl, SUPPORTED_TIMEZONES } from '../../lib/clinicFormatting';
import {
  Building2,
  Clock,
  Check,
  CheckCircle2,
  AlertCircle,
  FileText,
  Image as ImageIcon,
  Upload,
  Globe,
  Phone,
} from 'lucide-react';

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const CURRENCIES: Array<{ code: CurrencyCode; label: string }> = [
  { code: 'INR', label: 'INR (₹) — Indian Rupee' },
  { code: 'USD', label: 'USD ($) — US Dollar' },
  { code: 'EUR', label: 'EUR (€) — Euro' },
  { code: 'GBP', label: 'GBP (£) — British Pound' },
  { code: 'AED', label: 'AED — UAE Dirham' },
];

export const ClinicProfileTab: React.FC = () => {
  const { clinicSettings, updateClinicSettings, canPerform, formatDateTime } = useData();
  const canEdit = canPerform('settings', 'edit');

  const [form, setForm] = useState<ClinicSettings>(clinicSettings);
  const [localLogoPreview, setLocalLogoPreview] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);

  useEffect(() => {
    setForm(clinicSettings);
  }, [clinicSettings]);

  useEffect(() => {
    return () => {
      if (localLogoPreview && localLogoPreview.startsWith('blob:')) {
        URL.revokeObjectURL(localLogoPreview);
      }
    };
  }, [localLogoPreview]);

  const toggleHoliday = (day: string) => {
    if (!canEdit) return;
    setForm((prev) => {
      const exists = prev.weeklyHolidays.includes(day);
      return {
        ...prev,
        weeklyHolidays: exists
          ? prev.weeklyHolidays.filter((d) => d !== day)
          : [...prev.weeklyHolidays, day],
      };
    });
  };

  const handleLocalLogoFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setSaveError('Please select a valid PNG, JPG, SVG, or WebP image file.');
      return;
    }
    if (localLogoPreview && localLogoPreview.startsWith('blob:')) {
      URL.revokeObjectURL(localLogoPreview);
    }
    const objUrl = URL.createObjectURL(file);
    setLocalLogoPreview(objUrl);
    setSaveError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError(null);
    setSaveSuccess(null);

    if (!form.clinicName.trim()) {
      setSaveError('Clinic name is required.');
      return;
    }
    if (!isSafeLogoUrl(form.logoUrl)) {
      setSaveError('Logo URL must use https://, http://, or a safe root-relative / path.');
      return;
    }

    setSaving(true);
    try {
      await updateClinicSettings(form);
      setSaveSuccess('Clinic profile, timezone, tax details, and letterhead settings saved.');
      setTimeout(() => setSaveSuccess(null), 4000);
    } catch (err: any) {
      setSaveError(err?.message || 'Failed to save clinic profile.');
    } finally {
      setSaving(false);
    }
  };

  const activeLogoSrc = localLogoPreview || (isSafeLogoUrl(form.logoUrl) ? form.logoUrl : '');

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {saveError && (
        <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-lg text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{saveError}</span>
        </div>
      )}

      {saveSuccess && (
        <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-lg text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{saveSuccess}</span>
        </div>
      )}

      {/* Clinic Brand & Logo */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-teal-600 dark:text-teal-400" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Clinic Identity &amp; Registration
            </h3>
          </div>
          {form.updatedAt && (
            <span className="text-[11px] text-slate-400 font-mono">
              Updated: {formatDateTime(form.updatedAt)}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
          {/* Logo Preview Box */}
          <div className="md:col-span-1 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-xl p-4 space-y-3">
            <div className="flex items-center gap-3">
              {activeLogoSrc ? (
                <img
                  src={activeLogoSrc}
                  alt="Clinic Logo Preview"
                  loading="lazy"
                  decoding="async"
                  className="w-14 h-14 rounded-lg object-contain bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-1"
                />
              ) : (
                <div className="w-14 h-14 rounded-lg bg-slate-200 dark:bg-slate-800 flex items-center justify-center text-slate-500">
                  <ImageIcon className="w-6 h-6" />
                </div>
              )}
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Clinic Logo Reference
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Shown on Invoices &amp; Rx Header
                </p>
              </div>
            </div>

            <div className="space-y-1.5 text-xs">
              <label className="block font-medium text-slate-700 dark:text-slate-300">
                Safe Logo URL (https:// or /path)
              </label>
              <input
                type="text"
                disabled={!canEdit}
                value={form.logoUrl || ''}
                onChange={(e) => setForm({ ...form, logoUrl: e.target.value })}
                placeholder="https://example.org/clinic-logo.png"
                className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-xs"
              />
            </div>

            {canEdit && (
              <div className="space-y-1">
                <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:border-teal-500 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Preview Local Image</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleLocalLogoFile}
                    className="hidden"
                  />
                </label>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  Local file previews stay in this browser session only (cloud binary storage is not enabled on free tier).
                </p>
              </div>
            )}
          </div>

          {/* Core Identity Fields */}
          <div className="md:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Clinic Name *
              </label>
              <input
                type="text"
                required
                disabled={!canEdit}
                value={form.clinicName}
                onChange={(e) => setForm({ ...form, clinicName: e.target.value })}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Tagline / Clinical Specialty
              </label>
              <input
                type="text"
                disabled={!canEdit}
                value={form.tagline}
                onChange={(e) => setForm({ ...form, tagline: e.target.value })}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Clinic Registration Number
              </label>
              <input
                type="text"
                disabled={!canEdit}
                value={form.registrationNumber || ''}
                onChange={(e) => setForm({ ...form, registrationNumber: e.target.value })}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                GSTIN (Tax ID)
              </label>
              <input
                type="text"
                disabled={!canEdit}
                value={form.gstin}
                onChange={(e) => setForm({ ...form, gstin: e.target.value })}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Pharmacy Drug License No.
              </label>
              <input
                type="text"
                disabled={!canEdit}
                value={form.drugLicense}
                onChange={(e) => setForm({ ...form, drugLicense: e.target.value })}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Website (Optional)
              </label>
              <input
                type="url"
                disabled={!canEdit}
                value={form.website || ''}
                onChange={(e) => setForm({ ...form, website: e.target.value })}
                placeholder="https://smartcare-clinic.example"
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Clinic Registered Address *
              </label>
              <input
                type="text"
                required
                disabled={!canEdit}
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Contact Information */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
          <Phone className="w-4 h-4 text-teal-600 dark:text-teal-400" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Clinic Contact Information
          </h3>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Primary Reception Phone *
            </label>
            <input
              type="text"
              required
              disabled={!canEdit}
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Patient Support Desk
            </label>
            <input
              type="text"
              disabled={!canEdit}
              value={form.supportPhone || ''}
              onChange={(e) => setForm({ ...form, supportPhone: e.target.value })}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              OPD Emergency Contact
            </label>
            <input
              type="text"
              disabled={!canEdit}
              value={form.emergencyPhone || ''}
              onChange={(e) => setForm({ ...form, emergencyPhone: e.target.value })}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Administrative Email *
            </label>
            <input
              type="email"
              required
              disabled={!canEdit}
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            />
          </div>
        </div>
      </div>

      {/* Hours, Holidays, Timezone, Currency */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
          <Clock className="w-4 h-4 text-teal-600 dark:text-teal-400" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Operating Hours, Timezone &amp; Financial Parameters
          </h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Opening Time
            </label>
            <input
              type="time"
              disabled={!canEdit}
              value={form.openingHours}
              onChange={(e) => setForm({ ...form, openingHours: e.target.value })}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Closing Time
            </label>
            <input
              type="time"
              disabled={!canEdit}
              value={form.closingHours}
              onChange={(e) => setForm({ ...form, closingHours: e.target.value })}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Clinic Timezone (Appointments, Queues &amp; Reports)
            </label>
            <select
              disabled={!canEdit}
              value={form.timezone}
              onChange={(e) => setForm({ ...form, timezone: e.target.value })}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            >
              {SUPPORTED_TIMEZONES.map((tz) => (
                <option key={tz.value} value={tz.value}>
                  {tz.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Billing Currency
            </label>
            <select
              disabled={!canEdit}
              value={form.currency}
              onChange={(e) => setForm({ ...form, currency: e.target.value as CurrencyCode })}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            >
              {CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Invoice Number Prefix
            </label>
            <input
              type="text"
              disabled={!canEdit}
              value={form.invoicePrefix}
              onChange={(e) => setForm({ ...form, invoicePrefix: e.target.value })}
              placeholder="INV-2026-"
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Default Slot (mins)
              </label>
              <input
                type="number"
                min={5}
                max={60}
                step={5}
                disabled={!canEdit}
                value={form.defaultSlotDurationMinutes}
                onChange={(e) =>
                  setForm({
                    ...form,
                    defaultSlotDurationMinutes: Math.max(5, Number(e.target.value) || 15),
                  })
                }
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Default OPD Fee
              </label>
              <input
                type="number"
                min={0}
                disabled={!canEdit}
                value={form.defaultConsultationFee}
                onChange={(e) =>
                  setForm({
                    ...form,
                    defaultConsultationFee: Math.max(0, Number(e.target.value) || 0),
                  })
                }
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono tabular-nums"
              />
            </div>
          </div>
        </div>

        {/* Weekly Holidays */}
        <div className="pt-2">
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
            Weekly Clinic Holidays
          </label>
          <div className="flex flex-wrap gap-2">
            {WEEKDAYS.map((day) => {
              const checked = form.weeklyHolidays.includes(day);
              return (
                <button
                  key={day}
                  type="button"
                  disabled={!canEdit}
                  onClick={() => toggleHoliday(day)}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer disabled:cursor-not-allowed ${
                    checked
                      ? 'bg-slate-900 text-white border-slate-900 dark:bg-teal-600 dark:border-teal-600'
                      : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {day}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Prescription Header & Footer */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
          <FileText className="w-4 h-4 text-teal-600 dark:text-teal-400" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Prescription Header &amp; Footer Configuration
          </h3>
        </div>
        <div className="grid grid-cols-1 gap-3.5 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Prescription Print Header
            </label>
            <input
              type="text"
              disabled={!canEdit}
              value={form.prescriptionHeader}
              onChange={(e) => setForm({ ...form, prescriptionHeader: e.target.value })}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Prescription Print Footer / Dispensing Notice
            </label>
            <textarea
              rows={2}
              disabled={!canEdit}
              value={form.prescriptionFooter}
              onChange={(e) => setForm({ ...form, prescriptionFooter: e.target.value })}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            />
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 pt-1">
        {!canEdit ? (
          <span className="text-xs text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
            <Globe className="w-3.5 h-3.5" />
            Read-only view: only authorized Clinic Admins can edit clinic profile settings.
          </span>
        ) : (
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Applies across Appointments, Queue, Billing Invoices &amp; Prescriptions.
          </span>
        )}
        <button
          type="submit"
          disabled={!canEdit || saving}
          className="px-5 py-2.5 bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 text-white text-xs font-semibold rounded-lg flex items-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Check className="w-4 h-4" />
          <span>{saving ? 'Saving...' : 'Save Clinic Profile'}</span>
        </button>
      </div>
    </form>
  );
};
