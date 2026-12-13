import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from './AuthContext';
import { useData } from './DataContext';
import {
  WaterSourceRecord,
  WaterQualityTestRecord,
  WaterSanitationInspectionRecord,
  StaffRole,
} from '../types/clinic';
import {
  WaterSafetyActorContext,
  registerWaterSource,
  createWaterQualityTest,
  verifyWaterQualityTest,
  computeWaterSafetyDashboardMetrics,
  exportWaterSafetyCsv,
  canActorViewWaterSafety,
  canActorManageWaterSources,
  canActorVerifyWaterTests,
  canActorInspectWaterSanitation,
  canActorExportWaterSafety,
  INITIAL_WATER_SOURCES,
  INITIAL_WATER_TESTS,
  INITIAL_WATER_INSPECTIONS,
} from '../lib/waterSafety';
import {
  saveWaterSourceToFirestore,
  fetchWaterSourcesFromFirestore,
  saveWaterQualityTestToFirestore,
  fetchWaterQualityTestsFromFirestore,
  saveWaterSanitationInspectionToFirestore,
  fetchWaterSanitationInspectionsFromFirestore,
} from '../lib/firestore';

export interface WaterSafetyContextType {
  sources: WaterSourceRecord[];
  tests: WaterQualityTestRecord[];
  inspections: WaterSanitationInspectionRecord[];
  activeActor: WaterSafetyActorContext | null;
  dashboardMetrics: ReturnType<typeof computeWaterSafetyDashboardMetrics>;
  permissions: {
    canView: boolean;
    canManage: boolean;
    canVerify: boolean;
    canInspect: boolean;
    canExport: boolean;
  };
  registerSourceAction: (params: {
    sourceCode: string;
    sourceName: string;
    category: any;
    branchId: string;
    location: string;
    department: string;
    providerOrSupplier?: string;
    nextInspectionDate: string;
  }) => Promise<WaterSourceRecord>;
  createTestRecordAction: (params: {
    sourceId: string;
    collectionDate: string;
    sampleNumber: string;
    collectorName: string;
    testingLaboratory: string;
    labReportRef: string;
    parameters: Array<{ parameter: string; unit: string; measuredValue: string; standardLimit: string; outcome: 'Pass' | 'Fail' }>;
  }) => Promise<WaterQualityTestRecord>;
  verifyTestRecordAction: (params: {
    testId: string;
    approve: boolean;
    verificationNotes: string;
  }) => Promise<WaterQualityTestRecord>;
  exportZeroPiiCsvAction: (branchFilter?: string) => Promise<string>;
}

const WaterSafetyContext = createContext<WaterSafetyContextType | undefined>(undefined);

