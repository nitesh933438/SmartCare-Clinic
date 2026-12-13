# SMARTCARE CLINIC — TECHNICAL ADMINISTRATION GUIDE

## 1. Architecture Overview
SmartCare Clinic is built as a responsive React Single Page Application (SPA) using TypeScript, Vite, Tailwind CSS, Lucide icons, and Firebase Firestore/Auth persistence (with a robust local demo sandbox fallback).

---

## 2. Environment & Firebase Setup
- **Environment Variables:** Defined in `.env.example`. Client environment variables prefixed with `VITE_`.
- **Firebase Configuration:** Configured via `firebase-applet-config.json` and `firestore.rules`.
- **Security Rules:** Enforces strict multi-role access control, branch isolation, and patient record privacy at the Firestore database level.

---

## 3. Backup, Storage & Maintenance
- **Private Document Storage:** Secure document storage with cryptographic SHA-256 checksum verification.
- **Backup & Recovery:** Export JSON data backups regularly from admin tools and perform staged restores in test environments.
- **Troubleshooting:** Use browser console and Firebase Emulator logs for diagnostics. Never expose API secrets or private keys in client code.
