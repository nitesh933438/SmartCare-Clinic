import React, { useEffect, useState } from 'react';
import {
  Appointment,
  ClinicBranch,
  ClinicResource,
  ResourceBooking,
  WaitingRoomDisplayConfig,
  WaitingRoomDisplayMode,
} from '../../types/clinic';
import {
  ReceptionActor,
  WaitingRoomDisplayProjection,
  validateRoomAssignment,
} from '../../lib/receptionQueue';
import { resolveRecordBranchId } from '../../lib/branchIsolation';
import {
  AlertCircle,
  DoorOpen,
  Loader2,
  Maximize2,
  Megaphone,
  Minimize2,
  Monitor,
  PauseCircle,
  ShieldCheck,
  X,
} from 'lucide-react';

interface RoomAssignmentModalProps {
  appointment: Appointment | null;
  actor: ReceptionActor | null;
  rooms: ClinicResource[];
  allAppointments: Appointment[];
  resourceBookings: ResourceBooking[];
  branches: ClinicBranch[];
  defaultTimezone: string;
  onClose: () => void;
  onAssign: (appointmentId: string, roomId: string) => Promise<void>;
}

export const RoomAssignmentModal: React.FC<RoomAssignmentModalProps> = ({
  appointment,
  actor,
  rooms,
  allAppointments,
  resourceBookings,
  branches,
  defaultTimezone,
  onClose,
  onAssign,
}) => {
  const [selectedRoomId, setSelectedRoomId] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const aptBranchId = appointment ? resolveRecordBranchId(appointment.branchId) : '';
  const branchObj = branches.find((b) => b.id === aptBranchId);
  const branchRooms = rooms.filter((r) => r.branchId === aptBranchId);

  useEffect(() => {
    if (!appointment) return;
    setError(null);
    setSelectedRoomId(appointment.assignedRoomId || branchRooms[0]?.id || '');
  }, [appointment]);

  if (!appointment) return null;

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRoomId || isSaving) return;
    setError(null);
    setIsSaving(true);
    try {
      await onAssign(appointment.id, selectedRoomId);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Unable to assign consultation room.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl p-6 space-y-4 text-xs">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <DoorOpen className="w-4 h-4 text-teal-600" />
              <span>Assign Consultation Room</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Token #{appointment.tokenNumber} · {appointment.doctorName} · {branchObj?.code || aptBranchId}
            </p>
          </div>
          <button
            type="button"
            onClick={() => !isSaving && onClose()}
            className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleConfirm} className="space-y-3">
          {error && (
            <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 flex items-center gap-2 text-rose-700 dark:text-rose-300">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="space-y-2 max-h-60 overflow-y-auto">
            {branchRooms.length === 0 ? (
              <div className="p-4 text-center text-slate-500 border border-slate-200 dark:border-slate-800 rounded-lg">
                No consultation rooms configured for branch {branchObj?.name || aptBranchId}.
              </div>
            ) : (
              branchRooms.map((room) => {
                const check = validateRoomAssignment({
                  appointment,
                  room,
                  allAppointments,
                  existingResourceBookings: resourceBookings,
                  activeMaintenance: [],
                  actor,
                  branchTimezone: branchObj?.timezone || defaultTimezone,
                });
                const isSelected = selectedRoomId === room.id;
                return (
                  <label
                    key={room.id}
                    className={`flex items-start justify-between gap-3 p-3 rounded-xl border transition-colors ${
                      !check.valid
                        ? 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/30 opacity-65 cursor-not-allowed'
                        : isSelected
                        ? 'border-teal-500 bg-teal-50/40 dark:bg-teal-950/30 cursor-pointer'
                        : 'border-slate-200 dark:border-slate-800 hover:border-teal-300 cursor-pointer'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <input
                        type="radio"
                        name="consultationRoom"
                        value={room.id}
                        checked={isSelected}
                        disabled={!check.valid}
                        onChange={() => setSelectedRoomId(room.id)}
                        className="mt-0.5"
                      />
                      <div>
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {room.name}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {room.departmentName || 'General OPD'} · {room.operationalHours}
                        </div>
                        {!check.valid && check.reason && (
                          <div className="text-[11px] text-rose-600 dark:text-rose-400 mt-0.5">
                            {check.reason}
                          </div>
                        )}
                      </div>
                    </div>
                    <span
                      className={`text-[11px] font-medium whitespace-nowrap ${
                        check.valid
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {check.valid ? 'Available' : room.maintenanceStatus === 'Under Maintenance' ? 'Maintenance' : 'Unavailable'}
                    </span>
                  </label>
                );
              })
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              disabled={isSaving}
              onClick={onClose}
              className="px-4 py-2 font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving || !selectedRoomId}
              className="px-4 py-2 font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg shadow-xs cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
            >
              {isSaving && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Confirm Room Assignment</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export type QueueReasonActionMode =
  | 'temp_unavailable'
  | 'pause_queue'
  | 'no_show'
  | 'manual_reinstate'
  | 'manual_pause_consult'
  | 'manual_correction'
  | 'call_skip';

interface QueueReasonModalProps {
  target: { appointment: Appointment; mode: QueueReasonActionMode } | null;
  onClose: () => void;
  onSubmit: (reason: string) => Promise<void>;
}

export const QueueReasonModal: React.FC<QueueReasonModalProps> = ({
  target,
  onClose,
  onSubmit,
}) => {
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    setReason('');
    setError(null);
  }, [target]);

  if (!target) return null;

  const { appointment, mode } = target;

  const metaByMode: Record<
    QueueReasonActionMode,
    { title: string; description: string; presets: string[]; buttonLabel: string; buttonTone: string }
  > = {
    temp_unavailable: {
      title: 'Return Patient to Waiting Queue',
      description: `Move Token #${appointment.tokenNumber} back from Called to Waiting while keeping their original token number.`,
      presets: ['Patient stepped away briefly', 'Pending sample/vitals', 'Requested a short wait'],
      buttonLabel: 'Return to Waiting',
      buttonTone: 'bg-amber-600 hover:bg-amber-700',
    },
    pause_queue: {
      title: 'Temporarily Pause Token in Queue',
      description: `Pause Token #${appointment.tokenNumber} in the waiting queue while preserving original token assignment.`,
      presets: ['Patient stepped away briefly', 'Awaiting billing/lab registration', 'Requested temporary hold'],
      buttonLabel: 'Pause Token',
      buttonTone: 'bg-amber-600 hover:bg-amber-700',
    },
    no_show: {
      title: 'Record Patient No Show',
      description: `Mark Token #${appointment.tokenNumber} as No Show after reception verification.`,
      presets: ['No response after 3 waiting room calls', 'Patient departed before consultation'],
      buttonLabel: 'Mark No Show',
      buttonTone: 'bg-rose-600 hover:bg-rose-700',
    },
    manual_reinstate: {
      title: 'Manual Adjustment: Reinstate to Waiting',
      description: `Reinstate No Show Token #${appointment.tokenNumber} back into the Waiting queue with documented justification.`,
      presets: ['Patient arrived late and approved by reception', 'Marked No Show in error'],
      buttonLabel: 'Reinstate Token',
      buttonTone: 'bg-teal-600 hover:bg-teal-700',
    },
    manual_pause_consult: {
      title: 'Manual Adjustment: Return Consultation to Waiting',
      description: `Move Token #${appointment.tokenNumber} back to Waiting queue while awaiting diagnostic/consultation follow-up.`,
      presets: ['Sent for stat lab/imaging before final review', 'Doctor interrupted for emergency'],
      buttonLabel: 'Return to Waiting',
      buttonTone: 'bg-amber-600 hover:bg-amber-700',
    },
    manual_correction: {
      title: 'Manual Queue Adjustment (Audited)',
      description: `Apply an authorized manual queue adjustment for Token #${appointment.tokenNumber}. All adjustments are permanently logged.`,
      presets: ['Front desk triage priority adjustment', 'Restored sequence after counter verification', 'Room/queue reallocation by reception'],
      buttonLabel: 'Apply Adjustment',
      buttonTone: 'bg-indigo-600 hover:bg-indigo-700',
    },
    call_skip: {
      title: 'Call Token Ahead of Earlier Waiting Token',
      description: `Document clinical or reception reason for calling Token #${appointment.tokenNumber} ahead of earlier waiting tokens.`,
      presets: ['Urgent triage priority', 'Earlier waiting token temporarily unavailable'],
      buttonLabel: 'Call Token Now',
      buttonTone: 'bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500',
    },
  };

  const meta = metaByMode[mode];

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) {
      setError('A documented reason is required for this queue action.');
      return;
    }
    setError(null);
    setIsSaving(true);
    try {
      await onSubmit(reason.trim());
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Queue update failed.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl p-6 space-y-4 text-xs">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">{meta.title}</h3>
            <p className="text-xs text-slate-500 mt-0.5">{meta.description}</p>
          </div>
          <button
            type="button"
            onClick={() => !isSaving && onClose()}
            className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleConfirm} className="space-y-3">
          {error && (
            <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex flex-wrap gap-1.5">
            {meta.presets.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setReason(preset)}
                className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                {preset}
              </button>
            ))}
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Documented Reason (Required) *
            </label>
            <textarea
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Enter mandatory audit reason..."
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
              required
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              disabled={isSaving}
              onClick={onClose}
              className="px-4 py-2 font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className={`px-4 py-2 font-semibold text-white rounded-lg shadow-xs cursor-pointer flex items-center gap-1.5 disabled:opacity-50 ${meta.buttonTone}`}
            >
              {isSaving && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{meta.buttonLabel}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface WaitingRoomDisplayModalProps {
  isOpen: boolean;
  projection: WaitingRoomDisplayProjection;
  branches: ClinicBranch[];
  selectedBranchId: string;
  onBranchChange: (branchId: string) => void;
  onClose: () => void;
  canConfigureDisplay?: boolean;
  displayConfig?: WaitingRoomDisplayConfig;
  onToggleDisplayMode?: (nextMode: WaitingRoomDisplayMode) => Promise<void>;
  onSaveAnnouncement?: (params: { title: string; message: string; active: boolean }) => Promise<void>;
  autoRefreshSeconds?: number;
}

/**
 * Privacy-Safe Waiting Room Display Component.
 * Defaults strictly to Token-Only Zero-PII output. Optional Admin-only Masked Label mode
 * exposes only masked initials (e.g., R*** S***) — NEVER patient names, phones, IDs, symptoms, or diagnoses.
 */
export const WaitingRoomDisplayModal: React.FC<WaitingRoomDisplayModalProps> = ({
  isOpen,
  projection,
  branches,
  selectedBranchId,
  onBranchChange,
  onClose,
  canConfigureDisplay = false,
  displayConfig,
  onToggleDisplayMode,
  onSaveAnnouncement,
  autoRefreshSeconds = 30,
}) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const [showAnnouncementForm, setShowAnnouncementForm] = useState(false);
  const [annTitle, setAnnTitle] = useState('');
  const [annMessage, setAnnMessage] = useState('');
  const [configError, setConfigError] = useState<string | null>(null);
  const [isSavingConfig, setIsSavingConfig] = useState(false);
  const [lastRefreshedAt, setLastRefreshedAt] = useState<string>(() =>
    new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
  );

  useEffect(() => {
    if (!isOpen) return;
    const intervalMs = Math.max(10, Math.min(300, Number(autoRefreshSeconds) || 30)) * 1000;
    const id = setInterval(() => {
      setLastRefreshedAt(
        new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      );
    }, intervalMs);
    return () => clearInterval(id);
  }, [isOpen, autoRefreshSeconds]);

  if (!isOpen) return null;

  const activeMode: WaitingRoomDisplayMode =
    projection.displayMode || displayConfig?.displayMode || 'token_only';
  const activeAnnouncements = projection.announcements || [];
  const pausedTokens = projection.pausedTokens || [];

  const handleModeSwitch = async (nextMode: WaitingRoomDisplayMode) => {
    if (!onToggleDisplayMode || isSavingConfig || nextMode === activeMode) return;
    setConfigError(null);
    setIsSavingConfig(true);
    try {
      await onToggleDisplayMode(nextMode);
    } catch (err: any) {
      setConfigError(err?.message || 'Unable to update display mode.');
    } finally {
      setIsSavingConfig(false);
    }
  };

  const handleSaveAnn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveAnnouncement || isSavingConfig) return;
    setConfigError(null);
    setIsSavingConfig(true);
    try {
      await onSaveAnnouncement({ title: annTitle, message: annMessage, active: true });
      setAnnTitle('');
      setAnnMessage('');
      setShowAnnouncementForm(false);
    } catch (err: any) {
      setConfigError(err?.message || 'Unable to publish announcement.');
    } finally {
      setIsSavingConfig(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4">
      <div
        className={`bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl flex flex-col overflow-hidden ${
          isExpanded ? 'w-full h-full max-w-none' : 'w-full max-w-5xl max-h-[90vh]'
        }`}
      >
        {/* Top Board Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Monitor className="w-5 h-5 text-teal-400 shrink-0" />
            <div>
              <h3 className="text-base font-bold tracking-tight">
                Waiting Room Display · {projection.branchName}
              </h3>
              <p className="text-xs text-slate-300 font-mono">
                Date: {projection.date} · Mode:{' '}
                {activeMode === 'token_and_masked_name' ? 'Token + Masked Label' : 'Token-Only (Zero PII)'} · Auto {autoRefreshSeconds}s ({lastRefreshedAt})
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canConfigureDisplay && onToggleDisplayMode && (
              <div className="inline-flex rounded-lg border border-slate-700 bg-slate-800 p-0.5 text-[11px]">
                <button
                  type="button"
                  disabled={isSavingConfig}
                  onClick={() => handleModeSwitch('token_only')}
                  className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                    activeMode === 'token_only'
                      ? 'bg-teal-600 text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Token-Only
                </button>
                <button
                  type="button"
                  disabled={isSavingConfig}
                  onClick={() => handleModeSwitch('token_and_masked_name')}
                  className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                    activeMode === 'token_and_masked_name'
                      ? 'bg-teal-600 text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Masked Label
                </button>
              </div>
            )}

            {canConfigureDisplay && onSaveAnnouncement && (
              <button
                type="button"
                onClick={() => setShowAnnouncementForm((prev) => !prev)}
                className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-teal-300 inline-flex items-center gap-1 cursor-pointer"
              >
                <Megaphone className="w-3.5 h-3.5" />
                <span>Announcement</span>
              </button>
            )}

            <select
              aria-label="Waiting room display branch"
              value={selectedBranchId}
              onChange={(e) => onBranchChange(e.target.value)}
              className="text-xs bg-slate-800 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white cursor-pointer"
            >
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.code} · {b.name}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setIsExpanded((prev) => !prev)}
              className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
              title={isExpanded ? 'Exit Full Screen' : 'Expand Board'}
            >
              {isExpanded ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
              title="Close Display"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Display Content Grid */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1 bg-slate-50 dark:bg-slate-900">
          {configError && (
            <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{configError}</span>
            </div>
          )}

          {showAnnouncementForm && canConfigureDisplay && (
            <form
              onSubmit={handleSaveAnn}
              className="p-4 rounded-xl bg-white dark:bg-slate-950 border border-teal-300 dark:border-teal-800 space-y-2.5 text-xs"
            >
              <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Megaphone className="w-4 h-4 text-teal-600" />
                <span>Add General Clinic Notice (Non-Clinical &amp; Zero-PII Only)</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  required
                  value={annTitle}
                  onChange={(e) => setAnnTitle(e.target.value)}
                  placeholder="Notice title (e.g., Pharmacy Counter 2 Open)"
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                />
                <input
                  type="text"
                  required
                  value={annMessage}
                  onChange={(e) => setAnnMessage(e.target.value)}
                  placeholder="General operational notice for waiting area..."
                  className="sm:col-span-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAnnouncementForm(false)}
                  className="px-3 py-1.5 rounded-lg text-slate-600 dark:text-slate-400 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingConfig}
                  className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  Publish Notice
                </button>
              </div>
            </form>
          )}

          {activeAnnouncements.length > 0 && (
            <div className="space-y-2">
              {activeAnnouncements.map((ann) => (
                <div
                  key={ann.id}
                  className="px-4 py-3 rounded-xl bg-teal-50 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800 flex items-center gap-3 text-xs"
                >
                  <Megaphone className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
                  <div>
                    <span className="font-bold text-teal-900 dark:text-teal-200">{ann.title}: </span>
                    <span className="text-teal-800 dark:text-teal-300">{ann.message}</span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Now Serving / Called Highlight */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white dark:bg-slate-950 border border-teal-300 dark:border-teal-800 rounded-xl p-5">
              <div className="text-xs font-bold uppercase tracking-wider text-teal-700 dark:text-teal-400">
                Serving Now &amp; Called
              </div>
              {projection.calledTokens.length === 0 ? (
                <p className="text-sm text-slate-400 mt-3">
                  No token currently called to consultation room.
                </p>
              ) : (
                <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {projection.calledTokens.map((item) => (
                    <div
                      key={`called-${item.tokenNumber}`}
                      className="p-3.5 rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-2xl font-extrabold font-mono text-teal-800 dark:text-teal-300 tabular-nums">
                          #{item.tokenNumber}
                        </span>
                        <span className="text-xs font-semibold text-teal-700 dark:text-teal-300">
                          {item.displayStatus}
                        </span>
                      </div>
                      {item.maskedLabel && (
                        <div className="text-xs font-mono text-slate-700 dark:text-slate-300 mt-1">
                          {item.maskedLabel}
                        </div>
                      )}
                      <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 mt-1.5">
                        {item.department}
                      </div>
                      <div className="text-xs font-mono text-slate-600 dark:text-slate-400 mt-0.5">
                        {item.roomNumber || 'Proceed to Reception Desk'}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <div className="text-xs font-bold uppercase tracking-wider text-blue-700 dark:text-blue-400">
                Currently In Consultation
              </div>
              {projection.nowServingTokens.filter((t) => t.displayStatus === 'In Consultation')
                .length === 0 ? (
                <p className="text-sm text-slate-400 mt-3">
                  No consultation room currently in session.
                </p>
              ) : (
                <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {projection.nowServingTokens
                    .filter((t) => t.displayStatus === 'In Consultation')
                    .map((item) => (
                      <div
                        key={`consult-${item.tokenNumber}`}
                        className="p-3.5 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-2xl font-extrabold font-mono text-blue-800 dark:text-blue-300 tabular-nums">
                            #{item.tokenNumber}
                          </span>
                          <span className="text-xs font-semibold text-blue-700 dark:text-blue-300">
                            {item.displayStatus}
                          </span>
                        </div>
                        {item.maskedLabel && (
                          <div className="text-xs font-mono text-slate-700 dark:text-slate-300 mt-1">
                            {item.maskedLabel}
                          </div>
                        )}
                        <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 mt-1.5">
                          {item.department}
                        </div>
                        <div className="text-xs font-mono text-slate-600 dark:text-slate-400 mt-0.5">
                          {item.roomNumber || 'Consultation Room'}
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </div>
          </div>

          {/* Waiting Tokens Table */}
          <div className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                Waiting Queue ({projection.waitingTokens.length})
              </h4>
            </div>
            {projection.waitingTokens.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">
                No tokens currently waiting in queue.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <th className="py-2.5 px-5 font-semibold">Queue Token</th>
                      {activeMode === 'token_and_masked_name' && (
                        <th className="py-2.5 px-5 font-semibold">Masked Label</th>
                      )}
                      <th className="py-2.5 px-5 font-semibold">Department</th>
                      <th className="py-2.5 px-5 font-semibold">Room</th>
                      <th className="py-2.5 px-5 font-semibold">Display Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {projection.waitingTokens.map((tok) => (
                      <tr key={`wait-${tok.tokenNumber}`}>
                        <td className="py-3 px-5 font-mono font-bold text-sm text-slate-900 dark:text-white tabular-nums">
                          #{tok.tokenNumber}
                        </td>
                        {activeMode === 'token_and_masked_name' && (
                          <td className="py-3 px-5 font-mono text-slate-600 dark:text-slate-300">
                            {tok.maskedLabel || '—'}
                          </td>
                        )}
                        <td className="py-3 px-5 text-slate-700 dark:text-slate-300">
                          {tok.department}
                        </td>
                        <td className="py-3 px-5 font-mono text-slate-600 dark:text-slate-400">
                          {tok.roomNumber || 'Awaiting Room'}
                        </td>
                        <td className="py-3 px-5 font-semibold text-amber-700 dark:text-amber-400">
                          {tok.displayStatus}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {pausedTokens.length > 0 && (
            <div className="bg-white dark:bg-slate-950 border border-amber-200 dark:border-amber-800 rounded-xl p-4">
              <div className="text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400 flex items-center gap-1.5 mb-2">
                <PauseCircle className="w-4 h-4" />
                <span>Temporarily Paused ({pausedTokens.length}) — Contact Reception Desk</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {pausedTokens.map((tok) => (
                  <span
                    key={`paused-${tok.tokenNumber}`}
                    className="px-3 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 font-mono text-xs font-semibold text-amber-800 dark:text-amber-300"
                  >
                    #{tok.tokenNumber} · {tok.department}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Privacy Notice Footer */}
        <div className="px-6 py-2.5 bg-slate-100 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-teal-600 shrink-0" />
            <span>
              Privacy-Protected Waiting Display: Authenticated clinic display session required; zero clinical diagnoses or unmasked patient PII exposed.
            </span>
          </span>
          <span className="font-mono">Branch: {projection.branchId}</span>
        </div>
      </div>
    </div>
  );
};

