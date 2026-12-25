import React, { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  FlaskConical,
  GripVertical,
  RotateCcw,
  Stethoscope,
  X,
} from 'lucide-react';
import {
  AppointmentRecord,
  AppointmentStatus,
  BillingStatus,
  LabKanbanStage,
  LabStatus,
  LaboratoryRequest,
  OpdKanbanStage,
  StaffRole,
} from '../../types/clinic';
import { getIstTodayIso } from '../../lib/timeIst';

interface AdminKanbanTabProps {
  role: StaffRole;
  appointments: AppointmentRecord[];
  labRequests: LaboratoryRequest[];
  onMoveOpdStage: (
    apt: AppointmentRecord,
    stage: OpdKanbanStage,
    billingStatus?: BillingStatus,
  ) => Promise<void>;
  onMoveLabStage: (
    req: LaboratoryRequest,
    stage: LabKanbanStage,
    reportNotes?: string,
    reportUrl?: string,
  ) => Promise<void>;
}

const OPD_COLUMNS: Array<{
  id: OpdKanbanStage;
  title: string;
  subtitle: string;
  accent: string;
}> = [
  { id: 'checked_in', title: 'Checked In', subtitle: 'Arrived at reception', accent: 'text-sky-300 border-sky-500/35' },
  { id: 'vitals_triage', title: 'Vitals / Triage', subtitle: 'BP, temperature & prep', accent: 'text-amber-300 border-amber-500/35' },
  { id: 'with_doctor', title: 'With Doctor', subtitle: 'Active consultation', accent: 'text-teal-300 border-teal-500/35' },
  { id: 'billing_pharmacy', title: 'Billing / Pharmacy', subtitle: 'Checkout & dispatch', accent: 'text-emerald-300 border-emerald-500/35' },
];

const LAB_COLUMNS: Array<{
  id: LabKanbanStage;
  title: string;
  subtitle: string;
  accent: string;
}> = [
  { id: 'ordered', title: 'Ordered', subtitle: 'Test requested', accent: 'text-slate-300 border-slate-500/35' },
  { id: 'sample_collected', title: 'Sample Collected', subtitle: 'Ready for analyzer', accent: 'text-amber-300 border-amber-500/35' },
  { id: 'testing_processing', title: 'Testing / Processing', subtitle: 'In lab analysis', accent: 'text-cyan-300 border-cyan-500/35' },
  { id: 'report_ready', title: 'Report Ready', subtitle: 'Verified & complete', accent: 'text-emerald-300 border-emerald-500/35' },
];

export function deriveOpdStage(apt: AppointmentRecord): OpdKanbanStage | null {
  if (
    apt.status === AppointmentStatus.DENIED ||
    apt.status === AppointmentStatus.CANCELLED ||
    apt.status === AppointmentStatus.NO_SHOW ||
    apt.status === AppointmentStatus.PENDING_APPROVAL
  ) {
    return null;
  }
  if (apt.kanbanStage) return apt.kanbanStage;
  if (apt.status === AppointmentStatus.COMPLETED) return 'billing_pharmacy';
  if (apt.status === AppointmentStatus.IN_CONSULTATION) return 'with_doctor';
  if (apt.status === AppointmentStatus.WAITING) return 'vitals_triage';
  return 'checked_in';
}

export function deriveLabStage(req: LaboratoryRequest): LabKanbanStage {
  if (req.labKanbanStage) return req.labKanbanStage;
  if (req.status === LabStatus.COMPLETED) return 'report_ready';
  if (req.status === LabStatus.IN_PROGRESS) return 'testing_processing';
  if (req.status === LabStatus.PENDING) return 'sample_collected';
  return 'ordered';
}

function computeWaitMins(isoOrMs?: string | number): number | null {
  if (!isoOrMs) return null;
  const ts = typeof isoOrMs === 'number' ? isoOrMs : Date.parse(isoOrMs);
  if (!Number.isFinite(ts)) return null;
  const mins = Math.round((Date.now() - ts) / 60000);
  if (mins < 0 || mins > 1440) return null;
  return mins;
}

function isSafeReportUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

interface UndoAction {
  label: string;
  run: () => Promise<void>;
}

