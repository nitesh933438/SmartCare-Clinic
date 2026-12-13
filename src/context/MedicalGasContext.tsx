import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from './AuthContext';
import { useData } from './DataContext';
import {
  MedicalGasCylinderRecord,
  CylinderMovementRecord,
  MedicalGasInspectionRecord,
  MedicalGasRefillRequestRecord,
  StaffRole,
} from '../types/clinic';
import {
  MedicalGasActorContext,
  registerMedicalGasCylinder,
  moveCylinderLocation,
  createMedicalGasInspection,
  reviewAndApproveInspection,
  createRefillRequest,
  approveOrProcessRefill,
  computeMedicalGasDashboardMetrics,
  exportMedicalGasCsv,
  canActorViewMedicalGas,
  canActorManageCylinders,
  canActorInspectCylinders,
  canActorRequestRefill,
  canActorApproveRefill,
  canActorExportMedicalGas,
  INITIAL_MEDICAL_GAS_CYLINDERS,
  INITIAL_CYLINDER_MOVEMENTS,
  INITIAL_MEDICAL_GAS_INSPECTIONS,
  INITIAL_MEDICAL_GAS_REFILLS,
} from '../lib/medicalGas';
import {
  saveMedicalGasCylinderToFirestore,
  fetchMedicalGasCylindersFromFirestore,
  saveCylinderMovementToFirestore,
  fetchCylinderMovementsFromFirestore,
  saveMedicalGasInspectionToFirestore,
  fetchMedicalGasInspectionsFromFirestore,
  saveMedicalGasRefillToFirestore,
  fetchMedicalGasRefillsFromFirestore,
} from '../lib/firestore';

export interface MedicalGasContextType {
  cylinders: MedicalGasCylinderRecord[];
  movements: CylinderMovementRecord[];
  inspections: MedicalGasInspectionRecord[];
  refills: MedicalGasRefillRequestRecord[];
  activeActor: MedicalGasActorContext | null;
  dashboardMetrics: ReturnType<typeof computeMedicalGasDashboardMetrics>;
  permissions: {
    canView: boolean;
    canManage: boolean;
    canInspect: boolean;
    canRequestRefill: boolean;
    canApproveRefill: boolean;
    canExport: boolean;
  };
  registerCylinderAction: (params: {
    cylinderCode: string;
    gasType: any;
    supplierId: string;
    supplierName: string;
    capacity: any;
    serialNumber: string;
    batchNumber?: string;
    ownership: any;
    branchId: string;
    storageLocation: string;
    acquisitionDate: string;
    hydrostaticTestDueDate?: string;
    notes?: string;
  }) => Promise<MedicalGasCylinderRecord>;
  moveCylinderAction: (params: {
    cylinderId: string;
    newLocation: string;
    newStatus?: any;
    notes: string;
  }) => Promise<MedicalGasCylinderRecord>;
  createInspectionAction: (params: {
    cylinderId: string;
    inspectionDate: string;
    outcome: 'Pass' | 'Fail' | 'Requires Review';
    checklist: Array<{ item: string; status: 'Pass' | 'Fail' | 'N/A'; observations?: string }>;
    generalObservations: string;
    safetyEscalationRequired: boolean;
  }) => Promise<MedicalGasInspectionRecord>;
  reviewInspectionAction: (params: {
    inspectionId: string;
    approve: boolean;
    reviewNotes: string;
  }) => Promise<MedicalGasInspectionRecord>;
  createRefillRequestAction: (params: {
    branchId: string;
    cylinderIds: string[];
    supplierId: string;
    supplierName: string;
  }) => Promise<MedicalGasRefillRequestRecord>;
  processRefillAction: (params: {
    refillId: string;
    action: 'Approve' | 'Dispatch' | 'Receive' | 'Reject';
    notes: string;
  }) => Promise<MedicalGasRefillRequestRecord>;
  exportZeroPiiCsvAction: (branchFilter?: string) => Promise<string>;
}

const MedicalGasContext = createContext<MedicalGasContextType | undefined>(undefined);

