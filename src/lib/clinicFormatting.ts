import {
  ClinicDateFormat,
  ClinicSettings,
  ClinicTimeFormat,
  CurrencyCode,
  CurrencyDisplayMode,
  NumberFormatLocale,
  AppPreferences,
} from '../types/clinic';

export const SUPPORTED_TIMEZONES = [
  { value: 'Asia/Kolkata', label: 'Asia/Kolkata (IST, UTC+05:30)' },
  { value: 'Asia/Dubai', label: 'Asia/Dubai (GST, UTC+04:00)' },
  { value: 'Asia/Singapore', label: 'Asia/Singapore (SGT, UTC+08:00)' },
  { value: 'Europe/London', label: 'Europe/London (GMT/BST)' },
  { value: 'America/New_York', label: 'America/New_York (EST/EDT)' },
  { value: 'UTC', label: 'UTC (Coordinated Universal Time)' },
];

export const CURRENCY_SYMBOLS: Record<CurrencyCode, string> = {
  INR: '₹',
  USD: '$',
  EUR: '€',
  GBP: '£',
  AED: 'AED ',
};

export const DEFAULT_CLINIC_SETTINGS: ClinicSettings = {
  id: 'general',
  clinicName: 'SmartCare Clinic & Pharmacy',
  tagline: 'Multi-Speciality OPD & Licensed Dispensing Pharmacy',
  logoUrl: '',
  phone: '+91 20 4880 1200',
  supportPhone: '+91 20 4880 1299',
  emergencyPhone: '+91 98200 11220',
  email: 'admin@smartcare.clinic',
  website: 'https://smartcare-clinic.example',
  address: 'Plot 42, Health City Enclave, Pune - 411001, Maharashtra',
  registrationNumber: 'MH-CLN-2023-08421',
  gstin: '27AAAAA0000A1Z5',
  drugLicense: 'MH-PUN-2023-4412',
  openingHours: '08:30',
  closingHours: '20:30',
  weeklyHolidays: ['Sunday'],
  timezone: 'Asia/Kolkata',
  currency: 'INR',
  invoicePrefix: 'INV-2026-',
  prescriptionHeader: 'SmartCare Clinic & OPD Centre — Validated Electronic Prescription',
  prescriptionFooter:
    'Valid across registered dispensing pharmacies. Store medicines below 25°C away from sunlight.',
  defaultSlotDurationMinutes: 15,
  defaultConsultationFee: 600,
  rxRequiredDirectSalePolicy: 'require_approved_rx',
  allowMedicineReturnRestock: true,
};

export const DEFAULT_APP_PREFERENCES: AppPreferences = {
  defaultLanguage: 'en',
  defaultTheme: 'system',
  dateFormat: 'DD MMM YYYY',
  timeFormat: '12h',
  currencyDisplay: 'symbol',
  numberFormat: 'en-IN',
  defaultDashboard: 'dashboard',
  tablePageSize: 15,
  notificationPreferences: {
    appointments: true,
    inventory: true,
    finance: true,
    approvals: true,
    adminAlerts: true,
    clinicalQa: true,
    tasks: true,
    desktopBadge: true,
  },
};

function safeTimezone(tz?: string): string {
  if (!tz) return 'Asia/Kolkata';
  try {
    Intl.DateTimeFormat('en-US', { timeZone: tz }).format(new Date());
    return tz;
  } catch {
    return 'Asia/Kolkata';
  }
}

/**
 * Returns YYYY-MM-DD in the clinic's configured timezone.
 */
export function getTodayInTimezone(timezone?: string, referenceDate: Date = new Date()): string {
  const tz = safeTimezone(timezone);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(referenceDate);
  const year = parts.find((p) => p.type === 'year')?.value || '2026';
  const month = parts.find((p) => p.type === 'month')?.value || '01';
  const day = parts.find((p) => p.type === 'day')?.value || '01';
  return `${year}-${month}-${day}`;
}

/**
 * Parses either YYYY-MM-DD or full ISO timestamp safely into a Date.
 */
