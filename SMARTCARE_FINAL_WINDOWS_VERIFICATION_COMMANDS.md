# SMARTCARE CLINIC — FINAL WINDOWS VERIFICATION COMMANDS

**Purpose**: Exact CMD / PowerShell commands for running the test suite and build verification on a Windows developer machine.

---

## 1. Environment Verification
```cmd
java -version
node -v
npm -v
firebase --version
```
*(Ensure OpenJDK 21 LTS or 17 LTS is active in `JAVA_HOME`)*.

---

## 2. Dependency Installation & Type Checking
```cmd
npm install
npm run typecheck
npm run typecheck:firestore
```

---

## 3. Unit & Infrastructure Tests
```cmd
npm run test:unit
npm run test:storage
npm run test:infra
```

---

## 4. Firebase Emulator & Security Rules Tests
*(Start emulator in Window 1)*:
```cmd
firebase emulators:start --only firestore --project demo-smartcare-clinic
```
*(Run test suite in Window 2)*:
```cmd
npm run test:rules
npm run test:concurrency
npm run test:medical-records
npm run test:persistence
```

---

## 5. Production Build Verification
```cmd
npm run build
```