export const MedicalGasProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    currentUser,
    firebaseUser,
    isAuthenticated,
    isAuthorized,
    isPatientSession,
    isDemoMode,
    isAuthLoading,
  } = useAuth();
  const { staff, activeBranchId, createNotification, logAuditEvent } = useData();

  const [cylinders, setCylinders] = useState<MedicalGasCylinderRecord[]>([]);
  const [movements, setMovements] = useState<CylinderMovementRecord[]>([]);
  const [inspections, setInspections] = useState<MedicalGasInspectionRecord[]>([]);
  const [refills, setRefills] = useState<MedicalGasRefillRequestRecord[]>([]);

  const canPersistToFirestore = Boolean(
    firebaseUser && !isDemoMode && !isPatientSession && isAuthorized
  );

  const activeActor: MedicalGasActorContext | null = useMemo(() => {
    if (!currentUser || isPatientSession) return null;
    const matched = staff.find(
      (s) => s.email && currentUser.email && s.email.toLowerCase() === currentUser.email.toLowerCase()
    );
    return {
      uid: currentUser.uid || currentUser.id || 'system-staff',
      name: currentUser.name || matched?.name || 'Staff User',
      role: (currentUser.role || matched?.role || 'Doctor') as StaffRole,
      status: (currentUser.status || matched?.status || 'active') as any,
      branchId: activeBranchId && activeBranchId !== 'ALL' && activeBranchId !== 'all' ? activeBranchId : matched?.branchId || 'branch-main',
      branchIds: matched?.branchIds || ['branch-main'],
      department: matched?.department || 'Pharmacy / Emergency',
    };
  }, [currentUser, isPatientSession, staff, activeBranchId]);

  // Auth-gated load from Firestore (never queries when unauthenticated, patient, or demo)
  useEffect(() => {
    if (isAuthLoading) return;
    if (!isAuthenticated || isPatientSession || !isAuthorized) {
      setCylinders([]);
      setMovements([]);
      setInspections([]);
      setRefills([]);
      return;
    }
    if (isDemoMode || !firebaseUser) {
      setCylinders(INITIAL_MEDICAL_GAS_CYLINDERS);
      setMovements(INITIAL_CYLINDER_MOVEMENTS);
      setInspections(INITIAL_MEDICAL_GAS_INSPECTIONS);
      setRefills(INITIAL_MEDICAL_GAS_REFILLS);
      return;
    }

    let mounted = true;
    const branchQueryArg =
      activeActor && activeActor.role !== 'Admin' && activeActor.branchId
        ? { branchId: activeActor.branchId }
        : undefined;

    Promise.all([
      fetchMedicalGasCylindersFromFirestore(branchQueryArg).catch(() => []),
      fetchCylinderMovementsFromFirestore().catch(() => []),
      fetchMedicalGasInspectionsFromFirestore(branchQueryArg).catch(() => []),
      fetchMedicalGasRefillsFromFirestore(branchQueryArg).catch(() => []),
    ])
      .then(([cList, mList, iList, rList]) => {
        if (!mounted) return;
        setCylinders(cList);
        setMovements(mList);
        setInspections(iList);
        setRefills(rList);
      })
      .catch((err) => {
        console.warn('Medical Gas Firestore fetch fallback:', err);
      });
    return () => {
      mounted = false;
    };
  }, [
    isAuthLoading,
    isAuthenticated,
    isAuthorized,
    isPatientSession,
    isDemoMode,
    firebaseUser,
    activeActor?.role,
    activeActor?.branchId,
  ]);

  const permissions = useMemo(() => ({
    canView: canActorViewMedicalGas(activeActor),
    canManage: canActorManageCylinders(activeActor),
    canInspect: canActorInspectCylinders(activeActor),
    canRequestRefill: canActorRequestRefill(activeActor),
    canApproveRefill: canActorApproveRefill(activeActor),
    canExport: canActorExportMedicalGas(activeActor),
  }), [activeActor]);

  const dashboardMetrics = useMemo(() => {
    return computeMedicalGasDashboardMetrics(cylinders, refills, inspections);
  }, [cylinders, refills, inspections]);

  const registerCylinderAction = useCallback(async (params: {
    cylinderCode: string;
    gasType: any;
    supplierId: string;
    supplierName: string;
    capacity: any;
    serialNumber: string;
    batchNumber?: string;
    ownership: any;
    branchId: string;
    storageLocation: string;
    acquisitionDate: string;
    hydrostaticTestDueDate?: string;
    notes?: string;
  }) => {
    if (!activeActor) throw new Error('Authentication required');
    const { cylinder, movement } = registerMedicalGasCylinder({
      actor: activeActor,
      ...params,
      existingCylinders: cylinders,
    });

    if (canPersistToFirestore) {
      await saveMedicalGasCylinderToFirestore(cylinder);
      await saveCylinderMovementToFirestore(movement);
    }

    setCylinders((prev) => [cylinder, ...prev]);
    setMovements((prev) => [movement, ...prev]);
    await logAuditEvent({
      action: 'REGISTER_MEDICAL_GAS_CYLINDER',
      details: `Registered cylinder ${cylinder.cylinderCode} (${cylinder.gasType}) at ${cylinder.storageLocation}.`,
      actorUid: activeActor.uid,
      actorName: activeActor.name,
      branchId: cylinder.branchId,
    });

    return cylinder;
  }, [activeActor, cylinders, movements, logAuditEvent, canPersistToFirestore]);

  const moveCylinderAction = useCallback(async (params: {
    cylinderId: string;
    newLocation: string;
    newStatus?: any;
    notes: string;
  }) => {
    if (!activeActor) throw new Error('Authentication required');
    const target = cylinders.find((c) => c.id === params.cylinderId);
    if (!target) throw new Error('Cylinder not found');

    const { cylinder: updatedCylinder, movement } = moveCylinderLocation({
      actor: activeActor,
      cylinder: target,
      newLocation: params.newLocation,
      newStatus: params.newStatus,
      notes: params.notes,
    });

    if (canPersistToFirestore) {
      await saveMedicalGasCylinderToFirestore(updatedCylinder);
      await saveCylinderMovementToFirestore(movement);
    }

    setCylinders((prev) => prev.map((c) => (c.id === target.id ? updatedCylinder : c)));
    setMovements((prev) => [movement, ...prev]);
    await logAuditEvent({
      action: 'MOVE_MEDICAL_GAS_CYLINDER',
      details: `Moved cylinder ${updatedCylinder.cylinderCode} to ${updatedCylinder.storageLocation} (Status: ${updatedCylinder.status}).`,
      actorUid: activeActor.uid,
      actorName: activeActor.name,
      branchId: updatedCylinder.branchId,
    });

    return updatedCylinder;
  }, [activeActor, cylinders, movements, logAuditEvent, canPersistToFirestore]);

  const createInspectionAction = useCallback(async (params: {
    cylinderId: string;
    inspectionDate: string;
    outcome: 'Pass' | 'Fail' | 'Requires Review';
    checklist: Array<{ item: string; status: 'Pass' | 'Fail' | 'N/A'; observations?: string }>;
    generalObservations: string;
    safetyEscalationRequired: boolean;
  }) => {
    if (!activeActor) throw new Error('Authentication required');
    const target = cylinders.find((c) => c.id === params.cylinderId);
    if (!target) throw new Error('Cylinder not found');

    const inspection = createMedicalGasInspection({
      actor: activeActor,
      cylinder: target,
      inspectionDate: params.inspectionDate,
      outcome: params.outcome,
      checklist: params.checklist,
      generalObservations: params.generalObservations,
      safetyEscalationRequired: params.safetyEscalationRequired,
      existingInspections: inspections,
    });

    if (canPersistToFirestore) {
      await saveMedicalGasInspectionToFirestore(inspection);
    }

    setInspections((prev) => [inspection, ...prev]);

    if (inspection.safetyEscalationRequired) {
      await createNotification({
        title: `Safety Escalation: Cylinder ${target.cylinderCode}`,
        message: `Inspection failed or requires escalation for cylinder ${target.cylinderCode} at ${target.storageLocation}.`,
        category: 'Safety',
        recipientRoles: ['Admin', 'Doctor'],
        branchId: target.branchId,
      });
    }

    return inspection;
  }, [activeActor, cylinders, inspections, createNotification, canPersistToFirestore]);

  const reviewInspectionAction = useCallback(async (params: {
    inspectionId: string;
    approve: boolean;
    reviewNotes: string;
  }) => {
    if (!activeActor) throw new Error('Authentication required');
    const insp = inspections.find((i) => i.id === params.inspectionId);
    if (!insp) throw new Error('Inspection not found');
    const target = cylinders.find((c) => c.id === insp.cylinderId);
    if (!target) throw new Error('Cylinder not found');

    const { inspection: updatedInsp, cylinder: updatedCyl } = reviewAndApproveInspection({
      actor: activeActor,
      inspection: insp,
      cylinder: target,
      approve: params.approve,
      reviewNotes: params.reviewNotes,
    });

    if (canPersistToFirestore) {
      if (updatedCyl) {
        await saveMedicalGasCylinderToFirestore(updatedCyl);
      }
      await saveMedicalGasInspectionToFirestore(updatedInsp);
    }

    setInspections((prev) => prev.map((i) => (i.id === insp.id ? updatedInsp : i)));
    if (updatedCyl) {
      setCylinders((prev) => prev.map((c) => (c.id === target.id ? updatedCyl : c)));
    }
    return updatedInsp;
  }, [activeActor, inspections, cylinders, canPersistToFirestore]);

  const createRefillRequestAction = useCallback(async (params: {
    branchId: string;
    cylinderIds: string[];
    supplierId: string;
    supplierName: string;
  }) => {
    if (!activeActor) throw new Error('Authentication required');
    const refill = createRefillRequest({
      actor: activeActor,
      ...params,
      existingRefills: refills,
    });

    if (canPersistToFirestore) {
      await saveMedicalGasRefillToFirestore(refill);
    }

    setRefills((prev) => [refill, ...prev]);
    await createNotification({
      title: `New Refill Request: ${refill.refillCode}`,
      message: `${activeActor.name} requested refill for ${refill.cylinderIds.length} cylinders from ${refill.supplierName}.`,
      category: 'Procurement',
      recipientRoles: ['Admin', 'Pharmacist'],
      branchId: refill.branchId,
    });

    return refill;
  }, [activeActor, refills, createNotification, canPersistToFirestore]);

  const processRefillAction = useCallback(async (params: {
    refillId: string;
    action: 'Approve' | 'Dispatch' | 'Receive' | 'Reject';
    notes: string;
  }) => {
    if (!activeActor) throw new Error('Authentication required');
    const targetRefill = refills.find((r) => r.id === params.refillId);
    if (!targetRefill) throw new Error('Refill request not found');

    const { refill: updatedRefill, updatedCylinders, movements: newMovements } = approveOrProcessRefill({
      actor: activeActor,
      refill: targetRefill,
      action: params.action,
      notes: params.notes,
      cylinders,
    });

    if (canPersistToFirestore) {
      await saveMedicalGasRefillToFirestore(updatedRefill);
      for (const cyl of updatedCylinders) {
        if (targetRefill.cylinderIds.includes(cyl.id)) {
          await saveMedicalGasCylinderToFirestore(cyl);
        }
      }
      for (const mov of newMovements) {
        await saveCylinderMovementToFirestore(mov);
      }
    }

    setRefills((prev) => prev.map((r) => (r.id === targetRefill.id ? updatedRefill : r)));
    setCylinders(updatedCylinders);
    setMovements((prev) => [...newMovements, ...prev]);

    return updatedRefill;
  }, [activeActor, refills, cylinders, movements, canPersistToFirestore]);

  const exportZeroPiiCsvAction = useCallback(async (branchFilter?: string) => {
    if (!activeActor || !canActorExportMedicalGas(activeActor)) {
      throw new Error('Unauthorized: You do not have permission to export medical gas data.');
    }
    const filtered = branchFilter && branchFilter !== 'ALL' && branchFilter !== 'all'
      ? cylinders.filter((c) => c.branchId === branchFilter)
      : cylinders;
    return exportMedicalGasCsv(filtered, refills);
  }, [activeActor, cylinders, refills]);

  const value = {
    cylinders,
    movements,
    inspections,
    refills,
    activeActor,
    dashboardMetrics,
    permissions,
    registerCylinderAction,
    moveCylinderAction,
    createInspectionAction,
    reviewInspectionAction,
    createRefillRequestAction,
    processRefillAction,
    exportZeroPiiCsvAction,
  };

  return <MedicalGasContext.Provider value={value}>{children}</MedicalGasContext.Provider>;
};

export const useMedicalGas = () => {
  const context = useContext(MedicalGasContext);
  if (!context) {
    throw new Error('useMedicalGas must be used within a MedicalGasProvider');
  }
  return context;
};