export const AdminKanbanTab: React.FC<AdminKanbanTabProps> = ({
  role,
  appointments,
  labRequests,
  onMoveOpdStage,
  onMoveLabStage,
}) => {
  const canViewOpd = role === 'super_admin' || role === 'receptionist';
  const [board, setBoard] = useState<'opd' | 'lab'>(canViewOpd ? 'opd' : 'lab');
  const [dateFilter, setDateFilter] = useState<string>(getIstTodayIso());
  const [showAllDates, setShowAllDates] = useState<boolean>(false);

  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [undoAction, setUndoAction] = useState<UndoAction | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Lab Report Modal
  const [editingLab, setEditingLab] = useState<LaboratoryRequest | null>(null);
  const [reportNotesInput, setReportNotesInput] = useState('');
  const [reportUrlInput, setReportUrlInput] = useState('');
  const [reportError, setReportError] = useState<string | null>(null);

  const visibleAppts = useMemo(() => {
    return appointments
      .filter((a) => (showAllDates ? true : a.date === dateFilter))
      .map((a) => ({ apt: a, stage: deriveOpdStage(a) }))
      .filter((item): item is { apt: AppointmentRecord; stage: OpdKanbanStage } => item.stage !== null)
      .sort((a, b) => (a.apt.tokenNumber || 9999) - (b.apt.tokenNumber || 9999));
  }, [appointments, dateFilter, showAllDates]);

  const visibleLabs = useMemo(() => {
    return labRequests
      .filter((r) => (showAllDates ? true : r.requestDate === dateFilter))
      .map((r) => ({ req: r, stage: deriveLabStage(r) }));
  }, [labRequests, dateFilter, showAllDates]);

  // Role-based live KPI metrics (100% computed from real records)
  const kpiStrip = useMemo(() => {
    if (board === 'lab' || role === 'lab_staff') {
      const counts = {
        ordered: visibleLabs.filter((l) => l.stage === 'ordered').length,
        sample: visibleLabs.filter((l) => l.stage === 'sample_collected').length,
        testing: visibleLabs.filter((l) => l.stage === 'testing_processing').length,
        ready: visibleLabs.filter((l) => l.stage === 'report_ready').length,
      };
      return [
        { label: 'Pending Lab Tests', value: counts.ordered + counts.sample + counts.testing, tone: 'text-amber-300' },
        { label: 'Samples Collected', value: counts.sample, tone: 'text-cyan-300' },
        { label: 'Tests in Processing', value: counts.testing, tone: 'text-sky-300' },
        { label: 'Reports Ready', value: counts.ready, tone: 'text-emerald-300' },
      ];
    }
    const waitList = visibleAppts
      .filter((i) => i.stage === 'checked_in' || i.stage === 'vitals_triage')
      .map((i) => computeWaitMins(i.apt.checkedInAtIso || i.apt.confirmedAtIso || i.apt.createdAtMs))
      .filter((m): m is number => m !== null);
    const avgWait = waitList.length > 0 ? Math.round(waitList.reduce((a, b) => a + b, 0) / waitList.length) : 0;
    const pendingBills = visibleAppts.filter(
      (i) => i.stage === 'billing_pharmacy' && i.apt.billingStatus !== 'Paid' && i.apt.billingStatus !== 'Not Required',
    ).length;

    const base = [
      { label: 'Checked In', value: visibleAppts.filter((i) => i.stage === 'checked_in').length, tone: 'text-sky-300' },
      { label: 'Waiting / Vitals', value: visibleAppts.filter((i) => i.stage === 'vitals_triage').length, tone: 'text-amber-300' },
      { label: 'With Doctor', value: visibleAppts.filter((i) => i.stage === 'with_doctor').length, tone: 'text-teal-300' },
      { label: 'Avg Wait Time', value: avgWait > 0 ? `${avgWait}m` : '—', tone: 'text-cyan-300' },
    ];
    if (role === 'super_admin') {
      base.push({ label: 'Pending Bills', value: pendingBills, tone: 'text-emerald-300' });
    }
    return base;
  }, [board, role, visibleAppts, visibleLabs]);

  const handleOpdTransition = async (
    apt: AppointmentRecord,
    targetStage: OpdKanbanStage,
    billingStatus?: BillingStatus,
  ) => {
    const prevStage = deriveOpdStage(apt) || 'checked_in';
    const prevBilling = apt.billingStatus;
    if (prevStage === targetStage && !billingStatus) return;

    setBusyId(apt.referenceId);
    setErrorMsg(null);
    try {
      await onMoveOpdStage(apt, targetStage, billingStatus);
      setUndoAction({
        label: `Moved ${apt.tokenDisplay} (${apt.patientName})`,
        run: async () => {
          await onMoveOpdStage(apt, prevStage, prevBilling);
          setUndoAction(null);
        },
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update OPD stage.');
    } finally {
      setBusyId(null);
      setDraggingId(null);
      setDragOverCol(null);
    }
  };

  const handleLabTransition = async (
    req: LaboratoryRequest,
    targetStage: LabKanbanStage,
    reportNotes?: string,
    reportUrl?: string,
  ) => {
    const prevStage = deriveLabStage(req);
    if (prevStage === targetStage && reportNotes === undefined && reportUrl === undefined) return;

    setBusyId(req.id);
    setErrorMsg(null);
    try {
      await onMoveLabStage(req, targetStage, reportNotes, reportUrl);
      setUndoAction({
        label: `Moved ${req.patientName} (${req.requestedTest})`,
        run: async () => {
          await onMoveLabStage(req, prevStage);
          setUndoAction(null);
        },
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update lab stage.');
    } finally {
      setBusyId(null);
      setDraggingId(null);
      setDragOverCol(null);
    }
  };

  const openReportEditor = (req: LaboratoryRequest) => {
    setEditingLab(req);
    setReportNotesInput(req.reportNotes || '');
    setReportUrlInput(req.reportUrl || '');
    setReportError(null);
  };

  const handleSaveReportDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingLab) return;
    if (!isSafeReportUrl(reportUrlInput)) {
      setReportError('Enter a valid https:// URL or relative path for the report link.');
      return;
    }
    await handleLabTransition(
      editingLab,
      deriveLabStage(editingLab),
      reportNotesInput.trim(),
      reportUrlInput.trim(),
    );
    setEditingLab(null);
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="admin-glass-surface flex flex-col gap-3 rounded-2xl p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {role === 'super_admin' && (
            <div className="inline-flex rounded-xl border border-slate-700/70 bg-[#0d131b] p-1">
              <button
                type="button"
                onClick={() => setBoard('opd')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  board === 'opd'
                    ? 'bg-teal-500/20 text-teal-200 ring-1 ring-teal-500/40'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Stethoscope className="h-3.5 w-3.5" />
                OPD Flow
              </button>
              <button
                type="button"
                onClick={() => setBoard('lab')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  board === 'lab'
                    ? 'bg-cyan-500/20 text-cyan-200 ring-1 ring-cyan-500/40'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <FlaskConical className="h-3.5 w-3.5" />
                Lab Flow
              </button>
            </div>
          )}

          {!canViewOpd && (
            <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-cyan-200">
              <FlaskConical className="h-4 w-4 text-cyan-400" />
              Laboratory Technician Board
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-400">
            <input
              type="checkbox"
              checked={showAllDates}
              onChange={(e) => setShowAllDates(e.target.checked)}
              className="rounded border-slate-600 bg-[#0d131b] text-teal-500"
            />
            Show all dates
          </label>
          {!showAllDates && (
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              aria-label="Filter queue board by date"
              className="admin-dark-input min-h-[36px] rounded-xl px-3 font-mono text-xs"
            />
          )}
        </div>
      </div>

      {/* Role-Based KPI Strip */}
      <div
        className={`grid grid-cols-2 gap-3 ${
          kpiStrip.length === 5 ? 'lg:grid-cols-5' : 'lg:grid-cols-4'
        }`}
      >
        {kpiStrip.map((kpi) => (
          <div
            key={kpi.label}
            className="admin-glass-card rounded-2xl px-4 py-3.5"
          >
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
              {kpi.label}
            </p>
            <p className={`mt-1 font-mono text-2xl font-bold tabular-nums ${kpi.tone}`}>
              {kpi.value}
            </p>
          </div>
        ))}
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
          {errorMsg}
        </div>
      )}

      {undoAction && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-teal-500/35 bg-teal-500/10 px-4 py-2.5 text-xs text-teal-100">
          <span>{undoAction.label}</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void undoAction.run()}
              className="inline-flex items-center gap-1 rounded-lg border border-teal-400/40 bg-teal-500/20 px-2.5 py-1 font-semibold text-teal-100 hover:bg-teal-500/30"
            >
              <RotateCcw className="h-3 w-3" />
              Undo
            </button>
            <button
              type="button"
              onClick={() => setUndoAction(null)}
              aria-label="Dismiss undo notice"
              className="rounded p-1 text-teal-300 hover:bg-teal-500/20"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* OPD Board */}
      {board === 'opd' && canViewOpd && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {OPD_COLUMNS.map((col, colIdx) => {
            const items = visibleAppts.filter((item) => item.stage === col.id);
            const isOver = dragOverCol === col.id;
            return (
              <section
                key={col.id}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (dragOverCol !== col.id) setDragOverCol(col.id);
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                    setDragOverCol(null);
                  }
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const refId = e.dataTransfer.getData('text/plain') || draggingId;
                  const target = visibleAppts.find((x) => x.apt.referenceId === refId);
                  if (target) {
                    void handleOpdTransition(target.apt, col.id);
                  }
                  setDragOverCol(null);
                  setDraggingId(null);
                }}
                className={`flex min-h-[340px] flex-col rounded-2xl border bg-[#0f151e]/90 p-3 transition-all duration-150 ${
                  isOver
                    ? 'kanban-col-active'
                    : 'border-slate-700/50'
                }`}
              >
                <div className={`mb-3 flex items-center justify-between border-b pb-2.5 ${col.accent}`}>
                  <div>
                    <h3 className="text-sm font-semibold text-slate-100">
                      {col.title}
                    </h3>
                    <p className="text-[11px] text-slate-400">{col.subtitle}</p>
                  </div>
                  <span className="rounded-md bg-slate-800/90 px-2 py-0.5 font-mono text-xs font-bold tabular-nums text-slate-200">
                    {items.length}
                  </span>
                </div>

                <div className="flex flex-1 flex-col gap-2.5">
                  {items.length === 0 ? (
                    <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-slate-700/60 px-3 py-8 text-center text-[11px] text-slate-500">
                      Drop patient card here
                    </div>
                  ) : (
                    items.map(({ apt }) => {
                      const waitMins = computeWaitMins(
                        apt.checkedInAtIso || apt.confirmedAtIso || apt.createdAtMs,
                      );
                      const isDragging = draggingId === apt.referenceId;
                      const isBusy = busyId === apt.referenceId;
                      return (
                        <article
                          key={apt.referenceId}
                          draggable={!isBusy}
                          onDragStart={(e) => {
                            setDraggingId(apt.referenceId);
                            e.dataTransfer.effectAllowed = 'move';
                            e.dataTransfer.setData('text/plain', apt.referenceId);
                          }}
                          onDragEnd={() => {
                            setDraggingId(null);
                            setDragOverCol(null);
                          }}
                          className={`rounded-xl border border-slate-700/65 bg-[#161e29] p-3.5 transition-all duration-150 ${
                            isDragging
                              ? 'kanban-card-dragging'
                              : 'cursor-grab hover:border-teal-500/45 hover:bg-[#1a2432]'
                          } ${isBusy ? 'opacity-60' : ''}`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <GripVertical className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                              <span className="font-mono text-xs font-bold tabular-nums text-teal-300">
                                {apt.tokenDisplay || '—'}
                              </span>
                            </div>
                            <span className="font-mono text-[10px] text-slate-400">
                              {apt.timeSlot}
                            </span>
                          </div>

                          <p className="mt-1.5 text-sm font-semibold leading-snug text-slate-100">
                            {apt.patientName}
                          </p>
                          <p className="mt-0.5 text-[11px] text-slate-400">
                            {apt.age ? `${apt.age}y` : ''}
                            {apt.gender ? ` · ${apt.gender}` : ''}
                            {apt.bookingCategory === 'LAB'
                              ? ` · ${apt.testName || 'Lab'}`
                              : ` · ${apt.doctorName}`}
                          </p>

                          <div className="mt-2.5 flex items-center justify-between gap-2 text-[11px] text-slate-400">
                            <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                              <Clock className="h-3 w-3 text-slate-500" />
                              {waitMins !== null ? `${waitMins}m` : apt.date}
                            </span>
                            <span className="font-mono text-[10px] text-slate-500">
                              {apt.appointmentNumber || apt.bookingType || 'OPD'}
                            </span>
                          </div>

                          {col.id === 'billing_pharmacy' && (
                            <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-slate-700/50 pt-2">
                              <span className="text-[10px] font-medium uppercase tracking-wide text-slate-400">
                                Billing
                              </span>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  void handleOpdTransition(
                                    apt,
                                    'billing_pharmacy',
                                    apt.billingStatus === 'Paid' ? 'Pending' : 'Paid',
                                  )
                                }
                                className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold transition ${
                                  apt.billingStatus === 'Paid'
                                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                                    : 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                                }`}
                              >
                                {apt.billingStatus || 'Pending'}
                              </button>
                            </div>
                          )}

                          {/* Accessible Mobile / Touch Stage Controls */}
                          <div className="mt-2.5 flex items-center gap-1.5 border-t border-slate-700/50 pt-2">
                            <button
                              type="button"
                              disabled={isBusy || colIdx === 0}
                              aria-label="Move to previous stage"
                              onClick={() =>
                                void handleOpdTransition(apt, OPD_COLUMNS[colIdx - 1].id)
                              }
                              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-700 bg-[#0e141c] text-slate-300 hover:border-teal-500/50 disabled:opacity-30"
                            >
                              <ChevronLeft className="h-3.5 w-3.5" />
                            </button>
                            <select
                              aria-label={`Move ${apt.patientName} to stage`}
                              value={col.id}
                              disabled={isBusy}
                              onChange={(e) =>
                                void handleOpdTransition(apt, e.target.value as OpdKanbanStage)
                              }
                              className="admin-dark-input h-7 min-w-0 flex-1 rounded-lg px-2 text-[10px] font-medium"
                            >
                              {OPD_COLUMNS.map((opt) => (
                                <option key={opt.id} value={opt.id}>
                                  {opt.title}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              disabled={isBusy || colIdx === OPD_COLUMNS.length - 1}
                              aria-label="Move to next stage"
                              onClick={() =>
                                void handleOpdTransition(apt, OPD_COLUMNS[colIdx + 1].id)
                              }
                              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-700 bg-[#0e141c] text-slate-300 hover:border-teal-500/50 disabled:opacity-30"
                            >
                              <ChevronRight className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </article>
                      );
                    })
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Lab Board */}
      {(board === 'lab' || !canViewOpd) && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {LAB_COLUMNS.map((col, colIdx) => {
            const items = visibleLabs.filter((item) => item.stage === col.id);
            const isOver = dragOverCol === col.id;
            return (
              <section
                key={col.id}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (dragOverCol !== col.id) setDragOverCol(col.id);
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                    setDragOverCol(null);
                  }
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const reqId = e.dataTransfer.getData('text/plain') || draggingId;
                  const target = visibleLabs.find((x) => x.req.id === reqId);
                  if (target) {
                    void handleLabTransition(target.req, col.id);
                  }
                  setDragOverCol(null);
                  setDraggingId(null);
                }}
                className={`flex min-h-[340px] flex-col rounded-2xl border bg-[#0f151e]/90 p-3 transition-all duration-150 ${
                  isOver
                    ? 'kanban-col-active'
                    : 'border-slate-700/50'
                }`}
              >
                <div className={`mb-3 flex items-center justify-between border-b pb-2.5 ${col.accent}`}>
                  <div>
                    <h3 className="text-sm font-semibold text-slate-100">
                      {col.title}
                    </h3>
                    <p className="text-[11px] text-slate-400">{col.subtitle}</p>
                  </div>
                  <span className="rounded-md bg-slate-800/90 px-2 py-0.5 font-mono text-xs font-bold tabular-nums text-slate-200">
                    {items.length}
                  </span>
                </div>

                <div className="flex flex-1 flex-col gap-2.5">
                  {items.length === 0 ? (
                    <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-slate-700/60 px-3 py-8 text-center text-[11px] text-slate-500">
                      Drop lab request here
                    </div>
                  ) : (
                    items.map(({ req }) => {
                      const isDragging = draggingId === req.id;
                      const isBusy = busyId === req.id;
                      const waitMins = computeWaitMins(req.createdAtMs);
                      return (
                        <article
                          key={req.id}
                          draggable={!isBusy}
                          onDragStart={(e) => {
                            setDraggingId(req.id);
                            e.dataTransfer.effectAllowed = 'move';
                            e.dataTransfer.setData('text/plain', req.id);
                          }}
                          onDragEnd={() => {
                            setDraggingId(null);
                            setDragOverCol(null);
                          }}
                          className={`rounded-xl border border-slate-700/65 bg-[#161e29] p-3.5 transition-all duration-150 ${
                            isDragging
                              ? 'kanban-card-dragging'
                              : 'cursor-grab hover:border-cyan-500/45 hover:bg-[#1a2432]'
                          } ${isBusy ? 'opacity-60' : ''}`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <GripVertical className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                              <span className="font-mono text-[10px] font-semibold text-cyan-300">
                                {req.patientReference || req.requestDate}
                              </span>
                            </div>
                            <span className="inline-flex items-center gap-1 font-mono text-[10px] text-slate-400 tabular-nums">
                              <Clock className="h-3 w-3 text-slate-500" />
                              {waitMins !== null ? `${waitMins}m` : req.requestDate}
                            </span>
                          </div>

                          <p className="mt-1.5 text-sm font-semibold leading-snug text-slate-100">
                            {req.requestedTest}
                          </p>
                          <p className="mt-0.5 text-[11px] text-slate-400">
                            {req.patientName}
                            {req.notes ? ` · ${req.notes}` : ''}
                          </p>

                          {(col.id === 'report_ready' || req.reportNotes || req.reportUrl) && (
                            <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-slate-700/50 pt-2">
                              <button
                                type="button"
                                onClick={() => openReportEditor(req)}
                                className="text-[10px] font-semibold text-cyan-300 hover:underline"
                              >
                                {req.reportNotes || req.reportUrl ? 'Edit report info' : '+ Add report notes / URL'}
                              </button>
                              {req.reportUrl && isSafeReportUrl(req.reportUrl) && (
                                <a
                                  href={req.reportUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-[10px] text-emerald-300 hover:underline"
                                >
                                  Link <ExternalLink className="h-2.5 w-2.5" />
                                </a>
                              )}
                            </div>
                          )}

                          <div className="mt-2.5 flex items-center gap-1.5 border-t border-slate-700/50 pt-2">
                            <button
                              type="button"
                              disabled={isBusy || colIdx === 0}
                              aria-label="Move lab request to previous stage"
                              onClick={() =>
                                void handleLabTransition(req, LAB_COLUMNS[colIdx - 1].id)
                              }
                              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-700 bg-[#0e141c] text-slate-300 hover:border-cyan-500/50 disabled:opacity-30"
                            >
                              <ChevronLeft className="h-3.5 w-3.5" />
                            </button>
                            <select
                              aria-label={`Move ${req.patientName} lab test to stage`}
                              value={col.id}
                              disabled={isBusy}
                              onChange={(e) =>
                                void handleLabTransition(req, e.target.value as LabKanbanStage)
                              }
                              className="admin-dark-input h-7 min-w-0 flex-1 rounded-lg px-2 text-[10px] font-medium"
                            >
                              {LAB_COLUMNS.map((opt) => (
                                <option key={opt.id} value={opt.id}>
                                  {opt.title}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              disabled={isBusy || colIdx === LAB_COLUMNS.length - 1}
                              aria-label="Move lab request to next stage"
                              onClick={() =>
                                void handleLabTransition(req, LAB_COLUMNS[colIdx + 1].id)
                              }
                              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-700 bg-[#0e141c] text-slate-300 hover:border-cyan-500/50 disabled:opacity-30"
                            >
                              <ChevronRight className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </article>
                      );
                    })
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Report Notes / URL Modal */}
      {editingLab && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
          onClick={() => setEditingLab(null)}
        >
          <form
            onSubmit={handleSaveReportDetails}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-slate-700/70 bg-[#111720] p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h4 className="font-display text-lg font-semibold text-slate-100">
                  Lab Report Details
                </h4>
                <p className="text-xs text-slate-400">
                  {editingLab.requestedTest} · {editingLab.patientName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingLab(null)}
                aria-label="Close report details modal"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {reportError && (
              <div className="mt-3 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                {reportError}
              </div>
            )}

            <div className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">
                  Report URL (Optional HTTPS link)
                </label>
                <input
                  type="text"
                  value={reportUrlInput}
                  onChange={(e) => setReportUrlInput(e.target.value)}
                  placeholder="https://..."
                  className="admin-dark-input min-h-[40px] w-full rounded-xl px-3 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">
                  Report Summary / Technician Notes
                </label>
                <textarea
                  rows={4}
                  value={reportNotesInput}
                  onChange={(e) => setReportNotesInput(e.target.value)}
                  placeholder="Enter sample remarks or report handover instructions..."
                  className="admin-dark-input w-full rounded-xl px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingLab(null)}
                className="btn-tactile-secondary min-h-[38px] rounded-xl px-4 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn-tactile-primary min-h-[38px] rounded-xl px-5 text-xs font-semibold"
              >
                Save Report Info
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