function parseDateInput(input: string): Date | null {
  if (!input) return null;
  const trimmed = input.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const [y, m, d] = trimmed.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  }
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function formatClinicDate(
  input: string | Date,
  options?: {
    timezone?: string;
    dateFormat?: ClinicDateFormat;
  }
): string {
  const tz = safeTimezone(options?.timezone);
  const fmt = options?.dateFormat || 'DD MMM YYYY';
  const d = typeof input === 'string' ? parseDateInput(input) : input;
  if (!d || Number.isNaN(d.getTime())) return String(input || '—');

  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(d);

  const day = parts.find((p) => p.type === 'day')?.value || '01';
  const month = parts.find((p) => p.type === 'month')?.value || '01';
  const year = parts.find((p) => p.type === 'year')?.value || '2026';

  if (fmt === 'YYYY-MM-DD') return `${year}-${month}-${day}`;
  if (fmt === 'MM/DD/YYYY') return `${month}/${day}/${year}`;
  if (fmt === 'DD/MM/YYYY') return `${day}/${month}/${year}`;

  const monthShort = new Intl.DateTimeFormat('en-GB', {
    timeZone: tz,
    month: 'short',
  }).format(d);
  return `${day} ${monthShort} ${year}`;
}

export function formatClinicTime(
  input: string | Date,
  options?: {
    timezone?: string;
    timeFormat?: ClinicTimeFormat;
  }
): string {
  const tz = safeTimezone(options?.timezone);
  const tf = options?.timeFormat || '12h';
  if (typeof input === 'string' && /^\d{1,2}:\d{2}(\s?(AM|PM))?$/i.test(input.trim())) {
    const raw = input.trim().toUpperCase();
    if (tf === '12h' && (raw.endsWith('AM') || raw.endsWith('PM'))) return raw;
    const match = raw.match(/^(\d{1,2}):(\d{2})(?:\s?(AM|PM))?$/i);
    if (match) {
      let hours = parseInt(match[1], 10);
      const mins = match[2];
      const meridian = match[3]?.toUpperCase();
      if (meridian === 'PM' && hours < 12) hours += 12;
      if (meridian === 'AM' && hours === 12) hours = 0;
      if (tf === '24h') {
        return `${String(hours).padStart(2, '0')}:${mins}`;
      }
      const suffix = hours >= 12 ? 'PM' : 'AM';
      const h12 = hours % 12 === 0 ? 12 : hours % 12;
      return `${String(h12).padStart(2, '0')}:${mins} ${suffix}`;
    }
  }

  const d = typeof input === 'string' ? parseDateInput(input) : input;
  if (!d || Number.isNaN(d.getTime())) return String(input || '—');

  return new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hour: '2-digit',
    minute: '2-digit',
    hour12: tf === '12h',
  }).format(d);
}

export function formatClinicDateTime(
  input: string | Date,
  options?: {
    timezone?: string;
    dateFormat?: ClinicDateFormat;
    timeFormat?: ClinicTimeFormat;
  }
): string {
  const datePart = formatClinicDate(input, options);
  const timePart = formatClinicTime(input, options);
  return `${datePart}, ${timePart}`;
}

export function formatClinicCurrency(
  amount: number,
  options?: {
    currency?: CurrencyCode;
    currencyDisplay?: CurrencyDisplayMode;
    numberFormat?: NumberFormatLocale;
  }
): string {
  const currency = options?.currency || 'INR';
  const display = options?.currencyDisplay || 'symbol';
  const locale = options?.numberFormat || 'en-IN';
  const safeVal = Number.isFinite(amount) ? amount : 0;

  const formattedNum = new Intl.NumberFormat(locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safeVal);

  if (display === 'code') {
    return `${currency} ${formattedNum}`;
  }
  const symbol = CURRENCY_SYMBOLS[currency] || '₹';
  return `${symbol}${formattedNum}`;
}

export function isSafeLogoUrl(url?: string): boolean {
  if (!url || !url.trim()) return true;
  const trimmed = url.trim();
  if (trimmed.startsWith('/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
