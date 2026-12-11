/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { useLanguage } from '../context/LanguageContext';
import {
  StaffTrainingCategory,
  StaffTrainingStatus,
  StaffTrainingAssignmentStatus,
  CompetencyResult,
  StaffRole,
  StaffTrainingRecord,
  StaffTrainingAssignmentRecord,
  StaffCompetencyRecord,
  InternalTrainingCertificateRecord,
} from '../types/clinic';
import {
  STAFF_TRAINING_CATEGORIES,
  STAFF_TRAINING_STATUSES,
  COMPETENCY_RESULTS,
  STAFF_TRAINING_DISCLOSURES,
} from '../lib/staffTraining';
import {
  GraduationCap,
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  AlertTriangle,
  UserCheck,
  FileText,
  Search,
  Plus,
  Shield,
  Info,
  Download,
  Filter,
  CheckSquare,
  XCircle,
  ExternalLink,
  Users,
  Building2,
} from 'lucide-react';

export const StaffTrainingPage: React.FC = () => {
  const { currentUser } = useAuth();
  const { t, language } = useLanguage();
  const {
    branches,
    staff,
    staffTrainingRecords,
    staffTrainingAssignments,
    staffCompetencyRecords,
    internalTrainingCertificates,
    createStaffTrainingCourse,
    updateStaffTrainingCourse,
    assignStaffTrainingCourse,
    recordTrainingAttendanceAndCompletion,
    recordStaffCompetencyAssessment,
    issueInternalTrainingCertificate,
    acknowledgeStaffTrainingPolicy,
    getStaffTrainingDashboardSummary,
    canPerform,
  } = useData();

  const [activeTab, setActiveTab] = useState<'dashboard' | 'courses' | 'assignments' | 'competencies' | 'certificates'>('dashboard');
  const [selectedBranchId, setSelectedBranchId] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>('all');
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<string>('all');

  // Modals state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [showAssessmentModal, setShowAssessmentModal] = useState(false);
  const [showCertificateModal, setShowCertificateModal] = useState(false);
  const [selectedTrainingForAssign, setSelectedTrainingForAssign] = useState<StaffTrainingRecord | null>(null);

  // Form states
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newCategory, setNewCategory] = useState<StaffTrainingCategory>('Patient Safety');
  const [newObjectives, setNewObjectives] = useState('');
  const [newDepartment, setNewDepartment] = useState('Clinical Care');
  const [newBranchId, setNewBranchId] = useState('branch-main');
  const [newScheduledDate, setNewScheduledDate] = useState(new Date().toISOString().split('T')[0]);
  const [newDeadline, setNewDeadline] = useState(new Date(Date.now() + 14 * 86400000).toISOString().split('T')[0]);
  const [newMaterials, setNewMaterials] = useState('');

  // Assign form
  const [assignStaffUid, setAssignStaffUid] = useState('');
  const [assignDeadline, setAssignDeadline] = useState('');
  const [assignRequirePolicy, setAssignRequirePolicy] = useState(true);

  // Assessment form
  const [assessStaffUid, setAssessStaffUid] = useState('');
  const [assessTrainingId, setAssessTrainingId] = useState('');
  const [assessResult, setAssessResult] = useState<CompetencyResult>('Competent');
  const [assessNotes, setAssessNotes] = useState('');

  // Certificate form
  const [certStaffUid, setCertStaffUid] = useState('');
  const [certTrainingId, setCertTrainingId] = useState('');
  const [certValidityMonths, setCertValidityMonths] = useState(12);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const canManage = currentUser?.role === 'Admin' || currentUser?.role === 'Doctor' || canPerform('staffTraining', 'create');

  const summary = useMemo(() => {
    return getStaffTrainingDashboardSummary(selectedBranchId);
  }, [getStaffTrainingDashboardSummary, selectedBranchId, staffTrainingRecords, staffTrainingAssignments]);

  const filteredCourses = useMemo(() => {
    return staffTrainingRecords.filter((course) => {
      const matchBranch = selectedBranchId === 'all' || course.branchId === selectedBranchId || course.branchId === 'branch-main';
      const matchCat = selectedCategoryFilter === 'all' || course.category === selectedCategoryFilter;
      const matchStatus = selectedStatusFilter === 'all' || course.status === selectedStatusFilter;
      const matchSearch = !searchTerm || course.title.toLowerCase().includes(searchTerm.toLowerCase()) || course.trainingCode.toLowerCase().includes(searchTerm.toLowerCase());
      return matchBranch && matchCat && matchStatus && matchSearch;
    });
  }, [staffTrainingRecords, selectedBranchId, selectedCategoryFilter, selectedStatusFilter, searchTerm]);

  const filteredAssignments = useMemo(() => {
    return staffTrainingAssignments.filter((a) => {
      const matchBranch = selectedBranchId === 'all' || a.branchId === selectedBranchId;
      const matchSearch = !searchTerm || a.staffName.toLowerCase().includes(searchTerm.toLowerCase()) || a.trainingTitle.toLowerCase().includes(searchTerm.toLowerCase());
      return matchBranch && matchSearch;
    });
  }, [staffTrainingAssignments, selectedBranchId, searchTerm]);

  const filteredCompetencies = useMemo(() => {
    return staffCompetencyRecords.filter((c) => {
      const matchBranch = selectedBranchId === 'all' || c.branchId === selectedBranchId;
      const matchSearch = !searchTerm || c.staffName.toLowerCase().includes(searchTerm.toLowerCase()) || c.title.toLowerCase().includes(searchTerm.toLowerCase());
      return matchBranch && matchSearch;
    });
  }, [staffCompetencyRecords, selectedBranchId, searchTerm]);

  const filteredCertificates = useMemo(() => {
    return internalTrainingCertificates.filter((cert) => {
      const matchBranch = selectedBranchId === 'all' || cert.branchId === selectedBranchId;
      const matchSearch = !searchTerm || cert.staffName.toLowerCase().includes(searchTerm.toLowerCase()) || cert.certificateCode.toLowerCase().includes(searchTerm.toLowerCase()) || cert.trainingTitle.toLowerCase().includes(searchTerm.toLowerCase());
      return matchBranch && matchSearch;
    });
  }, [internalTrainingCertificates, selectedBranchId, searchTerm]);

  const handleCreateCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      if (!currentUser) throw new Error('Authentication required.');
      const objectives = newObjectives.split('\n').map((s) => s.trim()).filter(Boolean);
      await createStaffTrainingCourse({
        title: newTitle,
        description: newDesc,
        category: newCategory,
        learningObjectives: objectives.length > 0 ? objectives : ['1. Master clinical safety protocols.'],
        department: newDepartment,
        branchId: newBranchId,
        trainerUid: currentUser.uid || currentUser.id,
        trainerName: currentUser.name,
        trainerRole: currentUser.role,
        scheduledDate: newScheduledDate,
        completionDeadline: newDeadline,
        approvedMaterialUrls: newMaterials ? newMaterials.split(',').map((s) => s.trim()).filter(Boolean) : [],
        isMandatory: true,
      });
      setSuccessMsg('Staff training course created and scheduled successfully.');
      setShowCreateModal(false);
      setNewTitle('');
      setNewDesc('');
      setNewObjectives('');
      setNewMaterials('');
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to create training course.');
    }
  };

  const handleAssignCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      if (!selectedTrainingForAssign || !assignStaffUid) throw new Error('Select course and staff member.');
      const targetStaff = staff.find((s) => s.id === assignStaffUid || s.uid === assignStaffUid);
      if (!targetStaff) throw new Error('Staff member not found.');

      await assignStaffTrainingCourse({
        trainingId: selectedTrainingForAssign.id,
        staffUid: targetStaff.uid || targetStaff.id,
        staffName: targetStaff.name,
        staffRole: targetStaff.role,
        branchId: targetStaff.branchId || selectedTrainingForAssign.branchId,
        department: targetStaff.department || selectedTrainingForAssign.department,
        completionDeadline: assignDeadline || selectedTrainingForAssign.completionDeadline,
        policyAcknowledgementRequired: assignRequirePolicy,
      });
      setSuccessMsg(`Training assigned successfully to ${targetStaff.name}.`);
      setShowAssignModal(false);
      setSelectedTrainingForAssign(null);
      setAssignStaffUid('');
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to assign training.');
    }
  };

  const handleRecordAssessment = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      if (!assessStaffUid || !assessTrainingId) throw new Error('Select staff member and training course.');
      const targetStaff = staff.find((s) => s.id === assessStaffUid || s.uid === assessStaffUid);
      const targetCourse = staffTrainingRecords.find((r) => r.id === assessTrainingId);
      if (!targetStaff || !targetCourse) throw new Error('Invalid staff or course selection.');

      await recordStaffCompetencyAssessment({
        trainingId: targetCourse.id,
        trainingTitle: targetCourse.title,
        staffUid: targetStaff.uid || targetStaff.id,
        staffName: targetStaff.name,
        staffRole: targetStaff.role,
        department: targetStaff.department || targetCourse.department,
        branchId: targetStaff.branchId || targetCourse.branchId,
        competencyResult: assessResult,
        assessorNotes: assessNotes || 'Competency verified by human assessor.',
      });
      setSuccessMsg(`Competency assessment recorded for ${targetStaff.name} as "${assessResult}".`);
      setShowAssessmentModal(false);
      setAssessStaffUid('');
      setAssessTrainingId('');
      setAssessNotes('');
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to record assessment.');
    }
  };

  const handleIssueCertificate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      if (!certStaffUid || !certTrainingId) throw new Error('Select staff member and training course.');
      const targetStaff = staff.find((s) => s.id === certStaffUid || s.uid === certStaffUid);
      const targetCourse = staffTrainingRecords.find((r) => r.id === certTrainingId);
      if (!targetStaff || !targetCourse) throw new Error('Invalid staff or course selection.');

      await issueInternalTrainingCertificate({
        staffUid: targetStaff.uid || targetStaff.id,
        staffName: targetStaff.name,
        staffRole: targetStaff.role,
        department: targetStaff.department || targetCourse.department,
        branchId: targetStaff.branchId || targetCourse.branchId,
        trainingId: targetCourse.id,
        trainingTitle: targetCourse.title,
        expiryDate: new Date(Date.now() + certValidityMonths * 30 * 86400000).toISOString().slice(0, 10),
      });
      setSuccessMsg(`Internal training certificate issued successfully to ${targetStaff.name}.`);
      setShowCertificateModal(false);
      setCertStaffUid('');
      setCertTrainingId('');
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to issue certificate.');
    }
  };

  const completionRatePercentage = summary.totalAssignmentsCount > 0
    ? Math.round((summary.completedAssignmentsCount / summary.totalAssignmentsCount) * 100)
    : 0;

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 text-white shadow-xl">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5 mb-2">
              <div className="p-2 rounded-xl bg-teal-500/20 border border-teal-500/30 text-teal-400">
                <GraduationCap className="w-6 h-6" />
              </div>
              <span className="text-xs font-semibold uppercase tracking-wider text-teal-400">
                Phase 84 — Professional Development & Competency
              </span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight">Staff Training & Competency Management</h1>
            <p className="text-slate-400 text-sm mt-1 max-w-2xl">
              Centralized staff training across 12 statutory and clinical categories, verifiable competency assessments by human assessors, internal certificates, and compliance tracking.
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {canManage && (
              <button
                onClick={() => setShowCreateModal(true)}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white font-medium text-xs shadow-lg shadow-teal-900/20 transition-all cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Schedule Training Course
              </button>
            )}
          </div>
        </div>

        {/* Branch & Notice bar */}
        <div className="mt-6 pt-4 border-t border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-slate-400">
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-teal-400" />
            <span>Branch Filter:</span>
            <select
              value={selectedBranchId}
              onChange={(e) => setSelectedBranchId(e.target.value)}
              className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-1 text-white text-xs focus:outline-none focus:border-teal-500"
            >
              <option value="all">All Branches</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5 text-amber-400/90 bg-amber-500/10 border border-amber-500/20 px-3 py-1 rounded-lg">
            <Info className="w-3.5 h-3.5 shrink-0" />
            <span>Zero AI Autonomy Guard: Competence sign-offs require human assessor authorization.</span>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs flex items-center justify-between">
          <span>{errorMsg}</span>
          <button onClick={() => setErrorMsg(null)} className="text-rose-400 hover:text-white font-bold">×</button>
        </div>
      )}

      {successMsg && (
        <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 text-xs flex items-center justify-between">
          <span>{successMsg}</span>
          <button onClick={() => setSuccessMsg(null)} className="text-emerald-400 hover:text-white font-bold">×</button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex overflow-x-auto gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
        <button
          onClick={() => setActiveTab('dashboard')}
          className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all shrink-0 flex items-center gap-2 ${
            activeTab === 'dashboard'
              ? 'bg-teal-600 text-white shadow-md'
              : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800'
          }`}
        >
          <Award className="w-4 h-4" />
          Executive Dashboard & Trends
        </button>
        <button
          onClick={() => setActiveTab('courses')}
          className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all shrink-0 flex items-center gap-2 ${
            activeTab === 'courses'
              ? 'bg-teal-600 text-white shadow-md'
              : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800'
          }`}
        >
          <BookOpen className="w-4 h-4" />
          Training Courses ({staffTrainingRecords.length})
        </button>
        <button
          onClick={() => setActiveTab('assignments')}
          className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all shrink-0 flex items-center gap-2 ${
            activeTab === 'assignments'
              ? 'bg-teal-600 text-white shadow-md'
              : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800'
          }`}
        >
          <Users className="w-4 h-4" />
          Staff Assignments ({staffTrainingAssignments.length})
        </button>
        <button
          onClick={() => setActiveTab('competencies')}
          className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all shrink-0 flex items-center gap-2 ${
            activeTab === 'competencies'
              ? 'bg-teal-600 text-white shadow-md'
              : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800'
          }`}
        >
          <UserCheck className="w-4 h-4" />
          Competency Assessments ({staffCompetencyRecords.length})
        </button>
        <button
          onClick={() => setActiveTab('certificates')}
          className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all shrink-0 flex items-center gap-2 ${
            activeTab === 'certificates'
              ? 'bg-teal-600 text-white shadow-md'
              : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800'
          }`}
        >
          <FileText className="w-4 h-4" />
          Internal Certificates ({internalTrainingCertificates.length})
        </button>
      </div>

      {/* TAB 1: EXECUTIVE DASHBOARD */}
      {activeTab === 'dashboard' && (
        <div className="space-y-6">
          {/* Summary Metric Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
              <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-2">
                <span className="text-xs font-semibold uppercase tracking-wider">Total Courses</span>
                <BookOpen className="w-5 h-5 text-teal-500" />
              </div>
              <div className="text-2xl font-bold text-slate-900 dark:text-white">{summary.totalTrainingsCount}</div>
              <div className="text-[11px] text-slate-500 mt-1">Scheduled & active modules</div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
              <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-2">
                <span className="text-xs font-semibold uppercase tracking-wider">Total Assignments</span>
                <Users className="w-5 h-5 text-indigo-500" />
              </div>
              <div className="text-2xl font-bold text-slate-900 dark:text-white">{summary.totalAssignmentsCount}</div>
              <div className="text-[11px] text-slate-500 mt-1">{summary.completedAssignmentsCount} completed successfully</div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
              <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-2">
                <span className="text-xs font-semibold uppercase tracking-wider">Overdue / Pending</span>
                <AlertTriangle className="w-5 h-5 text-amber-500" />
              </div>
              <div className="text-2xl font-bold text-slate-900 dark:text-white">{summary.overdueAssignmentsCount}</div>
              <div className="text-[11px] text-amber-500 mt-1">Requires immediate follow-up</div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
              <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-2">
                <span className="text-xs font-semibold uppercase tracking-wider">Compliance Rate</span>
                <CheckCircle2 className="w-5 h-5 text-emerald-500" />
              </div>
              <div className="text-2xl font-bold text-slate-900 dark:text-white">{completionRatePercentage}%</div>
              <div className="text-[11px] text-emerald-500 mt-1">Active staff training completion</div>
            </div>
          </div>

          {/* Department Breakdown & Competencies */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs">
              <h3 className="text-base font-bold text-slate-900 dark:text-white mb-4 flex items-center gap-2">
                <Building2 className="w-5 h-5 text-teal-500" />
                Department Training Distribution
              </h3>
              <div className="space-y-3">
                {summary.departmentCompletionTrends.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4 text-center">No department records available.</p>
                ) : (
                  summary.departmentCompletionTrends.map((trend: { department: string; completedCount: number; totalAssigned: number; completionPercentage: number }) => (
                    <div key={trend.department} className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 text-xs">
                      <span className="font-medium text-slate-800 dark:text-slate-200">{trend.department}</span>
                      <span className="px-2.5 py-1 rounded-lg bg-teal-500/10 text-teal-400 font-semibold">
                        {trend.completedCount} / {trend.totalAssigned} completed ({trend.completionPercentage}%)
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs">
              <h3 className="text-base font-bold text-slate-900 dark:text-white mb-4 flex items-center gap-2">
                <Shield className="w-5 h-5 text-indigo-500" />
                Safeguard Disclosures & Compliance Notices
              </h3>
              <div className="space-y-3 text-xs text-slate-600 dark:text-slate-400">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/50">
                  <p className="font-semibold text-slate-900 dark:text-white mb-1">1. Internal Certificate Notice</p>
                  <p>{STAFF_TRAINING_DISCLOSURES.internalCertificateNotice}</p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/50">
                  <p className="font-semibold text-slate-900 dark:text-white mb-1">2. Human Competency Assessment Guard</p>
                  <p>{STAFF_TRAINING_DISCLOSURES.competencyAssessmentNotice}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: TRAINING COURSES */}
      {activeTab === 'courses' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-2 flex-1">
              <Search className="w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search training courses by title or code..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="bg-transparent border-none text-xs text-slate-900 dark:text-white focus:outline-none w-full"
              />
            </div>
            <div className="flex items-center gap-2">
              <select
                value={selectedCategoryFilter}
                onChange={(e) => setSelectedCategoryFilter(e.target.value)}
                className="bg-slate-100 dark:bg-slate-800 border-none rounded-xl px-3 py-1.5 text-xs text-slate-800 dark:text-slate-200 focus:outline-none"
              >
                <option value="all">All Categories</option>
                {STAFF_TRAINING_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
              <select
                value={selectedStatusFilter}
                onChange={(e) => setSelectedStatusFilter(e.target.value)}
                className="bg-slate-100 dark:bg-slate-800 border-none rounded-xl px-3 py-1.5 text-xs text-slate-800 dark:text-slate-200 focus:outline-none"
              >
                <option value="all">All Statuses</option>
                {STAFF_TRAINING_STATUSES.map((st) => (
                  <option key={st} value={st}>{st}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredCourses.map((course) => (
              <div key={course.id} className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="px-2.5 py-0.5 rounded-md bg-teal-500/10 text-teal-400 font-mono text-[10px] font-bold">
                      {course.trainingCode}
                    </span>
                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold ${
                      course.status === 'Completed' ? 'bg-emerald-500/10 text-emerald-400' :
                      course.status === 'Overdue' ? 'bg-rose-500/10 text-rose-400' :
                      'bg-amber-500/10 text-amber-400'
                    }`}>
                      {course.status}
                    </span>
                  </div>

                  <h3 className="text-base font-bold text-slate-900 dark:text-white mb-1">{course.title}</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 mb-3">{course.description}</p>

                  <div className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300 mb-4">
                    <div className="flex justify-between">
                      <span className="text-slate-400">Category:</span>
                      <span className="font-medium">{course.category}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Department:</span>
                      <span className="font-medium">{course.department}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Trainer:</span>
                      <span className="font-medium">{course.trainerName}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Deadline:</span>
                      <span className="font-medium text-amber-400">{course.completionDeadline}</span>
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                  <span className="text-[10px] text-slate-400">
                    Learning objectives: {course.learningObjectives?.length || 0}
                  </span>
                  {canManage && (
                    <button
                      onClick={() => {
                        setSelectedTrainingForAssign(course);
                        setShowAssignModal(true);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-medium transition-colors cursor-pointer flex items-center gap-1.5"
                    >
                      <Users className="w-3.5 h-3.5" />
                      Assign Staff
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: STAFF ASSIGNMENTS */}
      {activeTab === 'assignments' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Assigned Training Records</h3>
            <span className="text-xs text-slate-400">Total: {filteredAssignments.length}</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-400 uppercase font-semibold">
                <tr>
                  <th className="p-3">Staff Member</th>
                  <th className="p-3">Course Title</th>
                  <th className="p-3">Department</th>
                  <th className="p-3">Deadline</th>
                  <th className="p-3">Policy Acknowledged</th>
                  <th className="p-3">Status</th>
                  <th className="p-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-slate-700 dark:text-slate-300">
                {filteredAssignments.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                    <td className="p-3 font-medium text-slate-900 dark:text-white">
                      {a.staffName}
                      <span className="block text-[10px] text-slate-400">{a.staffRole}</span>
                    </td>
                    <td className="p-3 font-semibold">{a.trainingTitle}</td>
                    <td className="p-3">{a.department}</td>
                    <td className="p-3 text-amber-500">{a.completionDeadline}</td>
                    <td className="p-3">
                      {a.policyAcknowledged ? (
                        <span className="text-emerald-400 flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Acknowledged
                        </span>
                      ) : (
                        <button
                          onClick={async () => {
                            await acknowledgeStaffTrainingPolicy(a.id);
                            setSuccessMsg('Policy acknowledged successfully.');
                          }}
                          className="px-2 py-1 rounded bg-indigo-500/10 text-indigo-400 hover:bg-indigo-500/20 text-[10px] font-medium"
                        >
                          Acknowledge Policy
                        </button>
                      )}
                    </td>
                    <td className="p-3">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                        a.status === 'Completed' ? 'bg-emerald-500/10 text-emerald-400' :
                        a.status === 'Overdue' ? 'bg-rose-500/10 text-rose-400' :
                        'bg-amber-500/10 text-amber-400'
                      }`}>
                        {a.status}
                      </span>
                    </td>
                    <td className="p-3 text-right">
                      {a.status !== 'Completed' && canManage && (
                        <button
                          onClick={async () => {
                            await recordTrainingAttendanceAndCompletion({
                              assignmentId: a.id,
                              status: 'Completed',
                              trainerFeedback: 'Completed training and verified attendance.',
                            });
                            setSuccessMsg('Training assignment marked as completed.');
                          }}
                          className="px-2.5 py-1 rounded bg-teal-600 hover:bg-teal-500 text-white text-[10px] font-medium"
                        >
                          Mark Completed
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: COMPETENCY ASSESSMENTS */}
      {activeTab === 'competencies' && (
        <div className="space-y-4">
          <div className="flex justify-between items-center bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Human Assessor Competency Records</h3>
            {canManage && (
              <button
                onClick={() => setShowAssessmentModal(true)}
                className="px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-medium flex items-center gap-1.5 shadow-md"
              >
                <Plus className="w-3.5 h-3.5" /> Record Assessment
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredCompetencies.map((comp) => (
              <div key={comp.id} className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-slate-900 dark:text-white">{comp.staffName}</span>
                  <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold ${
                    comp.result === 'Competent' ? 'bg-emerald-500/10 text-emerald-400' :
                    comp.result === 'Further Training Required' ? 'bg-rose-500/10 text-rose-400' :
                    'bg-amber-500/10 text-amber-400'
                  }`}>
                    {comp.result}
                  </span>
                </div>
                <p className="text-xs font-semibold text-teal-400 mb-2">{comp.title}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">{comp.feedback || 'No assessor notes provided.'}</p>
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-between text-[11px] text-slate-400">
                  <span>Assessor: {comp.assessorName} ({comp.assessorRole})</span>
                  <span>{comp.assessmentDate}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 5: CERTIFICATES */}
      {activeTab === 'certificates' && (
        <div className="space-y-4">
          <div className="flex justify-between items-center bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Internal Training Certificates</h3>
            {canManage && (
              <button
                onClick={() => setShowCertificateModal(true)}
                className="px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-medium flex items-center gap-1.5 shadow-md"
              >
                <Plus className="w-3.5 h-3.5" /> Issue Certificate
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredCertificates.map((cert) => (
              <div key={cert.id} className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="px-2.5 py-0.5 rounded bg-teal-500/10 text-teal-400 font-mono text-[10px] font-bold">
                      {cert.certificateCode}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/10 text-emerald-400">
                      {cert.status}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white mb-1">{cert.staffName}</h3>
                  <p className="text-xs font-semibold text-teal-400 mb-2">{cert.trainingTitle}</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/40 p-2.5 rounded-lg mb-3">
                    {cert.certificateDisclaimer}
                  </p>
                </div>
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-between text-xs text-slate-400">
                  <span>Issued: {cert.completionDate}</span>
                  <span className="text-amber-400 font-medium">Renewal Due: {cert.renewalDueDate}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* CREATE TRAINING MODAL */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-lg w-full p-6 text-white shadow-2xl space-y-4">
            <h3 className="text-lg font-bold">Schedule New Training Course</h3>
            <form onSubmit={handleCreateCourse} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">Training Title *</label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g. Advanced Medication Safety & Prescription Verification"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-teal-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1">Category *</label>
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value as StaffTrainingCategory)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-teal-500"
                  >
                    {STAFF_TRAINING_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1">Department *</label>
                  <input
                    type="text"
                    required
                    value={newDepartment}
                    onChange={(e) => setNewDepartment(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-teal-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">Description *</label>
                <textarea
                  required
                  rows={2}
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Detailed training course syllabus and clinical objectives..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-teal-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">Learning Objectives (One per line)</label>
                <textarea
                  rows={2}
                  value={newObjectives}
                  onChange={(e) => setNewObjectives(e.target.value)}
                  placeholder="Master SBAR protocol...&#10;Identify near misses..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-teal-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1">Scheduled Date *</label>
                  <input
                    type="date"
                    required
                    value={newScheduledDate}
                    onChange={(e) => setNewScheduledDate(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-teal-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1">Completion Deadline *</label>
                  <input
                    type="date"
                    required
                    value={newDeadline}
                    onChange={(e) => setNewDeadline(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-teal-500"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-medium hover:bg-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-medium shadow-lg shadow-teal-900/20"
                >
                  Create Course
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ASSIGN TRAINING MODAL */}
      {showAssignModal && selectedTrainingForAssign && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-md w-full p-6 text-white shadow-2xl space-y-4">
            <h3 className="text-lg font-bold">Assign Training Course</h3>
            <p className="text-xs text-teal-400 font-semibold">{selectedTrainingForAssign.title}</p>
            <form onSubmit={handleAssignCourse} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">Select Staff Member *</label>
                <select
                  required
                  value={assignStaffUid}
                  onChange={(e) => setAssignStaffUid(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-teal-500"
                >
                  <option value="">-- Choose Staff --</option>
                  {staff.map((s) => (
                    <option key={s.id || s.uid} value={s.id || s.uid}>
                      {s.name} ({s.role} - {s.department || 'General'})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">Custom Deadline (Optional)</label>
                <input
                  type="date"
                  value={assignDeadline}
                  onChange={(e) => setAssignDeadline(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-teal-500"
                />
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="reqPolicy"
                  checked={assignRequirePolicy}
                  onChange={(e) => setAssignRequirePolicy(e.target.checked)}
                  className="rounded border-slate-800 bg-slate-950 text-teal-500 focus:ring-0"
                />
                <label htmlFor="reqPolicy" className="text-xs text-slate-300">Require policy acknowledgment before completion</label>
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAssignModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-medium hover:bg-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-medium"
                >
                  Confirm Assignment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* COMPETENCY ASSESSMENT MODAL */}
      {showAssessmentModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-md w-full p-6 text-white shadow-2xl space-y-4">
            <h3 className="text-lg font-bold">Record Human Competency Assessment</h3>
            <p className="text-[11px] text-amber-400 bg-amber-500/10 p-2.5 rounded-lg border border-amber-500/20">
              {STAFF_TRAINING_DISCLOSURES.competencyAssessmentNotice}
            </p>
            <form onSubmit={handleRecordAssessment} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">Staff Member *</label>
                <select
                  required
                  value={assessStaffUid}
                  onChange={(e) => setAssessStaffUid(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-teal-500"
                >
                  <option value="">-- Choose Staff --</option>
                  {staff.map((s) => (
                    <option key={s.id || s.uid} value={s.id || s.uid}>{s.name} ({s.role})</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">Training Course *</label>
                <select
                  required
                  value={assessTrainingId}
                  onChange={(e) => setAssessTrainingId(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-teal-500"
                >
                  <option value="">-- Choose Course --</option>
                  {staffTrainingRecords.map((r) => (
                    <option key={r.id} value={r.id}>{r.title} ({r.category})</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">Competency Result *</label>
                <select
                  required
                  value={assessResult}
                  onChange={(e) => setAssessResult(e.target.value as CompetencyResult)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-teal-500"
                >
                  {COMPETENCY_RESULTS.map((res) => (
                    <option key={res} value={res}>{res}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">Assessor Notes / Feedback *</label>
                <textarea
                  required
                  rows={2}
                  value={assessNotes}
                  onChange={(e) => setAssessNotes(e.target.value)}
                  placeholder="Detailed qualitative feedback from human assessor..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-teal-500"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAssessmentModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-medium hover:bg-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-medium"
                >
                  Save Assessment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ISSUE CERTIFICATE MODAL */}
      {showCertificateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-md w-full p-6 text-white shadow-2xl space-y-4">
            <h3 className="text-lg font-bold">Issue Internal Training Certificate</h3>
            <p className="text-[11px] text-teal-400 bg-teal-500/10 p-2.5 rounded-lg border border-teal-500/20">
              {STAFF_TRAINING_DISCLOSURES.internalCertificateNotice}
            </p>
            <form onSubmit={handleIssueCertificate} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">Staff Member *</label>
                <select
                  required
                  value={certStaffUid}
                  onChange={(e) => setCertStaffUid(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-teal-500"
                >
                  <option value="">-- Choose Staff --</option>
                  {staff.map((s) => (
                    <option key={s.id || s.uid} value={s.id || s.uid}>{s.name} ({s.role})</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">Training Course *</label>
                <select
                  required
                  value={certTrainingId}
                  onChange={(e) => setCertTrainingId(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-teal-500"
                >
                  <option value="">-- Choose Course --</option>
                  {staffTrainingRecords.map((r) => (
                    <option key={r.id} value={r.id}>{r.title}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">Validity (Months) *</label>
                <input
                  type="number"
                  min={1}
                  max={60}
                  required
                  value={certValidityMonths}
                  onChange={(e) => setCertValidityMonths(Number(e.target.value))}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-teal-500"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCertificateModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-medium hover:bg-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-medium"
                >
                  Issue Certificate
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
