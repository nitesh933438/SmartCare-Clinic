# SMARTCARE CLINIC — FINAL UI ISSUES REGISTER

## 1. Summary

All blocking UI/UX, responsive overflow, print clipping, localization parity, and core keyboard accessibility defects detected during the Phase G inspection were fixed and verified via automated unit tests (`88 files / 714 tests passed`), TypeScript checks, and production build checks. Non-blocking secondary polish items and manual hardware/screen-reader sign-off items are documented transparently below.

---

## 2. Resolved Phase G Defects (Fixed & Verified)

| Issue ID | Component / File | Finding | Resolution | Status |
| :--- | :--- | :--- | :--- | :--- |
| **UI-G01** | `src/index.css` | Missing consistent global keyboard `:focus-visible`, reduced-motion rule, and print overflow expansion | Added teal `:focus-visible` outline, `@media (prefers-reduced-motion: reduce)`, and `@media print` chrome hiding & table expansion | **Closed** |
| **UI-G02** | `src/locales/en.ts`, `src/locales/hi.ts`, `src/context/LanguageContext.tsx`, `src/components/layout/Sidebar.tsx`, `src/App.tsx` | Hardcoded English shell strings in sidebar groups & bottom mobile nav; language choice not persisted or synced to `<html lang>` | Added 26 localized `shell` keys in both `en` and `hi` (630/630 total parity), persisted `smartcare_language`, synced `document.documentElement.lang` | **Closed** |
| **UI-G03** | `src/App.tsx`, `src/components/layout/Sidebar.tsx`, `src/components/patientPortal/PatientPortalShell.tsx` | Missing skip links, active `aria-current="page"`, semantic `<nav>` labels, global `/` search shortcut, and `Escape` close on drawer | Implemented Skip-to-Main-Content anchors (`#main-content`), named `<nav>`, `aria-current="page"`, guarded `/` shortcut, and `Escape` close | **Closed** |
| **UI-G04** | `src/components/layout/Topbar.tsx`, `src/components/pwa/PWAUpdatePrompt.tsx` | Popover dropdowns lacked `Escape`/ARIA menu attributes & narrow viewport clamp; notification row used `<div onClick>`; PWA toast overlapped mobile bottom nav | Added `Escape`, `aria-haspopup`, `max-w-[calc(100vw-1rem)]`, converted notification row to `<button>`, raised PWA banner (`bottom-20 lg:bottom-4 print:hidden`) | **Closed** |
| **UI-G05** | `src/components/billing/InvoiceModal.tsx`, `src/components/consultations/PrescriptionPrintModal.tsx`, `src/components/finance/PrintableFinancialReportModal.tsx`, `src/components/laboratory/DiagnosticReportPrintModal.tsx` | Only 4 out of 176 `<table>` elements across `src/` lacked horizontal scroll containers; dark-mode print risk & missing `role="dialog"` / `Escape` | Wrapped all 4 tables in `overflow-x-auto print:overflow-visible`; added `role="dialog"`, `aria-modal`, `Escape` close, backdrop click, `print:bg-white` | **Closed** |
| **UI-G06** | `src/components/dashboard/RoleDashboardViews.tsx`, `src/components/analytics/BiCharts.tsx` | Clickable `KpiCard` tiles used `<div onClick>` instead of buttons; bar chart tooltips only showed on `:hover` | Converted `KpiCard` to `<button type="button">` when `onClick` is provided; added `tabIndex={0}`, `aria-label`, and `group-focus-within:opacity-100` to chart bars | **Closed** |
| **UI-G07** | `src/pages/AppointmentsPage.tsx`, `CarePlansPage.tsx`, `ClinicalSafetyPage.tsx`, `ConsultationsPage.tsx`, `ProceduresPage.tsx`, `SecurityOperationsPage.tsx`, `SuppliersPage.tsx` | List cards, calendar day cells, and incident rows used non-keyboard `<div onClick>` elements | Converted standalone cards/cells to `<button type="button">` and added `role="button" tabIndex={0} onKeyDown` to composite row card (`ClinicalSafetyPage`) | **Closed** |
| **UI-G08** | `src/components/auth/AuthScreen.tsx`, `AddPatientModal.tsx`, `NewBillingModal.tsx`, `PatientProfileModal.tsx`, `DischargeSummaryModal.tsx`, `ImagingReportPrintModal.tsx`, `CertificatePrintModal.tsx`, `ReportPrintModal.tsx`, `UserProfileModal.tsx`, `NotificationCenterModal.tsx`, `SearchModal.tsx` | Narrow-phone grid crowding and missing `role="dialog"` / `Escape` / accessible icon labels | Added responsive `grid-cols-1 sm:grid-cols-*`, `flex-wrap`, `role="dialog" aria-modal="true"`, `Escape` close, `aria-label` on icon buttons, `role="alert"` on error boxes | **Closed** |

---

## 3. Open Non-Blocking Polish Backlog (Post-Release Optional Enhancements)

| Issue ID | Scope | Description | Impact / Priority |
| :--- | :--- | :--- | :--- |
| **UI-BACKLOG-01** | Secondary inline modals across `src/pages/*.tsx` | Inline create/confirm overlays inside secondary module pages render as standard fixed containers without explicit `role="dialog"`, `aria-modal`, `Escape` key handler, or `<X />` `aria-label` on every individual secondary modal. | **Low / Non-blocking** — Keyboard Tab navigation, `:focus-visible` outlines, and explicit Cancel/Submit buttons work normally inside all overlays. Recommend incremental pass during future maintenance sprints. |
| **UI-BACKLOG-02** | External Device & Screen Reader Session | Live human verification on physical mobile phones (`360px` width), tablets (`768px`), desktop (`1440px`), NVDA/VoiceOver screen readers, and Chrome/Edge Print Preview has not been executed inside this headless build container. | **Required before production release** — Execute using `SMARTCARE_BROWSER_VERIFICATION_RECORD.md`. |
