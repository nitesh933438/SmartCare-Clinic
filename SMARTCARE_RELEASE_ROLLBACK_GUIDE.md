# SMARTCARE CLINIC — RELEASE & ROLLBACK GUIDE

## 1. Release Execution Procedure

1. **Pre-Flight Verification:** Run `npm run test:unit`, `compile_applet`, and `lint_applet` to guarantee 100% test success.
2. **Build Production Assets:** Run `npm run build` to output optimized static files to `/dist`.
3. **Deploy to Hosting:** Push `/dist` to Cloudflare Pages or Firebase Hosting.
4. **Post-Deployment Smoke Tests:** Execute the verification checklist in `SMARTCARE_POST_DEPLOYMENT_SMOKE_TESTS.md`.

---

## 2. Instant Rollback Procedure

If a critical regression is detected post-deployment:
1. Access your hosting provider dashboard (Cloudflare Pages or Firebase Hosting).
2. Navigate to **Deployments History**.
3. Select the immediately preceding stable deployment hash.
4. Click **Rollback / Promote to Production**. Rollback completes in seconds.
