# SMARTCARE CLINIC — LOCAL WINDOWS VERIFICATION CHECKLIST & GUIDE

**Document ID:** SC-LOCAL-WIN-CHK-001  
**Release Candidate:** SmartCare Clinic & Pharmacy Management Suite v1.0.0 (RC-1)  
**Date:** December 13, 2026  
**Status:** READY FOR LOCAL WINDOWS EXECUTION — EXTERNAL VERIFICATION REQUIRED.

---

## 1. Executive Summary & Objective

This document provides the definitive step-by-step checklist and operational guide for running local Windows verification of SmartCare Clinic Version 1.0. All automated scripts and test suites are fully prepared and integrated. 

*Constraint Notice:* In accordance with strict operational protocols, local Firestore security verification (`tests/firestore/`) remains unverified until executed on a local Windows machine equipped with Java JDK 17/21 and Firebase Emulator Suite.

---

## 2. Prerequisite Inspection & Runtime Requirements

Before executing verification on a Windows workstation, verify the following prerequisites:
1. **Operating System:** Windows 10 / 11 or Windows Server 2022.
2. **Node.js:** Node.js LTS (v20.x or v22.x) (`node -v`).
3. **npm:** npm v10+ (`npm -v`).
4. **Java Runtime (JDK):** OpenJDK 17 LTS or OpenJDK 21 LTS (e.g., Eclipse Temurin) with `JAVA_HOME` and `PATH` properly configured (`java -version` and `javac -version`). Required for the Firebase Firestore Emulator.
5. **Firebase CLI:** Installed globally (`npm install -g firebase-tools` or `firebase --version`).

---

## 3. Firebase Emulator & Test Suite Configuration

- **Configuration File (`firebase.json`):** Configured for local Firestore emulator on host `127.0.0.1`, port `8080`, with `singleProjectMode: true`, targeting named database `ai-studio-smartcareclinic-37bbef72-970c-4e26-a5be-fbc4eb582a4f`, `firestore.rules`, and `firestore.indexes.json`.
- **Isolated Project ID:** Pinned strictly to `demo-smartcare-clinic` (`TEST_PROJECT_ID` in `tests/firestore/emulatorHelpers.ts` and `--project demo-smartcare-clinic` in `package.json`). Zero access to production data.
- **Included Firestore Test Files (63 Total Tests):**
  1. `securityRules.test.ts` (54 tests — RBAC, default-deny, role validations, Batch 1 & Priority 1 branch isolation)
  2. `concurrency.test.ts` (6 tests — Transaction atomicity, appointment slot locking, queue token allocation)
  3. `medicalRecordsSecurity.test.ts` (3 tests — Phase 21 clinical privacy, least-privilege reads, prescription approvals)
  4. `persistenceIntegration.test.ts` (2 tests — Stage 7.1 persistence and record integrity)
- **Cloud Dependency Check:** None of the 65 emulator tests depend on cloud-only services; they execute 100% locally against the local Firebase Emulator.

---

## 4. Step-by-Step Local Windows Verification Procedure

### Step 1: Open PowerShell as Administrator
Open PowerShell and navigate to the project root directory containing `SMARTCARE_WINDOWS_FINAL_VERIFICATION.ps1`.

### Step 2: Set Execution Policy (If Needed)
```powershell
Set-ExecutionPolicy -ExecutionPolicy Bypass -Scope Process
```

### Step 3: Execute the Consolidated Windows Verification Script
Run the automated pipeline:
```powershell
.\SMARTCARE_WINDOWS_FINAL_VERIFICATION.ps1
```

### What the Script Verifies Automatically (7 Stages):
- **Stage 1:** Workstation prerequisites (Node.js, npm, Java JDK 17/21, Firebase CLI).
- **Stage 2:** Dependency installation (`npm install`).
- **Stage 3:** Configuration & emulator isolation validation (`firebase.json`, `firestore.rules`, port 8080 availability).
- **Stage 4:** Unit & mocked integration tests (`npm run test:unit` — 755 unit tests across 94 test files).
- **Stage 5:** TypeScript type verification (`npm run typecheck` & `npm run typecheck:firestore`).
- **Stage 6:** Production Vite + PWA build (`npm run build` — generating `dist/` and `sw.js`).
- **Stage 7:** Real isolated Firestore Emulator tests (`firebase emulators:exec --only firestore --project demo-smartcare-clinic` executing all 65 emulator tests across 4 suites).

---

## 5. Post-Verification Human & Operational Gates

Upon successful completion of the automated PowerShell script:
1. **Backup & Restore Drill:** Perform manual export and staged JSON restore via Settings > Backup & Recovery.
2. **Browser E2E Walkthrough:** Execute the 11 multi-role scenarios using fictional patient and staff accounts.
3. **Print & Accessibility Checks:** Verify A4 thermal/paper printouts for invoices and prescriptions.
4. **Human Sign-Offs:** Obtain formal approvals from the 5 core roles in `/SMARTCARE_FINAL_APPROVAL_RECORD.md`.

---

## 6. Strict Compliance & Safety Rules

- **No Code Modifications:** Application source code and `firestore.rules` remain untouched.
- **No Production Deploys:** Rules and application bundles are never deployed to production.
- **No Billing Requirements:** All services remain strictly on free tiers (Firebase Spark plan, Cloudflare Pages free tier).
- **Fictional Data Only:** All test routines use isolated demo records (`demo-smartcare-clinic`).

**Status:** LOCAL VERIFICATION GUIDE PREPARED — LOCAL WINDOWS EXECUTION REQUIRED FOR EMULATOR PASS CLAIM.
