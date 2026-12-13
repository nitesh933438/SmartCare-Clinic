# SMARTCARE CLINIC — FIREBASE EMULATOR SETUP & RULES VERIFICATION GUIDE

**Target Environment**: Local Windows or macOS/Linux Development Machine (Requires OpenJDK 21 LTS or 17 LTS).

---

## 1. Prerequisites & Java Compatibility Warning
- **Node.js**: v20.x or v22.x LTS (`npm` v10+).
- **Firebase CLI**: `npm install -g firebase-tools` (v13+ recommended).
- **Java Runtime**: **OpenJDK 21 LTS** or **OpenJDK 17 LTS** is **REQUIRED** to run the Java-based Cloud Firestore Emulator (`firebase emulators:start`).
  - *Note*: JDK 26 or newer may cause bytecode compatibility errors with older Firebase Emulator releases. If you encounter JVM linkage errors, install OpenJDK 21 LTS.

---

## 2. Local Setup & Execution Instructions

1. **Install Dependencies**:
   ```bash
   npm install
   ```

2. **Verify Environment**:
   ```bash
   java -version
   node -v
   firebase --version
   ```

3. **Start Firestore Emulator**:
   ```bash
   npm run test:emulator
   ```
   *Alternatively, start the emulator interactive UI*:
   ```bash
   firebase emulators:start --only firestore --project demo-smartcare-clinic
   ```

4. **Run Firestore Security Rules & Concurrency Test Suite**:
   ```bash
   npm run test:rules
   npm run test:concurrency
   npm run test:medical-records
   npm run test:persistence
   ```

---

## 3. Safety Guarantees
- All tests connect exclusively to `demo-smartcare-clinic` running on localhost (default port 8080).
- Production Firestore database (`ai-studio-smartcareclinic-37bbef72-970c-4e26-a5be-fbc4eb582a4f`) is **never** touched or modified by test scripts.
- No real patient data is used in emulator tests.
