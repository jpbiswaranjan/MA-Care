import React, { useEffect, useState } from 'react';
import { CheckCircle2, Info, Save } from 'lucide-react';
import { ClinicInfo, ClinicSettings } from '../../types/clinic';

interface AdminSettingsTabProps {
  settings: ClinicSettings;
  clinicInfo: ClinicInfo;
  whatsappApiConfigured: boolean;
  onSaveSettings: (next: ClinicSettings) => Promise<void>;
  onSaveClinicInfo: (next: ClinicInfo) => Promise<void>;
}

export const AdminSettingsTab: React.FC<AdminSettingsTabProps> = ({
  settings,
  clinicInfo,
  whatsappApiConfigured,
  onSaveSettings,
  onSaveClinicInfo,
}) => {
  const [draftSettings, setDraftSettings] = useState<ClinicSettings>(settings);
  const [draftInfo, setDraftInfo] = useState<ClinicInfo>(clinicInfo);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => setDraftSettings(settings), [settings]);
  useEffect(() => setDraftInfo(clinicInfo), [clinicInfo]);

  const handleSaveAll = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);
    try {
      await Promise.all([
        onSaveSettings(draftSettings),
        onSaveClinicInfo(draftInfo),
      ]);
      setSavedMsg('Clinic settings and public information saved.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSaveAll} className="space-y-5">
      {savedMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900">
          <CheckCircle2 className="h-4 w-4" />
          {savedMsg}
        </div>
      )}

      {/* WhatsApp & API Status */}
      <div className="card-soft-depth rounded-2xl bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-lg font-semibold text-[var(--color-ink)]">
              WhatsApp Integration Status
            </h3>
            <p className="text-xs text-[var(--color-ink-muted)]">
              Sole official clinic WhatsApp & contact number: <strong>+91 90783 47740</strong>
            </p>
          </div>
          <span
            className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
              whatsappApiConfigured
                ? 'bg-emerald-50 text-emerald-800'
                : 'bg-amber-50 text-amber-900'
            }`}
          >
            {whatsappApiConfigured
              ? 'WhatsApp Business API: Configured'
              : 'API Not Configured (Click-to-Chat Fallback Active)'}
          </span>
        </div>

        <div className="mt-3 flex items-start gap-2 rounded-xl bg-[var(--color-canvas)] p-3 text-[11px] leading-relaxed text-[var(--color-ink-muted)]">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-teal-primary)]" />
          <span>
            Configure <code className="font-mono">WHATSAPP_ACCESS_TOKEN</code> and{' '}
            <code className="font-mono">WHATSAPP_PHONE_NUMBER_ID</code> in server environment variables to enable automatic server-side WhatsApp Business delivery. Credentials are never stored in browser settings.
          </span>
        </div>

        <div className="mt-4">
          <label className="mb-1 block text-xs font-semibold">
            WhatsApp Notification Template
          </label>
          <textarea
            rows={5}
            value={draftSettings.whatsappTemplate}
            onChange={(e) =>
              setDraftSettings({ ...draftSettings, whatsappTemplate: e.target.value })
            }
            className="w-full rounded-xl border border-[var(--color-border-hairline)] px-3 py-2 font-mono text-xs"
          />
        </div>
      </div>

      {/* Token Format, ON/OFF Numbering & Slot Capacity Policy */}
      <div className="card-soft-depth rounded-2xl bg-white p-5 sm:p-6">
        <h3 className="font-display text-lg font-semibold text-[var(--color-ink)]">
          Numbering, Tokens &amp; Slot Capacity Policy
        </h3>
        <p className="mt-0.5 text-xs text-[var(--color-ink-muted)]">
          Separate sequential counters for <strong>ONLINE (ON-001)</strong>, <strong>OFFLINE (OFF-001)</strong>, and clinic queue tokens (<strong>#01, #02…</strong>).
        </p>

        <div className="mt-4 grid grid-cols-1 gap-3.5 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold">Token Prefix</label>
            <input
              type="text"
              maxLength={4}
              value={draftSettings.tokenPrefix}
              onChange={(e) =>
                setDraftSettings({ ...draftSettings, tokenPrefix: e.target.value })
              }
              className="min-h-[40px] w-full rounded-xl border border-[var(--color-border-hairline)] px-3 font-mono text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Token Padding</label>
            <select
              value={draftSettings.tokenPadding}
              onChange={(e) =>
                setDraftSettings({
                  ...draftSettings,
                  tokenPadding: Number(e.target.value),
                })
              }
              className="min-h-[40px] w-full rounded-xl border border-[var(--color-border-hairline)] bg-white px-3 text-sm"
            >
              <option value={2}>2 digits (#01, #02… Phase 1 default)</option>
              <option value={3}>3 digits (#001, #002…)</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Counter Reset Policy</label>
            <select
              value={draftSettings.tokenResetPolicy}
              onChange={(e) =>
                setDraftSettings({
                  ...draftSettings,
                  tokenResetPolicy: e.target.value as ClinicSettings['tokenResetPolicy'],
                })
              }
              className="min-h-[40px] w-full rounded-xl border border-[var(--color-border-hairline)] bg-white px-3 text-sm"
            >
              <option value="daily">Daily (IST)</option>
              <option value="monthly">Monthly</option>
              <option value="never">Never Reset</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Online / Offline Prefixes</label>
            <input
              type="text"
              disabled
              value={`${draftSettings.onlineNumberPrefix || 'ON'} / ${draftSettings.offlineNumberPrefix || 'OFF'}`}
              className="min-h-[40px] w-full rounded-xl border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] px-3 font-mono text-sm text-[var(--color-ink-muted)]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Appointment Number Width</label>
            <select
              value={draftSettings.numberPadding || 3}
              onChange={(e) =>
                setDraftSettings({
                  ...draftSettings,
                  numberPadding: Number(e.target.value),
                })
              }
              className="min-h-[40px] w-full rounded-xl border border-[var(--color-border-hairline)] bg-white px-3 text-sm"
            >
              <option value={3}>3 digits (ON-001, OFF-001)</option>
              <option value={4}>4 digits (ON-0001, OFF-0001)</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Default Patients / Slot</label>
            <input
              type="number"
              min={1}
              max={50}
              value={draftSettings.defaultSlotCapacity || 1}
              onChange={(e) =>
                setDraftSettings({
                  ...draftSettings,
                  defaultSlotCapacity: Math.max(1, Math.min(50, Number(e.target.value) || 1)),
                })
              }
              className="min-h-[40px] w-full rounded-xl border border-[var(--color-border-hairline)] px-3 text-sm"
            />
          </div>
        </div>
      </div>

      {/* Public Clinic Information */}
      <div className="card-soft-depth rounded-2xl bg-white p-5 sm:p-6">
        <h3 className="font-display text-lg font-semibold text-[var(--color-ink)]">
          Public Clinic Profile (Syncs to Website)
        </h3>
        <div className="mt-4 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold">Tagline</label>
            <input
              type="text"
              value={draftInfo.tagline}
              onChange={(e) => setDraftInfo({ ...draftInfo, tagline: e.target.value })}
              className="min-h-[40px] w-full rounded-xl border border-[var(--color-border-hairline)] px-3 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Public Email</label>
            <input
              type="email"
              value={draftInfo.email}
              onChange={(e) => setDraftInfo({ ...draftInfo, email: e.target.value })}
              className="min-h-[40px] w-full rounded-xl border border-[var(--color-border-hairline)] px-3 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold">Opening Hours Label</label>
            <input
              type="text"
              value={draftInfo.openingHoursLabel}
              onChange={(e) =>
                setDraftInfo({ ...draftInfo, openingHoursLabel: e.target.value })
              }
              className="min-h-[40px] w-full rounded-xl border border-[var(--color-border-hairline)] px-3 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold">Clinic Address</label>
            <input
              type="text"
              value={draftInfo.address}
              onChange={(e) => setDraftInfo({ ...draftInfo, address: e.target.value })}
              className="min-h-[40px] w-full rounded-xl border border-[var(--color-border-hairline)] px-3 text-sm"
            />
          </div>
        </div>
      </div>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={saving}
          className="btn-tactile-primary inline-flex min-h-[44px] items-center gap-2 rounded-xl px-6 text-sm font-semibold disabled:opacity-60"
        >
          <Save className="h-4 w-4" />
          {saving ? 'Saving Settings…' : 'Save All Settings'}
        </button>
      </div>
    </form>
  );
};
