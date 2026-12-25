import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, FlaskConical, Phone, Search, Users } from 'lucide-react';
import { AppointmentRecord, LaboratoryRequest } from '../../types/clinic';

interface AdminPatientsTabProps {
  appointments: AppointmentRecord[];
  labRequests: LaboratoryRequest[];
  initialSearch?: string;
}

interface PatientSummary {
  key: string;
  patientName: string;
  mobileNumber: string;
  age?: number;
  gender?: string;
  lastVisitDate: string;
  appointments: AppointmentRecord[];
  labRequests: LaboratoryRequest[];
}

export const AdminPatientsTab: React.FC<AdminPatientsTabProps> = ({
  appointments,
  labRequests,
  initialSearch = '',
}) => {
  const [search, setSearch] = useState(initialSearch);
  const [expandedKey, setExpandedKey] = useState<string | null>(null);

  const directory = useMemo<PatientSummary[]>(() => {
    const map = new Map<string, PatientSummary>();

    const normalizePhone = (phone: string) => phone.replace(/\D/g, '').slice(-10);

    for (const apt of appointments) {
      const phoneKey = normalizePhone(apt.mobileNumber || '');
      const key = phoneKey || `name:${apt.patientName.trim().toLowerCase()}`;
      const existing = map.get(key);
      if (existing) {
        existing.appointments.push(apt);
        if (apt.date > existing.lastVisitDate) {
          existing.lastVisitDate = apt.date;
          existing.patientName = apt.patientName;
        }
        if (apt.age && !existing.age) existing.age = apt.age;
        if (apt.gender && !existing.gender) existing.gender = apt.gender;
      } else {
        map.set(key, {
          key,
          patientName: apt.patientName,
          mobileNumber: apt.mobileNumber,
          age: apt.age,
          gender: apt.gender,
          lastVisitDate: apt.date,
          appointments: [apt],
          labRequests: [],
        });
      }
    }

    // Match lab requests by booking reference or normalized patient name
    for (const lab of labRequests) {
      const refOwner = lab.patientReference
        ? Array.from(map.values()).find((p) =>
            p.appointments.some((a) => a.referenceId === lab.patientReference),
          )
        : undefined;
      const target =
        refOwner ||
        Array.from(map.values()).find(
          (p) => p.patientName.trim().toLowerCase() === lab.patientName.trim().toLowerCase(),
        );
      if (target) {
        target.labRequests.push(lab);
        if (lab.requestDate > target.lastVisitDate) {
          target.lastVisitDate = lab.requestDate;
        }
      } else {
        const key = `lab:${lab.patientName.trim().toLowerCase()}`;
        const existing = map.get(key);
        if (existing) {
          existing.labRequests.push(lab);
        } else {
          map.set(key, {
            key,
            patientName: lab.patientName,
            mobileNumber: '—',
            lastVisitDate: lab.requestDate,
            appointments: [],
            labRequests: [lab],
          });
        }
      }
    }

    return Array.from(map.values()).sort((a, b) =>
      b.lastVisitDate.localeCompare(a.lastVisitDate),
    );
  }, [appointments, labRequests]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return directory;
    return directory.filter(
      (p) =>
        p.patientName.toLowerCase().includes(q) ||
        p.mobileNumber.toLowerCase().includes(q) ||
        p.appointments.some((a) => a.referenceId.toLowerCase().includes(q)) ||
        p.labRequests.some((l) => l.requestedTest.toLowerCase().includes(q)),
    );
  }, [directory, search]);

  return (
    <div className="space-y-4">
      <div className="admin-glass-surface flex flex-col gap-3 rounded-2xl p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-100">
            Patients Directory
          </h2>
          <p className="text-xs text-slate-400">
            Unified view derived live from stored appointments and laboratory records — zero duplicate patient databases.
          </p>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, phone, ref, or test…"
            className="admin-dark-input min-h-[40px] w-full rounded-xl pl-9 pr-3 text-xs"
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="admin-glass-card rounded-2xl p-4">
          <p className="text-[11px] uppercase tracking-wider text-slate-400">Unique Patients</p>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-teal-300">
            {directory.length}
          </p>
        </div>
        <div className="admin-glass-card rounded-2xl p-4">
          <p className="text-[11px] uppercase tracking-wider text-slate-400">Returning Patients</p>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-cyan-300">
            {directory.filter((p) => p.appointments.length + p.labRequests.length > 1).length}
          </p>
        </div>
        <div className="admin-glass-card col-span-2 rounded-2xl p-4 sm:col-span-1">
          <p className="text-[11px] uppercase tracking-wider text-slate-400">Linked Lab Patients</p>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-emerald-300">
            {directory.filter((p) => p.labRequests.length > 0).length}
          </p>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="admin-glass-surface rounded-2xl px-6 py-12 text-center">
          <Users className="mx-auto h-8 w-8 text-slate-500" />
          <p className="mt-3 font-display text-lg font-semibold text-slate-200">
            No matching patients
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((patient) => {
            const expanded = expandedKey === patient.key;
            return (
              <div
                key={patient.key}
                className="admin-glass-surface overflow-hidden rounded-2xl"
              >
                <button
                  type="button"
                  onClick={() => setExpandedKey(expanded ? null : patient.key)}
                  className="flex w-full flex-wrap items-center justify-between gap-3 px-5 py-4 text-left transition hover:bg-slate-800/40"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-100">
                      {patient.patientName}
                    </p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-3 text-xs text-slate-400">
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                        <Phone className="h-3 w-3 text-teal-400" />
                        {patient.mobileNumber}
                      </span>
                      {patient.age ? <span>Age {patient.age}</span> : null}
                      {patient.gender ? <span>{patient.gender}</span> : null}
                      <span>Last visit: {patient.lastVisitDate}</span>
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="text-right font-mono text-xs tabular-nums">
                      <p className="text-slate-200">
                        {patient.appointments.length} appt{patient.appointments.length === 1 ? '' : 's'}
                      </p>
                      {patient.labRequests.length > 0 && (
                        <p className="inline-flex items-center gap-1 text-[11px] text-cyan-300">
                          <FlaskConical className="h-3 w-3" />
                          {patient.labRequests.length} lab
                        </p>
                      )}
                    </div>
                    {expanded ? (
                      <ChevronUp className="h-4 w-4 text-slate-400" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-slate-400" />
                    )}
                  </div>
                </button>

                {expanded && (
                  <div className="space-y-4 border-t border-slate-700/50 bg-[#0d131b]/70 px-5 py-4">
                    {patient.appointments.length > 0 && (
                      <div>
                        <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                          Appointment History
                        </p>
                        <div className="space-y-1.5">
                          {patient.appointments.map((apt) => (
                            <div
                              key={apt.referenceId}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-700/50 bg-[#161e29] px-3.5 py-2.5 text-xs"
                            >
                              <div>
                                <span className="font-mono font-bold text-teal-300">
                                  {apt.tokenDisplay || '—'}
                                </span>{' '}
                                <span className="text-slate-200">
                                  {apt.bookingCategory === 'LAB'
                                    ? apt.testName || 'Diagnostic Test'
                                    : apt.doctorName}
                                </span>{' '}
                                <span className="font-mono text-[11px] text-slate-400">
                                  ({apt.referenceId})
                                </span>
                              </div>
                              <div className="flex items-center gap-3 text-[11px] text-slate-300">
                                <span className="font-mono">{apt.date} · {apt.timeSlot}</span>
                                <span className="rounded bg-slate-800 px-2 py-0.5 font-semibold text-teal-200">
                                  {apt.status}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {patient.labRequests.length > 0 && (
                      <div>
                        <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                          Laboratory Requests
                        </p>
                        <div className="space-y-1.5">
                          {patient.labRequests.map((lab) => (
                            <div
                              key={lab.id}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-700/50 bg-[#161e29] px-3.5 py-2.5 text-xs"
                            >
                              <span className="text-slate-200">{lab.requestedTest}</span>
                              <div className="flex items-center gap-3 text-[11px]">
                                <span className="font-mono text-slate-400">{lab.requestDate}</span>
                                <span className="rounded bg-cyan-500/15 px-2 py-0.5 font-semibold text-cyan-200">
                                  {lab.status}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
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
