import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FlaskConical,
  History,
  Plus,
  Search,
} from 'lucide-react';
import {
  LabStatus,
  LaboratoryRequest,
  StaffRole,
} from '../../types/clinic';
import { formatIstDateTime, getIstTodayIso } from '../../lib/timeIst';

interface AdminLabTabProps {
  role: StaffRole;
  requests: LaboratoryRequest[];
  onCreateRequest: (params: {
    patientName: string;
    patientReference: string;
    requestedTest: string;
    requestDate: string;
    notes: string;
  }) => Promise<void>;
  onUpdateStatus: (
    request: LaboratoryRequest,
    newStatus: LabStatus,
    notes?: string,
  ) => Promise<void>;
}

const LAB_STAGES: LabStatus[] = [
  LabStatus.TEST_REQUESTED,
  LabStatus.PENDING,
  LabStatus.IN_PROGRESS,
  LabStatus.COMPLETED,
];

const LAB_BADGE: Record<LabStatus, string> = {
  [LabStatus.TEST_REQUESTED]: 'bg-slate-100 text-slate-800 border-slate-200',
  [LabStatus.PENDING]: 'bg-amber-50 text-amber-900 border-amber-200',
  [LabStatus.IN_PROGRESS]: 'bg-sky-50 text-sky-900 border-sky-200',
  [LabStatus.COMPLETED]: 'bg-emerald-50 text-emerald-900 border-emerald-200',
};

