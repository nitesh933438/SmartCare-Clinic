# SMARTCARE CLINIC — FINAL EXTERNAL ACTIONS CHECKLIST

The following actions are prepared for execution during the final external verification session:

1. **Firestore Emulator Tests:** Execute the 52 defined security and concurrency tests against an isolated demo emulator project.
2. **Firebase Rules Review & Deployment:** Audit `firestore.rules` and execute authorized deployment to Firebase project `smartcare-clinic-eabc0`.
3. **Optional R2 Worker Configuration:** Configure Cloudflare R2 storage bucket bindings and CORS headers for private medical document attachments.
4. **Admin Backup & Staged Restore:** Export clinic data backup JSON from admin panel and perform staged test restore in an isolated sandbox.
5. **11 Browser E2E Scenarios:** Walk through the 11 controlled clinical and financial test flows across roles.
6. **Five Mandatory Human Approvals:** Obtain formal sign-offs from Medical Director, Pharmacy Lead, Front Desk Lead, Finance Lead, and Administrator.
7. **Physical Device, Print & Screen Reader Checks:** Validate responsiveness on physical mobile/tablet screens, print A4 preview on office printers, and test with NVDA/VoiceOver screen readers.
