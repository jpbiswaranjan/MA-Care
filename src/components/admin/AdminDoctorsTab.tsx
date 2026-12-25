import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Check,
  ChevronDown,
  Clock,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  MapPin,
  Minus,
  Moon,
  Plus,
  Search,
  Sun,
  Sunrise,
  Sunset,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import {
  AppointmentRecord,
  AppointmentStatus,
  DoctorProfile,
  SpecializationRecord,
  TimePeriod,
} from '../../types/clinic';
import { sanitizeSlugId } from '../../lib/adminService';
import {
  TIME_PERIOD_META,
  WEEKDAY_SHORT,
  formatDayAndFullDate,
  getDoctorSlotsForDate,
  getWeekdayIndexFromIso,
  groupSlotsByPeriod,
  parseTimeSlotToMinutes,
  sortTimeSlots,
} from '../../lib/schedule';
import { generateSlotsFromWindow } from '../../lib/timeIst';
import { ConfirmModal } from './ConfirmModal';

interface AdminDoctorsTabProps {
  doctors: DoctorProfile[];
  specializations: SpecializationRecord[];
  appointments?: AppointmentRecord[];
  onSaveDoctor: (doctor: DoctorProfile, auditSummary?: string) => Promise<void>;
  onRemoveDoctor: (doctor: DoctorProfile) => Promise<void>;
  onSaveSpecialization: (spec: SpecializationRecord) => Promise<void>;
  focusSection?: 'doctors' | 'specializations';
}

const WEEKDAYS = [
  { num: 1, label: 'Mon' },
  { num: 2, label: 'Tue' },
  { num: 3, label: 'Wed' },
  { num: 4, label: 'Thu' },
  { num: 5, label: 'Fri' },
  { num: 6, label: 'Sat' },
  { num: 0, label: 'Sun' },
];

const PERIOD_ICON: Record<TimePeriod, React.ComponentType<{ className?: string }>> = {
  Morning: Sunrise,
  Afternoon: Sun,
  Evening: Sunset,
  Night: Moon,
};

const PERIOD_DEFAULT_TIME: Record<TimePeriod, { hour: number; minute: number; meridiem: 'AM' | 'PM' }> = {
  Morning: { hour: 9, minute: 0, meridiem: 'AM' },
  Afternoon: { hour: 12, minute: 30, meridiem: 'PM' },
  Evening: { hour: 5, minute: 0, meridiem: 'PM' },
  Night: { hour: 9, minute: 0, meridiem: 'PM' },
};

const MINUTE_OPTIONS = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];

const TERMINAL_STATUSES = new Set<AppointmentStatus>([
  AppointmentStatus.CANCELLED,
  AppointmentStatus.DENIED,
  AppointmentStatus.COMPLETED,
  AppointmentStatus.NO_SHOW,
]);

const EMPTY_DOC: DoctorProfile = {
  id: '',
  fullName: '',
  designation: '',
  specialization: '',
  consultationCategory: '',
  consultationLocation: '',
  description: '',
  photoUrl: '',
  availableWeekdays: [1, 2, 3, 4, 5, 6],
  availableDates: [],
  blockedDates: [],
  scheduleStartDate: '',
  scheduleEndDate: '',
  dateSchedules: {},
  weekdaySchedules: {},
  timeSlots: [],
  startTime: '09:00',
  endTime: '13:00',
  slotDurationMinutes: 30,
  defaultSlotCapacity: 1,
  availabilityStatus: 'Available',
  active: true,
  sortOrder: 0,
  version: 1,
};

