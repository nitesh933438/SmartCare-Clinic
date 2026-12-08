# SmartCare Clinic — Free-Tier Production Deployment Guide

This guide documents how to prepare and deploy **SmartCare Clinic** using strictly free-tier services (**GitHub Private Repository + Cloudflare Pages Free + Firebase Spark Plan**) without enabling billing, paid APIs, or server-side hosting.

---

## 1. Architecture & Runtime Profile

- **Application Type**: Client-side Vite + React 19 Single Page Application (`npm run build` outputs static bundle to `dist/`).
- **Backend / SSR**: None required at runtime. Firebase Authentication and Cloud Firestore communicate directly over HTTPS from the browser using the client web configuration in `firebase-applet-config.json`.
- **Database Target**: Named Firestore database `ai-studio-smartcareclinic-37bbef72-970c-4e26-a5be-fbc4eb582a4f` inside Firebase project `smartcare-clinic-eabc0`.
- **Billing Status**: Free tier compatible only (Firebase Spark Plan + Cloudflare Pages Free Tier). No Cloud Functions, paid APIs, or billing plans are used.

---

## 2. Pre-Deployment Checklist

Before pushing to production or linking a custom domain, verify all items below:

### A. Secret & Repository Hygiene
1. Keep the source repository **Private** on GitHub.
2. Verify `.gitignore` excludes `.env*` (except `.env.example`), `node_modules/`, and `dist/`.
3. Confirm no service-account JSON keys, admin SDK tokens, private OAuth client secrets, or database passwords exist anywhere in the codebase.
4. Keep `firebase-applet-config.json` limited strictly to public Firebase Web SDK configuration (`apiKey`, `projectId`, `appId`, `authDomain`, `firestoreDatabaseId`, `storageBucket`, `messagingSenderId`, `oAuthClientId`).
5. **Important**: Ensure `demo` accounts (`SignInAsDemo` / `mockData.ts`) are restricted to Demo Mode only and never grant live Firestore access.

### B. Deploy Hardened Firestore Security Rules
Deploy the audited `/firestore.rules` and schema definition to your Firebase project using the Firebase CLI from a machine authenticated with the project owner account:

```bash
npm install -g firebase-tools
firebase login
firebase use smartcare-clinic-eabc0
firebase deploy --only firestore:rules
```

Wait for confirmation that rules compiled cleanly without warnings and check that:
- `match /{document=**} { allow read, write: if false; }` remains the global default-deny fallback.
- `match /test/{docId}` only permits authenticated `get` on `docId == 'connection'` (`list, write: if false`).
- Patient Portal accounts remain strictly isolated via `isVerifiedActivePatient()` and `ownPatientDocId()`.

### C. Firebase Authentication & Authorized Domains
In **Firebase Console -> Authentication**:
1. **Sign-in Providers**: Confirm **Email/Password** and **Google** providers are enabled.
2. **Email Templates**: Verify Password Reset and Email Verification templates point to the production URL/action handler.
3. **Authorized Domains**: Under *Settings -> Authorized domains*, keep only required domains:
   - `localhost` (for local development verification)
   - `smartcare-clinic-eabc0.firebaseapp.com`
   - Your Cloudflare Pages domain (`<project-name>.pages.dev`) and custom production domain (if configured).
   - Remove temporary preview URLs after migration testing if no longer needed.

### D. Primary Admin Bootstrap & Clinic Handover
- The initial bootstrap admin identity in `firestore.rules` is configured for `nitesh933438@gmail.com` (requires `email_verified == true`).
- After launching:
  1. Sign in as the verified primary admin via Google or verified Email/Password.
  2. In **Clinic Settings -> Clinic Profile**, replace placeholder phone numbers, clinic address, registration number, GSTIN, and Drug License with real clinic details.
  3. In **Staff & Permissions**, invite or approve clinic staff accounts (`Doctor`, `Receptionist`, `Pharmacist`, `Accountant`, `Admin`) using their real verified work emails.
  4. Review `/src/lib/clinicFormatting.ts` and `firestore.rules` before transferring ownership if another primary admin email will manage the project long term.

---

## 3. Free Hosting on Cloudflare Pages

1. Push the vetted repository to a **Private GitHub repository**.
2. Open **Cloudflare Dashboard -> Workers & Pages -> Create -> Pages -> Connect to Git** and select your private GitHub repository.
3. Configure build settings:
   - **Production branch**: `main`
   - **Build command**: `npm run build`
   - **Build output directory**: `dist`
   - **Environment variables**: None required for client runtime (`NODE_VERSION=20` recommended).
4. **SPA Fallback Routing**: Cloudflare Pages automatically serves `index.html` for unknown routes when no `404.html` is present in `dist/`, allowing client routing and the PWA offline fallback (`public/offline.html`) to function properly.
5. **Caching & PWA Headers**:
   - Never add Cloudflare cache rules that cache API responses or rewrite `sw.js` with long browser `Cache-Control` headers (`sw.js` should revalidate immediately so clients receive new PWA versions cleanly).
   - Verify generated service worker (`dist/sw.js`) keeps `firestore.googleapis.com`, `identitytoolkit.googleapis.com`, and `securetoken.googleapis.com` configured as `NetworkOnly`.

---

## 4. Post-Deployment Smoke Verification

After Cloudflare Pages finishes deploying:
1. Open the production HTTPS URL and confirm `testConnection()` succeeds when signed in.
2. Test login as a verified staff Admin account and confirm `users`, `staff`, and `clinicSettings` load without console permission errors.
3. Test login as a verified patient account and verify:
   - Patient cannot access staff routes or admin screens.
   - Patient only reads their own `patients/{ownDocId}`, approved `consultations`/`prescriptions`, and linked `invoices`/`payments`/`appointments`.
4. Test browser offline toggle:
   - Confirm the offline indicator activates and write actions (appointments, billing, clinical records, settings, backups) remain disabled with clear online-required feedback.
5. Confirm DevTools **Application -> Cache Storage** contains only static app shell assets (`html`, `js`, `css`, icons, fonts) and **zero** patient records, prescriptions, invoices, or auth tokens.
