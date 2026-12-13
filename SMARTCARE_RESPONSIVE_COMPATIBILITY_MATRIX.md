# SMARTCARE CLINIC — RESPONSIVE COMPATIBILITY MATRIX

## 1. Breakpoint Strategy

SmartCare Clinic uses Tailwind responsive breakpoints (`default` <640px mobile, `sm` ≥640px large phone, `md` ≥768px tablet, `lg` ≥1024px laptop/desktop drawer collapse threshold, `xl` ≥1280px wide desktop) plus `@media print` for A4 receipts, prescriptions, lab reports, imaging reports, medical certificates, and management financial summaries.

## 2. Surface Compatibility Matrix

| Application Surface / Workflow | Mobile (`320px–639px`) | Tablet (`640px–1023px`) | Desktop (`≥1024px`) | Print / A4 PDF | Verification Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Auth Screen (`AuthScreen.tsx`)** | Verified: header wraps cleanly (`flex-wrap gap-2`), single-column form | Verified: centered max-w-xl card | Verified: max-w-6xl header + centered card | N/A | Source verified & built |
| **Staff Shell & Navigation (`App.tsx`, `Sidebar.tsx`, `Topbar.tsx`)** | Slide-out drawer + fixed bottom `<nav>` (`min-h-[44px]`), `pb-16 lg:pb-0` clearance, `max-w-[calc(100vw-1rem)]` popovers | Drawer via topbar toggle + compact breadcrumb header | Collapsible left sidebar (`w-64` / `w-16`), `/` quick search | Chrome (`aside`, `header`, `nav`, toast) hidden (`print:hidden`) | Unit-tested & built |
| **PWA Update Banner (`PWAUpdatePrompt.tsx`)** | Elevated above mobile bottom nav (`bottom-20`) & edge-padded (`left-4 right-4`) | Elevated above bottom nav (`bottom-20 sm:right-auto`) | Anchored bottom-left (`lg:bottom-4`) | Hidden (`print:hidden`) | Source verified & built |
| **Patient Portal (`PatientPortalShell.tsx`, `PatientAccessGateScreen.tsx`)** | Slide-out portal drawer, wrapping header, truncated titles | Portal drawer + responsive cards | Persistent left portal nav (`lg:w-64`) | Hidden (`print:hidden`), full content area (`print:pl-0`) | Unit-tested & built |
| **Role Dashboards & BI Charts (`RoleDashboardViews.tsx`, `BiCharts.tsx`)** | Single-column KPI grid, horizontally scrollable `BarTrendChart` (`overflow-x-auto`) | 2-column KPI grid (`sm:grid-cols-2`) | 4–6 column KPI grid (`lg:grid-cols-4 xl:grid-cols-6`) | Standard print spacing | Unit-tested & built |
| **Patient Registration & Profile (`AddPatientModal.tsx`, `PatientProfileModal.tsx`)** | Demographics & emergency contact fields stack (`grid-cols-1 sm:grid-cols-3`) | Multi-column modal form | Max-w-4xl centered dialog | N/A | Source verified & built |
| **Billing & New Invoice (`NewBillingModal.tsx`, `InvoiceModal.tsx`)** | 2-col type cards (`grid-cols-2`), 1-col billed-to & discount, scrollable items table | 4-col type cards (`sm:grid-cols-4`), 2-col metadata | Max-w-2xl preview & billing workspace | Forced white canvas (`print:bg-white print:text-slate-900`), 2-col billed-to, expanded table (`print:overflow-visible`) | Unit-tested & built |
| **Clinical Prescriptions & Summaries (`PrescriptionPrintModal.tsx`, `DischargeSummaryModal.tsx`)** | Stacked metadata grid (`grid-cols-1 sm:grid-cols-2`), wrapping toolbar, scrollable Rx table | 2-column metadata box | Max-w-3xl centered A4 sheet preview | `print:static print:p-0`, expanded table, white canvas | Unit-tested & built |
| **Lab, Radiology & Certificates (`DiagnosticReportPrintModal.tsx`, `ImagingReportPrintModal.tsx`, `CertificatePrintModal.tsx`)** | Single-column metadata, scrollable measured parameters table (`overflow-x-auto`) | 2-column metadata grid | Max-w-4xl A4 sheet preview | Full A4 layout, expanded table (`print:overflow-visible`) | Unit-tested & built |
| **Financial & BI Print Reports (`PrintableFinancialReportModal.tsx`, `ReportPrintModal.tsx`)** | Wrapping action bar, 2-col summary strip, scrollable data table | 4-col summary strip (`sm:grid-cols-4`) | Max-w-4xl / max-w-5xl modal sheet | Clean white A4 body, expanded table (`print:overflow-visible`) | Unit-tested & built |
| **All Module Data Tables (`176 tables across src/`)** | 176 / 176 tables wrapped in `overflow-x-auto` / `overflow-auto` | Full horizontal pan on dense columns | Multi-column desktop view | `@media print` sets `overflow: visible` | 100% unit-verified (`tests/unit/phaseGUiUxCompatibility.test.ts`) |

## 3. External Manual Viewport Checks Required

Before final sign-off, perform live browser spot-checks at `360×800`, `768×1024`, and `1440×900` viewports across Staff, Doctor, Pharmacist, Receptionist, Accountant, and Patient Portal logins, plus Chrome/Edge Print Preview for A4 Tax Invoice, Prescription, Lab Report, and BI Summary.
