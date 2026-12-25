import React, { useMemo, useState } from 'react';
import { History, ShieldCheck, Trash2, UserPlus } from 'lucide-react';
import { ActivityLogRecord, DoctorProfile, StaffMember, StaffRole } from '../../types/clinic';
import { PRIMARY_SUPER_ADMIN_EMAIL } from '../../lib/adminService';
import { formatIstDateTime } from '../../lib/timeIst';
import { ConfirmModal } from './ConfirmModal';

interface AdminStaffTabProps {
  staff: StaffMember[];
  doctors?: DoctorProfile[];
  activityLogs?: ActivityLogRecord[];
  onSaveStaff: (member: StaffMember, previous?: StaffMember | null) => Promise<void>;
  onDeleteStaff: (email: string) => Promise<void>;
}

const ROLE_LABELS: Record<StaffRole, string> = {
  super_admin: 'Super Admin',
  receptionist: 'Receptionist',
  lab_staff: 'Laboratory Technician',
  doctor: 'Doctor',
};

export const AdminStaffTab: React.FC<AdminStaffTabProps> = ({
  staff,
  doctors = [],
  activityLogs = [],
  onSaveStaff,
  onDeleteStaff,
}) => {
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState<StaffRole>('receptionist');
  const [linkedDoctorId, setLinkedDoctorId] = useState('');
  const [statusNote, setStatusNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<string | null>(null);
  const [revoking, setRevoking] = useState(false);

  const staffAuditTrail = useMemo(
    () => activityLogs.filter((l) => l.entityType === 'staff').slice(0, 12),
    [activityLogs],
  );

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleaned = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned)) {
      setError('Enter a valid Google / Gmail email address.');
      return;
    }
    if (cleaned === PRIMARY_SUPER_ADMIN_EMAIL.toLowerCase()) {
      setError('The primary Super Admin owner account is already protected.');
      return;
    }
    if (role === 'doctor' && !linkedDoctorId) {
      setError('Please select which Doctor profile to link with this Gmail account.');
      return;
    }
    setSaving(true);
    try {
      const existing = staff.find((m) => m.email.toLowerCase() === cleaned) || null;
      await onSaveStaff(
        {
          email: cleaned,
          displayName: displayName.trim() || cleaned.split('@')[0],
          role,
          active: true,
          linkedDoctorId: role === 'doctor' ? linkedDoctorId : '',
          statusNote: statusNote.trim(),
        },
        existing,
      );
      setEmail('');
      setDisplayName('');
      setLinkedDoctorId('');
      setStatusNote('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to invite staff account.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmRevoke = async () => {
    if (!revokeTarget) return;
    setRevoking(true);
    try {
      await onDeleteStaff(revokeTarget);
      setRevokeTarget(null);
    } finally {
      setRevoking(false);
    }
  };

  return (
    <div className="space-y-5">
      <form onSubmit={handleAdd} className="admin-glass-surface rounded-2xl p-5 sm:p-6">
        <h3 className="font-display text-lg font-semibold text-slate-100">
          Invite Staff Gmail Account
        </h3>
        <p className="mt-0.5 text-xs text-slate-400">
          Invite-only Google Sign-In access — zero passwords are stored. Every action is logged against the signed-in Gmail identity.
        </p>

        {error && (
          <div className="mt-3 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
            {error}
          </div>
        )}

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-12">
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="staff@gmail.com"
            className="admin-dark-input min-h-[42px] rounded-xl px-3 text-sm sm:col-span-4"
          />
          <input
            type="text"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="Full Name"
            className="admin-dark-input min-h-[42px] rounded-xl px-3 text-sm sm:col-span-3"
          />
          <select
            value={role}
            onChange={(e) => {
              const next = e.target.value as StaffRole;
              setRole(next);
              if (next !== 'doctor') setLinkedDoctorId('');
            }}
            aria-label="Assign staff role"
            className="admin-dark-input min-h-[42px] rounded-xl px-3 text-sm sm:col-span-3"
          >
            <option value="receptionist">Receptionist</option>
            <option value="doctor">Doctor</option>
            <option value="lab_staff">Laboratory Technician</option>
            <option value="super_admin">Super Admin</option>
          </select>
          <button
            type="submit"
            disabled={saving}
            className="btn-tactile-primary inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-semibold sm:col-span-2 disabled:opacity-60"
          >
            <UserPlus className="h-4 w-4" />
            {saving ? 'Saving…' : 'Invite'}
          </button>
        </div>

        {role === 'doctor' && (
          <div className="mt-3 rounded-xl border border-teal-500/30 bg-teal-500/8 p-3">
            <label className="mb-1.5 block text-xs font-semibold text-teal-200">
              Link to Doctor Profile *
            </label>
            <select
              value={linkedDoctorId}
              onChange={(e) => setLinkedDoctorId(e.target.value)}
              aria-label="Link Gmail account to doctor profile"
              className="admin-dark-input min-h-[40px] w-full rounded-xl px-3 text-xs sm:text-sm"
            >
              <option value="">Choose doctor profile…</option>
              {doctors.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.fullName} — {d.specialization}
                </option>
              ))}
            </select>
            <p className="mt-1 text-[11px] text-slate-400">
              This private link stays inside staff access controls so the doctor only sees their own assigned patients.
            </p>
          </div>
        )}

        <input
          type="text"
          value={statusNote}
          onChange={(e) => setStatusNote(e.target.value)}
          placeholder="Optional note (e.g., Morning desk shift or Lab analyzer team)"
          className="admin-dark-input mt-3 min-h-[38px] w-full rounded-xl px-3 text-xs"
        />
      </form>

      <div className="admin-glass-surface overflow-hidden rounded-2xl">
        <div className="border-b border-slate-700/50 px-5 py-4">
          <h4 className="font-display text-base font-semibold text-slate-100">
            Authorized Staff Directory ({staff.length + 1})
          </h4>
        </div>
        <div className="divide-y divide-slate-700/40">
          {/* Primary Owner */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-teal-500/8 px-5 py-4">
            <div className="flex items-center gap-3">
              <ShieldCheck className="h-5 w-5 text-teal-400" />
              <div>
                <p className="text-sm font-semibold text-slate-100">
                  Primary Clinic Owner
                </p>
                <p className="font-mono text-xs text-slate-400">
                  {PRIMARY_SUPER_ADMIN_EMAIL}
                </p>
              </div>
            </div>
            <span className="rounded-md border border-teal-500/35 bg-teal-500/15 px-2.5 py-1 text-xs font-semibold text-teal-200">
              Super Admin (Protected)
            </span>
          </div>

          {staff.length === 0 ? (
            <p className="px-5 py-6 text-xs text-slate-400">
              No additional staff accounts have been invited yet.
            </p>
          ) : (
            staff.map((member) => (
              <div
                key={member.email}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-100">
                    {member.displayName}
                  </p>
                  <p className="font-mono text-xs text-slate-400">{member.email}</p>
                  {member.role === 'doctor' && (
                    <p className="mt-0.5 text-[11px] font-medium text-teal-300">
                      Linked doctor:{' '}
                      {doctors.find((d) => d.id === member.linkedDoctorId)?.fullName ||
                        (member.linkedDoctorId ? 'Assigned' : 'Not linked yet')}
                    </p>
                  )}
                  {member.statusNote && (
                    <p className="mt-0.5 text-[11px] text-slate-500">{member.statusNote}</p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label={`Change role for ${member.email}`}
                    value={member.role}
                    onChange={(e) =>
                      void onSaveStaff(
                        { ...member, role: e.target.value as StaffRole },
                        member,
                      )
                    }
                    className="admin-dark-input min-h-[34px] rounded-lg px-2.5 text-xs font-medium"
                  >
                    <option value="receptionist">{ROLE_LABELS.receptionist}</option>
                    <option value="doctor">{ROLE_LABELS.doctor}</option>
                    <option value="lab_staff">{ROLE_LABELS.lab_staff}</option>
                    <option value="super_admin">{ROLE_LABELS.super_admin}</option>
                  </select>
                  {member.role === 'doctor' && (
                    <select
                      aria-label={`Link doctor profile for ${member.email}`}
                      value={member.linkedDoctorId || ''}
                      onChange={(e) =>
                        void onSaveStaff(
                          { ...member, linkedDoctorId: e.target.value },
                          member,
                        )
                      }
                      className="admin-dark-input min-h-[34px] rounded-lg px-2.5 text-xs font-medium"
                    >
                      <option value="">Link doctor…</option>
                      {doctors.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.fullName}
                        </option>
                      ))}
                    </select>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      void onSaveStaff({ ...member, active: !member.active }, member)
                    }
                    className={`min-h-[34px] rounded-lg border px-2.5 text-[11px] font-semibold transition ${
                      member.active
                        ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                        : 'border-amber-500/40 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25'
                    }`}
                  >
                    {member.active ? 'Active' : 'Deactivated'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setRevokeTarget(member.email)}
                    className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-lg border border-rose-500/35 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20"
                    aria-label={`Revoke ${member.email}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Immutable Staff Access Audit Trail */}
      {staffAuditTrail.length > 0 && (
        <div className="admin-glass-surface overflow-hidden rounded-2xl">
          <div className="flex items-center gap-2 border-b border-slate-700/50 px-5 py-3.5">
            <History className="h-4 w-4 text-teal-400" />
            <h4 className="text-sm font-semibold text-slate-100">
              Recent Staff Access Changes
            </h4>
          </div>
          <div className="divide-y divide-slate-700/40">
            {staffAuditTrail.map((log) => (
              <div
                key={log.id}
                className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-xs"
              >
                <div>
                  <p className="font-semibold text-slate-200">{log.action}</p>
                  <p className="text-slate-400">{log.summary}</p>
                </div>
                <div className="text-right font-mono text-[11px] text-slate-400">
                  <p>{formatIstDateTime(log.timestampIso || log.createdAtMs)}</p>
                  <p className="text-slate-500">by {log.actorEmail}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(revokeTarget)}
        title="Revoke staff access?"
        description={`Remove "${revokeTarget || ''}" from MA Care Polyclinic's invite-only directory? They will immediately lose dashboard access.`}
        confirmLabel="Revoke Access"
        variant="danger"
        busy={revoking}
        onConfirm={handleConfirmRevoke}
        onCancel={() => setRevokeTarget(null)}
      />
    </div>
  );
};
