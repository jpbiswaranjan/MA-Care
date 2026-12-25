import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarDays, Lock, Plus, RefreshCw, Trash2, Unlock } from 'lucide-react';
import { DoctorProfile } from '../../types/clinic';
import { getIstTodayIso } from '../../lib/timeIst';
import { parseTimeSlotToMinutes } from '../../lib/queueEngine';
import { ConfirmModal } from './ConfirmModal';

interface SlotRecord {
  slotLockId: string;
  doctorId: string;
  date: string;
  timeSlot: string;
  capacity: number;
  bookedCount: number;
  pendingCount: number;
  enabled: boolean;
  status: 'open' | 'booked' | 'full' | 'blocked';
}

interface AdminSchedulesTabProps {
  doctors: DoctorProfile[];
  defaultSlotCapacity: number;
  onFetchSlots: (doctorId: string, date: string) => Promise<SlotRecord[]>;
  onSaveSlot: (params: {
    doctorId: string;
    date: string;
    timeSlot: string;
    capacity: number;
    enabled: boolean;
  }) => Promise<void>;
  onDeleteSlot?: (params: {
    doctorId: string;
    date: string;
    timeSlot: string;
  }) => Promise<void>;
}

export const AdminSchedulesTab: React.FC<AdminSchedulesTabProps> = ({
  doctors,
  defaultSlotCapacity,
  onFetchSlots,
  onSaveSlot,
  onDeleteSlot,
}) => {
  const [doctorId, setDoctorId] = useState<string>(doctors[0]?.id || '');
  const [selectedDate, setSelectedDate] = useState<string>(() => getIstTodayIso());
  const [records, setRecords] = useState<SlotRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [savingSlot, setSavingSlot] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [capacityDrafts, setCapacityDrafts] = useState<Record<string, number>>({});
  const [customSlot, setCustomSlot] = useState('');
  const [customCap, setCustomCap] = useState(defaultSlotCapacity || 1);
  const [deleteTarget, setDeleteTarget] = useState<SlotRecord | null>(null);

  useEffect(() => {
    if (!doctorId && doctors.length > 0) {
      setDoctorId(doctors[0].id);
    }
  }, [doctorId, doctors]);

  const selectedDoctor = useMemo(
    () => doctors.find((d) => d.id === doctorId) || null,
    [doctors, doctorId],
  );

  const loadSlots = useCallback(async () => {
    if (!doctorId || !selectedDate) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const list = await onFetchSlots(doctorId, selectedDate);
      setRecords(list);
      const drafts: Record<string, number> = {};
      list.forEach((r) => {
        drafts[r.timeSlot] = r.capacity;
      });
      setCapacityDrafts(drafts);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to load slot availability.');
    } finally {
      setLoading(false);
    }
  }, [doctorId, selectedDate, onFetchSlots]);

  useEffect(() => {
    void loadSlots();
  }, [loadSlots]);

  const mergedSlots = useMemo(() => {
    const map = new Map<string, SlotRecord>();
    const docDefault = Math.max(
      1,
      Number(selectedDoctor?.defaultSlotCapacity ?? defaultSlotCapacity ?? 1),
    );

    (selectedDoctor?.timeSlots || []).forEach((ts) => {
      map.set(ts, {
        slotLockId: '',
        doctorId,
        date: selectedDate,
        timeSlot: ts,
        capacity: docDefault,
        bookedCount: 0,
        pendingCount: 0,
        enabled: true,
        status: 'open',
      });
    });

    records.forEach((r) => {
      map.set(r.timeSlot, r);
    });

    return Array.from(map.values()).sort(
      (a, b) => parseTimeSlotToMinutes(a.timeSlot) - parseTimeSlotToMinutes(b.timeSlot),
    );
  }, [selectedDoctor, defaultSlotCapacity, doctorId, selectedDate, records]);

  const handleSave = async (timeSlot: string, capacity: number, enabled: boolean) => {
    if (!doctorId || !selectedDate) return;
    setSavingSlot(timeSlot);
    setErrorMsg(null);
    setMessage(null);
    try {
      await onSaveSlot({
        doctorId,
        date: selectedDate,
        timeSlot,
        capacity: Math.max(1, Math.min(50, Math.round(capacity))),
        enabled,
      });
      setMessage(`Updated ${timeSlot}: capacity ${capacity}, ${enabled ? 'Open' : 'Closed'}.`);
      await loadSlots();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save slot setting.');
    } finally {
      setSavingSlot(null);
    }
  };

  const handleAddCustomSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = customSlot.trim().toUpperCase();
    if (!cleaned) return;
    await handleSave(cleaned, customCap, true);
    setCustomSlot('');
  };

  const totals = useMemo(() => {
    return mergedSlots.reduce(
      (acc, s) => {
        if (s.enabled) {
          acc.totalCapacity += s.capacity;
          acc.remaining += Math.max(0, s.capacity - s.bookedCount - s.pendingCount);
        }
        acc.booked += s.bookedCount;
        acc.pending += s.pendingCount;
        return acc;
      },
      { totalCapacity: 0, booked: 0, pending: 0, remaining: 0 },
    );
  }, [mergedSlots]);

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-[var(--color-border-hairline)] bg-white p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-lg font-semibold text-[var(--color-ink)]">
              Date &amp; Slot Capacity Manager
            </h2>
            <p className="mt-0.5 text-xs text-[var(--color-ink-muted)]">
              Configure per-slot patient capacity (e.g., 3 patients at 05:00 PM), close full slots, reopen slots, or add custom timings for a specific date.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadSlots()}
            disabled={loading}
            className="btn-tactile-secondary inline-flex min-h-[38px] w-fit items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="block text-xs font-medium text-[var(--color-ink)]">
            Doctor
            <select
              value={doctorId}
              onChange={(e) => setDoctorId(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] px-3 py-2.5 text-sm focus:border-[var(--color-teal-primary)] focus:bg-white focus:outline-none"
            >
              {doctors.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.fullName} — {d.specialization}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs font-medium text-[var(--color-ink)]">
            Date (IST)
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] px-3 py-2.5 text-sm focus:border-[var(--color-teal-primary)] focus:bg-white focus:outline-none"
            />
          </label>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-xl bg-[var(--color-canvas)] p-3">
            <p className="text-[11px] font-medium text-[var(--color-ink-muted)]">Open Capacity</p>
            <p className="mt-0.5 font-display text-xl font-bold text-[var(--color-ink)]">
              {totals.totalCapacity}
            </p>
          </div>
          <div className="rounded-xl bg-emerald-50 p-3">
            <p className="text-[11px] font-medium text-emerald-800">Confirmed Booked</p>
            <p className="mt-0.5 font-display text-xl font-bold text-emerald-900">
              {totals.booked}
            </p>
          </div>
          <div className="rounded-xl bg-amber-50 p-3">
            <p className="text-[11px] font-medium text-amber-800">Pending Hold</p>
            <p className="mt-0.5 font-display text-xl font-bold text-amber-900">
              {totals.pending}
            </p>
          </div>
          <div className="rounded-xl bg-[#e6f2f1] p-3">
            <p className="text-[11px] font-medium text-[var(--color-teal-primary)]">Remaining</p>
            <p className="mt-0.5 font-display text-xl font-bold text-[var(--color-teal-primary)]">
              {totals.remaining}
            </p>
          </div>
        </div>
      </div>

      {message && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
          {message}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-800">
          {errorMsg}
        </div>
      )}

      {/* Add Custom Time Slot Override */}
      <form
        onSubmit={handleAddCustomSlot}
        className="rounded-2xl border border-[var(--color-border-hairline)] bg-white p-4 sm:p-5"
      >
        <h3 className="font-display text-sm font-semibold text-[var(--color-ink)]">
          Add Extra Time Slot for {selectedDate}
        </h3>
        <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end">
          <label className="flex-1 text-xs font-medium text-[var(--color-ink)]">
            Time Slot Label
            <input
              type="text"
              value={customSlot}
              onChange={(e) => setCustomSlot(e.target.value)}
              placeholder="e.g., 05:00 PM"
              className="mt-1 w-full rounded-xl border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] px-3 py-2 text-sm focus:border-[var(--color-teal-primary)] focus:bg-white focus:outline-none"
            />
          </label>
          <label className="w-full sm:w-32 text-xs font-medium text-[var(--color-ink)]">
            Capacity
            <input
              type="number"
              min={1}
              max={50}
              value={customCap}
              onChange={(e) => setCustomCap(Math.max(1, Number(e.target.value) || 1))}
              className="mt-1 w-full rounded-xl border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] px-3 py-2 text-sm focus:border-[var(--color-teal-primary)] focus:bg-white focus:outline-none"
            />
          </label>
          <button
            type="submit"
            disabled={!customSlot.trim() || Boolean(savingSlot)}
            className="btn-tactile-primary inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            Add Slot
          </button>
        </div>
      </form>

      {/* Slot Table */}
      <div className="rounded-2xl border border-[var(--color-border-hairline)] bg-white p-4 sm:p-5">
        <div className="flex items-center gap-2 mb-3">
          <CalendarDays className="h-4 w-4 text-[var(--color-teal-primary)]" />
          <h3 className="font-display text-sm font-semibold text-[var(--color-ink)]">
            Configured Slots ({mergedSlots.length})
          </h3>
        </div>

        {mergedSlots.length === 0 ? (
          <p className="py-8 text-center text-xs text-[var(--color-ink-muted)]">
            No time slots defined for this doctor yet. Add a slot above or configure defaults in Doctors &amp; Schedules.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[660px] text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--color-border-hairline)] text-[var(--color-ink-muted)]">
                  <th className="py-2.5 pr-3 font-medium">Time Slot</th>
                  <th className="py-2.5 pr-3 font-medium">Status</th>
                  <th className="py-2.5 pr-3 font-medium">Occupancy</th>
                  <th className="py-2.5 pr-3 font-medium">Capacity</th>
                  <th className="py-2.5 text-right font-medium">Controls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border-hairline)]">
                {mergedSlots.map((slot) => {
                  const used = slot.bookedCount + slot.pendingCount;
                  const remaining = Math.max(0, slot.capacity - used);
                  const draftCap = capacityDrafts[slot.timeSlot] ?? slot.capacity;
                  const isBusy = savingSlot === slot.timeSlot;

                  return (
                    <tr key={slot.timeSlot}>
                      <td className="py-3 pr-3 font-mono text-sm font-semibold text-[var(--color-ink)]">
                        {slot.timeSlot}
                      </td>
                      <td className="py-3 pr-3">
                        {!slot.enabled ? (
                          <span className="inline-flex rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                            Closed
                          </span>
                        ) : remaining === 0 ? (
                          <span className="inline-flex rounded-md bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-700 border border-red-200">
                            Full
                          </span>
                        ) : (
                          <span className="inline-flex rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 border border-emerald-200">
                            Open
                          </span>
                        )}
                      </td>
                      <td className="py-3 pr-3 text-[var(--color-ink)]">
                        <span className="font-semibold">
                          Booked: {slot.bookedCount}/{slot.capacity}
                        </span>
                        {slot.pendingCount > 0 && (
                          <span className="ml-2 text-amber-700">
                            ({slot.pendingCount} pending)
                          </span>
                        )}
                        <span className="ml-2 text-[var(--color-ink-muted)]">
                          · Remaining: {slot.enabled ? remaining : 0}
                        </span>
                      </td>
                      <td className="py-3 pr-3">
                        <input
                          type="number"
                          min={1}
                          max={50}
                          value={draftCap}
                          onChange={(e) =>
                            setCapacityDrafts((prev) => ({
                              ...prev,
                              [slot.timeSlot]: Math.max(1, Number(e.target.value) || 1),
                            }))
                          }
                          className="w-20 rounded-lg border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] px-2 py-1 text-xs font-semibold focus:border-[var(--color-teal-primary)] focus:bg-white focus:outline-none"
                        />
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleSave(slot.timeSlot, draftCap, slot.enabled)}
                            className="rounded-lg border border-[var(--color-border-hairline)] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[var(--color-teal-primary)] hover:bg-[#e6f2f1] disabled:opacity-50"
                          >
                            Save Cap
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleSave(slot.timeSlot, draftCap, !slot.enabled)}
                            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold disabled:opacity-50 ${
                              slot.enabled
                                ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                                : 'bg-emerald-600 text-white hover:bg-emerald-700'
                            }`}
                          >
                            {slot.enabled ? (
                              <>
                                <Lock className="h-3 w-3" />
                                Close
                              </>
                            ) : (
                              <>
                                <Unlock className="h-3 w-3" />
                                Reopen
                              </>
                            )}
                          </button>
                          {onDeleteSlot && slot.slotLockId && slot.bookedCount === 0 && slot.pendingCount === 0 && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setDeleteTarget(slot)}
                              aria-label={`Delete unused slot ${slot.timeSlot}`}
                              className="inline-flex items-center rounded-lg border border-rose-200 bg-rose-50 px-2 py-1.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete unused slot override?"
        description={
          deleteTarget
            ? `Remove the custom date override for ${deleteTarget.date} at ${deleteTarget.timeSlot}? Only unused slots with zero bookings or pending requests can be deleted.`
            : ''
        }
        confirmLabel="Delete Slot"
        variant="danger"
        busy={Boolean(savingSlot)}
        onConfirm={async () => {
          if (!deleteTarget || !onDeleteSlot) return;
          setSavingSlot(deleteTarget.timeSlot);
          setErrorMsg(null);
          try {
            await onDeleteSlot({
              doctorId: deleteTarget.doctorId,
              date: deleteTarget.date,
              timeSlot: deleteTarget.timeSlot,
            });
            setMessage(`Deleted unused override for ${deleteTarget.timeSlot}.`);
            setDeleteTarget(null);
            await loadSlots();
          } catch (err) {
            setErrorMsg(err instanceof Error ? err.message : 'Failed to delete slot override.');
            setDeleteTarget(null);
          } finally {
            setSavingSlot(null);
          }
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
