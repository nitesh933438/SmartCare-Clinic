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
  const { currentUser, isPatientSession } = useAuth();
  const { staff, activeBranchId, createNotification, logAuditEvent } = useData();

  const [assets, setAssets] = useState<MedicalElectricalSafetyRecord[]>(INITIAL_ELECTRICAL_SAFETY_ASSETS);
  const [inspections, setInspections] = useState<MedicalElectricalInspectionRecord[]>(INITIAL_ELECTRICAL_INSPECTIONS);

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

  // Initial load from Firestore
  useEffect(() => {
    let mounted = true;
    Promise.all([
      fetchMedicalElectricalAssetsFromFirestore(),
      fetchMedicalElectricalInspectionsFromFirestore(),
    ])
      .then(([aList, iList]) => {
        if (!mounted) return;
        if (aList && aList.length > 0) setAssets(aList);
        if (iList && iList.length > 0) setInspections(iList);
      })
      .catch((err) => {
        console.warn('Medical Electrical Safety Firestore fetch fallback:', err);
      });
    return () => {
      mounted = false;
    };
  }, []);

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

    const nextAssets = [newAsset, ...assets];
    setAssets(nextAssets);

    await saveMedicalElectricalAssetToFirestore(newAsset);
    await logAuditEvent({
      action: 'REGISTER_ELECTRICAL_SAFETY_ASSET',
      details: `Registered electrical safety asset ${newAsset.assetCode} (${newAsset.equipmentName}).`,
      actorUid: activeActor.uid,
      actorName: activeActor.name,
      branchId: newAsset.branchId,
    });

    return newAsset;
  }, [activeActor, assets, logAuditEvent]);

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

    const nextInspections = [inspection, ...inspections];
    setInspections(nextInspections);

    await saveMedicalElectricalInspectionToFirestore(inspection);
    if (inspection.outcome !== 'Pass') {
      const nextAssets = assets.map((a) => (a.id === targetAsset.id ? { ...a, operationalStatus: 'Safety Review Required' } : a));
      setAssets(nextAssets);
      await saveMedicalElectricalAssetToFirestore({ ...targetAsset, operationalStatus: 'Safety Review Required' });

      await createNotification({
        title: `Electrical Safety Failure: ${targetAsset.assetCode}`,
        message: `Device ${targetAsset.equipmentName} failed electrical safety test. Status set to Safety Review Required.`,
        category: 'Safety',
        recipientRoles: ['Admin', 'Engineer'],
        branchId: targetAsset.branchId,
      });
    }

    return inspection;
  }, [activeActor, assets, inspections, createNotification]);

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

    const nextInspections = inspections.map((i) => (i.id === insp.id ? updatedInsp : i));
    setInspections(nextInspections);

    const nextAssets = assets.map((a) => (a.id === targetAsset.id ? updatedAsset : a));
    setAssets(nextAssets);

    await saveMedicalElectricalInspectionToFirestore(updatedInsp);
    await saveMedicalElectricalAssetToFirestore(updatedAsset);

    return updatedInsp;
  }, [activeActor, inspections, assets]);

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
