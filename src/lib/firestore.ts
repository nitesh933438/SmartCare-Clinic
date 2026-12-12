
// ============================================================================
// PHASE 95: EMERGENCY CRASH CART, EMERGENCY SUPPLIES & READINESS MANAGEMENT
// ============================================================================

export async function saveEmergencyCartToFirestore(cart: EmergencyCartRecord): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(doc(db, 'emergencyCarts', cart.id), stripUndefinedFields(cart), { merge: true });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `emergencyCarts/${cart.id}`);
    return false;
  }
}

export async function saveEmergencyInspectionToFirestore(inspection: EmergencyCartInspectionRecord): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(doc(db, 'emergencyCartInspections', inspection.id), stripUndefinedFields(inspection), { merge: true });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `emergencyCartInspections/${inspection.id}`);
    return false;
  }
}

export async function saveEmergencyReplenishmentToFirestore(replenishment: EmergencyReplenishmentRequestRecord): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(doc(db, 'emergencyReplenishments', replenishment.id), stripUndefinedFields(replenishment), { merge: true });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `emergencyReplenishments/${replenishment.id}`);
    return false;
  }
}

export async function saveEmergencySealEventToFirestore(sealEvent: EmergencyCartSealEventRecord): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(doc(db, 'emergencySealEvents', sealEvent.id), stripUndefinedFields(sealEvent), { merge: true });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `emergencySealEvents/${sealEvent.id}`);
    return false;
  }
}

export async function saveEmergencyAuditToFirestore(audit: EmergencyComplianceAuditRecord): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(doc(db, 'emergencyAudits', audit.id), stripUndefinedFields(audit), { merge: true });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `emergencyAudits/${audit.id}`);
    return false;
  }
}

export async function fetchEmergencyCartsFromFirestore(): Promise<EmergencyCartRecord[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(collection(db, 'emergencyCarts'));
    return snap.docs.map((d) => d.data() as EmergencyCartRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'emergencyCarts');
    return [];
  }
}

export async function fetchEmergencyInspectionsFromFirestore(): Promise<EmergencyCartInspectionRecord[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(collection(db, 'emergencyCartInspections'));
    return snap.docs.map((d) => d.data() as EmergencyCartInspectionRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'emergencyCartInspections');
    return [];
  }
}

export async function fetchEmergencyReplenishmentsFromFirestore(): Promise<EmergencyReplenishmentRequestRecord[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(collection(db, 'emergencyReplenishments'));
    return snap.docs.map((d) => d.data() as EmergencyReplenishmentRequestRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'emergencyReplenishments');
    return [];
  }
}

export async function fetchEmergencySealEventsFromFirestore(): Promise<EmergencyCartSealEventRecord[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(collection(db, 'emergencySealEvents'));
    return snap.docs.map((d) => d.data() as EmergencyCartSealEventRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'emergencySealEvents');
    return [];
  }
}

export async function fetchEmergencyAuditsFromFirestore(): Promise<EmergencyComplianceAuditRecord[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(collection(db, 'emergencyAudits'));
    return snap.docs.map((d) => d.data() as EmergencyComplianceAuditRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'emergencyAudits');
    return [];
  }
}
