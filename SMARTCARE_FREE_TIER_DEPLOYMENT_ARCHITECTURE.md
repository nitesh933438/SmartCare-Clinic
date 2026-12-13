# SMARTCARE CLINIC — FREE-TIER DEPLOYMENT ARCHITECTURE

## 1. Architecture Strategy

SmartCare Clinic is architected for zero-cost, high-reliability operation using free-tier cloud primitives:

- **Frontend Hosting:** Cloudflare Pages Free Tier or Vercel Hobby Tier. Provides global CDN distribution, HTTPS, and instant atomic deployments.
- **Authentication & Database:** Firebase Authentication & Cloud Firestore (Spark Free Tier: 50K reads / 20K writes / 20K deletes per day, 1 GB storage).
- **Document & Attachment Storage:** Cloudflare R2 Free Tier (10 GB storage / month, zero egress fees) via serverless proxy or client-side scoped uploads.

---

## 2. Quota & Free-Tier Guardrails
- **Firestore Quotas:** Batch reads/writes and pagination are implemented across data modules to stay well within Spark plan limits.
- **Offline Safeguards:** PWA service worker and local demo sandbox caching ensure seamless operation during transient network interruptions.
