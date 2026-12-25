import React, { useState } from 'react';
import { FlaskConical, Plus, Trash2, Edit3, CheckCircle2, XCircle } from 'lucide-react';
import { CLINIC_TIME_SLOTS, DEFAULT_DIAGNOSTIC_SERVICES } from '../../data/clinicDefaults';
import { DiagnosticService } from '../../types/clinic';
import { ConfirmModal } from './ConfirmModal';

interface AdminDiagnosticServicesTabProps {
  services: DiagnosticService[];
  onSaveService: (service: DiagnosticService) => Promise<void>;
  onDeleteService: (service: DiagnosticService) => Promise<void>;
}

const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const CATEGORY_SUGGESTIONS = [
  'Ultrasound / USG',
  'Blood Tests',
  'Urine Tests',
  'X-Ray',
  'ECG',
  'Other',
];

export const AdminDiagnosticServicesTab: React.FC<AdminDiagnosticServicesTabProps> = ({
  services,
  onSaveService,
  onDeleteService,
}) => {
  const [editing, setEditing] = useState<DiagnosticService | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DiagnosticService | null>(null);
  const [seeding, setSeeding] = useState(false);

  const openNew = () => {
    setError(null);
    setEditing({
      id: '',
      category: 'Blood Tests',
      name: '',
      description: '',
      availableWeekdays: [1, 2, 3, 4, 5, 6],
      timeSlots: ['09:00 AM', '09:30 AM', '10:00 AM', '10:30 AM', '11:00 AM'],
      defaultSlotCapacity: 2,
      isPlaceholder: false,
      active: true,
      sortOrder: services.length + 1,
    });
  };

  const handleSeedDefaults = async () => {
    setSeeding(true);
    setError(null);
    try {
      for (const item of DEFAULT_DIAGNOSTIC_SERVICES) {
        await onSaveService(item);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load default categories.');
    } finally {
      setSeeding(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    if (editing.category.trim().length < 2) {
      setError('Enter a valid category (e.g. Blood Tests).');
      return;
    }
    if (editing.name.trim().length < 2) {
      setError('Enter a valid test or service name.');
      return;
    }
    if (editing.timeSlots.length === 0) {
      setError('Select at least one available time slot.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSaveService({
        ...editing,
        category: editing.category.trim(),
        name: editing.name.trim(),
        description: editing.description.trim(),
      });
      setEditing(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save diagnostic service.');
    } finally {
      setSaving(false);
    }
  };

  const toggleWeekday = (day: number) => {
    if (!editing) return;
    const current = editing.availableWeekdays || [];
    const next = current.includes(day)
      ? current.filter((d) => d !== day)
      : [...current, day].sort((a, b) => a - b);
    setEditing({ ...editing, availableWeekdays: next });
  };

  const toggleSlot = (slot: string) => {
    if (!editing) return;
    const next = editing.timeSlots.includes(slot)
      ? editing.timeSlots.filter((s) => s !== slot)
      : [...editing.timeSlots, slot];
    setEditing({ ...editing, timeSlots: next });
  };

  return (
    <div className="space-y-5">
      <div className="card-soft-depth rounded-2xl bg-white p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-lg font-semibold text-[var(--color-ink)] flex items-center gap-2">
              <FlaskConical className="h-5 w-5 text-[var(--color-teal-primary)]" />
              Diagnostic &amp; Lab Booking Services
            </h2>
            <p className="mt-1 text-xs text-[var(--color-ink-muted)]">
              Control which laboratory &amp; diagnostic tests appear in the patient booking form. Only enable services actually offered by Ma Care.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {services.length === 0 && (
              <button
                type="button"
                disabled={seeding}
                onClick={handleSeedDefaults}
                className="btn-tactile-secondary min-h-[40px] rounded-xl px-4 text-xs font-semibold"
              >
                {seeding ? 'Loading…' : 'Load Editable Placeholders'}
              </button>
            )}
            <button
              type="button"
              onClick={openNew}
              className="btn-tactile-primary inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-4 text-xs font-semibold"
            >
              <Plus className="h-4 w-4" />
              Add Test / Service
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800">
          {error}
        </div>
      )}

      {editing && (
        <form onSubmit={handleSave} className="card-soft-depth rounded-2xl bg-white p-5 space-y-4 border border-[var(--color-teal-primary)]/30">
          <h3 className="font-display text-base font-semibold text-[var(--color-ink)]">
            {editing.id ? 'Edit Diagnostic Service' : 'Add Diagnostic Service'}
          </h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink)]">
                Category *
              </label>
              <input
                list="diag-cat-list"
                type="text"
                value={editing.category}
                onChange={(e) => setEditing({ ...editing, category: e.target.value })}
                className="mt-1 h-10 w-full rounded-xl border border-[var(--color-border-hairline)] px-3 text-sm"
                placeholder="e.g. Blood Tests"
              />
              <datalist id="diag-cat-list">
                {CATEGORY_SUGGESTIONS.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink)]">
                Test / Service Name *
              </label>
              <input
                type="text"
                value={editing.name}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                className="mt-1 h-10 w-full rounded-xl border border-[var(--color-border-hairline)] px-3 text-sm"
                placeholder="e.g. Complete Blood Count (CBC)"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[var(--color-ink)]">
                Description / Preparation Note
              </label>
              <input
                type="text"
                value={editing.description}
                onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                className="mt-1 h-10 w-full rounded-xl border border-[var(--color-border-hairline)] px-3 text-sm"
                placeholder="Optional note visible to clinic staff"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink)]">
                Patients per Slot (Capacity)
              </label>
              <input
                type="number"
                min={1}
                max={50}
                value={editing.defaultSlotCapacity}
                onChange={(e) =>
                  setEditing({
                    ...editing,
                    defaultSlotCapacity: Math.max(1, Math.min(50, Number(e.target.value) || 1)),
                  })
                }
                className="mt-1 h-10 w-full rounded-xl border border-[var(--color-border-hairline)] px-3 text-sm font-mono"
              />
            </div>
            <div className="flex items-end gap-5 pb-1">
              <label className="flex items-center gap-2 text-xs font-medium text-[var(--color-ink)]">
                <input
                  type="checkbox"
                  checked={editing.active}
                  onChange={(e) => setEditing({ ...editing, active: e.target.checked })}
                />
                Visible in Booking Form
              </label>
              <label className="flex items-center gap-2 text-xs font-medium text-[var(--color-ink)]">
                <input
                  type="checkbox"
                  checked={Boolean(editing.isPlaceholder)}
                  onChange={(e) => setEditing({ ...editing, isPlaceholder: e.target.checked })}
                />
                Placeholder Notice
              </label>
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold text-[var(--color-ink)] mb-1.5">Available Days</p>
            <div className="flex flex-wrap gap-1.5">
              {WEEKDAY_LABELS.map((label, idx) => {
                const selected = (editing.availableWeekdays || []).includes(idx);
                return (
                  <button
                    key={label}
                    type="button"
                    onClick={() => toggleWeekday(idx)}
                    className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${
                      selected
                        ? 'border-[var(--color-teal-primary)] bg-[#e6f2f1] text-[var(--color-teal-primary)]'
                        : 'border-[var(--color-border-hairline)] bg-[var(--color-canvas)] text-[var(--color-ink-muted)]'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold text-[var(--color-ink)] mb-1.5">Available Time Slots</p>
            <div className="flex flex-wrap gap-1.5">
              {CLINIC_TIME_SLOTS.map((slot) => {
                const selected = editing.timeSlots.includes(slot);
                return (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => toggleSlot(slot)}
                    className={`rounded-lg border px-2.5 py-1.5 font-mono text-[11px] font-semibold ${
                      selected
                        ? 'border-[var(--color-teal-primary)] bg-[#e6f2f1] text-[var(--color-teal-primary)]'
                        : 'border-[var(--color-border-hairline)] bg-[var(--color-canvas)] text-[var(--color-ink-muted)]'
                    }`}
                  >
                    {slot}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="btn-tactile-secondary min-h-[40px] rounded-xl px-4 text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="btn-tactile-primary min-h-[40px] rounded-xl px-5 text-xs font-semibold disabled:opacity-60"
            >
              {saving ? 'Saving…' : 'Save Service'}
            </button>
          </div>
        </form>
      )}

      {services.length === 0 ? (
        <div className="rounded-2xl border border-[var(--color-border-hairline)] bg-white px-6 py-10 text-center">
          <p className="text-sm font-semibold text-[var(--color-ink)]">
            No custom diagnostic services saved yet
          </p>
          <p className="mt-1 text-xs text-[var(--color-ink-muted)]">
            The public booking form currently displays the default editable placeholder categories. Load them above to customize or add your verified lab services.
          </p>
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {services.map((svc) => (
            <div
              key={svc.id}
              className="rounded-2xl border border-[var(--color-border-hairline)] bg-white p-4 flex flex-col justify-between gap-3"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md bg-[#e6f2f1] px-2 py-0.5 text-[11px] font-semibold text-[var(--color-teal-primary)]">
                    {svc.category}
                  </span>
                  {svc.active ? (
                    <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                      <CheckCircle2 className="h-3 w-3" /> Active
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                      <XCircle className="h-3 w-3" /> Hidden
                    </span>
                  )}
                  {svc.isPlaceholder && (
                    <span className="rounded-md bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800 border border-amber-200">
                      Editable Placeholder
                    </span>
                  )}
                </div>
                <h3 className="mt-2 font-display text-sm font-semibold text-[var(--color-ink)]">
                  {svc.name}
                </h3>
                {svc.description && (
                  <p className="mt-1 text-xs text-[var(--color-ink-muted)]">{svc.description}</p>
                )}
                <p className="mt-2 text-[11px] text-[var(--color-ink-muted)]">
                  Capacity: <strong>{svc.defaultSlotCapacity}</strong> per slot ·{' '}
                  {svc.timeSlots.length} slot(s)
                </p>
              </div>
              <div className="flex items-center justify-end gap-2 border-t border-[var(--color-border-hairline)] pt-2.5">
                <button
                  type="button"
                  onClick={() => setEditing(svc)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--color-border-hairline)] px-2.5 py-1.5 text-xs font-semibold text-[var(--color-ink)] hover:bg-[var(--color-canvas)]"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(svc)}
                  className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Remove Diagnostic Service?"
        description={
          deleteTarget
            ? `Remove "${deleteTarget.name}" (${deleteTarget.category}) from the booking catalog? Existing appointments remain safely preserved.`
            : ''
        }
        confirmLabel="Remove"
        onConfirm={async () => {
          if (deleteTarget) {
            await onDeleteService(deleteTarget);
            setDeleteTarget(null);
          }
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
