import React, { useState } from 'react';
import { useData } from '../context/DataContext';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import {
  TransportRequestRecord,
  TransportProviderRecord,
  MedicalTransferRecord,
  TransportLifecycleStatus,
  TransportPriority
} from '../types/clinic';
import { calculateTransportAnalytics, validateTransportAssignment } from '../lib/transportCoordination';

export const TransportCoordinationPage: React.FC = () => {
  const {
    currentUser,
    canPerform,
    logAccessDenied,
    transportProviders = [],
    transportRequests = [],
    medicalTransfers = [],
    createTransportRequest,
    updateTransportRequestStatus,
    createTransportProvider,
    initiateMedicalTransfer,
    updateMedicalTransferStatus
  } = useData();
  const { theme } = useTheme();
  const { t, language } = useLanguage();

  const isDark = theme === 'dark';
  const isPharmacist = currentUser?.role === 'Pharmacist';

  const [activeTab, setActiveTab] = useState<'overview' | 'requests' | 'providers' | 'transfers'>('overview');
  const [filterStatus, setFilterStatus] = useState<string>('All');
  const [filterPriority, setFilterPriority] = useState<string>('All');
  const [searchTerm, setSearchTerm] = useState('');

  // Modals
  const [showNewRequestModal, setShowNewRequestModal] = useState(false);
  const [showNewProviderModal, setShowNewProviderModal] = useState(false);
  const [showNewTransferModal, setShowNewTransferModal] = useState(false);
  const [selectedRequest, setSelectedRequest] = useState<TransportRequestRecord | null>(null);

  // New Request Form State
  const [reqPatientId, setReqPatientId] = useState('PAT-1001');
  const [reqPatientName, setReqPatientName] = useState('Aarav Sharma');
  const [reqPatientPhone, setReqPatientPhone] = useState('+91 98111 22334');
  const [reqPickup, setReqPickup] = useState('SmartCare Clinic Main Branch');
  const [reqDestination, setReqDestination] = useState('City General Hospital');
  const [reqDateTime, setReqDateTime] = useState('2026-03-25T11:00');
  const [reqPurpose, setReqPurpose] = useState('Inter-Facility Transfer');
  const [reqPriority, setReqPriority] = useState<TransportPriority>('Urgent');
  const [reqMobility, setReqMobility] = useState('Stretcher Bound');
  const [reqNotes, setReqNotes] = useState('Patient requires continuous vital monitoring.');
  const [reqIsChargeable, setReqIsChargeable] = useState(true);
  const [reqFeePaise, setReqFeePaise] = useState(150000);

  // New Provider Form State
  const [provName, setProvName] = useState('New ALS Ambulance #3');
  const [provCategory, setProvCategory] = useState<any>('Advanced Life Support (ALS) Ambulance');
  const [provIsClinicOwned, setProvIsClinicOwned] = useState(true);
  const [provBranchId, setProvBranchId] = useState('branch-main');
  const [provVehicleNo, setProvVehicleNo] = useState('KA-01-ZZ-9999');
  const [provDriverName, setProvDriverName] = useState('Vikram Singh');
  const [provDriverContact, setProvDriverContact] = useState('+91 98888 77665');
  const [provCapacity, setProvCapacity] = useState('1 Patient + 2 Crew');
  const [provNotes, setProvNotes] = useState('Fully equipped emergency vehicle.');

  // New Transfer Form State
  const [xferPatientId, setXferPatientId] = useState('PAT-1001');
  const [xferPatientName, setXferPatientName] = useState('Aarav Sharma');
  const [xferReceivingFacility, setXferReceivingFacility] = useState('Apex Cardiology Center');
  const [xferFacilityContact, setXferFacilityContact] = useState('+91 11 9876 5432');
  const [xferReason, setXferReason] = useState('Acute coronary evaluation and emergency catheterization.');
  const [xferDocAuth, setXferDocAuth] = useState('DOC-AUTH-9092 (Dr. Rajesh Sharma)');

  if (isPharmacist || !canPerform('patientTransport', 'view')) {
    return (
      <div className={`p-8 rounded-2xl border ${isDark ? 'bg-slate-900 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-900'}`}>
        <h2 className="text-xl font-bold text-red-600 mb-2">Access Restricted</h2>
        <p>Pharmacist and unauthorized roles have zero access to Patient Transport & Medical Transfers modules.</p>
      </div>
    );
  }

  const analytics = calculateTransportAnalytics(transportRequests, transportProviders);

  const filteredRequests = transportRequests.filter(req => {
    const matchesStatus = filterStatus === 'All' || req.status === filterStatus;
    const matchesPriority = filterPriority === 'All' || req.priority === filterPriority;
    const matchesSearch = searchTerm === '' ||
      req.requestNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
      req.patientName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      req.destinationLocation.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesStatus && matchesPriority && matchesSearch;
  });

  const handleCreateRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canPerform('patientTransport', 'create')) {
      await logAccessDenied('patientTransport', 'create', 'transport-request');
      alert('Permission denied to create transport request.');
      return;
    }
    try {
      const newReq: TransportRequestRecord = {
        id: `TREQ-${Date.now()}`,
        requestNumber: `TREQ-2026-${Math.floor(100 + Math.random() * 900)}`,
        patientId: reqPatientId,
        patientName: reqPatientName,
        patientPhone: reqPatientPhone,
        requesterUid: currentUser?.uid || 'staff-1',
        requesterName: currentUser?.name || 'Staff Member',
        requesterRole: currentUser?.role || 'Doctor',
        branchId: currentUser?.branchId || 'branch-main',
        department: currentUser?.department || 'Emergency',
        pickupLocation: reqPickup,
        destinationLocation: reqDestination,
        requestedDateTime: new Date(reqDateTime).toISOString(),
        purpose: reqPurpose as any,
        priority: reqPriority,
        mobilityRequirement: reqMobility,
        needsWheelchair: reqMobility.toLowerCase().includes('wheelchair'),
        needsStretcher: reqMobility.toLowerCase().includes('stretcher'),
        specialHandlingNotes: reqNotes,
        status: 'Requested',
        statusHistory: [
          {
            timestamp: new Date().toISOString(),
            newStatus: 'Requested',
            actorName: currentUser?.name || 'Staff',
            notes: 'Transport request created.'
          }
        ],
        isChargeable: reqIsChargeable,
        estimatedChargePaise: reqFeePaise,
        finalChargePaise: reqFeePaise,
        billingLinked: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      await createTransportRequest(newReq);
      setShowNewRequestModal(false);
      alert('Transport request created successfully.');
    } catch (err: any) {
      alert(err.message || 'Failed to create transport request.');
    }
  };

  const handleCreateProvider = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canPerform('patientTransport', 'manage')) {
      await logAccessDenied('patientTransport', 'manage', 'transport-provider');
      alert('Permission denied to manage transport providers.');
      return;
    }
    try {
      const newProv: TransportProviderRecord = {
        id: `TRV-${Date.now()}`,
        name: provName,
        category: provCategory,
        isClinicOwned: provIsClinicOwned,
        branchId: provBranchId,
        vehicleNumber: provVehicleNo,
        driverName: provDriverName,
        driverContact: provDriverContact,
        availabilityStatus: 'Available',
        capacity: provCapacity,
        hasWheelchairLift: true,
        hasStretcher: true,
        hasOxygenSupport: true,
        isServiceable: true,
        contactDetails: `Driver Direct: ${provDriverContact}`,
        notes: provNotes,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      await createTransportProvider(newProv);
      setShowNewProviderModal(false);
      alert('Transport provider / vehicle added successfully.');
    } catch (err: any) {
      alert(err.message || 'Failed to add transport provider.');
    }
  };

  const handleCreateTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canPerform('patientTransport', 'create')) {
      await logAccessDenied('patientTransport', 'create', 'medical-transfer');
      alert('Permission denied to initiate medical transfer.');
      return;
    }
    try {
      const newXfer: MedicalTransferRecord = {
        id: `XFER-${Date.now()}`,
        transferReference: `XFER-2026-${Math.floor(100 + Math.random() * 900)}`,
        patientId: xferPatientId,
        patientName: xferPatientName,
        sendingBranchId: currentUser?.branchId || 'branch-main',
        sendingClinicName: 'SmartCare Clinic Main Branch',
        receivingFacilityName: xferReceivingFacility,
        receivingFacilityContact: xferFacilityContact,
        transferReason: xferReason,
        doctorAuthorizationReference: xferDocAuth,
        documentChecklist: {
          transferSummaryAttached: true,
          labReportsAttached: true,
          imagingAttached: true,
          consentFormSigned: true,
          insuranceDetailsAttached: true
        },
        departureTimestamp: new Date().toISOString(),
        receivingFacilityAcknowledgement: 'Pending Arrival',
        transferStatus: 'In Progress',
        immutableHistory: [
          {
            timestamp: new Date().toISOString(),
            status: 'Initiated',
            actorName: currentUser?.name || 'Doctor',
            notes: 'Inter-facility transfer initiated.'
          }
        ],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      await initiateMedicalTransfer(newXfer);
      setShowNewTransferModal(false);
      alert('Inter-facility medical transfer initiated successfully.');
    } catch (err: any) {
      alert(err.message || 'Failed to initiate medical transfer.');
    }
  };

  const handleStatusTransition = async (reqId: string, nextStatus: TransportLifecycleStatus) => {
    if (!canPerform('patientTransport', 'approve')) {
      await logAccessDenied('patientTransport', 'approve', reqId);
      alert('Permission denied to update transport status.');
      return;
    }
    try {
      await updateTransportRequestStatus(reqId, nextStatus, currentUser?.name || 'Staff', `Status updated to ${nextStatus}`);
      alert(`Transport request status updated to ${nextStatus}.`);
    } catch (err: any) {
      alert(err.message || 'Failed to update status.');
    }
  };

  return (
    <div className={`space-y-6 ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
      {/* Header Banner */}
      <div className={`p-6 rounded-2xl border shadow-sm flex flex-col md:flex-row justify-between items-start md:items-center gap-4 ${isDark ? 'bg-slate-900 border-slate-800' : 'bg-gradient-to-r from-teal-50 to-cyan-50 border-teal-200'}`}>
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-3 py-1 text-xs font-semibold rounded-full bg-teal-600 text-white uppercase tracking-wider">
              {language === 'hi' ? 'फेज 92' : 'Phase 92'}
            </span>
            <span className="text-xs font-medium text-teal-700 dark:text-teal-400">
              {language === 'hi' ? 'रोगी परिवहन एवं मेडिकल ट्रांसफर' : 'Patient Transport & Medical Transfers'}
            </span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight">
            {t.patientTransport.title}
          </h1>
          <p className="text-sm opacity-80 mt-1 max-w-2xl">
            {t.patientTransport.subtitle}
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          {canPerform('patientTransport', 'create') && (
            <button
              onClick={() => setShowNewRequestModal(true)}
              className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white font-medium rounded-xl shadow transition"
            >
              + {t.patientTransport.newRequestBtn}
            </button>
          )}
          {canPerform('patientTransport', 'manage') && (
            <button
              onClick={() => setShowNewProviderModal(true)}
              className="px-4 py-2 bg-cyan-600 hover:bg-cyan-700 text-white font-medium rounded-xl shadow transition"
            >
              + {t.patientTransport.newProviderBtn}
            </button>
          )}
          {canPerform('patientTransport', 'create') && (
            <button
              onClick={() => setShowNewTransferModal(true)}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-medium rounded-xl shadow transition"
            >
              + {t.patientTransport.newTransferBtn}
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-200 dark:border-slate-800 gap-6">
        {[
          { id: 'overview', label: t.patientTransport.overviewTab },
          { id: 'requests', label: t.patientTransport.requestsTab },
          { id: 'providers', label: t.patientTransport.providersTab },
          { id: 'transfers', label: t.patientTransport.transfersTab },
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id as any)}
            className={`pb-3 font-semibold text-sm transition border-b-2 ${
              activeTab === tab.id
                ? 'border-teal-600 text-teal-600 dark:text-teal-400'
                : 'border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab 1: Overview & Analytics */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className={`p-5 rounded-2xl border ${isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}>
              <p className="text-xs font-semibold text-slate-500 uppercase">Total Transport Requests</p>
              <h3 className="text-3xl font-bold mt-2 text-teal-600">{analytics.totalRequests}</h3>
              <p className="text-xs text-slate-400 mt-1">Active & historical clinic requests</p>
            </div>
            <div className={`p-5 rounded-2xl border ${isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}>
              <p className="text-xs font-semibold text-slate-500 uppercase">Available Ambulances / Fleet</p>
              <h3 className="text-3xl font-bold mt-2 text-cyan-600">{analytics.availableProvidersCount} / {analytics.totalProvidersCount}</h3>
              <p className="text-xs text-slate-400 mt-1">Ready for immediate dispatch</p>
            </div>
            <div className={`p-5 rounded-2xl border ${isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}>
              <p className="text-xs font-semibold text-slate-500 uppercase">Emergency Priority Trips</p>
              <h3 className="text-3xl font-bold mt-2 text-red-600">{analytics.priorityCounts['Emergency']}</h3>
              <p className="text-xs text-slate-400 mt-1">Critical life-support dispatches</p>
            </div>
            <div className={`p-5 rounded-2xl border ${isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}>
              <p className="text-xs font-semibold text-slate-500 uppercase">Total Billed Transport Fees</p>
              <h3 className="text-3xl font-bold mt-2 text-indigo-600">₹{(analytics.totalBilledTransportPaise / 100).toLocaleString('en-IN')}</h3>
              <p className="text-xs text-slate-400 mt-1">Linked to clinic billing</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className={`p-6 rounded-2xl border ${isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}>
              <h3 className="text-lg font-bold mb-4">Request Status Distribution</h3>
              <div className="space-y-3">
                {Object.entries(analytics.statusCounts).map(([status, count]) => (
                  <div key={status} className="flex justify-between items-center text-sm">
                    <span className="font-medium text-slate-600 dark:text-slate-300">{status}</span>
                    <span className="px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 font-bold">{count}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className={`p-6 rounded-2xl border ${isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}>
              <h3 className="text-lg font-bold mb-4">Priority Breakdown & Safety Standards</h3>
              <div className="space-y-4 text-sm opacity-90">
                <p>• <strong>Emergency Dispatches:</strong> Require immediate doctor sign-off and continuous vital monitoring telemetry.</p>
                <p>• <strong>Ambulance Fleet Directory:</strong> Clinic-owned ALS/BLS vans and verified partner accessible cabs with driver contact records.</p>
                <p>• <strong>Billing Integration:</strong> Chargeable transport fees automatically link to patient invoice records without altering finalized grand totals.</p>
                <p>• <strong>Privacy Compliance:</strong> Zero PII exposed in notifications or CSV exports.</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Transport Requests */}
      {activeTab === 'requests' && (
        <div className="space-y-4">
          <div className="flex flex-col md:flex-row gap-4 justify-between items-center">
            <input
              type="text"
              placeholder="Search by request #, patient name, or destination..."
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              className={`w-full md:w-80 px-4 py-2 rounded-xl border ${isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-white border-slate-300 text-slate-950'}`}
            />
            <div className="flex gap-3 w-full md:w-auto">
              <select
                value={filterStatus}
                onChange={e => setFilterStatus(e.target.value)}
                className={`px-3 py-2 rounded-xl border ${isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-white border-slate-300 text-slate-950'}`}
              >
                <option value="All">All Statuses</option>
                <option value="Requested">Requested</option>
                <option value="Approved">Approved</option>
                <option value="Assigned">Assigned</option>
                <option value="In Transit">In Transit</option>
                <option value="Completed">Completed</option>
                <option value="Cancelled">Cancelled</option>
              </select>
              <select
                value={filterPriority}
                onChange={e => setFilterPriority(e.target.value)}
                className={`px-3 py-2 rounded-xl border ${isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-white border-slate-300 text-slate-950'}`}
              >
                <option value="All">All Priorities</option>
                <option value="Routine">Routine</option>
                <option value="Urgent">Urgent</option>
                <option value="Emergency">Emergency</option>
              </select>
            </div>
          </div>

          <div className={`rounded-2xl border overflow-hidden ${isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}>
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className={`border-b text-xs font-semibold uppercase ${isDark ? 'bg-slate-800/60 border-slate-800 text-slate-400' : 'bg-slate-50 border-slate-200 text-slate-600'}`}>
                  <th className="p-4">Request #</th>
                  <th className="p-4">Patient</th>
                  <th className="p-4">Pickup & Destination</th>
                  <th className="p-4">Purpose & Priority</th>
                  <th className="p-4">Status</th>
                  <th className="p-4">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                {filteredRequests.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-slate-500">
                      {t.patientTransport.noRecordsFound}
                    </td>
                  </tr>
                ) : (
                  filteredRequests.map(req => (
                    <tr key={req.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition">
                      <td className="p-4 font-mono font-bold text-teal-600 dark:text-teal-400">{req.requestNumber}</td>
                      <td className="p-4 font-medium">{req.patientName}<div className="text-xs opacity-70">{req.patientPhone}</div></td>
                      <td className="p-4 max-w-xs truncate">
                        <div className="font-medium">{req.destinationLocation}</div>
                        <div className="text-xs opacity-70 truncate">From: {req.pickupLocation}</div>
                      </td>
                      <td className="p-4">
                        <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                          req.priority === 'Emergency' ? 'bg-red-100 text-red-700' : req.priority === 'Urgent' ? 'bg-amber-100 text-amber-700' : 'bg-blue-100 text-blue-700'
                        }`}>
                          {req.priority}
                        </span>
                        <div className="text-xs opacity-70 mt-1">{req.purpose}</div>
                      </td>
                      <td className="p-4">
                        <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-teal-100 text-teal-800 dark:bg-teal-900/40 dark:text-teal-300">
                          {req.status}
                        </span>
                      </td>
                      <td className="p-4">
                        <div className="flex gap-2">
                          <button
                            onClick={() => setSelectedRequest(req)}
                            className="px-3 py-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 rounded-lg text-xs font-medium transition"
                          >
                            View
                          </button>
                          {req.status === 'Requested' && (
                            <button
                              onClick={() => handleStatusTransition(req.id, 'Approved')}
                              className="px-3 py-1 bg-teal-600 hover:bg-teal-700 text-white rounded-lg text-xs font-medium transition"
                            >
                              Approve
                            </button>
                          )}
                          {req.status === 'Approved' && (
                            <button
                              onClick={() => handleStatusTransition(req.id, 'In Transit')}
                              className="px-3 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-medium transition"
                            >
                              Dispatch
                            </button>
                          )}
                          {req.status === 'In Transit' && (
                            <button
                              onClick={() => handleStatusTransition(req.id, 'Completed')}
                              className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-medium transition"
                            >
                              Complete
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 3: Ambulance & Providers */}
      {activeTab === 'providers' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {transportProviders.map(prov => (
              <div key={prov.id} className={`p-6 rounded-2xl border space-y-3 ${isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}>
                <div className="flex justify-between items-start">
                  <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-cyan-100 text-cyan-800 dark:bg-cyan-900/40 dark:text-cyan-300">
                    {prov.category}
                  </span>
                  <span className={`px-2 py-0.5 rounded text-xs font-bold ${prov.availabilityStatus === 'Available' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                    {prov.availabilityStatus}
                  </span>
                </div>
                <h3 className="text-lg font-bold">{prov.name}</h3>
                <div className="text-sm space-y-1 opacity-80 font-mono">
                  <div>Vehicle: {prov.vehicleNumber}</div>
                  <div>Driver: {prov.driverName} ({prov.driverContact})</div>
                  <div>Capacity: {prov.capacity}</div>
                </div>
                <p className="text-xs opacity-70 italic">{prov.notes}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 4: Inter-Facility Transfers */}
      {activeTab === 'transfers' && (
        <div className="space-y-4">
          <div className={`rounded-2xl border overflow-hidden ${isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}>
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className={`border-b text-xs font-semibold uppercase ${isDark ? 'bg-slate-800/60 border-slate-800 text-slate-400' : 'bg-slate-50 border-slate-200 text-slate-600'}`}>
                  <th className="p-4">Transfer Ref</th>
                  <th className="p-4">Patient</th>
                  <th className="p-4">Receiving Facility</th>
                  <th className="p-4">Transfer Reason & Auth</th>
                  <th className="p-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                {medicalTransfers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-slate-500">
                      No matching medical transfers found.
                    </td>
                  </tr>
                ) : (
                  medicalTransfers.map(xfer => (
                    <tr key={xfer.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition">
                      <td className="p-4 font-mono font-bold text-indigo-600">{xfer.transferReference}</td>
                      <td className="p-4 font-medium">{xfer.patientName}</td>
                      <td className="p-4 font-medium">{xfer.receivingFacilityName}<div className="text-xs opacity-70">{xfer.receivingFacilityContact}</div></td>
                      <td className="p-4 max-w-sm">
                        <div className="text-sm">{xfer.transferReason}</div>
                        <div className="text-xs text-teal-600 mt-1 font-mono">{xfer.doctorAuthorizationReference}</div>
                      </td>
                      <td className="p-4">
                        <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-indigo-100 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-300">
                          {xfer.transferStatus}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* New Request Modal */}
      {showNewRequestModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className={`w-full max-w-xl p-6 rounded-2xl border shadow-2xl ${isDark ? 'bg-slate-900 border-slate-800 text-white' : 'bg-white border-slate-200 text-slate-900'}`}>
            <h2 className="text-xl font-bold mb-4">Create Transport Request</h2>
            <form onSubmit={handleCreateRequest} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1">Patient Name</label>
                  <input
                    type="text"
                    value={reqPatientName}
                    onChange={e => setReqPatientName(e.target.value)}
                    required
                    className={`w-full px-3 py-2 rounded-xl border ${isDark ? 'bg-slate-800 border-slate-700' : 'bg-slate-50 border-slate-300'}`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Patient Phone</label>
                  <input
                    type="text"
                    value={reqPatientPhone}
                    onChange={e => setReqPatientPhone(e.target.value)}
                    required
                    className={`w-full px-3 py-2 rounded-xl border ${isDark ? 'bg-slate-800 border-slate-700' : 'bg-slate-50 border-slate-300'}`}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1">Pickup Location</label>
                  <input
                    type="text"
                    value={reqPickup}
                    onChange={e => setReqPickup(e.target.value)}
                    required
                    className={`w-full px-3 py-2 rounded-xl border ${isDark ? 'bg-slate-800 border-slate-700' : 'bg-slate-50 border-slate-300'}`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Destination Location</label>
                  <input
                    type="text"
                    value={reqDestination}
                    onChange={e => setReqDestination(e.target.value)}
                    required
                    className={`w-full px-3 py-2 rounded-xl border ${isDark ? 'bg-slate-800 border-slate-700' : 'bg-slate-50 border-slate-300'}`}
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1">Date & Time</label>
                  <input
                    type="datetime-local"
                    value={reqDateTime}
                    onChange={e => setReqDateTime(e.target.value)}
                    required
                    className={`w-full px-3 py-2 rounded-xl border ${isDark ? 'bg-slate-800 border-slate-700' : 'bg-slate-50 border-slate-300'}`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Priority</label>
                  <select
                    value={reqPriority}
                    onChange={e => setReqPriority(e.target.value as any)}
                    className={`w-full px-3 py-2 rounded-xl border ${isDark ? 'bg-slate-800 border-slate-700' : 'bg-slate-50 border-slate-300'}`}
                  >
                    <option value="Routine">Routine</option>
                    <option value="Urgent">Urgent</option>
                    <option value="Emergency">Emergency</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Mobility</label>
                  <input
                    type="text"
                    value={reqMobility}
                    onChange={e => setReqMobility(e.target.value)}
                    className={`w-full px-3 py-2 rounded-xl border ${isDark ? 'bg-slate-800 border-slate-700' : 'bg-slate-50 border-slate-300'}`}
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Special Handling Notes</label>
                <textarea
                  value={reqNotes}
                  onChange={e => setReqNotes(e.target.value)}
                  rows={2}
                  className={`w-full px-3 py-2 rounded-xl border ${isDark ? 'bg-slate-800 border-slate-700' : 'bg-slate-50 border-slate-300'}`}
                />
              </div>
              <div className="flex justify-end gap-3 mt-6">
                <button
                  type="button"
                  onClick={() => setShowNewRequestModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-600 text-slate-400 hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-teal-600 hover:bg-teal-700 text-white font-medium rounded-xl shadow"
                >
                  Submit Request
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Request Details Modal */}
      {selectedRequest && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className={`w-full max-w-xl p-6 rounded-2xl border shadow-2xl space-y-4 ${isDark ? 'bg-slate-900 border-slate-800 text-white' : 'bg-white border-slate-200 text-slate-900'}`}>
            <div className="flex justify-between items-center">
              <h2 className="text-xl font-bold font-mono">{selectedRequest.requestNumber}</h2>
              <span className="px-3 py-1 rounded-full text-xs font-bold bg-teal-100 text-teal-800">{selectedRequest.status}</span>
            </div>
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div><strong>Patient:</strong> {selectedRequest.patientName}</div>
              <div><strong>Phone:</strong> {selectedRequest.patientPhone}</div>
              <div><strong>Pickup:</strong> {selectedRequest.pickupLocation}</div>
              <div><strong>Destination:</strong> {selectedRequest.destinationLocation}</div>
              <div><strong>Priority:</strong> {selectedRequest.priority}</div>
              <div><strong>Purpose:</strong> {selectedRequest.purpose}</div>
            </div>
            {selectedRequest.specialHandlingNotes && (
              <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs">
                <strong>Handling Notes:</strong> {selectedRequest.specialHandlingNotes}
              </div>
            )}
            <div>
              <h4 className="text-xs font-bold uppercase mb-2 text-slate-500">Status History</h4>
              <div className="space-y-2 max-h-40 overflow-y-auto pr-2 text-xs">
                {selectedRequest.statusHistory.map((h, i) => (
                  <div key={i} className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800/60 flex justify-between">
                    <div>
                      <span className="font-bold">{h.newStatus}</span> - {h.notes}
                      <div className="text-[10px] opacity-70">{h.actorName}</div>
                    </div>
                    <div className="opacity-75">{new Date(h.timestamp).toLocaleTimeString()}</div>
                  </div>
                ))}
              </div>
            </div>
            <div className="flex justify-end pt-2">
              <button
                onClick={() => setSelectedRequest(null)}
                className="px-4 py-2 bg-slate-600 hover:bg-slate-700 text-white rounded-xl text-sm font-medium"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
