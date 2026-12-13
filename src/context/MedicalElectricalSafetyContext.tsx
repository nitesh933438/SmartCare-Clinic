import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from './AuthContext';
import { useData } from './DataContext';
import {
  MedicalElectricalSafetyRecord,
  MedicalElectricalInspectionRecord,
  StaffRole,
} from '../types/clinic';
import {
  ElectricalSafetyActorContext,
  registerElectricalSafetyAsset,
  createElectricalInspection,
  reviewAndApproveElectricalInspection,
  computeElectricalSafetyDashboardMetrics,
  exportElectricalSafetyCsv,
  canActorViewElectricalSafety,
  canActorPerformElectricalInspection,
  canActorApproveElectricalInspection,
  canActorExportElectricalSafety,
  INITIAL_ELECTRICAL_SAFETY_ASSETS,
  INITIAL_ELECTRICAL_INSPECTIONS,
} from '../lib/medicalElectricalSafety';
import {
  saveMedicalElectricalAssetToFirestore,
  fetchMedicalElectricalAssetsFromFirestore,
  saveMedicalElectricalInspectionToFirestore,
  fetchMedicalElectricalInspectionsFromFirestore,
} from '../lib/firestore';

export interface MedicalElectricalSafetyContextType {
  assets: MedicalElectricalSafetyRecord[];
  inspections: MedicalElectricalInspectionRecord[];
  activeActor: ElectricalSafetyActorContext | null;
  dashboardMetrics: ReturnType<typeof computeElectricalSafetyDashboardMetrics>;
  permissions: {
    canView: boolean;
    canPerform: boolean;
    canApprove: boolean;
    canExport: boolean;
  };
  registerAssetAction: (params: {
    assetCode: string;
    equipmentName: string;
    category: string;
    manufacturer: string;
    model: string;
    serialNumber: string;
    branchId: string;
    department: string;
    safetyClassification: any;
    nextInspectionDate: string;
  }) => Promise<MedicalElectricalSafetyRecord>;
  createInspectionAction: (params: {
    assetId: string;
    testInstrumentId: string;
    testInstrumentCode: string;
    testInstrumentCalibrationValid: boolean;
    inspectionDate: string;
    outcome: 'Pass' | 'Fail' | 'Requires Review';
    checklist: Array<{ item: string; status: 'Pass' | 'Fail' | 'N/A'; measurementValue?: string; observations?: string }>;
    earthContinuityOhms?: number;
    insulationResistanceMohms?: number;
    earthLeakageMa?: number;
    generalObservations: string;
  }) => Promise<MedicalElectricalInspectionRecord>;
  reviewInspectionAction: (params: {
    inspectionId: string;
    approve: boolean;
    reviewNotes?: string;
  }) => Promise<MedicalElectricalInspectionRecord>;
  exportZeroPiiCsvAction: (branchFilter?: string) => Promise<string>;
}

const MedicalElectricalSafetyContext = createContext<MedicalElectricalSafetyContextType | undefined>(undefined);

export const MedicalElectricalSafetyProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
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

  const [assets, setAssets] = useState<MedicalElectricalSafetyRecord[]>([]);
  const [inspections, setInspections] = useState<MedicalElectricalInspectionRecord[]>([]);

  const canPersistToFirestore = Boolean(
    firebaseUser && !isDemoMode && !isPatientSession && isAuthorized
  );

  const activeActor: ElectricalSafetyActorContext | null = useMemo(() => {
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
      department: matched?.department || 'Biomedical / Maintenance',
      isElectricalInspector: matched?.role === 'Engineer' || matched?.role === 'Technician' || matched?.role === 'Admin',
    };
  }, [currentUser, isPatientSession, staff, activeBranchId]);

  // Auth-gated load from Firestore (never queries when unauthenticated, patient, or demo)
  useEffect(() => {
    if (isAuthLoading) return;
    if (!isAuthenticated || isPatientSession || !isAuthorized) {
      setAssets([]);
      setInspections([]);
      return;
    }
    if (isDemoMode || !firebaseUser) {
      setAssets(INITIAL_ELECTRICAL_SAFETY_ASSETS);
      setInspections(INITIAL_ELECTRICAL_INSPECTIONS);
      return;
    }

    let mounted = true;
    const branchQueryArg =
      activeActor && activeActor.role !== 'Admin' && activeActor.branchId
        ? { branchId: activeActor.branchId }
        : undefined;

    Promise.all([
      fetchMedicalElectricalAssetsFromFirestore(branchQueryArg).catch(() => []),
      fetchMedicalElectricalInspectionsFromFirestore(branchQueryArg).catch(() => []),
    ])
      .then(([aList, iList]) => {
        if (!mounted) return;
        setAssets(aList);
        setInspections(iList);
      })
      .catch((err) => {
        console.warn('Medical Electrical Safety Firestore fetch fallback:', err);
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
    canView: canActorViewElectricalSafety(activeActor),
    canPerform: canActorPerformElectricalInspection(activeActor),
    canApprove: canActorApproveElectricalInspection(activeActor),
    canExport: canActorExportElectricalSafety(activeActor),
  }), [activeActor]);

  const dashboardMetrics = useMemo(() => {
    return computeElectricalSafetyDashboardMetrics(assets, inspections);
  }, [assets, inspections]);

  const registerAssetAction = useCallback(async (params: {
    assetCode: string;
    equipmentName: string;
    category: string;
    manufacturer: string;
    model: string;
    serialNumber: string;
    branchId: string;
    department: string;
    safetyClassification: any;
    nextInspectionDate: string;
  }) => {
    if (!activeActor) throw new Error('Authentication required');
    const newAsset = registerElectricalSafetyAsset({
      actor: activeActor,
      ...params,
      existingAssets: assets,
    });

    if (canPersistToFirestore) {
      await saveMedicalElectricalAssetToFirestore(newAsset);
    }

    setAssets((prev) => [newAsset, ...prev]);
    await logAuditEvent({
      action: 'REGISTER_ELECTRICAL_SAFETY_ASSET',
      details: `Registered electrical safety asset ${newAsset.assetCode} (${newAsset.equipmentName}).`,
      actorUid: activeActor.uid,
      actorName: activeActor.name,
      branchId: newAsset.branchId,
    });

    return newAsset;
  }, [activeActor, assets, logAuditEvent, canPersistToFirestore]);

  const createInspectionAction = useCallback(async (params: {
    assetId: string;
    testInstrumentId: string;
    testInstrumentCode: string;
    testInstrumentCalibrationValid: boolean;
    inspectionDate: string;
    outcome: 'Pass' | 'Fail' | 'Requires Review';
    checklist: Array<{ item: string; status: 'Pass' | 'Fail' | 'N/A'; measurementValue?: string; observations?: string }>;
    earthContinuityOhms?: number;
    insulationResistanceMohms?: number;
    earthLeakageMa?: number;
    generalObservations: string;
  }) => {
    if (!activeActor) throw new Error('Authentication required');
    const targetAsset = assets.find((a) => a.id === params.assetId);
    if (!targetAsset) throw new Error('Asset not found');

    const inspection = createElectricalInspection({
      actor: activeActor,
      asset: targetAsset,
      ...params,
      existingInspections: inspections,
    });

    if (canPersistToFirestore) {
      await saveMedicalElectricalInspectionToFirestore(inspection);
      if (inspection.outcome !== 'Pass') {
        await saveMedicalElectricalAssetToFirestore({ ...targetAsset, operationalStatus: 'Safety Review Required' });
      }
    }

    setInspections((prev) => [inspection, ...prev]);
    if (inspection.outcome !== 'Pass') {
      setAssets((prev) => prev.map((a) => (a.id === targetAsset.id ? { ...a, operationalStatus: 'Safety Review Required' } : a)));

      await createNotification({
        title: `Electrical Safety Failure: ${targetAsset.assetCode}`,
        message: `Device ${targetAsset.equipmentName} failed electrical safety test. Status set to Safety Review Required.`,
        category: 'Safety',
        recipientRoles: ['Admin', 'Engineer'],
        branchId: targetAsset.branchId,
      });
    }

    return inspection;
  }, [activeActor, assets, inspections, createNotification, canPersistToFirestore]);

  const reviewInspectionAction = useCallback(async (params: {
    inspectionId: string;
    approve: boolean;
    reviewNotes?: string;
  }) => {
    if (!activeActor) throw new Error('Authentication required');
    const insp = inspections.find((i) => i.id === params.inspectionId);
    if (!insp) throw new Error('Inspection not found');
    const targetAsset = assets.find((a) => a.id === insp.assetId);
    if (!targetAsset) throw new Error('Asset not found');

    const { inspection: updatedInsp, asset: updatedAsset } = reviewAndApproveElectricalInspection({
      actor: activeActor,
      inspection: insp,
      asset: targetAsset,
      approve: params.approve,
      reviewNotes: params.reviewNotes,
    });

    if (canPersistToFirestore) {
      await saveMedicalElectricalInspectionToFirestore(updatedInsp);
      await saveMedicalElectricalAssetToFirestore(updatedAsset);
    }

    setInspections((prev) => prev.map((i) => (i.id === insp.id ? updatedInsp : i)));
    setAssets((prev) => prev.map((a) => (a.id === targetAsset.id ? updatedAsset : a)));

    return updatedInsp;
  }, [activeActor, inspections, assets, canPersistToFirestore]);

  const exportZeroPiiCsvAction = useCallback(async (branchFilter?: string) => {
    if (!activeActor || !canActorExportElectricalSafety(activeActor)) {
      throw new Error('Unauthorized: You do not have permission to export electrical safety data.');
    }
    const filtered = branchFilter && branchFilter !== 'ALL' && branchFilter !== 'all'
      ? assets.filter((a) => a.branchId === branchFilter)
      : assets;
    return exportElectricalSafetyCsv(filtered, inspections);
  }, [activeActor, assets, inspections]);

  const value = {
    assets,
    inspections,
    activeActor,
    dashboardMetrics,
    permissions,
    registerAssetAction,
    createInspectionAction,
    reviewInspectionAction,
    exportZeroPiiCsvAction,
  };

  return <MedicalElectricalSafetyContext.Provider value={value}>{children}</MedicalElectricalSafetyContext.Provider>;
};

export const useMedicalElectricalSafety = () => {
  const context = useContext(MedicalElectricalSafetyContext);
  if (!context) {
    throw new Error('useMedicalElectricalSafety must be used within a MedicalElectricalSafetyProvider');
  }
  return context;
};
