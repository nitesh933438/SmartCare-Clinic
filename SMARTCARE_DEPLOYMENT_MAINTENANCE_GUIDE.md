# SMARTCARE CLINIC — DEPLOYMENT & MAINTENANCE GUIDE

## 1. Deployment Architecture
SmartCare Clinic is fully compatible with static hosting providers (Vercel, Netlify, Firebase Hosting) and Node.js serverless or container runtimes, leveraging free-tier Firestore and authentication.

---

## 2. Pre-Deployment Checklist
1. Run `npm run test:unit` to verify all unit test suites.
2. Run `npm run typecheck:firestore` and `compile_applet` to ensure zero compilation or type errors.
3. Verify environment variables and Firestore security rules deployment (`firestore.rules`).

---

## 3. Deployment, Rollback & Maintenance
- **Deployment Procedure:** Build production assets using `npm run build` and deploy static output to your hosting target.
- **Rollback Plan:** Keep prior release artifact backups to enable instant rollback if necessary.
- **Post-Deployment Smoke Tests:** Verify authentication login, patient search, appointment creation, prescription approval, and invoice printing.
