# SMARTCARE CLINIC — REMAINING BLOCKERS REGISTER (PHASE C)

**Status**: **PILOT BLOCKED — INFRASTRUCTURE REPAIRS COMPLETE.**

---

## Unresolved Blockers / External Prerequisites
1. **ISS-001 (Firestore Emulator Security Rules Verification)**:
   - *Status*: Implemented and tested in unit suite; live emulator rules execution pending external Windows Java 21/17 installation (`JAVA_NOT_FOUND` in AI Studio container).
2. **ISS-006 (Cloudflare R2 Live Binary Storage)**:
   - *Status*: Client adapter, signed URL validation, and deletion endpoints fully implemented with fail-closed safeguards. Awaiting deployment of the Cloudflare Worker signer and configuration of `VITE_R2_PRESIGN_ENDPOINT` in `.env.local`.
3. **Pilot Activation Sign-Off**:
   - *Status*: Controlled pilot sign-off is held pending completion of the local Windows test execution cycle.