export const WaterSafetyProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentUser, isPatientSession } = useAuth();
  const { staff, activeBranchId, createNotification, logAuditEvent } = useData();

  const [sources, setSources] = useState<WaterSourceRecord[]>(INITIAL_WATER_SOURCES);
  const [tests, setTests] = useState<WaterQualityTestRecord[]>(INITIAL_WATER_TESTS);
  const [inspections, setInspections] = useState<WaterSanitationInspectionRecord[]>(INITIAL_WATER_INSPECTIONS);

  const activeActor: WaterSafetyActorContext | null = useMemo(() => {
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
      department: matched?.department || 'Infection Control / Facilities',
      isSanitationAuthorized: matched?.role === 'Admin' || matched?.role === 'Doctor' || matched?.role === 'Engineer',
    };
  }, [currentUser, isPatientSession, staff, activeBranchId]);

  // Initial load from Firestore
  useEffect(() => {
    let mounted = true;
    Promise.all([
      fetchWaterSourcesFromFirestore(),
      fetchWaterQualityTestsFromFirestore(),
      fetchWaterSanitationInspectionsFromFirestore(),
    ])
      .then(([sList, tList, iList]) => {
        if (!mounted) return;
        if (sList && sList.length > 0) setSources(sList);
        if (tList && tList.length > 0) setTests(tList);
        if (iList && iList.length > 0) setInspections(iList);
      })
      .catch((err) => {
        console.warn('Water Safety Firestore fetch fallback:', err);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const permissions = useMemo(() => ({
    canView: canActorViewWaterSafety(activeActor),
    canManage: canActorManageWaterSources(activeActor),
    canVerify: canActorVerifyWaterTests(activeActor),
    canInspect: canActorInspectWaterSanitation(activeActor),
    canExport: canActorExportWaterSafety(activeActor),
  }), [activeActor]);

  const dashboardMetrics = useMemo(() => {
    return computeWaterSafetyDashboardMetrics(sources, tests, inspections);
  }, [sources, tests, inspections]);

  const registerSourceAction = useCallback(async (params: {
    sourceCode: string;
    sourceName: string;
    category: any;
    branchId: string;
    location: string;
    department: string;
    providerOrSupplier?: string;
    nextInspectionDate: string;
  }) => {
    if (!activeActor) throw new Error('Authentication required');
    const newSource = registerWaterSource({
      actor: activeActor,
      ...params,
      existingSources: sources,
    });

    const nextSources = [newSource, ...sources];
    setSources(nextSources);

    await saveWaterSourceToFirestore(newSource);
    await logAuditEvent({
      action: 'REGISTER_WATER_SOURCE',
      details: `Registered water source ${newSource.sourceCode} (${newSource.sourceName}).`,
      actorUid: activeActor.uid,
      actorName: activeActor.name,
      branchId: newSource.branchId,
    });

    return newSource;
  }, [activeActor, sources, logAuditEvent]);

  const createTestRecordAction = useCallback(async (params: {
    sourceId: string;
    collectionDate: string;
    sampleNumber: string;
    collectorName: string;
    testingLaboratory: string;
    labReportRef: string;
    parameters: Array<{ parameter: string; unit: string; measuredValue: string; standardLimit: string; outcome: 'Pass' | 'Fail' }>;
  }) => {
    if (!activeActor) throw new Error('Authentication required');
    const targetSource = sources.find((s) => s.id === params.sourceId);
    if (!targetSource) throw new Error('Water source not found');

    const testRecord = createWaterQualityTest({
      actor: activeActor,
      source: targetSource,
      ...params,
      existingTests: tests,
    });

    const nextTests = [testRecord, ...tests];
    setTests(nextTests);

    await saveWaterQualityTestToFirestore(testRecord);
    if (testRecord.status === 'Failed') {
      const nextSources = sources.map((s) => (s.id === targetSource.id ? { ...s, operationalStatus: 'Restricted / Boiling Advisory' } : s));
      setSources(nextSources);
      await saveWaterSourceToFirestore({ ...targetSource, operationalStatus: 'Restricted / Boiling Advisory' });

      await createNotification({
        title: `Water Quality Failure: ${targetSource.sourceCode}`,
        message: `Water source ${targetSource.sourceName} failed quality testing. Status set to Restricted / Boiling Advisory.`,
        category: 'Safety',
        recipientRoles: ['Admin', 'Doctor'],
        branchId: targetSource.branchId,
      });
    }

    return testRecord;
  }, [activeActor, sources, tests, createNotification]);

  const verifyTestRecordAction = useCallback(async (params: {
    testId: string;
    approve: boolean;
    verificationNotes: string;
  }) => {
    if (!activeActor) throw new Error('Authentication required');
    const targetTest = tests.find((t) => t.id === params.testId);
    if (!targetTest) throw new Error('Test record not found');
    const targetSource = sources.find((s) => s.id === targetTest.sourceId);
    if (!targetSource) throw new Error('Water source not found');

    const { test: updatedTest, source: updatedSource } = verifyWaterQualityTest({
      actor: activeActor,
      test: targetTest,
      source: targetSource,
      approve: params.approve,
      verificationNotes: params.verificationNotes,
    });

    const nextTests = tests.map((t) => (t.id === targetTest.id ? updatedTest : t));
    setTests(nextTests);

    const nextSources = sources.map((s) => (s.id === targetSource.id ? updatedSource : s));
    setSources(nextSources);

    await saveWaterQualityTestToFirestore(updatedTest);
    await saveWaterSourceToFirestore(updatedSource);

    return updatedTest;
  }, [activeActor, tests, sources]);

  const exportZeroPiiCsvAction = useCallback(async (branchFilter?: string) => {
    if (!activeActor || !canActorExportWaterSafety(activeActor)) {
      throw new Error('Unauthorized: You do not have permission to export water safety data.');
    }
    const filtered = branchFilter && branchFilter !== 'ALL' && branchFilter !== 'all'
      ? sources.filter((s) => s.branchId === branchFilter)
      : sources;
    return exportWaterSafetyCsv(filtered, tests);
  }, [activeActor, sources, tests]);

  const value = {
    sources,
    tests,
    inspections,
    activeActor,
    dashboardMetrics,
    permissions,
    registerSourceAction,
    createTestRecordAction,
    verifyTestRecordAction,
    exportZeroPiiCsvAction,
  };

  return <WaterSafetyContext.Provider value={value}>{children}</WaterSafetyContext.Provider>;
};

export const useWaterSafety = () => {
  const context = useContext(WaterSafetyContext);
  if (!context) {
    throw new Error('useWaterSafety must be used within a WaterSafetyProvider');
  }
  return context;
};
