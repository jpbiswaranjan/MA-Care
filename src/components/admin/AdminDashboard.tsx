import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  BarChart3,
  Bell,
  CalendarCheck,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Cloud,
  ExternalLink,
  FileSpreadsheet,
  FlaskConical,
  Globe,
  Hash,
  History,
  Image as ImageIcon,
  Kanban,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  Stethoscope,
  Tags,
  Ticket,
  UserPlus,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import { DEFAULT_CLINIC_INFO } from '../../data/clinicDefaults';
import {
  DEFAULT_CLINIC_SETTINGS,
  approveOnlineAppointment,
  createLabRequest,
  createWalkInAppointment,
  deleteClinicServiceRecord,
  deleteDiagnosticService,
  deleteGalleryItem,
  deleteStaffMember,
  deleteUnusedSlotOverride,
  denyOnlineAppointment,
  doctorQueueTransition,
  fetchAllDiagnosticServicesAdmin,
  fetchAllGalleryAdmin,
  fetchAllServicesAdmin,
  fetchAllSocialLinksAdmin,
  fetchAllSpecializations,
  fetchAllStaff,
  fetchDoctorSlotRecords,
  fetchRecentLogs,
  fetchWebsiteEditorState,
  loadClinicSettings,
  mapAppointmentDoc,
  mapLabDoc,
  publishWebsiteContent,
  removeDoctorRecord,
  replayOfflineQueue,
  resolveConflict,
  resolveStaffRole,
  saveClinicInfo,
  saveClinicServiceRecord,
  saveClinicSettings,
  saveDiagnosticService,
  saveDoctorRecord,
  saveGalleryItem,
  saveSlotScheduleOverride,
  saveSocialLinkRecord,
  saveSpecialization,
  saveStaffMember,
  saveWebsiteDraft,
  seedInitialClinicInfoIfMissing,
  updateAppointmentStatus,
  updateConfirmationMessageStatus,
  updateLabKanbanStage,
  updateLabRequestStatus,
  updateOpdKanbanStage,
  writeSyncLog,
} from '../../lib/adminService';
import {
  db,
  getSheetsAccessToken,
  signInStaffWithGoogle,
  signOutStaff,
  subscribeToAuth,
} from '../../lib/firebase';
import { buildAllTabPayloads, syncTabsToGoogleSheets } from '../../lib/googleSheets';
import { loadOfflineQueue } from '../../lib/offlineQueue';
import { formatIstTime } from '../../lib/timeIst';
import {
  ActivityLogRecord,
  AppointmentRecord,
  AppointmentStatus,
  BillingStatus,
  ClinicInfo,
  ClinicService,
  ClinicSettings,
  ConfirmationMessageStatus,
  DiagnosticService,
  DoctorProfile,
  GalleryCategory,
  GalleryItem,
  LabKanbanStage,
  LabStatus,
  LaboratoryRequest,
  OpdKanbanStage,
  PendingSyncOperation,
  SocialLinkItem,
  SpecializationRecord,
  StaffMember,
  StaffRole,
  SyncLogRecord,
  WebsiteContent,
  WebsiteVersionRecord,
} from '../../types/clinic';
import { MaCareLogo } from '../MaCareLogo';
import { AdminAppointmentsTab } from './AdminAppointmentsTab';
import { AdminDiagnosticServicesTab } from './AdminDiagnosticServicesTab';
import { AdminDoctorsTab } from './AdminDoctorsTab';
import { AdminDoctorQueueTab } from './AdminDoctorQueueTab';
import { AdminGalleryTab } from './AdminGalleryTab';
import { AdminKanbanTab } from './AdminKanbanTab';
import { AdminLabTab } from './AdminLabTab';
import { AdminLoginScreen } from './AdminLoginScreen';
import { AdminLogsTab } from './AdminLogsTab';
import { AdminOverviewTab } from './AdminOverviewTab';
import { AdminPatientsTab } from './AdminPatientsTab';
import { AdminPendingTab } from './AdminPendingTab';
import { AdminQueueTab } from './AdminQueueTab';
import { AdminReportsTab } from './AdminReportsTab';
import { AdminSchedulesTab } from './AdminSchedulesTab';
import { AdminSettingsTab } from './AdminSettingsTab';
import { AdminStaffTab } from './AdminStaffTab';
import { AdminSyncTab } from './AdminSyncTab';
import { AdminTokensTab } from './AdminTokensTab';
import { AdminWebsiteEditorTab } from './AdminWebsiteEditorTab';

interface AdminDashboardProps {
  clinicInfoInitial: ClinicInfo;
  onClinicInfoChange: (next: ClinicInfo) => void;
  onGalleryChange: (items: GalleryItem[]) => void;
  onDiagnosticServicesChange?: (items: DiagnosticService[]) => void;
  onWebsiteContentChange?: (next: WebsiteContent) => void;
  onExitAdmin: () => void;
}

type AdminTabId =
  | 'overview'
  | 'kanban'
  | 'pending'
  | 'confirmed'
  | 'offline'
  | 'appointments'
  | 'queue'
  | 'doctorQueue'
  | 'patients'
  | 'tokens'
  | 'schedules'
  | 'reports'
  | 'lab'
  | 'labServices'
  | 'doctors'
  | 'specializations'
  | 'gallery'
  | 'websiteEditor'
  | 'staff'
  | 'sync'
  | 'logs'
  | 'settings';

type NavGroup = 'Operations' | 'Clinical & Services' | 'Website & Administration';

