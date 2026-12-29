# SMARTCARE CLINIC — RELEASE CANDIDATE MANIFEST

## 1. Release Identification
- **Project Name:** SmartCare Clinic & Pharmacy Management Suite
- **Release Version:** v1.0.0-RC1
- **Target Environment:** Production Static Hosting + Firebase Spark (Firestore & Auth) + Cloudflare R2 (Optional)

## 2. Build & Runtime Configuration
- **Package Manager:** npm / Bun
- **Build Tool:** Vite (ESBuild production bundler)
- **Styling:** Tailwind CSS (`@import "tailwindcss";`)
- **Runtime:** React 18+ SPA in TypeScript

## 3. Environment Variable Names (No Secrets)
- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_STORAGE_BUCKET`
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`
- `VITE_R2_PUBLIC_BUCKET_URL`
- `VITE_ENABLE_DEMO_SANDBOX`

## 4. Release File Inventory Summary
- **Source Modules (`src/`):** 237 files including core contexts, layout shells, 66 module pages, and specialized clinical/financial/operational components.
- **Unit Test Suites (`tests/unit/`):** 94 test files (755 tests).
- **Security Rules (`firestore.rules`):** Default-deny RBAC and branch isolation rules.
