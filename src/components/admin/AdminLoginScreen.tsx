import React from 'react';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  FlaskConical,
  LogOut,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  UserCheck,
} from 'lucide-react';
import { MaCareLogo } from '../MaCareLogo';

interface AdminLoginScreenProps {
  loading: boolean;
  signingIn: boolean;
  unauthorizedEmail?: string | null;
  error?: string | null;
  onSignIn: () => void;
  onSignOut: () => void;
  onExitAdmin: () => void;
}

export const AdminLoginScreen: React.FC<AdminLoginScreenProps> = ({
  loading,
  signingIn,
  unauthorizedEmail,
  error,
  onSignIn,
  onSignOut,
  onExitAdmin,
}) => {
  return (
    <div className="admin-dark admin-backdrop-ambient min-h-screen px-4 py-10 sm:flex sm:items-center sm:justify-center sm:px-6">
      <motion.div
        initial={{ opacity: 0, y: 14, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.34, ease: [0.16, 1, 0.3, 1] }}
        className="mx-auto w-full max-w-lg"
      >
        <button
          type="button"
          onClick={onExitAdmin}
          className="mb-5 inline-flex items-center gap-1.5 text-sm font-medium text-slate-400 transition-colors hover:text-teal-300"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Public Website
        </button>

        <div className="admin-glass-surface overflow-hidden rounded-3xl">
          <div className="border-b border-slate-700/60 bg-gradient-to-br from-[#131d28] via-[#111923] to-[#0f1720] px-6 py-7 sm:px-8">
            <div className="flex items-center gap-3.5">
              <MaCareLogo size={48} className="shadow-lg ring-1 ring-white/10" />
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-teal-400">
                  Invite-Only Staff Portal
                </p>
                <h1 className="font-display text-2xl font-semibold leading-tight text-slate-100">
                  MA Care Polyclinic
                </h1>
              </div>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-slate-400">
              Private operations dashboard for appointments, live Kanban queues, laboratory diagnostics, website editing, and Google Sheets synchronization.
            </p>
          </div>

          <div className="px-6 py-7 sm:px-8">
            {unauthorizedEmail ? (
              <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-100">
                <div className="flex items-start gap-3">
                  <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
                  <div className="min-w-0">
                    <p className="font-semibold">Access not authorized</p>
                    <p className="mt-1 text-xs leading-relaxed text-amber-200/90">
                      Signed in as{' '}
                      <span className="break-all font-mono font-semibold text-white">
                        {unauthorizedEmail}
                      </span>
                      , which is not active in MA Care Polyclinic&apos;s invite-only staff directory. Contact the Super Admin to authorize this Gmail account.
                    </p>
                    <div className="mt-4 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={onSignOut}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-500/15 px-4 py-2 text-xs font-semibold text-amber-100 hover:bg-amber-500/25"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        Sign Out &amp; Switch Account
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div className="admin-glass-card rounded-2xl p-3.5">
                    <ShieldCheck className="h-4 w-4 text-teal-400" />
                    <p className="mt-1.5 text-xs font-semibold text-slate-100">
                      Super Admin
                    </p>
                    <p className="mt-0.5 text-[11px] leading-snug text-slate-400">
                      Full access, staff, editor &amp; audit logs
                    </p>
                  </div>
                  <div className="admin-glass-card rounded-2xl p-3.5">
                    <UserCheck className="h-4 w-4 text-cyan-400" />
                    <p className="mt-1.5 text-xs font-semibold text-slate-100">
                      Receptionist
                    </p>
                    <p className="mt-0.5 text-[11px] leading-snug text-slate-400">
                      Approvals, walk-ins &amp; OPD queue
                    </p>
                  </div>
                  <div className="admin-glass-card rounded-2xl p-3.5">
                    <Stethoscope className="h-4 w-4 text-sky-400" />
                    <p className="mt-1.5 text-xs font-semibold text-slate-100">
                      Doctor
                    </p>
                    <p className="mt-0.5 text-[11px] leading-snug text-slate-400">
                      Own consultation queue &amp; patient flow
                    </p>
                  </div>
                  <div className="admin-glass-card rounded-2xl p-3.5">
                    <FlaskConical className="h-4 w-4 text-emerald-400" />
                    <p className="mt-1.5 text-xs font-semibold text-slate-100">
                      Laboratory Technician
                    </p>
                    <p className="mt-0.5 text-[11px] leading-snug text-slate-400">
                      Lab queue, samples &amp; reports
                    </p>
                  </div>
                </div>

                {error && (
                  <div className="mt-4 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs leading-relaxed text-rose-200">
                    {error}
                  </div>
                )}

                <button
                  type="button"
                  disabled={loading || signingIn}
                  onClick={onSignIn}
                  className="mt-6 inline-flex min-h-[48px] w-full items-center justify-center gap-3 rounded-xl border border-slate-300/20 bg-slate-100 px-5 py-2.5 text-sm font-semibold text-slate-900 shadow-lg transition-all hover:-translate-y-0.5 hover:bg-white active:translate-y-0 disabled:opacity-60"
                >
                  <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                  </svg>
                  <span>
                    {loading
                      ? 'Checking session…'
                      : signingIn
                        ? 'Signing in…'
                        : 'Continue with Google'}
                  </span>
                </button>

                <p className="mt-4 text-center text-[11px] leading-relaxed text-slate-400">
                  No public registration. Access is restricted to pre-authorized clinic Gmail accounts. All administrative actions are logged in Asia/Kolkata (IST).
                </p>
              </>
            )}
          </div>
        </div>
      </motion.div>
    </div>
  );
};
