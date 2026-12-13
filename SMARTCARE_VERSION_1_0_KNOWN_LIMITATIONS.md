# SMARTCARE CLINIC — VERSION 1.0 KNOWN LIMITATIONS

1. **Free-Tier Firestore Quotas:** Firebase Spark plan applies daily read/write limits (50K reads / 20K writes / day). High-volume multi-branch clinics should monitor quota usage or upgrade to the Blaze pay-as-you-go plan.
2. **Client-Side Document Storage:** Document storage uses Cloudflare R2 or local sandboxed array buffers with SHA-256 checksums. Direct local browser file system writes are constrained by browser security sandbox policies.
3. **Local Demo Sandbox Mode:** When offline or unconfigured, the application runs on a fully functional in-memory demo sandbox with sample clinic data. Live Firebase cloud synchronization requires active internet connectivity and valid environment variables.
4. **External Hardware Integration:** Biometric fingerprint scanners, hardware barcode scanners, and thermal receipt printers rely on browser-level Web APIs and OS printer drivers.
