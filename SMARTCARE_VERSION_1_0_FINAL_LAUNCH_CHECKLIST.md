# SMARTCARE CLINIC — VERSION 1.0 FINAL LAUNCH CHECKLIST

- [ ] **1. Environment Configuration:** Populate `.env.production` with live Firebase production credentials (`VITE_FIREBASE_API_KEY`, etc.).
- [ ] **2. Security Rules Deployment:** Deploy production Firestore security rules (`firestore.rules`) to the live Firebase project.
- [ ] **3. Hosting Deployment:** Build production assets (`npm run build`) and deploy the `/dist` output to Cloudflare Pages or Firebase Hosting.
- [ ] **4. Staff Account Onboarding:** Create initial Administrator account in Firebase Auth and approve active staff roles.
- [ ] **5. Post-Deployment Smoke Tests:** Execute the 7-point smoke test checklist across all staff roles and the Patient Portal.
- [ ] **6. Human Approvals:** Obtain final sign-offs from Medical Director, Pharmacy Lead, Front Desk Lead, Finance Lead, and Administrator.