const NAV_ITEMS: Array<{
  id: AdminTabId;
  label: string;
  group: NavGroup;
  icon: React.ComponentType<{ className?: string }>;
  roles: StaffRole[];
}> = [
  { id: 'overview', label: 'Overview', group: 'Operations', icon: LayoutDashboard, roles: ['super_admin', 'receptionist', 'lab_staff'] },
  { id: 'kanban', label: 'Live Kanban Queue', group: 'Operations', icon: Kanban, roles: ['super_admin', 'receptionist', 'lab_staff'] },
  { id: 'pending', label: 'New Requests', group: 'Operations', icon: ClipboardCheck, roles: ['super_admin', 'receptionist'] },
  { id: 'confirmed', label: 'Confirmed Appointments', group: 'Operations', icon: CheckCircle2, roles: ['super_admin', 'receptionist'] },
  { id: 'offline', label: 'Offline Appointments', group: 'Operations', icon: UserPlus, roles: ['super_admin', 'receptionist'] },
  { id: 'appointments', label: 'Appointments', group: 'Operations', icon: CalendarCheck, roles: ['super_admin', 'receptionist'] },
  { id: 'queue', label: 'Combined Queue', group: 'Operations', icon: Hash, roles: ['super_admin', 'receptionist'] },
  { id: 'doctorQueue', label: 'Doctor Consultation Queue', group: 'Operations', icon: Stethoscope, roles: ['super_admin', 'doctor', 'receptionist'] },
  { id: 'patients', label: 'Patients', group: 'Operations', icon: Users, roles: ['super_admin', 'receptionist'] },
  { id: 'tokens', label: 'Token Management', group: 'Operations', icon: Ticket, roles: ['super_admin', 'receptionist'] },
  { id: 'schedules', label: 'Doctor Availability', group: 'Operations', icon: CalendarClock, roles: ['super_admin', 'receptionist'] },
  { id: 'reports', label: 'Reports & History', group: 'Operations', icon: BarChart3, roles: ['super_admin', 'receptionist'] },
  { id: 'lab', label: 'Laboratory & Diagnostics', group: 'Clinical & Services', icon: FlaskConical, roles: ['super_admin', 'receptionist', 'lab_staff'] },
  { id: 'labServices', label: 'Lab Services', group: 'Clinical & Services', icon: FlaskConical, roles: ['super_admin'] },
  { id: 'doctors', label: 'Doctors & Schedules', group: 'Clinical & Services', icon: Stethoscope, roles: ['super_admin'] },
  { id: 'specializations', label: 'Specializations', group: 'Clinical & Services', icon: Tags, roles: ['super_admin'] },
  { id: 'gallery', label: 'Clinic Gallery', group: 'Clinical & Services', icon: ImageIcon, roles: ['super_admin'] },
  { id: 'websiteEditor', label: 'Website Editor', group: 'Website & Administration', icon: Globe, roles: ['super_admin'] },
  { id: 'sync', label: 'Google Sheets Sync', group: 'Website & Administration', icon: FileSpreadsheet, roles: ['super_admin'] },
  { id: 'logs', label: 'Audit Logs', group: 'Website & Administration', icon: History, roles: ['super_admin'] },
  { id: 'staff', label: 'Staff & Access', group: 'Website & Administration', icon: Users, roles: ['super_admin'] },
  { id: 'settings', label: 'Clinic Settings', group: 'Website & Administration', icon: Settings, roles: ['super_admin'] },
];

const NAV_GROUPS: NavGroup[] = [
  'Operations',
  'Clinical & Services',
  'Website & Administration',
];

