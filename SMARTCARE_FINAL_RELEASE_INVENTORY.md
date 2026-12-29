# SMARTCARE CLINIC — FINAL RELEASE INVENTORY

## 1. Source Code & Architecture Inventory

- **Frontend Framework:** React SPA on Vite, TypeScript, Tailwind CSS (`@import "tailwindcss";`), Lucide Icons.
- **State Management & Routing:** Modular React contexts (`AuthContext`, `DataContext`, `LanguageContext`, `ThemeContext`, `NetworkContext`) with client-side nav routing across 66 operational modules.
- **Persistence & Backend:** Firebase Firestore & Firebase Authentication, supported by a fully isolated local IndexedDB / memory demo sandbox fallback.
- **Security & Compliance:** Least-privilege RBAC, branch access isolation, private document SHA-256 integrity checksums, tamper-evident audit logs, and default-deny `firestore.rules`.

---

## 2. Configuration & Build Files

- `package.json` — Reproducible dependencies and build scripts (`npm run build`, `npm run test:unit`).
- `vite.config.ts` — Vite production build configuration.
- `tsconfig.json` — TypeScript compiler options.
- `firestore.rules` — Production-grade security rules.
- `firebase-blueprint.json` & `firebase.json` — Firebase project configuration.
- `index.html` — HTML entry point synced with OpenGraph and SEO metadata.

---

## 3. Test Inventory
- **93 Unit Test Suites / 750 Unit Tests** covering authentication, RBAC permissions, patient registration, consultations, digital prescriptions, pharmacy inventory, billing, finance, audits, safety SOPs, and UI/UX accessibility.