export const AdminLabTab: React.FC<AdminLabTabProps> = ({
  role,
  requests,
  onCreateRequest,
  onUpdateStatus,
}) => {
  const canCreate = role === 'super_admin' || role === 'receptionist';
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | LabStatus>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [showForm, setShowForm] = useState(false);
  const [patientName, setPatientName] = useState('');
  const [patientRef, setPatientRef] = useState('');
  const [requestedTest, setRequestedTest] = useState('');
  const [requestDate, setRequestDate] = useState(getIstTodayIso());
  const [notes, setNotes] = useState('');
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return requests.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (q) {
        return (
          r.patientName.toLowerCase().includes(q) ||
          r.requestedTest.toLowerCase().includes(q) ||
          r.patientReference.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [requests, search, statusFilter]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (patientName.trim().length < 2 || requestedTest.trim().length < 2) {
      setFormError('Enter both patient name and requested test.');
      return;
    }
    setCreating(true);
    try {
      await onCreateRequest({
        patientName: patientName.trim(),
        patientReference: patientRef.trim(),
        requestedTest: requestedTest.trim(),
        requestDate,
        notes: notes.trim(),
      });
      setPatientName('');
      setPatientRef('');
      setRequestedTest('');
      setNotes('');
      setShowForm(false);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Failed to create lab request.',
      );
    } finally {
      setCreating(false);
    }
  };

  const handleAdvance = async (req: LaboratoryRequest, nextStatus: LabStatus) => {
    setBusyId(req.id);
    try {
      await onUpdateStatus(req, nextStatus);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="card-soft-depth flex flex-col gap-3 rounded-2xl bg-white p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-ink-muted)]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search patient, test, or reference…"
              className="min-h-[40px] w-full rounded-xl border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] pl-9 pr-3 text-xs sm:text-sm"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | LabStatus)}
            aria-label="Filter laboratory status"
            className="min-h-[40px] rounded-xl border border-[var(--color-border-hairline)] bg-white px-3 text-xs font-medium"
          >
            <option value="all">All Statuses</option>
            {LAB_STAGES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>

        {canCreate && (
          <button
            type="button"
            onClick={() => setShowForm((prev) => !prev)}
            className="btn-tactile-primary inline-flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-semibold sm:text-sm"
          >
            <Plus className="h-4 w-4" />
            {showForm ? 'Hide Form' : 'New Lab Request'}
          </button>
        )}
      </div>

      {showForm && canCreate && (
        <form
          onSubmit={handleSubmit}
          className="card-soft-depth rounded-2xl bg-white p-5 sm:p-6"
        >
          <h3 className="font-display text-lg font-semibold text-[var(--color-ink)]">
            Create Laboratory Request
          </h3>
          {formError && (
            <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              {formError}
            </div>
          )}
          <div className="mt-4 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--color-ink)]">
                Patient Name *
              </label>
              <input
                type="text"
                required
                value={patientName}
                onChange={(e) => setPatientName(e.target.value)}
                className="min-h-[40px] w-full rounded-xl border border-[var(--color-border-hairline)] px-3 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--color-ink)]">
                Booking Ref (Optional)
              </label>
              <input
                type="text"
                value={patientRef}
                onChange={(e) => setPatientRef(e.target.value)}
                placeholder="MC-..."
                className="min-h-[40px] w-full rounded-xl border border-[var(--color-border-hairline)] px-3 font-mono text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--color-ink)]">
                Requested Test *
              </label>
              <input
                type="text"
                required
                value={requestedTest}
                onChange={(e) => setRequestedTest(e.target.value)}
                placeholder="CBC, Blood Sugar, Lipid…"
                className="min-h-[40px] w-full rounded-xl border border-[var(--color-border-hairline)] px-3 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--color-ink)]">
                Request Date
              </label>
              <input
                type="date"
                value={requestDate}
                onChange={(e) => setRequestDate(e.target.value)}
                className="min-h-[40px] w-full rounded-xl border border-[var(--color-border-hairline)] px-3 font-mono text-xs"
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-4">
              <label className="mb-1 block text-xs font-semibold text-[var(--color-ink)]">
                Notes
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Fasting instructions or clinical note…"
                className="min-h-[40px] w-full rounded-xl border border-[var(--color-border-hairline)] px-3 text-sm"
              />
            </div>
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="btn-tactile-secondary min-h-[40px] rounded-xl px-4 text-xs font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating}
              className="btn-tactile-primary min-h-[40px] rounded-xl px-5 text-xs font-semibold disabled:opacity-60"
            >
              {creating ? 'Saving…' : 'Create Request'}
            </button>
          </div>
        </form>
      )}

      {filtered.length === 0 ? (
        <div className="card-soft-depth rounded-2xl bg-white px-6 py-12 text-center">
          <FlaskConical className="mx-auto h-8 w-8 text-[var(--color-ink-muted)]/60" />
          <p className="mt-3 font-display text-lg font-semibold text-[var(--color-ink)]">
            No laboratory requests found
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((req) => {
            const isExpanded = expandedId === req.id;
            const isBusy = busyId === req.id;
            return (
              <div
                key={req.id}
                className="card-soft-depth rounded-2xl bg-white p-4 sm:p-5"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                          LAB_BADGE[req.status]
                        }`}
                      >
                        {req.status}
                      </span>
                      <span className="font-mono text-[11px] text-[var(--color-ink-muted)]">
                        {req.requestDate}
                      </span>
                      {req.patientReference && (
                        <span className="font-mono text-[11px] text-[var(--color-teal-primary)]">
                          Ref: {req.patientReference}
                        </span>
                      )}
                    </div>
                    <h4 className="mt-1.5 font-display text-base font-semibold text-[var(--color-ink)]">
                      {req.requestedTest}
                    </h4>
                    <p className="text-xs text-[var(--color-ink-muted)]">
                      Patient: <strong className="text-[var(--color-ink)]">{req.patientName}</strong>
                      {req.notes ? ` · ${req.notes}` : ''}
                    </p>
                    {req.status === LabStatus.COMPLETED && req.completedAtIso && (
                      <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Completed {formatIstDateTime(req.completedAtIso)} by{' '}
                        {req.completedBy || req.assignedStaffEmail || 'Lab Staff'}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {LAB_STAGES.map((stage) => (
                      <button
                        key={stage}
                        type="button"
                        disabled={isBusy || req.status === stage}
                        onClick={() => handleAdvance(req, stage)}
                        className={`min-h-[34px] rounded-lg border px-2.5 text-[11px] font-semibold transition disabled:opacity-45 ${
                          req.status === stage
                            ? 'border-[var(--color-teal-primary)] bg-[#e6f2f1] text-[var(--color-teal-primary)]'
                            : 'border-[var(--color-border-hairline)] bg-white text-[var(--color-ink-muted)] hover:bg-[var(--color-canvas)] hover:text-[var(--color-ink)]'
                        }`}
                      >
                        {stage}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : req.id)}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-lg px-2 text-[11px] font-semibold text-[var(--color-teal-primary)] hover:bg-[#e6f2f1]"
                    >
                      <History className="h-3.5 w-3.5" />
                      {isExpanded ? (
                        <ChevronUp className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="mt-4 border-t border-[var(--color-border-hairline)] pt-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">
                      Status History (IST)
                    </p>
                    <ul className="mt-2 space-y-1.5">
                      {(req.statusHistory || []).map((entry, idx) => (
                        <li
                          key={`${entry.timestampIso}-${idx}`}
                          className="rounded-lg bg-[var(--color-canvas)] px-3 py-1.5 text-[11px]"
                        >
                          <strong className="text-[var(--color-ink)]">
                            {entry.status}
                          </strong>{' '}
                          <span className="text-[var(--color-ink-muted)]">
                            by {entry.actorName || entry.actorEmail} ·{' '}
                            {formatIstDateTime(entry.timestampIso)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