const ROLE_DISPLAY: Record<StaffRole, string> = {
  super_admin: 'Super Admin',
  receptionist: 'Receptionist',
  lab_staff: 'Laboratory Technician',
  doctor: 'Doctor',
};

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  clinicInfoInitial,
  onClinicInfoChange,
  onGalleryChange,
  onDiagnosticServicesChange,
  onWebsiteContentChange,
  onExitAdmin,
}) => {
  const [authLoading, setAuthLoading] = useState(true);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [role, setRole] = useState<StaffRole | null>(null);
  const [linkedDoctorId, setLinkedDoctorId] = useState<string | undefined>(undefined);
  const [staffDisplayName, setStaffDisplayName] = useState('');
  const [unauthorizedEmail, setUnauthorizedEmail] = useState<string | null>(null);
  const [hasSheetsToken, setHasSheetsToken] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTabId>('overview');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [quickSearch, setQuickSearch] = useState('');
  const [online, setOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [istClock, setIstClock] = useState(() => formatIstTime(new Date()));
  const [whatsappApiConfigured, setWhatsappApiConfigured] = useState(false);

  // Cloud Data State
  const [appointments, setAppointments] = useState<AppointmentRecord[]>([]);
  const [doctors, setDoctors] = useState<DoctorProfile[]>([]);
  const [diagnosticServices, setDiagnosticServices] = useState<DiagnosticService[]>([]);
  const [outpatientServices, setOutpatientServices] = useState<ClinicService[]>([]);
  const [socialLinks, setSocialLinks] = useState<SocialLinkItem[]>([]);
  const [labRequests, setLabRequests] = useState<LaboratoryRequest[]>([]);
  const [specializations, setSpecializations] = useState<SpecializationRecord[]>([]);
  const [staffList, setStaffList] = useState<StaffMember[]>([]);
  const [galleryItems, setGalleryItems] = useState<GalleryItem[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLogRecord[]>([]);
  const [syncLogs, setSyncLogs] = useState<SyncLogRecord[]>([]);
  const [settings, setSettings] = useState<ClinicSettings>(DEFAULT_CLINIC_SETTINGS);
  const [clinicInfo, setClinicInfo] = useState<ClinicInfo>(
    clinicInfoInitial || DEFAULT_CLINIC_INFO,
  );
  const [websiteDraft, setWebsiteDraft] = useState<WebsiteContent | null>(null);
  const [websitePublished, setWebsitePublished] = useState<WebsiteContent | null>(null);
  const [websiteVersions, setWebsiteVersions] = useState<WebsiteVersionRecord[]>([]);
  const [offlineQueue, setOfflineQueue] = useState<PendingSyncOperation[]>(() =>
    loadOfflineQueue(),
  );

  const latestMirrorStateRef = useRef({
    appointments,
    doctors,
    labRequests,
    activityLogs,
    syncLogs,
  });
  latestMirrorStateRef.current = {
    appointments,
    doctors,
    labRequests,
    activityLogs,
    syncLogs,
  };
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3500);
  }, []);

  // Set descriptive Admin document title while mounted inside Admin route
  useEffect(() => {
    const prevTitle = document.title;
    document.title = 'Admin Dashboard — MA Care Polyclinic';
    return () => {
      document.title = prevTitle;
    };
  }, []);

  // IST clock tick
  useEffect(() => {
    const id = setInterval(() => setIstClock(formatIstTime(new Date())), 30_000);
    return () => clearInterval(id);
  }, []);

  // Check backend API status truthfully
  useEffect(() => {
    fetch('/api/admin/status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { whatsappApiConfigured?: boolean } | null) => {
        if (data) setWhatsappApiConfigured(Boolean(data.whatsappApiConfigured));
      })
      .catch(() => {});
  }, []);

  // Auth listener & role verification
  const evaluateUser = useCallback(async (nextUser: User | null, tokenPresent: boolean) => {
    setHasSheetsToken(tokenPresent || Boolean(getSheetsAccessToken()));
    if (!nextUser) {
      setUser(null);
      setRole(null);
      setUnauthorizedEmail(null);
      setAuthLoading(false);
      return;
    }
    const resolved = await resolveStaffRole(nextUser.email, nextUser.emailVerified);
    if (!resolved.role) {
      setUser(nextUser);
      setRole(null);
      setUnauthorizedEmail(nextUser.email || 'unknown');
      setAuthLoading(false);
      return;
    }
    setUser(nextUser);
    setRole(resolved.role);
    setLinkedDoctorId(resolved.linkedDoctorId);
    setStaffDisplayName(resolved.displayName || nextUser.displayName || nextUser.email || 'Staff');
    if (resolved.role === 'doctor') {
      setActiveTab('doctorQueue');
    }
    setUnauthorizedEmail(null);
    setAuthLoading(false);
  }, []);

  useEffect(() => {
    const unsub = subscribeToAuth((nextUser, tokenPresent) => {
      void evaluateUser(nextUser, tokenPresent);
    });
    return unsub;
  }, [evaluateUser]);

  const handleSignIn = async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      const { user: signedInUser, sheetsAccessToken } = await signInStaffWithGoogle();
      await evaluateUser(signedInUser, Boolean(sheetsAccessToken));
      if (sheetsAccessToken) {
        showToast('Signed in and Google Sheets authorized for this session.');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google Sign-In failed.';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError(msg);
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOutStaff();
    setUser(null);
    setRole(null);
    setLinkedDoctorId(undefined);
    setHasSheetsToken(false);
    setUnauthorizedEmail(null);
    setAppointments([]);
    setLabRequests([]);
    setActivityLogs([]);
    setSyncLogs([]);
  };

  // Online/offline listeners + auto offline queue replay
  const runOfflineReplay = useCallback(async () => {
    if (!role || !navigator.onLine) return;
    const res = await replayOfflineQueue();
    setOfflineQueue(res.remaining);
    if (res.syncedCount > 0 || res.conflictCount > 0) {
      showToast(
        `Offline sync: ${res.syncedCount} synced, ${res.conflictCount} conflict(s), ${res.failedCount} failed.`,
      );
    }
  }, [role, showToast]);

  useEffect(() => {
    const onOnline = () => {
      setOnline(true);
      void runOfflineReplay();
    };
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [runOfflineReplay]);

  // Role-gated Firestore real-time listeners (strictly after auth verification)
  useEffect(() => {
    if (!user || !role) return;
    const unsubs: Array<() => void> = [];

    unsubs.push(
      onSnapshot(
        query(collection(db, 'doctors'), limit(50)),
        (snap) => {
          const list = snap.docs
            .map((d) => ({
              id: d.id,
              ...(d.data() as Omit<DoctorProfile, 'id'>),
            }))
            .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
          setDoctors(list);
        },
        (err) => console.warn('doctors listener error:', err.message),
      ),
    );

    if (role === 'super_admin' || role === 'receptionist') {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'appointments'), orderBy('createdAt', 'desc'), limit(120)),
          (snap) => {
            setAppointments(
              snap.docs.map((d) => mapAppointmentDoc(d.id, d.data() as Record<string, unknown>)),
            );
          },
          (err) => console.warn('appointments listener error:', err.message),
        ),
      );
    } else if (role === 'doctor' && linkedDoctorId) {
      unsubs.push(
        onSnapshot(
          query(
            collection(db, 'appointments'),
            where('doctorId', '==', linkedDoctorId),
            limit(120),
          ),
          (snap) => {
            setAppointments(
              snap.docs.map((d) => mapAppointmentDoc(d.id, d.data() as Record<string, unknown>)),
            );
          },
          (err) => console.warn('doctor appointments listener error:', err.message),
        ),
      );
    } else if (role === 'doctor') {
      setAppointments([]);
    }

    if (role === 'super_admin' || role === 'receptionist' || role === 'lab_staff') {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'laboratoryRequests'), orderBy('createdAt', 'desc'), limit(100)),
          (snap) => {
            setLabRequests(
              snap.docs.map((d) => mapLabDoc(d.id, d.data() as Record<string, unknown>)),
            );
          },
          (err) => console.warn('lab listener error:', err.message),
        ),
      );
    } else {
      setLabRequests([]);
    }

    void loadClinicSettings().then(setSettings);
    if (role === 'super_admin') {
      void seedInitialClinicInfoIfMissing(user.email || 'super_admin');
      void fetchAllSpecializations().then(setSpecializations).catch(() => {});
      void fetchAllStaff().then(setStaffList).catch(() => {});
      void fetchAllServicesAdmin().then(setOutpatientServices).catch(() => {});
      void fetchAllSocialLinksAdmin().then(setSocialLinks).catch(() => {});
      void fetchWebsiteEditorState()
        .then((state) => {
          setWebsiteDraft(state.draft);
          setWebsitePublished(state.published);
          setWebsiteVersions(state.versions);
        })
        .catch(() => {});
      void fetchAllDiagnosticServicesAdmin()
        .then((items) => {
          setDiagnosticServices(items);
          if (items.length > 0 && onDiagnosticServicesChange) {
            onDiagnosticServicesChange(items.filter((i) => i.active !== false));
          }
        })
        .catch(() => {});
      void fetchAllGalleryAdmin()
        .then((items) => {
          setGalleryItems(items);
          onGalleryChange(items.filter((i) => i.active !== false));
        })
        .catch(() => {});
      void fetchRecentLogs()
        .then(({ activityLogs: acts, syncLogs: syns }) => {
          setActivityLogs(acts);
          setSyncLogs(syns);
        })
        .catch(() => {});
    }

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [user, role, linkedDoctorId, onGalleryChange, onDiagnosticServicesChange]);

  const allowedNav = useMemo(
    () => (role ? NAV_ITEMS.filter((item) => item.roles.includes(role)) : []),
    [role],
  );

  useEffect(() => {
    if (role && allowedNav.length > 0 && !allowedNav.some((n) => n.id === activeTab)) {
      setActiveTab(allowedNav[0].id);
    }
  }, [role, allowedNav, activeTab]);

  const refreshAdminLogs = useCallback(async () => {
    if (role !== 'super_admin') return;
    try {
      const { activityLogs: acts, syncLogs: syns } = await fetchRecentLogs();
      setActivityLogs(acts);
      setSyncLogs(syns);
    } catch {
      // ignore transient error
    }
  }, [role]);

  if (authLoading || !user || !role) {
    return (
      <AdminLoginScreen
        loading={authLoading}
        signingIn={signingIn}
        unauthorizedEmail={unauthorizedEmail}
        error={authError}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
        onExitAdmin={onExitAdmin}
      />
    );
  }

  const actorEmail = user.email || 'staff';
  const actorName = staffDisplayName || actorEmail;

  const triggerSheetsMirror = (reasonLabel: string) => {
    const sheetId = settings.googleSpreadsheetId?.trim();
    if (!sheetId || !getSheetsAccessToken() || !navigator.onLine) return;
    setTimeout(() => {
      const payloads = buildAllTabPayloads(latestMirrorStateRef.current);
      void syncTabsToGoogleSheets(sheetId, payloads).then((res) => {
        void writeSyncLog({
          operationId: `auto_${Date.now()}`,
          recordType: 'Spreadsheet',
          recordId: sheetId,
          action: reasonLabel,
          status: res.ok ? 'Synced' : res.status,
          target: 'Google Sheets',
          actorEmail,
          details: res.ok
            ? `Auto-mirrored (${res.updatedRows || 0} updated, ${res.appendedRows || 0} appended)`
            : res.error || 'Auto-mirror deferred',
        });
      });
    }, 1500);
  };

  const handleQuickSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickSearch.trim()) return;
    if (role === 'lab_staff') {
      setActiveTab('lab');
    } else if (role === 'doctor') {
      setActiveTab('doctorQueue');
    } else {
      setActiveTab('appointments');
    }
  };

  const handleUpdateAppointmentStatus = async (
    apt: AppointmentRecord,
    newStatus: AppointmentStatus,
  ) => {
    const res = await updateAppointmentStatus({
      appointment: apt,
      newStatus,
      actorEmail,
      actorName,
      actorRole: role,
    });
    setOfflineQueue(loadOfflineQueue());
    if (res.offlineQueued) {
      showToast(`${apt.tokenDisplay} queued offline — will auto-sync when online.`);
    } else {
      showToast(`${apt.tokenDisplay} marked ${newStatus}.`);
      void refreshAdminLogs();
      triggerSheetsMirror('AUTO_STATUS_SYNC');
    }
  };

  const handleMoveOpdKanban = async (
    apt: AppointmentRecord,
    stage: OpdKanbanStage,
    billingStatus?: BillingStatus,
  ) => {
    await updateOpdKanbanStage({
      appointment: apt,
      stage,
      billingStatus,
      actorEmail,
      actorName,
      actorRole: role,
    });
    showToast(`${apt.tokenDisplay} updated.`);
    void refreshAdminLogs();
    triggerSheetsMirror('AUTO_KANBAN_SYNC');
  };

  const handleMoveLabKanban = async (
    req: LaboratoryRequest,
    stage: LabKanbanStage,
    reportNotes?: string,
    reportUrl?: string,
  ) => {
    await updateLabKanbanStage({
      request: req,
      stage,
      reportNotes,
      reportUrl,
      actorEmail,
      actorName,
      actorRole: role,
    });
    showToast(`${req.requestedTest} updated.`);
    void refreshAdminLogs();
  };

  const handleApproveOnline = async (apt: AppointmentRecord) => {
    const docProfile = doctors.find((d) => d.id === apt.doctorId);
    const labProfile = diagnosticServices.find((s) => s.id === apt.doctorId);
    const defaultCap =
      docProfile?.defaultSlotCapacity ??
      labProfile?.defaultSlotCapacity ??
      settings.defaultSlotCapacity ??
      1;
    const out = await approveOnlineAppointment({
      appointment: apt,
      settings,
      doctorDefaultCapacity: defaultCap,
      actorEmail,
      actorName,
      actorRole: role,
    });
    showToast(`Approved ${apt.patientName} → ${out.appointmentNumber} · ${out.tokenDisplay}`);
    void refreshAdminLogs();
    triggerSheetsMirror('AUTO_APPROVE_SYNC');
    return out;
  };

  const handleDenyOnline = async (apt: AppointmentRecord, reason?: string) => {
    await denyOnlineAppointment({
      appointment: apt,
      reason,
      actorEmail,
      actorName,
      actorRole: role,
    });
    showToast(`Denied request for ${apt.patientName}. Slot capacity released.`);
    void refreshAdminLogs();
    triggerSheetsMirror('AUTO_DENY_SYNC');
  };

  const handleUpdateConfirmationStatus = async (
    referenceId: string,
    status: ConfirmationMessageStatus,
  ) => {
    await updateConfirmationMessageStatus({ referenceId, status, actorEmail });
    showToast(`Patient WhatsApp status updated: ${status}`);
    void refreshAdminLogs();
    triggerSheetsMirror('AUTO_CONFIRM_MSG_STATUS');
  };

  const handleSaveDiagnosticService = async (service: DiagnosticService) => {
    await saveDiagnosticService(service, actorEmail);
    const items = await fetchAllDiagnosticServicesAdmin();
    setDiagnosticServices(items);
    if (onDiagnosticServicesChange) {
      onDiagnosticServicesChange(items.filter((i) => i.active !== false));
    }
    showToast(`Saved diagnostic service: ${service.name}`);
    void refreshAdminLogs();
  };

  const handleDeleteDiagnosticService = async (service: DiagnosticService) => {
    await deleteDiagnosticService(service, actorEmail);
    const items = await fetchAllDiagnosticServicesAdmin();
    setDiagnosticServices(items);
    if (onDiagnosticServicesChange) {
      onDiagnosticServicesChange(items.filter((i) => i.active !== false));
    }
    showToast(`Removed diagnostic service: ${service.name}`);
    void refreshAdminLogs();
  };

  const handleCreateWalkIn = async (params: {
    patientName: string;
    mobileNumber: string;
    age: number;
    doctor: DoctorProfile;
    date: string;
    timeSlot: string;
    reason: string;
    notes?: string;
  }) => {
    const out = await createWalkInAppointment({
      ...params,
      tokenPadding: settings.tokenPadding || 2,
      resetPolicy: settings.tokenResetPolicy || 'daily',
      numberPadding: settings.numberPadding || 3,
      actorEmail,
      actorName,
      actorRole: role,
    });
    setOfflineQueue(loadOfflineQueue());
    void refreshAdminLogs();
    if (!out.offlineQueued) triggerSheetsMirror('AUTO_OFFLINE_SYNC');
    return out;
  };

  const handleSaveSlotOverride = async (params: {
    doctorId: string;
    date: string;
    timeSlot: string;
    capacity: number;
    enabled: boolean;
  }) => {
    await saveSlotScheduleOverride({ ...params, actorEmail, actorName });
    void refreshAdminLogs();
    triggerSheetsMirror('AUTO_SCHEDULE_SYNC');
  };

  const handleDeleteSlotOverride = async (params: {
    doctorId: string;
    date: string;
    timeSlot: string;
  }) => {
    await deleteUnusedSlotOverride({ ...params, actorEmail, actorName });
    void refreshAdminLogs();
  };

  const handleCreateLab = async (params: {
    patientName: string;
    patientReference: string;
    requestedTest: string;
    requestDate: string;
    notes: string;
  }) => {
    await createLabRequest({ ...params, actorEmail, actorName, actorRole: role });
    showToast('Laboratory request created.');
    void refreshAdminLogs();
  };

  const handleUpdateLab = async (
    request: LaboratoryRequest,
    newStatus: LabStatus,
    notes?: string,
  ) => {
    const res = await updateLabRequestStatus({
      request,
      newStatus,
      notes,
      actorEmail,
      actorName,
      actorRole: role,
    });
    setOfflineQueue(loadOfflineQueue());
    showToast(
      res.offlineQueued ? 'Lab update queued offline.' : `Lab status updated to ${newStatus}.`,
    );
    void refreshAdminLogs();
  };

  const handleSaveDoctor = async (doctor: DoctorProfile, auditSummary?: string) => {
    await saveDoctorRecord({ doctor, actorEmail, actorName, auditSummary });
    void refreshAdminLogs();
  };

  const handleRemoveDoctor = async (doctor: DoctorProfile) => {
    await removeDoctorRecord(doctor, actorEmail, actorName);
    void refreshAdminLogs();
  };

  const handleSaveSpecialization = async (spec: SpecializationRecord) => {
    await saveSpecialization(spec, actorEmail);
    setSpecializations(await fetchAllSpecializations());
    void refreshAdminLogs();
  };

  const handleSaveGalleryItem = async (item: {
    id?: string;
    title: string;
    category: Exclude<GalleryCategory, GalleryCategory.ALL>;
    caption: string;
    imageUrl: string;
    isRealPhoto: boolean;
    active: boolean;
    sortOrder: number;
  }) => {
    await saveGalleryItem(item, actorEmail);
    const items = await fetchAllGalleryAdmin();
    setGalleryItems(items);
    onGalleryChange(items.filter((i) => i.active !== false));
    showToast('Gallery photo saved.');
    void refreshAdminLogs();
  };

  const handleDeleteGalleryItem = async (id: string, title: string) => {
    await deleteGalleryItem(id, title, actorEmail);
    const items = await fetchAllGalleryAdmin();
    setGalleryItems(items);
    onGalleryChange(items.filter((i) => i.active !== false));
    showToast('Gallery photo removed.');
    void refreshAdminLogs();
  };

  const handleSaveStaff = async (member: StaffMember, previous?: StaffMember | null) => {
    await saveStaffMember(member, actorEmail, previous);
    setStaffList(await fetchAllStaff());
    showToast(`Saved access for ${member.email}.`);
    void refreshAdminLogs();
  };

  const handleDeleteStaff = async (email: string) => {
    await deleteStaffMember(email, actorEmail);
    setStaffList(await fetchAllStaff());
    showToast(`Revoked access for ${email}.`);
    void refreshAdminLogs();
  };

  const handleSaveSettings = async (next: ClinicSettings) => {
    await saveClinicSettings(next, actorEmail);
    setSettings(next);
    void refreshAdminLogs();
  };

  const handleSaveClinicInfo = async (next: ClinicInfo) => {
    await saveClinicInfo(next, actorEmail);
    setClinicInfo(next);
    onClinicInfoChange(next);
    void refreshAdminLogs();
  };

  const handleSaveWebsiteDraft = async (content: WebsiteContent) => {
    await saveWebsiteDraft(content, actorEmail);
    setWebsiteDraft(content);
  };

  const handlePublishWebsite = async (content: WebsiteContent, label?: string) => {
    const out = await publishWebsiteContent({
      content,
      previousPublished: websitePublished,
      actorEmail,
      label,
    });
    const nextPublished: WebsiteContent = {
      ...content,
      publishedVersion: out.version,
      publishedAtIso: out.publishedAtIso,
      updatedBy: actorEmail,
    };
    setWebsitePublished(nextPublished);
    setWebsiteDraft(nextPublished);
    if (onWebsiteContentChange) onWebsiteContentChange(nextPublished);
    const refreshed = await fetchWebsiteEditorState();
    setWebsiteVersions(refreshed.versions);
    void refreshAdminLogs();
  };

  const handleSaveOutpatientService = async (service: ClinicService) => {
    await saveClinicServiceRecord(service, actorEmail);
    setOutpatientServices(await fetchAllServicesAdmin());
    void refreshAdminLogs();
  };

  const handleDeleteOutpatientService = async (service: ClinicService) => {
    await deleteClinicServiceRecord(service, actorEmail);
    setOutpatientServices(await fetchAllServicesAdmin());
    void refreshAdminLogs();
  };

  const handleSaveSocialLink = async (link: SocialLinkItem) => {
    await saveSocialLinkRecord(link, actorEmail);
    setSocialLinks(await fetchAllSocialLinksAdmin());
    showToast(`Saved ${link.label} link.`);
    void refreshAdminLogs();
  };

  const handleResolveConflict = async (
    op: PendingSyncOperation,
    choice: 'keep_local' | 'keep_server',
  ) => {
    await resolveConflict(op, choice, actorEmail);
    setOfflineQueue(loadOfflineQueue());
    showToast(
      choice === 'keep_local'
        ? 'Applied local offline update over server.'
        : 'Kept server version.',
    );
    void refreshAdminLogs();
  };

  const handleRecordSheetsLog = async (
    details: string,
    status: SyncLogRecord['status'],
  ) => {
    await writeSyncLog({
      operationId: `sheets_${Date.now()}`,
      recordType: 'Spreadsheet',
      recordId: settings.googleSpreadsheetId || 'new',
      action: 'SHEETS_SYNC',
      status,
      target: 'Google Sheets',
      actorEmail,
      details,
    });
    void refreshAdminLogs();
  };

  const activeNavMeta = allowedNav.find((n) => n.id === activeTab);
  const pendingApprovalItems = appointments.filter(
    (a) => a.status === AppointmentStatus.PENDING_APPROVAL,
  );
  const pendingApprovalCount = pendingApprovalItems.length;
  const actorInitial = (actorName || 'M').trim().charAt(0).toUpperCase();

  return (
    <div className="admin-dark admin-backdrop-ambient min-h-screen text-slate-100 lg:flex">
      {/* Desktop Collapsible Dark Sidebar */}
      <aside
        className={`admin-glass-nav hidden shrink-0 flex-col border-r transition-[width] duration-200 lg:sticky lg:top-0 lg:flex lg:h-screen ${
          sidebarCollapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        <div className={`flex items-center border-b border-slate-700/50 py-4 ${sidebarCollapsed ? 'justify-center px-2' : 'justify-between gap-2 px-4'}`}>
          <div className="flex min-w-0 items-center gap-2.5">
            <MaCareLogo size={36} className="shrink-0 ring-1 ring-white/10" />
            {!sidebarCollapsed && (
              <div className="min-w-0">
                <p className="truncate font-display text-sm font-semibold leading-tight text-slate-100">
                  MA Care Polyclinic
                </p>
                <p className="truncate text-[11px] font-medium text-teal-400">
                  {ROLE_DISPLAY[role]}
                </p>
              </div>
            )}
          </div>
          {!sidebarCollapsed && (
            <button
              type="button"
              onClick={() => setSidebarCollapsed(true)}
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-800 hover:text-slate-100"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          )}
        </div>

        {sidebarCollapsed && (
          <div className="flex justify-center border-b border-slate-700/50 py-2">
            <button
              type="button"
              onClick={() => setSidebarCollapsed(false)}
              aria-label="Expand sidebar"
              title="Expand sidebar"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-800 hover:text-teal-300"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          </div>
        )}

        <nav className="flex-1 space-y-5 overflow-y-auto px-2.5 py-4" aria-label="Admin navigation">
          {NAV_GROUPS.map((group) => {
            const groupItems = allowedNav.filter((item) => item.group === group);
            if (groupItems.length === 0) return null;
            return (
              <div key={group}>
                {!sidebarCollapsed && (
                  <p className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    {group}
                  </p>
                )}
                <div className="space-y-0.5">
                  {groupItems.map((item) => {
                    const Icon = item.icon;
                    const active = activeTab === item.id;
                    const badge = item.id === 'pending' ? pendingApprovalCount : 0;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        title={sidebarCollapsed ? item.label : undefined}
                        onClick={() => setActiveTab(item.id)}
                        className={`relative flex min-h-[38px] w-full items-center rounded-xl text-left text-[13px] font-medium transition-all duration-150 ${
                          sidebarCollapsed
                            ? 'justify-center px-0'
                            : 'justify-between gap-2 px-3'
                        } ${
                          active
                            ? 'bg-teal-500/18 font-semibold text-teal-200 ring-1 ring-teal-500/35'
                            : 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-100'
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-teal-300' : 'text-slate-400'}`} />
                          {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                        </span>
                        {!sidebarCollapsed && badge > 0 && (
                          <span className="shrink-0 rounded-md bg-amber-500 px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums text-slate-950">
                            {badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>

        <div className="space-y-1 border-t border-slate-700/50 p-2.5">
          <button
            type="button"
            title={sidebarCollapsed ? 'Public Website' : undefined}
            onClick={onExitAdmin}
            className={`flex min-h-[38px] w-full items-center rounded-xl text-xs font-medium text-slate-400 transition hover:bg-slate-800/70 hover:text-slate-100 ${
              sidebarCollapsed ? 'justify-center px-0' : 'gap-2 px-3'
            }`}
          >
            <ArrowLeft className="h-4 w-4 shrink-0" />
            {!sidebarCollapsed && 'Public Website'}
          </button>
          <button
            type="button"
            title={sidebarCollapsed ? 'Sign Out' : undefined}
            onClick={handleSignOut}
            className={`flex min-h-[38px] w-full items-center rounded-xl text-xs font-semibold text-rose-300 transition hover:bg-rose-500/15 ${
              sidebarCollapsed ? 'justify-center px-0' : 'gap-2 px-3'
            }`}
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {!sidebarCollapsed && 'Sign Out'}
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs lg:hidden"
            onClick={() => setMobileMenuOpen(false)}
          >
            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="flex h-full w-72 flex-col border-r border-slate-700/60 bg-[#111720] shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-slate-700/60 px-4 py-4">
                <div className="flex items-center gap-2.5">
                  <MaCareLogo size={34} />
                  <div>
                    <p className="font-display text-sm font-semibold text-slate-100">
                      MA Care Polyclinic
                    </p>
                    <p className="text-[11px] font-medium text-teal-400">
                      {ROLE_DISPLAY[role]}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close menu"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-slate-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <nav className="flex-1 space-y-4 overflow-y-auto px-3 py-4">
                {NAV_GROUPS.map((group) => {
                  const groupItems = allowedNav.filter((item) => item.group === group);
                  if (groupItems.length === 0) return null;
                  return (
                    <div key={group}>
                      <p className="mb-1 px-3 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                        {group}
                      </p>
                      <div className="space-y-0.5">
                        {groupItems.map((item) => {
                          const Icon = item.icon;
                          const active = activeTab === item.id;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => {
                                setActiveTab(item.id);
                                setMobileMenuOpen(false);
                              }}
                              className={`flex min-h-[40px] w-full items-center gap-2.5 rounded-xl px-3.5 text-sm font-medium transition ${
                                active
                                  ? 'bg-teal-500/20 font-semibold text-teal-200 ring-1 ring-teal-500/35'
                                  : 'text-slate-400 hover:bg-slate-800 hover:text-slate-100'
                              }`}
                            >
                              <Icon className="h-4 w-4 shrink-0" />
                              {item.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </nav>
              <div className="space-y-1 border-t border-slate-700/60 p-3">
                <button
                  type="button"
                  onClick={onExitAdmin}
                  className="flex min-h-[40px] w-full items-center gap-2 rounded-xl px-3 text-xs font-medium text-slate-400 hover:bg-slate-800"
                >
                  <ArrowLeft className="h-4 w-4" />
                  Public Website
                </button>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="flex min-h-[40px] w-full items-center gap-2 rounded-xl px-3 text-xs font-semibold text-rose-300 hover:bg-rose-500/15"
                >
                  <LogOut className="h-4 w-4" />
                  Sign Out
                </button>
              </div>
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="admin-glass-nav sticky top-0 z-30 flex items-center justify-between gap-3 border-b px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open staff menu"
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-700/70 bg-[#161e29] text-slate-200 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate font-display text-lg font-semibold leading-tight text-slate-100 sm:text-xl">
                {activeNavMeta?.label || 'Dashboard'}
              </h1>
              <p className="truncate text-[11px] text-slate-400">
                MA Care Polyclinic · {actorName} ({ROLE_DISPLAY[role]})
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <form onSubmit={handleQuickSearchSubmit} className="relative hidden xl:block">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
              <input
                type="search"
                value={quickSearch}
                onChange={(e) => setQuickSearch(e.target.value)}
                placeholder="Search patient, ref, token…"
                aria-label="Quick search appointments or lab records"
                className="admin-dark-input h-9 w-52 rounded-xl pl-8 pr-3 text-xs 2xl:w-64"
              />
            </form>

            <span className="hidden rounded-xl border border-slate-700/70 bg-[#161e29] px-2.5 py-1.5 font-mono text-[11px] font-medium tabular-nums text-slate-300 lg:inline-flex">
              {istClock} IST
            </span>

            <span
              className={`hidden items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold sm:inline-flex ${
                online
                  ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                  : 'border-rose-500/35 bg-rose-500/10 text-rose-300'
              }`}
            >
              {online ? <Cloud className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
              <span className="hidden md:inline">{online ? 'Online' : 'Offline'}</span>
            </span>

            {(role === 'super_admin' || role === 'receptionist') && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setNotificationsOpen((prev) => !prev)}
                  aria-label="Notifications"
                  title="New appointment requests"
                  className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-700/70 bg-[#161e29] text-slate-300 transition hover:border-teal-400/50 hover:text-teal-200"
                >
                  <Bell className="h-4 w-4" />
                  {pendingApprovalCount > 0 && (
                    <span className="absolute -right-1 -top-1 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-500 px-1 font-mono text-[9px] font-bold text-slate-950">
                      {pendingApprovalCount > 9 ? '9+' : pendingApprovalCount}
                    </span>
                  )}
                </button>

                {notificationsOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-40"
                      onClick={() => setNotificationsOpen(false)}
                    />
                    <div className="absolute right-0 top-11 z-50 w-72 overflow-hidden rounded-2xl border border-slate-700/70 bg-[#111720] shadow-2xl sm:w-80">
                      <div className="flex items-center justify-between border-b border-slate-700/60 px-4 py-3">
                        <p className="text-xs font-semibold text-slate-100">
                          Notifications ({pendingApprovalCount})
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setNotificationsOpen(false);
                            setActiveTab('pending');
                          }}
                          className="text-[11px] font-semibold text-teal-300 hover:underline"
                        >
                          View all
                        </button>
                      </div>
                      {pendingApprovalItems.length === 0 ? (
                        <p className="px-4 py-5 text-xs text-slate-400">
                          No new appointment requests awaiting verification.
                        </p>
                      ) : (
                        <div className="max-h-72 divide-y divide-slate-800 overflow-y-auto">
                          {pendingApprovalItems.slice(0, 6).map((item) => (
                            <button
                              key={item.referenceId}
                              type="button"
                              onClick={() => {
                                setNotificationsOpen(false);
                                setActiveTab('pending');
                              }}
                              className="w-full px-4 py-3 text-left transition hover:bg-slate-800/60"
                            >
                              <p className="truncate text-xs font-semibold text-slate-100">
                                New Request: {item.patientName}
                              </p>
                              <p className="mt-0.5 truncate text-[11px] text-slate-400">
                                {item.bookingCategory === 'LAB' ? item.testName || item.doctorName : item.doctorName} · {item.date} {item.timeSlot}
                              </p>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={onExitAdmin}
              title="Open Public Booking Preview"
              className="hidden h-9 items-center gap-1.5 rounded-xl border border-slate-700/70 bg-[#161e29] px-3 text-xs font-semibold text-slate-200 transition hover:border-teal-400/50 hover:text-teal-200 sm:inline-flex"
            >
              <ExternalLink className="h-3.5 w-3.5 text-teal-400" />
              <span className="hidden md:inline">Booking Preview</span>
            </button>

            <div className="hidden items-center gap-2 rounded-xl border border-slate-700/70 bg-[#161e29] py-1 pl-1.5 pr-2.5 md:flex">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={actorName}
                  referrerPolicy="no-referrer"
                  className="h-7 w-7 rounded-lg object-cover ring-1 ring-white/10"
                />
              ) : (
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-teal-500/20 font-mono text-xs font-bold text-teal-200 ring-1 ring-teal-500/30">
                  {actorInitial}
                </span>
              )}
              <div className="max-w-[120px] leading-tight">
                <p className="truncate text-[11px] font-semibold text-slate-100">{actorName}</p>
                <p className="truncate text-[10px] text-teal-400">{ROLE_DISPLAY[role]}</p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleSignOut}
              aria-label="Sign out"
              title="Sign Out"
              className="hidden h-9 w-9 items-center justify-center rounded-xl border border-slate-700/70 bg-[#161e29] text-slate-300 transition hover:border-rose-500/40 hover:text-rose-300 sm:inline-flex"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-5 sm:px-6 sm:py-6">
          <AnimatePresence>
            {toast && (
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.18 }}
                className="mb-4 rounded-xl border border-teal-500/40 bg-teal-500/15 px-4 py-3 text-xs font-semibold text-teal-100 shadow-lg"
              >
                {toast}
              </motion.div>
            )}
          </AnimatePresence>

          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            >
              {activeTab === 'overview' && (
                <AdminOverviewTab
                  role={role}
                  appointments={appointments}
                  doctors={doctors}
                  labRequests={labRequests}
                  online={online}
                  pendingOfflineCount={offlineQueue.length}
                  lastSheetsSyncAt={settings.lastSheetsSyncAt}
                  hasSheetsToken={hasSheetsToken}
                  onNavigateTab={(tab) => setActiveTab(tab as AdminTabId)}
                />
              )}

              {activeTab === 'kanban' && (
                <AdminKanbanTab
                  role={role}
                  appointments={appointments}
                  labRequests={labRequests}
                  onMoveOpdStage={handleMoveOpdKanban}
                  onMoveLabStage={handleMoveLabKanban}
                />
              )}

              {activeTab === 'pending' && (role === 'super_admin' || role === 'receptionist') && (
                <AdminPendingTab
                  appointments={appointments}
                  doctors={doctors}
                  onApprove={handleApproveOnline}
                  onDeny={handleDenyOnline}
                  onUpdateConfirmationStatus={handleUpdateConfirmationStatus}
                />
              )}

              {(activeTab === 'appointments' ||
                activeTab === 'confirmed' ||
                activeTab === 'offline') &&
                (role === 'super_admin' || role === 'receptionist') && (
                  <AdminAppointmentsTab
                    appointments={appointments}
                    doctors={doctors}
                    activityLogs={activityLogs}
                    tokenPadding={settings.tokenPadding || 2}
                    initialTypeFilter={activeTab === 'offline' ? 'OFFLINE' : 'all'}
                    initialStatusFilter={
                      activeTab === 'confirmed' ? AppointmentStatus.CONFIRMED : 'all'
                    }
                    initialSearch={quickSearch}
                    onUpdateStatus={handleUpdateAppointmentStatus}
                    onUpdateConfirmationStatus={handleUpdateConfirmationStatus}
                    onCreateWalkIn={handleCreateWalkIn}
                  />
                )}

              {activeTab === 'queue' && (role === 'super_admin' || role === 'receptionist') && (
                <AdminQueueTab
                  appointments={appointments}
                  doctors={doctors}
                  onUpdateStatus={handleUpdateAppointmentStatus}
                  onNavigatePending={() => setActiveTab('pending')}
                />
              )}

              {activeTab === 'doctorQueue' &&
                (role === 'super_admin' || role === 'doctor' || role === 'receptionist') && (
                  <AdminDoctorQueueTab
                    role={role}
                    linkedDoctorId={linkedDoctorId}
                    doctors={doctors}
                    appointments={appointments}
                    onTransition={async (apt, action) => {
                      await doctorQueueTransition({
                        appointment: apt,
                        action,
                        actorEmail,
                        actorName,
                        actorRole: role,
                      });
                      const label =
                        action === 'start'
                          ? 'Consultation started'
                          : action === 'complete'
                            ? 'Consultation completed'
                            : action === 'skip'
                              ? 'Patient skipped'
                              : 'Patient recalled (original token kept)';
                      showToast(`${apt.tokenDisplay || apt.patientName}: ${label}`);
                      void refreshAdminLogs();
                      triggerSheetsMirror('AUTO_DOCTOR_QUEUE_SYNC');
                    }}
                  />
                )}

              {activeTab === 'patients' && (role === 'super_admin' || role === 'receptionist') && (
                <AdminPatientsTab
                  appointments={appointments}
                  labRequests={labRequests}
                  initialSearch={quickSearch}
                />
              )}

              {activeTab === 'tokens' && (role === 'super_admin' || role === 'receptionist') && (
                <AdminTokensTab
                  role={role}
                  appointments={appointments}
                  doctors={doctors}
                  settings={settings}
                  onNavigateTab={(tab) => setActiveTab(tab as AdminTabId)}
                />
              )}

              {activeTab === 'schedules' && (role === 'super_admin' || role === 'receptionist') && (
                <AdminSchedulesTab
                  doctors={doctors}
                  defaultSlotCapacity={settings.defaultSlotCapacity || 1}
                  onFetchSlots={fetchDoctorSlotRecords}
                  onSaveSlot={handleSaveSlotOverride}
                  onDeleteSlot={handleDeleteSlotOverride}
                />
              )}

              {activeTab === 'reports' && (role === 'super_admin' || role === 'receptionist') && (
                <AdminReportsTab
                  appointments={appointments}
                  doctors={doctors}
                  offlineQueue={offlineQueue}
                  syncLogs={syncLogs}
                />
              )}

              {activeTab === 'lab' && (
                <AdminLabTab
                  role={role}
                  requests={labRequests}
                  onCreateRequest={handleCreateLab}
                  onUpdateStatus={handleUpdateLab}
                />
              )}

              {activeTab === 'labServices' && role === 'super_admin' && (
                <AdminDiagnosticServicesTab
                  services={diagnosticServices}
                  onSaveService={handleSaveDiagnosticService}
                  onDeleteService={handleDeleteDiagnosticService}
                />
              )}

              {(activeTab === 'doctors' || activeTab === 'specializations') &&
                role === 'super_admin' && (
                  <AdminDoctorsTab
                    doctors={doctors}
                    specializations={specializations}
                    appointments={appointments}
                    focusSection={
                      activeTab === 'specializations' ? 'specializations' : 'doctors'
                    }
                    onSaveDoctor={handleSaveDoctor}
                    onRemoveDoctor={handleRemoveDoctor}
                    onSaveSpecialization={handleSaveSpecialization}
                  />
                )}

              {activeTab === 'gallery' && role === 'super_admin' && (
                <AdminGalleryTab
                  items={galleryItems}
                  onSaveItem={handleSaveGalleryItem}
                  onDeleteItem={handleDeleteGalleryItem}
                />
              )}

              {activeTab === 'websiteEditor' && role === 'super_admin' && (
                <AdminWebsiteEditorTab
                  initialDraft={websiteDraft}
                  initialPublished={websitePublished}
                  versions={websiteVersions}
                  services={outpatientServices}
                  socialLinks={socialLinks}
                  doctors={doctors}
                  galleryItems={galleryItems}
                  onSaveDraft={handleSaveWebsiteDraft}
                  onPublish={handlePublishWebsite}
                  onSaveService={handleSaveOutpatientService}
                  onDeleteService={handleDeleteOutpatientService}
                  onSaveSocialLink={handleSaveSocialLink}
                  onNavigateTab={(tab) => setActiveTab(tab as AdminTabId)}
                />
              )}

              {activeTab === 'staff' && role === 'super_admin' && (
                <AdminStaffTab
                  staff={staffList}
                  doctors={doctors}
                  activityLogs={activityLogs}
                  onSaveStaff={handleSaveStaff}
                  onDeleteStaff={handleDeleteStaff}
                />
              )}

              {activeTab === 'sync' && role === 'super_admin' && (
                <AdminSyncTab
                  online={online}
                  hasSheetsToken={hasSheetsToken}
                  settings={settings}
                  appointments={appointments}
                  doctors={doctors}
                  labRequests={labRequests}
                  activityLogs={activityLogs}
                  syncLogs={syncLogs}
                  offlineQueue={offlineQueue}
                  onSaveSettings={handleSaveSettings}
                  onReconnectSheets={handleSignIn}
                  onRetryOfflineQueue={runOfflineReplay}
                  onResolveConflict={handleResolveConflict}
                  onRecordSheetsLog={handleRecordSheetsLog}
                />
              )}

              {activeTab === 'logs' && role === 'super_admin' && (
                <AdminLogsTab logs={activityLogs} />
              )}

              {activeTab === 'settings' && role === 'super_admin' && (
                <AdminSettingsTab
                  settings={settings}
                  clinicInfo={clinicInfo}
                  whatsappApiConfigured={whatsappApiConfigured}
                  onSaveSettings={handleSaveSettings}
                  onSaveClinicInfo={handleSaveClinicInfo}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
};