function getInitials(name: string): string {
  const parts = name
    .replace(/^dr\.?\s+/i, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'DR';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function buildAmPmSlot(hour: number, minute: number, meridiem: 'AM' | 'PM'): string {
  const h = Math.max(1, Math.min(12, hour));
  const m = Math.max(0, Math.min(59, minute));
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')} ${meridiem}`;
}

function parseSlotToAmPmParts(slot: string): { hour: number; minute: number; meridiem: 'AM' | 'PM' } {
  const mins = parseTimeSlotToMinutes(slot);
  if (mins === null) return { hour: 9, minute: 0, meridiem: 'AM' };
  const h24 = Math.floor(mins / 60);
  const minute = mins % 60;
  const meridiem: 'AM' | 'PM' = h24 >= 12 ? 'PM' : 'AM';
  const hour = h24 % 12 === 0 ? 12 : h24 % 12;
  return { hour, minute, meridiem };
}

function isSafePhotoUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('/assets/')) return true;
  if (trimmed.startsWith('data:image/jpeg;base64,')) return true;
  if (trimmed.startsWith('data:image/png;base64,')) return true;
  if (trimmed.startsWith('data:image/webp;base64,')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

async function compressDoctorPhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Selected file is not a valid image.'));
      img.onload = () => {
        const maxSide = 420;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Image processing is not supported in this browser.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
        if (dataUrl.length > 280000) {
          reject(new Error('Please choose a smaller image (under 2 MB).'));
          return;
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function getActiveAppointmentsForDoctor(
  appointments: AppointmentRecord[],
  doctorId: string,
): AppointmentRecord[] {
  if (!doctorId) return [];
  return appointments
    .filter((a) => a.doctorId === doctorId && !TERMINAL_STATUSES.has(a.status))
    .sort((a, b) => `${a.date} ${a.timeSlot}`.localeCompare(`${b.date} ${b.timeSlot}`));
}

function findAffectedAppointmentsForDraft(
  appointments: AppointmentRecord[],
  next: DoctorProfile,
): AppointmentRecord[] {
  if (!next.id) return [];
  const docActive = getActiveAppointmentsForDoctor(appointments, next.id);
  if (docActive.length === 0) return [];

  if (!next.active || next.availabilityStatus === 'On Leave' || next.availabilityStatus === 'Unavailable') {
    return docActive;
  }

  const blocked = new Set(next.blockedDates || []);
  const allowedWeekdays = new Set(next.availableWeekdays || []);

  return docActive.filter((apt) => {
    if (blocked.has(apt.date)) return true;
    if (next.scheduleStartDate && apt.date < next.scheduleStartDate) return true;
    if (next.scheduleEndDate && apt.date > next.scheduleEndDate) return true;

    const hasExplicitDateOverride = Boolean(
      next.dateSchedules && Array.isArray(next.dateSchedules[apt.date]),
    );
    const weekday = getWeekdayIndexFromIso(apt.date);
    if (!hasExplicitDateOverride && weekday >= 0 && !allowedWeekdays.has(weekday)) {
      return true;
    }

    const activeSlots = getDoctorSlotsForDate(next, apt.date);
    if (!activeSlots.includes(apt.timeSlot)) return true;
    return false;
  });
}

export const AdminDoctorsTab: React.FC<AdminDoctorsTabProps> = ({
  doctors,
  specializations,
  appointments = [],
  onSaveDoctor,
  onRemoveDoctor,
  onSaveSpecialization,
  focusSection = 'doctors',
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [specFilter, setSpecFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  const [editing, setEditing] = useState<DoctorProfile | null>(null);
  const [editorStep, setEditorStep] = useState<'details' | 'schedule'>('details');
  const [scheduleMode, setScheduleMode] = useState<'weekly' | 'dates'>('weekly');
  const [selectedWeekdayTarget, setSelectedWeekdayTarget] = useState<'default' | string>('default');
  const [selectedSpecialDate, setSelectedSpecialDate] = useState('');
  const [newBlockedDate, setNewBlockedDate] = useState('');

  // AM/PM time picker state
  const [pickerPeriod, setPickerPeriod] = useState<TimePeriod>('Morning');
  const [pickerHour, setPickerHour] = useState(9);
  const [pickerMinute, setPickerMinute] = useState(0);
  const [pickerMeridiem, setPickerMeridiem] = useState<'AM' | 'PM'>('AM');
  const [editingSlotValue, setEditingSlotValue] = useState<string | null>(null);
  const [editSlotHour, setEditSlotHour] = useState(9);
  const [editSlotMinute, setEditSlotMinute] = useState(0);
  const [editSlotMeridiem, setEditSlotMeridiem] = useState<'AM' | 'PM'>('AM');

  // Optional quick range generator
  const [showQuickFill, setShowQuickFill] = useState(false);

  // Copy day schedule helper
  const [copyTargets, setCopyTargets] = useState<number[]>([]);
  const [showCopyMenu, setShowCopyMenu] = useState(false);

  // Inline add specialization while editing doctor
  const [addingInlineSpec, setAddingInlineSpec] = useState(false);
  const [inlineSpecName, setInlineSpecName] = useState('');

  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Booking protection confirmation dialogs
  const [pendingSaveWarning, setPendingSaveWarning] = useState<{
    doctor: DoctorProfile;
    affected: AppointmentRecord[];
    summary: string;
  } | null>(null);
  const [docToDelete, setDocToDelete] = useState<DoctorProfile | null>(null);
  const [docToToggleActive, setDocToToggleActive] = useState<DoctorProfile | null>(null);
  const [busyAction, setBusyAction] = useState(false);

  const [newSpecName, setNewSpecName] = useState('');
  const [specSaving, setSpecSaving] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const editorRef = useRef<HTMLFormElement | null>(null);

  React.useEffect(() => {
    if (focusSection === 'specializations') {
      const target = document.getElementById('admin-specializations-panel');
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [focusSection]);

  const specializationOptions = useMemo(() => {
    const names = new Set<string>();
    specializations.forEach((s) => {
      if (s.name.trim()) names.add(s.name.trim());
    });
    doctors.forEach((d) => {
      if (d.specialization.trim()) names.add(d.specialization.trim());
    });
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [specializations, doctors]);

  const filteredDoctors = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return doctors.filter((doc) => {
      if (specFilter !== 'all' && doc.specialization !== specFilter) return false;
      if (statusFilter === 'visible' && !doc.active) return false;
      if (statusFilter === 'hidden' && doc.active) return false;
      if (statusFilter === 'leave' && doc.availabilityStatus !== 'On Leave') return false;
      if (statusFilter === 'unavailable' && doc.availabilityStatus !== 'Unavailable') return false;
      if (!q) return true;
      return (
        doc.fullName.toLowerCase().includes(q) ||
        doc.specialization.toLowerCase().includes(q) ||
        (doc.consultationCategory || '').toLowerCase().includes(q) ||
        (doc.consultationLocation || '').toLowerCase().includes(q)
      );
    });
  }, [doctors, searchQuery, specFilter, statusFilter]);

  const doctorActiveAppointments = useMemo(
    () => (editing?.id ? getActiveAppointmentsForDoctor(appointments, editing.id) : []),
    [appointments, editing?.id],
  );

  // Determine which slot list is currently being edited in Step 2
  const activeSlotTargetLabel = useMemo(() => {
    if (scheduleMode === 'dates') {
      return selectedSpecialDate
        ? `Special slots for ${formatDayAndFullDate(selectedSpecialDate)}`
        : 'Pick a calendar date above to customize its times';
    }
    if (selectedWeekdayTarget === 'default') {
      return 'Default timings (used for every selected day)';
    }
    const dayName = WEEKDAY_SHORT[Number(selectedWeekdayTarget)] || 'Day';
    return `Custom timings for ${dayName} only`;
  }, [scheduleMode, selectedSpecialDate, selectedWeekdayTarget]);

  const currentSlotsBeingEdited = useMemo(() => {
    if (!editing) return [];
    if (scheduleMode === 'dates') {
      if (!selectedSpecialDate) return [];
      const custom = editing.dateSchedules?.[selectedSpecialDate];
      if (Array.isArray(custom)) return sortTimeSlots(custom);
      return getDoctorSlotsForDate(editing, selectedSpecialDate);
    }
    if (selectedWeekdayTarget === 'default') {
      return sortTimeSlots(editing.timeSlots || []);
    }
    const custom = editing.weekdaySchedules?.[selectedWeekdayTarget];
    if (Array.isArray(custom)) return sortTimeSlots(custom);
    return sortTimeSlots(editing.timeSlots || []);
  }, [editing, scheduleMode, selectedSpecialDate, selectedWeekdayTarget]);

  const hasCustomWeekdayOverride = useMemo(() => {
    if (!editing || scheduleMode !== 'weekly' || selectedWeekdayTarget === 'default') return false;
    return Array.isArray(editing.weekdaySchedules?.[selectedWeekdayTarget]);
  }, [editing, scheduleMode, selectedWeekdayTarget]);

  const hasCustomDateOverride = useMemo(() => {
    if (!editing || scheduleMode !== 'dates' || !selectedSpecialDate) return false;
    return Array.isArray(editing.dateSchedules?.[selectedSpecialDate]);
  }, [editing, scheduleMode, selectedSpecialDate]);

  const groupedEditingSlots = useMemo(
    () => groupSlotsByPeriod(currentSlotsBeingEdited, (s) => s),
    [currentSlotsBeingEdited],
  );

  const countBookedForSlot = (slotTime: string): number => {
    if (doctorActiveAppointments.length === 0) return 0;
    if (scheduleMode === 'dates' && selectedSpecialDate) {
      return doctorActiveAppointments.filter(
        (a) => a.date === selectedSpecialDate && a.timeSlot === slotTime,
      ).length;
    }
    if (scheduleMode === 'weekly' && selectedWeekdayTarget !== 'default') {
      const targetDay = Number(selectedWeekdayTarget);
      return doctorActiveAppointments.filter(
        (a) => getWeekdayIndexFromIso(a.date) === targetDay && a.timeSlot === slotTime,
      ).length;
    }
    return doctorActiveAppointments.filter((a) => a.timeSlot === slotTime).length;
  };

  const updateCurrentTargetSlots = (nextSlots: string[]) => {
    if (!editing) return;
    const sorted = sortTimeSlots(nextSlots).slice(0, 48);
    if (scheduleMode === 'dates') {
      if (!selectedSpecialDate) return;
      setEditing({
        ...editing,
        dateSchedules: {
          ...(editing.dateSchedules || {}),
          [selectedSpecialDate]: sorted,
        },
      });
      return;
    }
    if (selectedWeekdayTarget === 'default') {
      setEditing({ ...editing, timeSlots: sorted });
      return;
    }
    setEditing({
      ...editing,
      weekdaySchedules: {
        ...(editing.weekdaySchedules || {}),
        [selectedWeekdayTarget]: sorted,
      },
    });
  };

  const openNewDoctor = () => {
    setEditing({
      ...EMPTY_DOC,
      sortOrder: doctors.length + 1,
      specialization: specializationOptions[0] || '',
    });
    setEditorStep('details');
    setScheduleMode('weekly');
    setSelectedWeekdayTarget('default');
    setSelectedSpecialDate('');
    setNewBlockedDate('');
    setEditingSlotValue(null);
    setShowCopyMenu(false);
    setErrorMsg(null);
    setTimeout(() => editorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
  };

  const openEditDoctor = (doc: DoctorProfile, startStep: 'details' | 'schedule' = 'details') => {
    setEditing({
      ...doc,
      consultationCategory: doc.consultationCategory || '',
      consultationLocation: doc.consultationLocation || '',
      description: doc.description || '',
      photoUrl: doc.photoUrl || '',
      availableWeekdays: doc.availableWeekdays ? [...doc.availableWeekdays] : [1, 2, 3, 4, 5, 6],
      availableDates: doc.availableDates ? [...doc.availableDates] : [],
      blockedDates: doc.blockedDates ? [...doc.blockedDates] : [],
      scheduleStartDate: doc.scheduleStartDate || '',
      scheduleEndDate: doc.scheduleEndDate || '',
      dateSchedules: doc.dateSchedules ? JSON.parse(JSON.stringify(doc.dateSchedules)) : {},
      weekdaySchedules: doc.weekdaySchedules
        ? JSON.parse(JSON.stringify(doc.weekdaySchedules))
        : {},
      timeSlots: sortTimeSlots(doc.timeSlots || []),
      startTime: doc.startTime || '09:00',
      endTime: doc.endTime || '13:00',
      slotDurationMinutes: doc.slotDurationMinutes || 30,
      defaultSlotCapacity: doc.defaultSlotCapacity || 1,
      availabilityStatus: doc.availabilityStatus || 'Available',
    });
    setEditorStep(startStep);
    setScheduleMode('weekly');
    setSelectedWeekdayTarget('default');
    setSelectedSpecialDate('');
    setNewBlockedDate('');
    setEditingSlotValue(null);
    setShowCopyMenu(false);
    setErrorMsg(null);
    setTimeout(() => editorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
  };

  const handleSelectPeriodPreset = (period: TimePeriod) => {
    setPickerPeriod(period);
    const preset = PERIOD_DEFAULT_TIME[period];
    setPickerHour(preset.hour);
    setPickerMinute(preset.minute);
    setPickerMeridiem(preset.meridiem);
  };

  const handleAddSingleSlot = () => {
    if (!editing) return;
    if (scheduleMode === 'dates' && !selectedSpecialDate) {
      setErrorMsg('Please pick a date first before adding special time slots.');
      return;
    }
    const label = buildAmPmSlot(pickerHour, pickerMinute, pickerMeridiem);
    if (currentSlotsBeingEdited.includes(label)) {
      setNotice(`${label} is already in this schedule.`);
      return;
    }
    setErrorMsg(null);
    updateCurrentTargetSlots([...currentSlotsBeingEdited, label]);
    setNotice(`Added ${label}. Click "Save & Publish" when done.`);
  };

  const startInlineEditSlot = (slot: string) => {
    const parts = parseSlotToAmPmParts(slot);
    setEditingSlotValue(slot);
    setEditSlotHour(parts.hour);
    setEditSlotMinute(parts.minute);
    setEditSlotMeridiem(parts.meridiem);
  };

  const commitInlineEditSlot = () => {
    if (!editingSlotValue) return;
    const nextLabel = buildAmPmSlot(editSlotHour, editSlotMinute, editSlotMeridiem);
    if (nextLabel === editingSlotValue) {
      setEditingSlotValue(null);
      return;
    }
    const replaced = currentSlotsBeingEdited.map((s) =>
      s === editingSlotValue ? nextLabel : s,
    );
    updateCurrentTargetSlots(replaced);
    setEditingSlotValue(null);
  };

  const handleRemoveSlot = (slot: string) => {
    const bookedCount = countBookedForSlot(slot);
    updateCurrentTargetSlots(currentSlotsBeingEdited.filter((s) => s !== slot));
    if (bookedCount > 0) {
      setErrorMsg(
        `Heads up: ${slot} currently has ${bookedCount} active appointment(s). You will be asked to confirm before saving, and existing bookings will NOT be cancelled.`,
      );
    }
  };

  const handleQuickFillSlots = () => {
    if (!editing) return;
    if (scheduleMode === 'dates' && !selectedSpecialDate) {
      setErrorMsg('Please pick a date first before generating special time slots.');
      return;
    }
    const generated = generateSlotsFromWindow(
      editing.startTime || '09:00',
      editing.endTime || '13:00',
      editing.slotDurationMinutes || 30,
    );
    if (generated.length === 0) {
      setErrorMsg('End time must be after start time to fill slots.');
      return;
    }
    setErrorMsg(null);
    updateCurrentTargetSlots([...currentSlotsBeingEdited, ...generated]);
    setNotice(`Added ${generated.length} time slots. Click "Save & Publish" to apply.`);
  };

  const toggleWeekday = (num: number) => {
    if (!editing) return;
    const set = new Set(editing.availableWeekdays || []);
    if (set.has(num)) set.delete(num);
    else set.add(num);
    setEditing({ ...editing, availableWeekdays: Array.from(set).sort() });
  };

  const handleCopyScheduleToDays = () => {
    if (!editing || copyTargets.length === 0) return;
    const sourceSlots = sortTimeSlots(currentSlotsBeingEdited);
    const nextWeekdayMap: Record<string, string[]> = { ...(editing.weekdaySchedules || {}) };
    const nextDays = new Set(editing.availableWeekdays || []);
    copyTargets.forEach((dayNum) => {
      nextWeekdayMap[String(dayNum)] = [...sourceSlots];
      nextDays.add(dayNum);
    });
    setEditing({
      ...editing,
      availableWeekdays: Array.from(nextDays).sort(),
      weekdaySchedules: nextWeekdayMap,
    });
    const labels = copyTargets.map((n) => WEEKDAY_SHORT[n]).join(', ');
    setNotice(`Copied ${sourceSlots.length} slot(s) to ${labels}. Click "Save & Publish" to make it live.`);
    setCopyTargets([]);
    setShowCopyMenu(false);
  };

  const handleClearWeekdayOverride = () => {
    if (!editing || selectedWeekdayTarget === 'default') return;
    const next = { ...(editing.weekdaySchedules || {}) };
    delete next[selectedWeekdayTarget];
    setEditing({ ...editing, weekdaySchedules: next });
  };

  const handleClearDateOverride = () => {
    if (!editing || !selectedSpecialDate) return;
    const next = { ...(editing.dateSchedules || {}) };
    delete next[selectedSpecialDate];
    setEditing({ ...editing, dateSchedules: next });
  };

  const handleAddBlockedDate = () => {
    if (!editing || !/^\d{4}-\d{2}-\d{2}$/.test(newBlockedDate)) return;
    const existing = new Set(editing.blockedDates || []);
    existing.add(newBlockedDate);
    setEditing({
      ...editing,
      blockedDates: Array.from(existing).sort(),
    });
    const affected = doctorActiveAppointments.filter((a) => a.date === newBlockedDate);
    if (affected.length > 0) {
      setErrorMsg(
        `Heads up: ${affected.length} active appointment(s) exist on ${newBlockedDate}. Existing bookings will stay intact and you will confirm before saving.`,
      );
    }
    setNewBlockedDate('');
  };

  const handleRemoveBlockedDate = (dateIso: string) => {
    if (!editing) return;
    setEditing({
      ...editing,
      blockedDates: (editing.blockedDates || []).filter((d) => d !== dateIso),
    });
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editing) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setErrorMsg('Please upload a JPG, PNG, or WebP photo.');
      return;
    }
    setUploadingPhoto(true);
    setErrorMsg(null);
    try {
      const dataUrl = await compressDoctorPhoto(file);
      setEditing({ ...editing, photoUrl: dataUrl });
      setNotice('Photo attached. Click "Save & Publish" to update the website.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not process the photo.');
    } finally {
      setUploadingPhoto(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleAddInlineSpecialization = async () => {
    if (inlineSpecName.trim().length < 2 || !editing) return;
    setSpecSaving(true);
    try {
      const name = inlineSpecName.trim();
      await onSaveSpecialization({
        id: sanitizeSlugId(name, 'spec'),
        name,
        active: true,
        sortOrder: specializations.length + 1,
      });
      setEditing({ ...editing, specialization: name });
      setInlineSpecName('');
      setAddingInlineSpec(false);
      setNotice(`Added specialization "${name}".`);
    } finally {
      setSpecSaving(false);
    }
  };

  const commitSaveDoctor = async (docToSave: DoctorProfile, summary: string) => {
    setSaving(true);
    setErrorMsg(null);
    try {
      await onSaveDoctor(docToSave, summary);
      setNotice(`Saved & published schedule for ${docToSave.fullName}. Changes are now live on the website.`);
      setEditing(null);
      setPendingSaveWarning(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save doctor details. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setErrorMsg(null);

    if (editing.fullName.trim().length < 2) {
      setEditorStep('details');
      setErrorMsg('Please enter the doctor’s full name.');
      return;
    }
    if (editing.specialization.trim().length < 2) {
      setEditorStep('details');
      setErrorMsg('Please select or add a specialization.');
      return;
    }
    if (editing.photoUrl && !isSafePhotoUrl(editing.photoUrl)) {
      setEditorStep('details');
      setErrorMsg('Please enter a valid https:// image link or upload a photo file.');
      return;
    }
    if (
      editing.scheduleStartDate &&
      editing.scheduleEndDate &&
      editing.scheduleEndDate < editing.scheduleStartDate
    ) {
      setEditorStep('schedule');
      setErrorMsg('"Valid Until" date must be on or after the "Valid From" date.');
      return;
    }

    const weekdayLabels = (editing.availableWeekdays || [])
      .map((n) => WEEKDAY_SHORT[n])
      .filter(Boolean)
      .join(', ');

    const normalized: DoctorProfile = {
      ...editing,
      id: editing.id || sanitizeSlugId(editing.fullName, 'doc'),
      availableDays: weekdayLabels,
      timeSlots: sortTimeSlots(editing.timeSlots || []),
    };

    const summary = `${editing.id ? 'Updated' : 'Added'} ${normalized.fullName} (${normalized.specialization}) — ${weekdayLabels || 'No recurring days'}, ${normalized.timeSlots.length} default slot(s)`;

    const affected = findAffectedAppointmentsForDraft(appointments, normalized);
    if (affected.length > 0) {
      setPendingSaveWarning({ doctor: normalized, affected, summary });
      return;
    }

    await commitSaveDoctor(normalized, summary);
  };

  const handleConfirmToggleActive = async () => {
    if (!docToToggleActive) return;
    setBusyAction(true);
    try {
      const nextActive = !docToToggleActive.active;
      await onSaveDoctor(
        { ...docToToggleActive, active: nextActive },
        `${nextActive ? 'Activated' : 'Deactivated'} ${docToToggleActive.fullName} on the public website`,
      );
      setNotice(
        nextActive
          ? `${docToToggleActive.fullName} is now visible on the website.`
          : `${docToToggleActive.fullName} is now hidden from new bookings. Existing appointments were kept safe.`,
      );
      setDocToToggleActive(null);
    } finally {
      setBusyAction(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!docToDelete) return;
    setBusyAction(true);
    try {
      await onRemoveDoctor(docToDelete);
      setNotice(`Removed ${docToDelete.fullName}. All past and confirmed appointments were preserved.`);
      setDocToDelete(null);
    } finally {
      setBusyAction(false);
    }
  };

  const handleAddSpec = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newSpecName.trim().length < 2) return;
    setSpecSaving(true);
    try {
      await onSaveSpecialization({
        id: sanitizeSlugId(newSpecName, 'spec'),
        name: newSpecName.trim(),
        active: true,
        sortOrder: specializations.length + 1,
      });
      setNewSpecName('');
      setNotice('Specialization added.');
    } finally {
      setSpecSaving(false);
    }
  };

  const toggleActiveAffected = docToToggleActive?.active
    ? getActiveAppointmentsForDoctor(appointments, docToToggleActive.id)
    : [];
  const deleteAffected = docToDelete
    ? getActiveAppointmentsForDoctor(appointments, docToDelete.id)
    : [];

  const renderAffectedList = (list: AppointmentRecord[]) => (
    <div className="mt-3 max-h-44 space-y-1.5 overflow-y-auto rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-left">
      <p className="text-[11px] font-semibold text-amber-200">
        {list.length} active appointment{list.length === 1 ? '' : 's'} will stay safe (not cancelled or moved):
      </p>
      {list.slice(0, 12).map((apt) => (
        <div
          key={apt.referenceId}
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-900/60 px-2.5 py-1.5 text-[11px] text-slate-200"
        >
          <span className="font-semibold">{apt.patientName}</span>
          <span className="font-mono text-amber-200">
            {apt.date} · {apt.timeSlot}
          </span>
          <span className="text-slate-400">
            {apt.tokenDisplay || apt.status}
          </span>
        </div>
      ))}
      {list.length > 12 && (
        <p className="text-[10px] text-amber-200/80">
          …and {list.length - 12} more active appointment(s).
        </p>
      )}
    </div>
  );

  return (
    <div className="space-y-5">
      {/* Notices */}
      {notice && (
        <div className="flex items-start justify-between gap-3 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-xs font-medium text-emerald-200">
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Dismiss message"
            className="text-emerald-300/80 hover:text-emerald-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="flex items-start justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-500/12 px-4 py-3 text-xs font-medium text-amber-100">
          <span className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            {errorMsg}
          </span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            aria-label="Dismiss alert"
            className="text-amber-300/80 hover:text-amber-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-lg font-semibold text-slate-100">
            Doctor &amp; Availability
          </h3>
          <p className="text-xs text-slate-400">
            Add doctors, set clinic days, and adjust AM/PM appointment timings. Published updates appear automatically on the website.
          </p>
        </div>
        <button
          type="button"
          onClick={openNewDoctor}
          className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-teal-500 px-4 text-sm font-semibold text-slate-950 shadow-sm transition hover:bg-teal-400"
        >
          <Plus className="h-4 w-4" />
          Add Doctor
        </button>
      </div>

      {/* Search & Filter Row */}
      <div className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-slate-700/60 bg-[#161e29]/80 p-3">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by doctor name, specialization, or room…"
            className="admin-dark-input h-10 w-full rounded-xl pl-9 pr-3 text-xs sm:text-sm"
          />
        </div>
        <select
          value={specFilter}
          onChange={(e) => setSpecFilter(e.target.value)}
          aria-label="Filter by specialization"
          className="admin-dark-input h-10 rounded-xl px-3 text-xs sm:text-sm"
        >
          <option value="all">All Specializations</option>
          {specializationOptions.map((sp) => (
            <option key={sp} value={sp}>
              {sp}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter by status"
          className="admin-dark-input h-10 rounded-xl px-3 text-xs sm:text-sm"
        >
          <option value="all">All Statuses</option>
          <option value="visible">Visible on Website</option>
          <option value="hidden">Hidden / Inactive</option>
          <option value="leave">On Leave</option>
          <option value="unavailable">Unavailable</option>
        </select>
      </div>

      {/* Guided 2-Step Doctor & Schedule Editor */}
      {editing && (
        <form
          ref={editorRef}
          onSubmit={handleSaveSubmit}
          className="rounded-2xl border border-teal-500/40 bg-[#141c26] p-4 shadow-2xl sm:p-6"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-700/60 pb-4">
            <div>
              <h4 className="font-display text-lg font-semibold text-slate-100">
                {editing.id ? `Editing: ${editing.fullName}` : 'Add a New Doctor'}
              </h4>
              <p className="mt-0.5 text-xs text-slate-400">
                Follow the two simple steps below, then press Save &amp; Publish.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setEditing(null)}
              aria-label="Close editor"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-700 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Step Switcher */}
          <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl bg-slate-900/70 p-1">
            <button
              type="button"
              onClick={() => setEditorStep('details')}
              className={`min-h-[42px] rounded-lg px-3 text-xs font-semibold transition sm:text-sm ${
                editorStep === 'details'
                  ? 'bg-teal-500 text-slate-950 shadow-xs'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              1. Doctor Details
            </button>
            <button
              type="button"
              onClick={() => setEditorStep('schedule')}
              className={`min-h-[42px] rounded-lg px-3 text-xs font-semibold transition sm:text-sm ${
                editorStep === 'schedule'
                  ? 'bg-teal-500 text-slate-950 shadow-xs'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              2. Days &amp; Slot Timings
            </button>
          </div>

          {/* STEP 1: DOCTOR DETAILS */}
          {editorStep === 'details' && (
            <div className="mt-5 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-200">
                    Doctor Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={editing.fullName}
                    onChange={(e) => setEditing({ ...editing, fullName: e.target.value })}
                    placeholder="Enter doctor’s full name"
                    className="admin-dark-input h-11 w-full rounded-xl px-3.5 text-sm"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-200">
                    Specialization *
                  </label>
                  {!addingInlineSpec ? (
                    <div className="flex gap-2">
                      <select
                        value={editing.specialization}
                        onChange={(e) => setEditing({ ...editing, specialization: e.target.value })}
                        className="admin-dark-input h-11 flex-1 rounded-xl px-3 text-sm"
                      >
                        <option value="">Choose specialization…</option>
                        {specializationOptions.map((sp) => (
                          <option key={sp} value={sp}>
                            {sp}
                          </option>
                        ))}
                        {editing.specialization &&
                          !specializationOptions.includes(editing.specialization) && (
                            <option value={editing.specialization}>
                              {editing.specialization}
                            </option>
                          )}
                      </select>
                      <button
                        type="button"
                        onClick={() => setAddingInlineSpec(true)}
                        className="inline-flex h-11 shrink-0 items-center gap-1 rounded-xl border border-slate-700 bg-slate-800 px-3 text-xs font-semibold text-slate-200 hover:border-teal-500/50"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        New
                      </button>
                    </div>
                  ) : (
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={inlineSpecName}
                        onChange={(e) => setInlineSpecName(e.target.value)}
                        placeholder="Type new specialization name"
                        className="admin-dark-input h-11 flex-1 rounded-xl px-3 text-sm"
                      />
                      <button
                        type="button"
                        disabled={specSaving}
                        onClick={handleAddInlineSpecialization}
                        className="h-11 rounded-xl bg-teal-500 px-3 text-xs font-semibold text-slate-950 hover:bg-teal-400"
                      >
                        Add
                      </button>
                      <button
                        type="button"
                        onClick={() => setAddingInlineSpec(false)}
                        className="h-11 rounded-xl border border-slate-700 px-2.5 text-slate-400 hover:text-slate-100"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-200">
                    Consultation Category <span className="font-normal text-slate-400">(optional)</span>
                  </label>
                  <input
                    type="text"
                    value={editing.consultationCategory || ''}
                    onChange={(e) =>
                      setEditing({ ...editing, consultationCategory: e.target.value })
                    }
                    placeholder="e.g., OPD, Follow-up, Specialist Visit"
                    className="admin-dark-input h-11 w-full rounded-xl px-3.5 text-sm"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-200">
                    Room / Location <span className="font-normal text-slate-400">(optional)</span>
                  </label>
                  <input
                    type="text"
                    value={editing.consultationLocation || ''}
                    onChange={(e) =>
                      setEditing({ ...editing, consultationLocation: e.target.value })
                    }
                    placeholder="e.g., Room 1, Ground Floor"
                    className="admin-dark-input h-11 w-full rounded-xl px-3.5 text-sm"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-200">
                    Availability Status
                  </label>
                  <select
                    value={editing.availabilityStatus || 'Available'}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        availabilityStatus: e.target.value as DoctorProfile['availabilityStatus'],
                      })
                    }
                    className="admin-dark-input h-11 w-full rounded-xl px-3 text-sm"
                  >
                    <option value="Available">Available for booking</option>
                    <option value="On Leave">On Leave (hide open dates)</option>
                    <option value="Unavailable">Unavailable (pause bookings)</option>
                  </select>
                </div>

                <div className="flex items-end pb-1">
                  <label className="flex min-h-[44px] w-full cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-700/80 bg-slate-900/50 px-3.5">
                    <div>
                      <p className="text-xs font-semibold text-slate-200">Show on Public Website</p>
                      <p className="text-[11px] text-slate-400">
                        Turn off to pause online bookings safely.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={editing.active}
                      onChange={(e) => setEditing({ ...editing, active: e.target.checked })}
                      className="h-5 w-5 rounded accent-teal-500"
                    />
                  </label>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-200">
                  Short Description <span className="font-normal text-slate-400">(optional, shown under specialization)</span>
                </label>
                <textarea
                  rows={2}
                  maxLength={600}
                  value={editing.description || ''}
                  onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                  placeholder="Write a brief note patients should know about consultations"
                  className="admin-dark-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>

              {/* Photo Upload or URL */}
              <div className="rounded-xl border border-slate-700/70 bg-slate-900/40 p-4">
                <p className="text-xs font-semibold text-slate-200">
                  Doctor Photo <span className="font-normal text-slate-400">(optional)</span>
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-4">
                  {editing.photoUrl ? (
                    <img
                      src={editing.photoUrl}
                      alt={editing.fullName || 'Doctor preview'}
                      className="h-14 w-14 rounded-xl border border-slate-700 object-cover"
                    />
                  ) : (
                    <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-teal-500/15 font-display text-sm font-semibold text-teal-300 ring-1 ring-teal-500/30">
                      {getInitials(editing.fullName || 'DR')}
                    </div>
                  )}

                  <div className="flex flex-1 flex-wrap items-center gap-2">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handlePhotoUpload}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={uploadingPhoto}
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-600 bg-slate-800 px-3.5 text-xs font-semibold text-slate-100 hover:border-teal-400"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      {uploadingPhoto ? 'Uploading…' : 'Upload Photo'}
                    </button>
                    {editing.photoUrl && (
                      <button
                        type="button"
                        onClick={() => setEditing({ ...editing, photoUrl: '' })}
                        className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 text-xs font-semibold text-rose-300 hover:bg-rose-500/20"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Remove
                      </button>
                    )}
                    <input
                      type="url"
                      value={editing.photoUrl?.startsWith('data:') ? '' : editing.photoUrl || ''}
                      onChange={(e) => setEditing({ ...editing, photoUrl: e.target.value })}
                      placeholder="…or paste an https:// image link"
                      className="admin-dark-input h-10 min-w-[200px] flex-1 rounded-xl px-3 text-xs"
                    />
                  </div>
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setEditorStep('schedule')}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-teal-500/40 bg-teal-500/15 px-5 text-xs font-semibold text-teal-200 hover:bg-teal-500/25 sm:text-sm"
                >
                  Next: Days &amp; Slot Timings
                </button>
              </div>
            </div>
          )}

          {/* STEP 2: DAYS & SLOT TIMINGS */}
          {editorStep === 'schedule' && (
            <div className="mt-5 space-y-5">
              {/* Max Patients per Slot & Validity Dates */}
              <div className="grid grid-cols-1 gap-3.5 rounded-xl border border-slate-700/70 bg-slate-900/40 p-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-200">
                    Max Patients per Time Slot
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setEditing({
                          ...editing,
                          defaultSlotCapacity: Math.max(1, (editing.defaultSlotCapacity || 1) - 1),
                        })
                      }
                      aria-label="Decrease slot capacity"
                      className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-700 bg-slate-800 text-slate-200 hover:border-teal-500"
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <input
                      type="number"
                      min={1}
                      max={50}
                      value={editing.defaultSlotCapacity || 1}
                      onChange={(e) =>
                        setEditing({
                          ...editing,
                          defaultSlotCapacity: Math.max(1, Math.min(50, Number(e.target.value) || 1)),
                        })
                      }
                      className="admin-dark-input h-10 w-20 rounded-xl text-center font-mono text-sm font-semibold"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setEditing({
                          ...editing,
                          defaultSlotCapacity: Math.min(50, (editing.defaultSlotCapacity || 1) + 1),
                        })
                      }
                      aria-label="Increase slot capacity"
                      className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-700 bg-slate-800 text-slate-200 hover:border-teal-500"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-200">
                    Schedule Valid From <span className="font-normal text-slate-400">(optional)</span>
                  </label>
                  <input
                    type="date"
                    value={editing.scheduleStartDate || ''}
                    onChange={(e) =>
                      setEditing({ ...editing, scheduleStartDate: e.target.value })
                    }
                    className="admin-dark-input h-10 w-full rounded-xl px-3 text-xs sm:text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-200">
                    Valid Until <span className="font-normal text-slate-400">(optional)</span>
                  </label>
                  <input
                    type="date"
                    value={editing.scheduleEndDate || ''}
                    onChange={(e) =>
                      setEditing({ ...editing, scheduleEndDate: e.target.value })
                    }
                    className="admin-dark-input h-10 w-full rounded-xl px-3 text-xs sm:text-sm"
                  />
                </div>
              </div>

              {/* Weekly Days Checkboxes */}
              <div>
                <p className="text-xs font-semibold text-slate-200">
                  Which days does this doctor see patients?
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {WEEKDAYS.map((day) => {
                    const active = (editing.availableWeekdays || []).includes(day.num);
                    return (
                      <button
                        key={day.num}
                        type="button"
                        onClick={() => toggleWeekday(day.num)}
                        className={`inline-flex min-h-[40px] min-w-[60px] items-center justify-center gap-1 rounded-xl border px-3 text-xs font-semibold transition ${
                          active
                            ? 'border-teal-400/70 bg-teal-500/20 text-teal-100'
                            : 'border-slate-700 bg-slate-900/60 text-slate-400 hover:border-slate-500'
                        }`}
                      >
                        {active && <Check className="h-3.5 w-3.5 text-teal-300" />}
                        {day.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Mode Switch: Weekly Timings vs Specific Calendar Dates */}
              <div className="flex flex-wrap items-center gap-2 border-b border-slate-700/60 pb-3">
                <button
                  type="button"
                  onClick={() => setScheduleMode('weekly')}
                  className={`min-h-[38px] rounded-xl px-4 text-xs font-semibold transition ${
                    scheduleMode === 'weekly'
                      ? 'bg-slate-200 text-slate-950'
                      : 'border border-slate-700 bg-slate-900/50 text-slate-300 hover:border-slate-500'
                  }`}
                >
                  Weekly Timings
                </button>
                <button
                  type="button"
                  onClick={() => setScheduleMode('dates')}
                  className={`min-h-[38px] rounded-xl px-4 text-xs font-semibold transition ${
                    scheduleMode === 'dates'
                      ? 'bg-slate-200 text-slate-950'
                      : 'border border-slate-700 bg-slate-900/50 text-slate-300 hover:border-slate-500'
                  }`}
                >
                  Special Dates &amp; Holidays
                </button>
              </div>

              {scheduleMode === 'weekly' ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-700/60 bg-slate-900/40 p-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="mr-1 text-[11px] font-semibold text-slate-400">
                      Edit timings for:
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedWeekdayTarget('default')}
                      className={`min-h-[32px] rounded-lg px-2.5 text-xs font-semibold transition ${
                        selectedWeekdayTarget === 'default'
                          ? 'bg-teal-500 text-slate-950'
                          : 'border border-slate-700 bg-slate-800 text-slate-300 hover:border-teal-500/50'
                      }`}
                    >
                      All Days (Default)
                    </button>
                    {WEEKDAYS.map((day) => {
                      const isCustom = Array.isArray(editing.weekdaySchedules?.[String(day.num)]);
                      const isSelected = selectedWeekdayTarget === String(day.num);
                      return (
                        <button
                          key={day.num}
                          type="button"
                          onClick={() => setSelectedWeekdayTarget(String(day.num))}
                          className={`min-h-[32px] rounded-lg px-2.5 text-xs font-semibold transition ${
                            isSelected
                              ? 'bg-teal-500 text-slate-950'
                              : isCustom
                                ? 'border border-amber-400/50 bg-amber-500/15 text-amber-200'
                                : 'border border-slate-700 bg-slate-800 text-slate-300 hover:border-slate-500'
                          }`}
                        >
                          {day.label}
                          {isCustom ? ' *' : ''}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-2">
                    {hasCustomWeekdayOverride && (
                      <button
                        type="button"
                        onClick={handleClearWeekdayOverride}
                        className="text-[11px] font-semibold text-amber-300 hover:underline"
                      >
                        Reset to default
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowCopyMenu((v) => !v)}
                      className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-slate-600 bg-slate-800 px-2.5 text-[11px] font-semibold text-slate-200 hover:border-teal-400"
                    >
                      <Copy className="h-3 w-3" />
                      Copy to other days
                    </button>
                  </div>

                  {showCopyMenu && (
                    <div className="mt-2 flex w-full flex-wrap items-center gap-2 border-t border-slate-700/60 pt-3">
                      <span className="text-[11px] text-slate-300">Copy these times to:</span>
                      {WEEKDAYS.map((day) => {
                        const checked = copyTargets.includes(day.num);
                        return (
                          <button
                            key={day.num}
                            type="button"
                            onClick={() =>
                              setCopyTargets((prev) =>
                                checked ? prev.filter((n) => n !== day.num) : [...prev, day.num],
                              )
                            }
                            className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                              checked
                                ? 'border-teal-400 bg-teal-500/25 text-teal-100'
                                : 'border-slate-700 bg-slate-900 text-slate-400'
                            }`}
                          >
                            {day.label}
                          </button>
                        );
                      })}
                      <button
                        type="button"
                        disabled={copyTargets.length === 0}
                        onClick={handleCopyScheduleToDays}
                        className="rounded-lg bg-teal-500 px-3 py-1 text-[11px] font-semibold text-slate-950 disabled:opacity-40"
                      >
                        Apply Copy
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  {/* Special date override picker */}
                  <div className="rounded-xl border border-slate-700/70 bg-slate-900/40 p-4">
                    <p className="text-xs font-semibold text-slate-200">
                      Special Consultation Date / Different Timings
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      Pick a specific calendar date to give it custom morning, afternoon, evening, or night slots.
                    </p>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <input
                        type="date"
                        value={selectedSpecialDate}
                        onChange={(e) => setSelectedSpecialDate(e.target.value)}
                        className="admin-dark-input h-10 flex-1 rounded-xl px-3 text-xs sm:text-sm"
                      />
                      {hasCustomDateOverride && (
                        <button
                          type="button"
                          onClick={handleClearDateOverride}
                          className="h-10 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 text-xs font-semibold text-rose-300"
                        >
                          Remove Override
                        </button>
                      )}
                    </div>
                    {Object.keys(editing.dateSchedules || {}).length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {Object.keys(editing.dateSchedules || {})
                          .sort()
                          .map((iso) => (
                            <button
                              key={iso}
                              type="button"
                              onClick={() => setSelectedSpecialDate(iso)}
                              className={`rounded-lg border px-2.5 py-1 font-mono text-[11px] ${
                                selectedSpecialDate === iso
                                  ? 'border-teal-400 bg-teal-500/20 text-teal-100'
                                  : 'border-slate-700 bg-slate-800 text-slate-300'
                              }`}
                            >
                              {iso} ({editing.dateSchedules?.[iso]?.length || 0})
                            </button>
                          ))}
                      </div>
                    )}
                  </div>

                  {/* Holidays / Blocked dates */}
                  <div className="rounded-xl border border-slate-700/70 bg-slate-900/40 p-4">
                    <p className="text-xs font-semibold text-slate-200">
                      Blocked Dates / Holidays (No Bookings)
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      Patients will not be able to request new appointments on these dates.
                    </p>
                    <div className="mt-3 flex items-center gap-2">
                      <input
                        type="date"
                        value={newBlockedDate}
                        onChange={(e) => setNewBlockedDate(e.target.value)}
                        className="admin-dark-input h-10 flex-1 rounded-xl px-3 text-xs sm:text-sm"
                      />
                      <button
                        type="button"
                        disabled={!newBlockedDate}
                        onClick={handleAddBlockedDate}
                        className="inline-flex h-10 items-center gap-1 rounded-xl border border-amber-500/40 bg-amber-500/15 px-3.5 text-xs font-semibold text-amber-200 disabled:opacity-40"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Block
                      </button>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {(editing.blockedDates || []).map((iso) => (
                        <span
                          key={iso}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/35 bg-amber-500/10 px-2.5 py-1 font-mono text-[11px] text-amber-200"
                        >
                          {iso}
                          <button
                            type="button"
                            onClick={() => handleRemoveBlockedDate(iso)}
                            aria-label={`Unblock ${iso}`}
                            className="text-amber-300/80 hover:text-white"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      ))}
                      {(editing.blockedDates || []).length === 0 && (
                        <p className="text-[11px] text-slate-500">No blocked dates added.</p>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Visual AM/PM Slot Builder */}
              <div className="rounded-2xl border border-slate-700/80 bg-[#101720] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-slate-100">
                      {activeSlotTargetLabel}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Times are automatically grouped into Morning, Afternoon, Evening, and Night on the public website.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowQuickFill((v) => !v)}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-3 text-[11px] font-semibold text-slate-300 hover:border-teal-500/50"
                  >
                    <Wand2 className="h-3.5 w-3.5 text-teal-400" />
                    Quick-fill time range
                    <ChevronDown
                      className={`h-3.5 w-3.5 transition-transform ${showQuickFill ? 'rotate-180' : ''}`}
                    />
                  </button>
                </div>

                {/* Quick Period Presets + AM/PM Picker */}
                <div className="mt-4 space-y-3 rounded-xl border border-slate-700/60 bg-slate-900/60 p-3">
                  <div className="flex flex-wrap gap-1.5">
                    {TIME_PERIOD_META.map((meta) => {
                      const Icon = PERIOD_ICON[meta.id];
                      const active = pickerPeriod === meta.id;
                      return (
                        <button
                          key={meta.id}
                          type="button"
                          onClick={() => handleSelectPeriodPreset(meta.id)}
                          className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-semibold transition ${
                            active
                              ? 'border-teal-400/70 bg-teal-500/20 text-teal-100'
                              : 'border-slate-700 bg-slate-800/60 text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          <Icon className="h-3 w-3" />
                          {meta.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label="Hour"
                      value={pickerHour}
                      onChange={(e) => setPickerHour(Number(e.target.value))}
                      className="admin-dark-input h-10 rounded-xl px-3 font-mono text-sm font-semibold"
                    >
                      {Array.from({ length: 12 }, (_, i) => i + 1).map((h) => (
                        <option key={h} value={h}>
                          {String(h).padStart(2, '0')}
                        </option>
                      ))}
                    </select>
                    <span className="font-mono text-slate-400">:</span>
                    <select
                      aria-label="Minute"
                      value={pickerMinute}
                      onChange={(e) => setPickerMinute(Number(e.target.value))}
                      className="admin-dark-input h-10 rounded-xl px-3 font-mono text-sm font-semibold"
                    >
                      {MINUTE_OPTIONS.map((m) => (
                        <option key={m} value={m}>
                          {String(m).padStart(2, '0')}
                        </option>
                      ))}
                    </select>
                    <div className="inline-flex overflow-hidden rounded-xl border border-slate-700">
                      <button
                        type="button"
                        onClick={() => setPickerMeridiem('AM')}
                        className={`h-10 px-3 text-xs font-bold ${
                          pickerMeridiem === 'AM'
                            ? 'bg-teal-500 text-slate-950'
                            : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        AM
                      </button>
                      <button
                        type="button"
                        onClick={() => setPickerMeridiem('PM')}
                        className={`h-10 px-3 text-xs font-bold ${
                          pickerMeridiem === 'PM'
                            ? 'bg-teal-500 text-slate-950'
                            : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        PM
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={handleAddSingleSlot}
                      className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-teal-500 px-4 text-xs font-semibold text-slate-950 hover:bg-teal-400"
                    >
                      <Plus className="h-4 w-4" />
                      Add {buildAmPmSlot(pickerHour, pickerMinute, pickerMeridiem)}
                    </button>
                  </div>
                </div>

                {/* Optional Quick Range Filler */}
                {showQuickFill && (
                  <div className="mt-3 grid grid-cols-2 gap-3 rounded-xl border border-slate-700/60 bg-slate-900/40 p-3 sm:grid-cols-4 sm:items-end">
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                        From Time
                      </label>
                      <input
                        type="time"
                        value={editing.startTime || '09:00'}
                        onChange={(e) => setEditing({ ...editing, startTime: e.target.value })}
                        className="admin-dark-input h-10 w-full rounded-xl px-2.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                        To Time
                      </label>
                      <input
                        type="time"
                        value={editing.endTime || '13:00'}
                        onChange={(e) => setEditing({ ...editing, endTime: e.target.value })}
                        className="admin-dark-input h-10 w-full rounded-xl px-2.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                        Gap (minutes)
                      </label>
                      <select
                        value={editing.slotDurationMinutes || 30}
                        onChange={(e) =>
                          setEditing({
                            ...editing,
                            slotDurationMinutes: Number(e.target.value) || 30,
                          })
                        }
                        className="admin-dark-input h-10 w-full rounded-xl px-2.5 text-xs"
                      >
                        <option value={10}>10 min</option>
                        <option value={15}>15 min</option>
                        <option value={20}>20 min</option>
                        <option value={30}>30 min</option>
                        <option value={45}>45 min</option>
                        <option value={60}>60 min</option>
                      </select>
                    </div>
                    <button
                      type="button"
                      onClick={handleQuickFillSlots}
                      className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-teal-500/40 bg-teal-500/15 px-3 text-xs font-semibold text-teal-200 hover:bg-teal-500/25"
                    >
                      <Wand2 className="h-3.5 w-3.5" />
                      Fill Slots
                    </button>
                  </div>
                )}

                {/* Grouped Live Preview */}
                <div className="mt-4 space-y-3">
                  {groupedEditingSlots.map((group) => {
                    const Icon = PERIOD_ICON[group.period];
                    return (
                      <div
                        key={group.period}
                        className="rounded-xl border border-slate-700/60 bg-slate-900/50 p-3"
                      >
                        <div className="mb-2 flex items-center justify-between text-xs">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-200">
                            <Icon className="h-3.5 w-3.5 text-teal-400" />
                            {group.label}
                          </span>
                          <span className="text-[11px] text-slate-400">{group.rangeLabel}</span>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          {group.items.map((slot) => {
                            const bookedCount = countBookedForSlot(slot);
                            const isEditingThis = editingSlotValue === slot;
                            if (isEditingThis) {
                              return (
                                <div
                                  key={slot}
                                  className="inline-flex items-center gap-1 rounded-lg border border-teal-400 bg-slate-950 p-1"
                                >
                                  <select
                                    value={editSlotHour}
                                    onChange={(e) => setEditSlotHour(Number(e.target.value))}
                                    className="rounded bg-slate-800 px-1 py-0.5 font-mono text-[11px] text-slate-100"
                                  >
                                    {Array.from({ length: 12 }, (_, i) => i + 1).map((h) => (
                                      <option key={h} value={h}>
                                        {String(h).padStart(2, '0')}
                                      </option>
                                    ))}
                                  </select>
                                  <span className="text-slate-500">:</span>
                                  <select
                                    value={editSlotMinute}
                                    onChange={(e) => setEditSlotMinute(Number(e.target.value))}
                                    className="rounded bg-slate-800 px-1 py-0.5 font-mono text-[11px] text-slate-100"
                                  >
                                    {MINUTE_OPTIONS.map((m) => (
                                      <option key={m} value={m}>
                                        {String(m).padStart(2, '0')}
                                      </option>
                                    ))}
                                  </select>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setEditSlotMeridiem((p) => (p === 'AM' ? 'PM' : 'AM'))
                                    }
                                    className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold text-teal-300"
                                  >
                                    {editSlotMeridiem}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={commitInlineEditSlot}
                                    aria-label="Save time"
                                    className="rounded bg-teal-500 p-1 text-slate-950"
                                  >
                                    <Check className="h-3 w-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingSlotValue(null)}
                                    aria-label="Cancel edit"
                                    className="p-1 text-slate-400"
                                  >
                                    <X className="h-3 w-3" />
                                  </button>
                                </div>
                              );
                            }

                            return (
                              <span
                                key={slot}
                                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-mono text-xs font-semibold ${
                                  bookedCount > 0
                                    ? 'border-amber-500/40 bg-amber-500/12 text-amber-100'
                                    : 'border-slate-700 bg-slate-800/80 text-slate-100'
                                }`}
                              >
                                {slot}
                                {bookedCount > 0 && (
                                  <span
                                    title={`${bookedCount} active appointment(s) booked`}
                                    className="rounded bg-amber-500/25 px-1 font-sans text-[9px] font-bold text-amber-200"
                                  >
                                    {bookedCount} booked
                                  </span>
                                )}
                                <button
                                  type="button"
                                  onClick={() => startInlineEditSlot(slot)}
                                  title={`Change ${slot}`}
                                  aria-label={`Edit ${slot}`}
                                  className="text-slate-400 hover:text-teal-300"
                                >
                                  <Edit3 className="h-3 w-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveSlot(slot)}
                                  title={`Remove ${slot}`}
                                  aria-label={`Remove ${slot}`}
                                  className="text-slate-400 hover:text-rose-400"
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              </span>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}

                  {groupedEditingSlots.length === 0 && (
                    <p className="rounded-xl border border-dashed border-slate-700 px-4 py-5 text-center text-xs text-slate-400">
                      No appointment times added yet. Use the AM/PM picker above or click “Quick-fill time range”.
                    </p>
                  )}
                </div>

                {/* Also reference helper warning if doctor has upcoming bookings */}
                {doctorActiveAppointments.length > 0 && (
                  <p className="mt-3 text-[11px] text-amber-200/85">
                    Protected: This doctor currently has {doctorActiveAppointments.length} active/confirmed appointment(s). Changing future slots will never delete or move existing bookings.
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Save & Publish Footer */}
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-700/60 pt-4">
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="min-h-[42px] rounded-xl border border-slate-700 bg-slate-800 px-4 text-xs font-semibold text-slate-300 hover:bg-slate-700 sm:text-sm"
            >
              Cancel
            </button>
            <div className="flex items-center gap-2">
              {editorStep === 'details' && (
                <button
                  type="button"
                  onClick={() => setEditorStep('schedule')}
                  className="min-h-[42px] rounded-xl border border-slate-600 bg-slate-800 px-4 text-xs font-semibold text-slate-100 hover:border-teal-400 sm:text-sm"
                >
                  Edit Timings
                </button>
              )}
              <button
                type="submit"
                disabled={saving}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-teal-500 px-6 text-xs font-semibold text-slate-950 shadow-sm transition hover:bg-teal-400 disabled:opacity-60 sm:text-sm"
              >
                <Check className="h-4 w-4" />
                {saving ? 'Saving…' : 'Save & Publish'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Doctor Cards Directory */}
      <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
        {filteredDoctors.map((doc) => {
          const activeCount = getActiveAppointmentsForDoctor(appointments, doc.id).length;
          const slotGroups = groupSlotsByPeriod(doc.timeSlots || [], (s) => s);
          const customDateCount = Object.keys(doc.dateSchedules || {}).length;
          return (
            <div
              key={doc.id}
              className={`flex flex-col justify-between rounded-2xl border p-4 transition ${
                doc.active
                  ? 'border-slate-700/70 bg-[#161e29]/90 hover:border-teal-500/40'
                  : 'border-slate-800 bg-[#121821]/70 opacity-80'
              }`}
            >
              <div>
                <div className="flex items-start gap-3">
                  {doc.photoUrl ? (
                    <img
                      src={doc.photoUrl}
                      alt={doc.fullName}
                      className="h-11 w-11 shrink-0 rounded-xl border border-slate-700 object-cover"
                    />
                  ) : (
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-teal-500/15 font-display text-xs font-semibold text-teal-300 ring-1 ring-teal-500/25">
                      {getInitials(doc.fullName)}
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="truncate font-display text-base font-semibold text-slate-100">
                        {doc.fullName}
                      </h4>
                      <span
                        className={`shrink-0 rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                          !doc.active
                            ? 'bg-slate-700/70 text-slate-300'
                            : doc.availabilityStatus === 'On Leave'
                              ? 'bg-amber-500/20 text-amber-200'
                              : doc.availabilityStatus === 'Unavailable'
                                ? 'bg-rose-500/20 text-rose-200'
                                : 'bg-emerald-500/20 text-emerald-200'
                        }`}
                      >
                        {!doc.active ? 'Hidden' : doc.availabilityStatus || 'Available'}
                      </span>
                    </div>
                    <p className="truncate text-xs font-medium text-teal-300">
                      {doc.specialization}
                      {doc.consultationCategory ? ` · ${doc.consultationCategory}` : ''}
                    </p>
                    {doc.consultationLocation && (
                      <p className="mt-0.5 flex items-center gap-1 truncate text-[11px] text-slate-400">
                        <MapPin className="h-3 w-3 shrink-0" />
                        {doc.consultationLocation}
                      </p>
                    )}
                  </div>
                </div>

                <div className="mt-3 space-y-1.5 border-t border-slate-700/60 pt-3 text-xs text-slate-300">
                  <p className="flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 shrink-0 text-teal-400" />
                    <span className="truncate">
                      {(doc.availableWeekdays || [1, 2, 3, 4, 5, 6])
                        .map((n) => WEEKDAY_SHORT[n])
                        .filter(Boolean)
                        .join(', ') || 'No weekly days'}
                    </span>
                  </p>
                  <p className="flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 shrink-0 text-teal-400" />
                    <span>
                      {(doc.timeSlots || []).length} slot(s) · {doc.defaultSlotCapacity || 1}{' '}
                      patient/slot
                      {slotGroups.length > 0
                        ? ` · ${slotGroups.map((g) => g.label).join(', ')}`
                        : ''}
                    </span>
                  </p>
                  {(customDateCount > 0 || (doc.blockedDates?.length || 0) > 0) && (
                    <p className="text-[11px] text-slate-400">
                      {customDateCount > 0 ? `${customDateCount} special date(s)` : ''}
                      {customDateCount > 0 && (doc.blockedDates?.length || 0) > 0 ? ' · ' : ''}
                      {(doc.blockedDates?.length || 0) > 0
                        ? `${doc.blockedDates!.length} blocked date(s)`
                        : ''}
                    </p>
                  )}
                  {activeCount > 0 && (
                    <p className="text-[11px] font-medium text-amber-300">
                      {activeCount} active appointment(s) booked
                    </p>
                  )}
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-slate-700/60 pt-3">
                <button
                  type="button"
                  onClick={() => openEditDoctor(doc, 'details')}
                  className="inline-flex min-h-[34px] flex-1 items-center justify-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 text-xs font-semibold text-slate-200 hover:border-teal-500/50"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  Edit Profile
                </button>
                <button
                  type="button"
                  onClick={() => openEditDoctor(doc, 'schedule')}
                  className="inline-flex min-h-[34px] flex-1 items-center justify-center gap-1 rounded-lg border border-teal-500/35 bg-teal-500/12 px-2.5 text-xs font-semibold text-teal-200 hover:bg-teal-500/20"
                >
                  <Clock className="h-3.5 w-3.5" />
                  Edit Schedule
                </button>
                <button
                  type="button"
                  onClick={() => setDocToToggleActive(doc)}
                  title={doc.active ? 'Hide from website' : 'Show on website'}
                  aria-label={doc.active ? `Deactivate ${doc.fullName}` : `Activate ${doc.fullName}`}
                  className="inline-flex min-h-[34px] items-center justify-center rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 text-slate-300 hover:border-amber-400/50 hover:text-amber-200"
                >
                  {doc.active ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => setDocToDelete(doc)}
                  title="Remove doctor"
                  aria-label={`Remove ${doc.fullName}`}
                  className="inline-flex min-h-[34px] items-center justify-center rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 text-rose-300 hover:bg-rose-500/20"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          );
        })}

        {filteredDoctors.length === 0 && (
          <div className="col-span-full rounded-2xl border border-dashed border-slate-700 bg-[#141c26]/70 px-6 py-10 text-center">
            <p className="text-sm font-semibold text-slate-200">
              No doctors match your search or filter.
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Clear your filters or click “Add Doctor” to publish a new doctor schedule.
            </p>
          </div>
        )}
      </div>

      {/* Specializations Directory */}
      <div
        id="admin-specializations-panel"
        className="rounded-2xl border border-slate-700/70 bg-[#161e29]/90 p-5"
      >
        <h4 className="font-display text-base font-semibold text-slate-100">
          Specializations Directory
        </h4>
        <p className="mt-0.5 text-xs text-slate-400">
          Add clinic departments so they appear inside the specialization dropdown when adding or editing doctors.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {specializations.map((sp) => (
            <span
              key={sp.id}
              className="rounded-lg border border-slate-700 bg-slate-900/70 px-3 py-1.5 text-xs font-medium text-slate-200"
            >
              {sp.name}
            </span>
          ))}
          {specializations.length === 0 && (
            <p className="text-xs text-slate-500">
              No specializations saved yet. Add one below.
            </p>
          )}
        </div>
        <form onSubmit={handleAddSpec} className="mt-4 flex flex-wrap gap-2">
          <input
            type="text"
            value={newSpecName}
            onChange={(e) => setNewSpecName(e.target.value)}
            placeholder="Add a specialization name"
            className="admin-dark-input min-h-[40px] min-w-[200px] max-w-sm flex-1 rounded-xl px-3.5 text-xs sm:text-sm"
          />
          <button
            type="submit"
            disabled={specSaving || newSpecName.trim().length < 2}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-teal-500/40 bg-teal-500/15 px-4 text-xs font-semibold text-teal-200 hover:bg-teal-500/25 disabled:opacity-45"
          >
            <Plus className="h-3.5 w-3.5" />
            {specSaving ? 'Adding…' : 'Add Specialization'}
          </button>
        </form>
      </div>

      {/* Warning Modal: Saving schedule change that affects existing appointments */}
      <ConfirmModal
        open={Boolean(pendingSaveWarning)}
        title="Existing appointments need your attention"
        description={`Some slots, days, or availability settings you changed affect booked patients for ${pendingSaveWarning?.doctor.fullName || ''}. Save this updated schedule anyway?`}
        confirmLabel="Save Schedule (Keep Bookings)"
        cancelLabel="Go Back & Review"
        variant="primary"
        busy={saving}
        onConfirm={() => {
          if (pendingSaveWarning) {
            void commitSaveDoctor(pendingSaveWarning.doctor, pendingSaveWarning.summary);
          }
        }}
        onCancel={() => setPendingSaveWarning(null)}
      >
        {pendingSaveWarning && renderAffectedList(pendingSaveWarning.affected)}
      </ConfirmModal>

      {/* Confirm Modal: Deactivate / Activate Doctor */}
      <ConfirmModal
        open={Boolean(docToToggleActive)}
        title={
          docToToggleActive?.active
            ? 'Hide doctor from new bookings?'
            : 'Show doctor on public website?'
        }
        description={
          docToToggleActive?.active
            ? `Hide "${docToToggleActive.fullName}" from patients on the website? No new appointments can be booked while hidden.`
            : `Make "${docToToggleActive?.fullName || ''}" visible for patients to book again?`
        }
        confirmLabel={docToToggleActive?.active ? 'Deactivate Doctor' : 'Activate Doctor'}
        variant={docToToggleActive?.active ? 'danger' : 'primary'}
        busy={busyAction}
        onConfirm={handleConfirmToggleActive}
        onCancel={() => setDocToToggleActive(null)}
      >
        {toggleActiveAffected.length > 0 && renderAffectedList(toggleActiveAffected)}
      </ConfirmModal>

      {/* Confirm Modal: Delete Doctor */}
      <ConfirmModal
        open={Boolean(docToDelete)}
        title="Remove doctor record?"
        description={`Remove "${docToDelete?.fullName || ''}" from the directory? Historical and confirmed appointments will always be preserved.`}
        confirmLabel="Remove Doctor"
        variant="danger"
        busy={busyAction}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDocToDelete(null)}
      >
        {deleteAffected.length > 0 && renderAffectedList(deleteAffected)}
      </ConfirmModal>
    </div>
  );
};
