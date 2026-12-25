import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  Globe,
  GripVertical,
  History,
  Image as ImageIcon,
  Layers,
  Megaphone,
  Monitor,
  Plus,
  RotateCcw,
  Save,
  Search,
  Smartphone,
  Sparkles,
  Stethoscope,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  CLINIC_PHOTOS,
  DEFAULT_WEBSITE_CONTENT,
  OFFICIAL_MAPS_URL,
} from '../../data/clinicDefaults';
import {
  ClinicService,
  DoctorProfile,
  GalleryItem,
  SocialLinkItem,
  WebsiteAnnouncement,
  WebsiteContent,
  WebsiteSectionConfig,
  WebsiteVersionRecord,
} from '../../types/clinic';
import { formatIstDateTime } from '../../lib/timeIst';
import { ConfirmModal } from './ConfirmModal';

type EditorSectionId =
  | 'home'
  | 'about'
  | 'services'
  | 'doctors'
  | 'gallery'
  | 'contact'
  | 'images'
  | 'announcements'
  | 'seo'
  | 'layout'
  | 'history';

interface AdminWebsiteEditorTabProps {
  initialDraft: WebsiteContent | null;
  initialPublished: WebsiteContent | null;
  versions: WebsiteVersionRecord[];
  services: ClinicService[];
  socialLinks: SocialLinkItem[];
  doctors: DoctorProfile[];
  galleryItems: GalleryItem[];
  onSaveDraft: (content: WebsiteContent) => Promise<void>;
  onPublish: (content: WebsiteContent, label?: string) => Promise<void>;
  onSaveService: (service: ClinicService) => Promise<void>;
  onDeleteService: (service: ClinicService) => Promise<void>;
  onSaveSocialLink: (link: SocialLinkItem) => Promise<void>;
  onNavigateTab: (tab: string) => void;
}

const EDITOR_TABS: Array<{
  id: EditorSectionId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'home', label: 'Home Page', icon: Globe },
  { id: 'about', label: 'About Us', icon: Sparkles },
  { id: 'services', label: 'Services', icon: Layers },
  { id: 'doctors', label: 'Doctors', icon: Stethoscope },
  { id: 'gallery', label: 'Gallery', icon: ImageIcon },
  { id: 'contact', label: 'Contact & Social', icon: Globe },
  { id: 'images', label: 'Images & Banners', icon: Upload },
  { id: 'announcements', label: 'Announcements', icon: Megaphone },
  { id: 'seo', label: 'SEO & Metadata', icon: Search },
  { id: 'layout', label: 'Section Order', icon: GripVertical },
  { id: 'history', label: 'Version History', icon: History },
];

function isSafeImageSrc(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/')) return true;
  if (/^data:image\/(jpeg|jpg|png|webp);base64,/i.test(trimmed)) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

async function compressImageFile(file: File): Promise<string> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('Only JPEG, PNG, or WebP images are supported.');
  }
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.readAsDataURL(file);
  });
  return new Promise<string>((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const maxWidth = 1280;
      const scale = Math.min(1, maxWidth / img.width);
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Image compression unavailable in this browser.'));
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/jpeg', 0.78));
    };
    img.onerror = () => reject(new Error('Invalid image file.'));
    img.src = dataUrl;
  });
}

export const AdminWebsiteEditorTab: React.FC<AdminWebsiteEditorTabProps> = ({
  initialDraft,
  initialPublished,
  versions,
  services,
  socialLinks,
  doctors,
  galleryItems,
  onSaveDraft,
  onPublish,
  onSaveService,
  onDeleteService,
  onSaveSocialLink,
  onNavigateTab,
}) => {
  const baseline = initialDraft || initialPublished || DEFAULT_WEBSITE_CONTENT;
  const [content, setContent] = useState<WebsiteContent>(baseline);
  const [activeSection, setActiveSection] = useState<EditorSectionId>('home');
  const [previewMode, setPreviewMode] = useState<'desktop' | 'mobile'>('desktop');
  const [showPreview, setShowPreview] = useState(true);
  const [dirty, setDirty] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [confirmPublishOpen, setConfirmPublishOpen] = useState(false);
  const [publishLabel, setPublishLabel] = useState('');
  const [restoreVersionTarget, setRestoreVersionTarget] = useState<WebsiteVersionRecord | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [dragSectionIdx, setDragSectionIdx] = useState<number | null>(null);

  // Local announcement composer
  const [newAnnText, setNewAnnText] = useState('');
  const [newAnnTone, setNewAnnTone] = useState<'teal' | 'amber' | 'info'>('teal');

  // Inline outpatient service composer
  const [svcName, setSvcName] = useState('');
  const [svcDesc, setSvcDesc] = useState('');
  const [svcSaving, setSvcSaving] = useState(false);

  // Social links draft edit
  const [localSocials, setLocalSocials] = useState<SocialLinkItem[]>(socialLinks);

  useEffect(() => {
    setLocalSocials(socialLinks);
  }, [socialLinks]);

  useEffect(() => {
    if (!dirty) {
      setContent(initialDraft || initialPublished || DEFAULT_WEBSITE_CONTENT);
    }
  }, [initialDraft, initialPublished, dirty]);

  // Warn before closing tab with unsaved edits
  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [dirty]);

  const updateField = <K extends keyof WebsiteContent>(key: K, value: WebsiteContent[K]) => {
    setContent((prev) => ({ ...prev, [key]: value }));
    setDirty(true);
    setNotice(null);
  };

  const handleSaveDraftClick = async () => {
    setSavingDraft(true);
    setNotice(null);
    try {
      await onSaveDraft(content);
      setDirty(false);
      setNotice({ type: 'ok', text: 'Draft saved privately. Visitors still see the published site until you publish.' });
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Failed to save draft.' });
    } finally {
      setSavingDraft(false);
    }
  };

  const handleConfirmPublish = async () => {
    // Validate image URLs before publishing
    const imgFields: Array<[string, string]> = [
      ['Hero banner image', content.heroImageUrl],
      ['About image', content.aboutImageUrl],
      ['Diagnostics image', content.diagnosticsImageUrl],
      ['Procedure room image', content.procedureImageUrl],
    ];
    for (const [label, url] of imgFields) {
      if (!isSafeImageSrc(url)) {
        setConfirmPublishOpen(false);
        setNotice({ type: 'err', text: `${label} must be a valid https:// URL, clinic asset path, or uploaded image.` });
        return;
      }
    }

    setPublishing(true);
    setNotice(null);
    try {
      await onPublish(content, publishLabel.trim() || undefined);
      setDirty(false);
      setPublishLabel('');
      setConfirmPublishOpen(false);
      setNotice({
        type: 'ok',
        text: 'Published live! A backup snapshot was saved to Version History automatically.',
      });
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Publish failed.' });
    } finally {
      setPublishing(false);
    }
  };

  const handleImageUpload = async (
    file: File | undefined,
    targetKey: 'heroImageUrl' | 'aboutImageUrl' | 'diagnosticsImageUrl' | 'procedureImageUrl',
  ) => {
    if (!file) return;
    setNotice(null);
    try {
      const compressed = await compressImageFile(file);
      updateField(targetKey, compressed);
      setNotice({ type: 'ok', text: 'Image compressed and placed in draft. Click Publish to make it live.' });
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Image upload failed.' });
    }
  };

  const moveSectionOrder = (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= content.sectionOrder.length || fromIdx === toIdx) return;
    const next = [...content.sectionOrder];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    updateField('sectionOrder', next);
  };

  const toggleSectionVisible = (idx: number) => {
    const next: WebsiteSectionConfig[] = content.sectionOrder.map((sec, i) =>
      i === idx ? { ...sec, visible: !sec.visible } : sec,
    );
    updateField('sectionOrder', next);
  };

  const handleAddAnnouncement = () => {
    if (newAnnText.trim().length < 3) {
      setNotice({ type: 'err', text: 'Enter an announcement message.' });
      return;
    }
    const item: WebsiteAnnouncement = {
      id: `ann_${Date.now()}`,
      text: newAnnText.trim(),
      tone: newAnnTone,
      active: true,
    };
    updateField('announcements', [item, ...content.announcements]);
    setNewAnnText('');
  };

  const handleAddService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (svcName.trim().length < 2 || svcDesc.trim().length < 4) return;
    setSvcSaving(true);
    try {
      await onSaveService({
        id: `svc_${Date.now()}`,
        name: svcName.trim(),
        description: svcDesc.trim(),
        details: '',
        iconKey: 'stethoscope',
        active: true,
        sortOrder: services.length + 1,
      });
      setSvcName('');
      setSvcDesc('');
      setNotice({ type: 'ok', text: 'Service added to clinic catalog.' });
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Failed to save service.' });
    } finally {
      setSvcSaving(false);
    }
  };

  const handleRestoreVersion = (ver: WebsiteVersionRecord) => {
    setContent({
      ...DEFAULT_WEBSITE_CONTENT,
      ...ver.content,
      publishedVersion: initialPublished?.publishedVersion || content.publishedVersion,
    });
    setDirty(true);
    setRestoreVersionTarget(null);
    setActiveSection('home');
    setNotice({
      type: 'ok',
      text: `Loaded v${ver.version} into draft. Review the preview and click Publish Changes to restore live.`,
    });
  };

  const activeAnnouncements = content.announcements.filter((a) => a.active);

  return (
    <div className="space-y-5">
      {/* Top Action Bar */}
      <div className="admin-glass-surface flex flex-col gap-3 rounded-2xl p-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="font-display text-lg font-semibold text-slate-100">
              No-Code Website Editor
            </h2>
            {dirty ? (
              <span className="rounded-md border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-300">
                Unsaved changes
              </span>
            ) : (
              <span className="rounded-md border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-300">
                v{initialPublished?.publishedVersion || 0} live
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-slate-400">
            Edit public text, banners, announcements, section order, and SEO metadata without writing code. Structural layout changes still require developer deployment.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowPreview((p) => !p)}
            className="btn-tactile-secondary inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold"
          >
            {showPreview ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            {showPreview ? 'Hide Preview' : 'Show Preview'}
          </button>
          <button
            type="button"
            disabled={savingDraft || !dirty}
            onClick={() => void handleSaveDraftClick()}
            className="btn-tactile-secondary inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold disabled:opacity-45"
          >
            <Save className="h-3.5 w-3.5" />
            {savingDraft ? 'Saving…' : 'Save Draft'}
          </button>
          <button
            type="button"
            disabled={publishing}
            onClick={() => setConfirmPublishOpen(true)}
            className="btn-tactile-primary inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-4 text-xs font-semibold disabled:opacity-55"
          >
            <Globe className="h-3.5 w-3.5" />
            Publish Changes
          </button>
        </div>
      </div>

      {notice && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs font-medium ${
            notice.type === 'ok'
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
              : 'border-rose-500/40 bg-rose-500/10 text-rose-200'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Sub-Navigation Pills (Scrollable on Mobile) */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {EDITOR_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeSection === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSection(tab.id)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                active
                  ? 'border-teal-400/50 bg-teal-500/20 text-teal-200'
                  : 'border-slate-700/60 bg-[#111720] text-slate-400 hover:border-slate-600 hover:text-slate-200'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Main Split Workspace: Editor Form + Live Preview */}
      <div className={`grid grid-cols-1 gap-5 ${showPreview ? 'xl:grid-cols-12' : ''}`}>
        <div className={`${showPreview ? 'xl:col-span-6' : ''} admin-glass-surface rounded-2xl p-5`}>
          {activeSection === 'home' && (
            <div className="space-y-4">
              <h3 className="font-display text-base font-semibold text-slate-100">Home Page Hero Editor</h3>
              <Field label="Eyebrow / Tagline" value={content.heroEyebrow} onChange={(v) => updateField('heroEyebrow', v)} />
              <Field label="Main Headline" value={content.heroHeadline} onChange={(v) => updateField('heroHeadline', v)} />
              <TextArea label="Supporting Subheadline" value={content.heroSubheadline} onChange={(v) => updateField('heroSubheadline', v)} rows={3} />
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <Field label="Primary Button" value={content.primaryCtaLabel} onChange={(v) => updateField('primaryCtaLabel', v)} />
                <Field label="WhatsApp Button" value={content.secondaryCtaLabel} onChange={(v) => updateField('secondaryCtaLabel', v)} />
                <Field label="Call Button" value={content.callCtaLabel} onChange={(v) => updateField('callCtaLabel', v)} />
              </div>
              <p className="rounded-xl border border-slate-700/50 bg-[#0d131b] px-3 py-2 text-[11px] text-slate-400">
                Note: The online appointment booking form and live queue token status tracker remain protected and cannot be deleted.
              </p>
            </div>
          )}

          {activeSection === 'about' && (
            <div className="space-y-4">
              <h3 className="font-display text-base font-semibold text-slate-100">About Us Editor</h3>
              <Field label="Section Eyebrow" value={content.aboutEyebrow} onChange={(v) => updateField('aboutEyebrow', v)} />
              <Field label="Section Headline" value={content.aboutHeadline} onChange={(v) => updateField('aboutHeadline', v)} />
              <TextArea label="Clinic Introduction" value={content.introduction} onChange={(v) => updateField('introduction', v)} rows={3} />
              <TextArea label="Mission" value={content.mission} onChange={(v) => updateField('mission', v)} rows={2} />
              <TextArea label="Vision" value={content.vision} onChange={(v) => updateField('vision', v)} rows={2} />
              <TextArea label="Care Approach" value={content.approach} onChange={(v) => updateField('approach', v)} rows={2} />
              <TextArea label="Facilities Summary" value={content.facilitiesSummary} onChange={(v) => updateField('facilitiesSummary', v)} rows={3} />
            </div>
          )}

          {activeSection === 'services' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-base font-semibold text-slate-100">Services Editor</h3>
                <button
                  type="button"
                  onClick={() => onNavigateTab('labServices')}
                  className="text-xs font-semibold text-teal-300 hover:underline"
                >
                  Open Diagnostic Lab Services →
                </button>
              </div>
              <Field label="Services Eyebrow" value={content.servicesEyebrow} onChange={(v) => updateField('servicesEyebrow', v)} />
              <Field label="Services Headline" value={content.servicesHeadline} onChange={(v) => updateField('servicesHeadline', v)} />
              <TextArea label="Services Subheadline" value={content.servicesSubheadline} onChange={(v) => updateField('servicesSubheadline', v)} rows={2} />

              <div className="border-t border-slate-700/50 pt-4">
                <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Saved Outpatient Services ({services.length})
                </h4>
                <form onSubmit={handleAddService} className="mb-3 space-y-2 rounded-xl border border-slate-700/50 bg-[#0d131b] p-3">
                  <input
                    type="text"
                    placeholder="Service name"
                    value={svcName}
                    onChange={(e) => setSvcName(e.target.value)}
                    className="admin-dark-input min-h-[36px] w-full rounded-lg px-3 text-xs"
                  />
                  <input
                    type="text"
                    placeholder="Short description"
                    value={svcDesc}
                    onChange={(e) => setSvcDesc(e.target.value)}
                    className="admin-dark-input min-h-[36px] w-full rounded-lg px-3 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={svcSaving}
                    className="btn-tactile-primary inline-flex min-h-[34px] items-center gap-1 rounded-lg px-3 text-xs font-semibold"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Service
                  </button>
                </form>
                <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                  {services.map((svc) => (
                    <div key={svc.id} className="flex items-start justify-between gap-2 rounded-xl border border-slate-700/50 bg-[#0e141c] p-3 text-xs">
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-100">{svc.name}</p>
                        <p className="mt-0.5 text-slate-400">{svc.description}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void onDeleteService(svc)}
                        aria-label={`Delete ${svc.name}`}
                        className="rounded-lg p-1.5 text-rose-400 hover:bg-rose-500/15"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeSection === 'doctors' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-base font-semibold text-slate-100">Doctors Section Editor</h3>
                <button
                  type="button"
                  onClick={() => onNavigateTab('doctors')}
                  className="btn-tactile-primary inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold"
                >
                  Manage Doctor Profiles →
                </button>
              </div>
              <Field label="Doctors Eyebrow" value={content.doctorsEyebrow} onChange={(v) => updateField('doctorsEyebrow', v)} />
              <Field label="Doctors Headline" value={content.doctorsHeadline} onChange={(v) => updateField('doctorsHeadline', v)} />
              <TextArea label="Doctors Subheadline" value={content.doctorsSubheadline} onChange={(v) => updateField('doctorsSubheadline', v)} rows={2} />
              <div className="rounded-xl border border-slate-700/50 bg-[#0d131b] p-3.5 text-xs text-slate-300">
                <p className="font-semibold text-teal-300">{doctors.filter((d) => d.active).length} active doctor profile(s) synced live</p>
                <p className="mt-1 text-slate-400">
                  Update individual doctor names, qualifications, timings, and leave days inside the Doctors &amp; Timings module so appointment schedules remain synchronized.
                </p>
              </div>
            </div>
          )}

          {activeSection === 'gallery' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-base font-semibold text-slate-100">Gallery Section Editor</h3>
                <button
                  type="button"
                  onClick={() => onNavigateTab('gallery')}
                  className="btn-tactile-primary inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold"
                >
                  Upload / Manage Photos →
                </button>
              </div>
              <Field label="Gallery Eyebrow" value={content.galleryEyebrow} onChange={(v) => updateField('galleryEyebrow', v)} />
              <Field label="Gallery Headline" value={content.galleryHeadline} onChange={(v) => updateField('galleryHeadline', v)} />
              <TextArea label="Gallery Subheadline" value={content.gallerySubheadline} onChange={(v) => updateField('gallerySubheadline', v)} rows={2} />
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {(galleryItems.length > 0 ? galleryItems.slice(0, 4) : Object.values(CLINIC_PHOTOS).map((src, i) => ({ id: String(i), title: `Clinic photo ${i + 1}`, imageUrl: src }))).map((item) => (
                  <div key={item.id} className="overflow-hidden rounded-xl border border-slate-700/60 bg-[#0d131b]">
                    <img src={item.imageUrl} alt={item.title} className="h-20 w-full object-cover" />
                    <p className="truncate px-2 py-1 text-[10px] text-slate-300">{item.title}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeSection === 'contact' && (
            <div className="space-y-4">
              <h3 className="font-display text-base font-semibold text-slate-100">Contact &amp; Social Links</h3>
              <Field label="Contact Headline" value={content.contactHeadline} onChange={(v) => updateField('contactHeadline', v)} />
              <TextArea label="Contact Subheadline" value={content.contactSubheadline} onChange={(v) => updateField('contactSubheadline', v)} rows={2} />
              <Field label="Email Address" value={content.email} onChange={(v) => updateField('email', v)} />
              <Field label="Address" value={content.address} onChange={(v) => updateField('address', v)} />
              <Field label="Landmark Text" value={content.landmark} onChange={(v) => updateField('landmark', v)} />
              <Field label="Opening Hours Label" value={content.openingHoursLabel} onChange={(v) => updateField('openingHoursLabel', v)} />
              <Field label="Google Maps URL" value={content.mapsUrl || OFFICIAL_MAPS_URL} onChange={(v) => updateField('mapsUrl', v)} />
              <p className="rounded-xl border border-slate-700/50 bg-[#0d131b] px-3 py-2 text-[11px] text-slate-400">
                Primary clinic phone &amp; WhatsApp (<strong className="font-mono text-teal-300">+91 90783 47740</strong>) is protected in Settings to keep appointment confirmations synchronized.
              </p>

              {localSocials.length > 0 && (
                <div className="space-y-2 border-t border-slate-700/50 pt-4">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">Social Links</h4>
                  {localSocials.map((link, i) => (
                    <div key={link.id} className="grid grid-cols-1 gap-2 rounded-xl border border-slate-700/50 bg-[#0d131b] p-3 sm:grid-cols-12 sm:items-center">
                      <span className="text-xs font-semibold text-slate-200 sm:col-span-3">{link.label}</span>
                      <input
                        type="url"
                        value={link.url}
                        onChange={(e) => {
                          const next = [...localSocials];
                          next[i] = { ...link, url: e.target.value };
                          setLocalSocials(next);
                        }}
                        className="admin-dark-input min-h-[34px] rounded-lg px-2.5 text-xs sm:col-span-7"
                      />
                      <button
                        type="button"
                        onClick={() => void onSaveSocialLink(localSocials[i])}
                        className="btn-tactile-secondary min-h-[34px] rounded-lg px-2.5 text-[11px] font-semibold sm:col-span-2"
                      >
                        Save
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeSection === 'images' && (
            <div className="space-y-4">
              <h3 className="font-display text-base font-semibold text-slate-100">Website Images &amp; Banners</h3>
              {(
                [
                  { label: 'Hero Entrance Banner', urlKey: 'heroImageUrl', altKey: 'heroImageAlt' },
                  { label: 'About Section Photo', urlKey: 'aboutImageUrl', altKey: 'aboutImageAlt' },
                  { label: 'Diagnostics Highlight Photo', urlKey: 'diagnosticsImageUrl', altKey: 'diagnosticsImageAlt' },
                  { label: 'Outpatient Procedure Photo', urlKey: 'procedureImageUrl', altKey: 'procedureImageAlt' },
                ] as const
              ).map((slot) => (
                <div key={slot.urlKey} className="rounded-xl border border-slate-700/60 bg-[#0d131b] p-3.5">
                  <div className="flex flex-col gap-3 sm:flex-row">
                    <img
                      src={content[slot.urlKey]}
                      alt={content[slot.altKey]}
                      className="h-24 w-full shrink-0 rounded-lg border border-slate-700/60 object-cover sm:w-32"
                    />
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-200">{slot.label}</span>
                        <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-teal-500/40 bg-teal-500/15 px-2.5 py-1 text-[11px] font-semibold text-teal-200 hover:bg-teal-500/25">
                          <Upload className="h-3 w-3" />
                          Replace File
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            className="hidden"
                            onChange={(e) => void handleImageUpload(e.target.files?.[0], slot.urlKey)}
                          />
                        </label>
                      </div>
                      <input
                        type="text"
                        value={content[slot.urlKey].startsWith('data:') ? 'Uploaded image (ready to publish)' : content[slot.urlKey]}
                        onChange={(e) => updateField(slot.urlKey, e.target.value)}
                        placeholder="https://... or /assets/aistudio/..."
                        className="admin-dark-input min-h-[34px] w-full rounded-lg px-2.5 font-mono text-[11px]"
                      />
                      <input
                        type="text"
                        value={content[slot.altKey]}
                        onChange={(e) => updateField(slot.altKey, e.target.value)}
                        placeholder="Image description (alt text)"
                        className="admin-dark-input min-h-[34px] w-full rounded-lg px-2.5 text-[11px]"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {activeSection === 'announcements' && (
            <div className="space-y-4">
              <h3 className="font-display text-base font-semibold text-slate-100">Announcements &amp; Notices</h3>
              <div className="space-y-2.5 rounded-xl border border-slate-700/60 bg-[#0d131b] p-4">
                <textarea
                  rows={2}
                  value={newAnnText}
                  onChange={(e) => setNewAnnText(e.target.value)}
                  placeholder="Notice message displayed at the top of the public website"
                  className="admin-dark-input w-full rounded-lg px-3 py-2 text-xs"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <select
                    value={newAnnTone}
                    onChange={(e) => setNewAnnTone(e.target.value as 'teal' | 'amber' | 'info')}
                    className="admin-dark-input min-h-[34px] rounded-lg px-2.5 text-xs"
                  >
                    <option value="teal">Primary (Teal)</option>
                    <option value="amber">Advisory (Amber)</option>
                    <option value="info">Information (Blue)</option>
                  </select>
                  <button
                    type="button"
                    onClick={handleAddAnnouncement}
                    className="btn-tactile-primary inline-flex min-h-[34px] items-center gap-1 rounded-lg px-3.5 text-xs font-semibold"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Notice
                  </button>
                </div>
              </div>

              {content.announcements.length === 0 ? (
                <p className="text-xs text-slate-400">No announcements configured.</p>
              ) : (
                <div className="space-y-2">
                  {content.announcements.map((ann) => (
                    <div key={ann.id} className="flex items-start justify-between gap-3 rounded-xl border border-slate-700/60 bg-[#0d131b] p-3 text-xs">
                      <div className="min-w-0">
                        <p className="text-slate-100">{ann.text}</p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            updateField(
                              'announcements',
                              content.announcements.map((x) =>
                                x.id === ann.id ? { ...x, active: !x.active } : x,
                              ),
                            )
                          }
                          className={`rounded-lg border px-2 py-1 text-[10px] font-semibold ${
                            ann.active
                              ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                              : 'border-slate-600 bg-slate-800 text-slate-400'
                          }`}
                        >
                          {ann.active ? 'Visible' : 'Hidden'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateField(
                              'announcements',
                              content.announcements.filter((x) => x.id !== ann.id),
                            )
                          }
                          aria-label="Remove announcement"
                          className="rounded-lg p-1.5 text-rose-400 hover:bg-rose-500/15"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeSection === 'seo' && (
            <div className="space-y-4">
              <h3 className="font-display text-base font-semibold text-slate-100">SEO &amp; Social Metadata</h3>
              <Field label="Browser Tab / SEO Title" value={content.seoTitle} onChange={(v) => updateField('seoTitle', v)} />
              <TextArea label="Meta Description" value={content.seoDescription} onChange={(v) => updateField('seoDescription', v)} rows={3} />
              <Field label="OpenGraph Share Title" value={content.ogTitle} onChange={(v) => updateField('ogTitle', v)} />
              <TextArea label="OpenGraph Share Description" value={content.ogDescription} onChange={(v) => updateField('ogDescription', v)} rows={3} />
              <div className="rounded-xl border border-slate-700/60 bg-[#0d131b] p-3.5 text-xs">
                <p className="text-[10px] uppercase tracking-wider text-slate-500">Search Result Preview</p>
                <p className="mt-1 font-medium text-sky-400">{content.seoTitle || 'MA Care Polyclinic'}</p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-slate-400">{content.seoDescription}</p>
              </div>
            </div>
          )}

          {activeSection === 'layout' && (
            <div className="space-y-3">
              <h3 className="font-display text-base font-semibold text-slate-100">Section Order &amp; Visibility</h3>
              <p className="text-xs text-slate-400">
                Drag rows or use the arrows to reorder public sections. The booking flow and live token status tracker are always kept active.
              </p>
              <div className="space-y-2">
                {content.sectionOrder.map((sec, idx) => (
                  <div
                    key={sec.id}
                    draggable
                    onDragStart={() => setDragSectionIdx(idx)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (dragSectionIdx !== null) {
                        moveSectionOrder(dragSectionIdx, idx);
                        setDragSectionIdx(null);
                      }
                    }}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-700/60 bg-[#0d131b] px-3.5 py-3 text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <GripVertical className="h-4 w-4 cursor-grab text-slate-500" />
                      <span className="font-semibold text-slate-100">{sec.label}</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveSectionOrder(idx, idx - 1)}
                        aria-label={`Move ${sec.label} up`}
                        className="rounded-lg border border-slate-700 p-1.5 text-slate-300 hover:border-teal-500/50 disabled:opacity-30"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === content.sectionOrder.length - 1}
                        onClick={() => moveSectionOrder(idx, idx + 1)}
                        aria-label={`Move ${sec.label} down`}
                        className="rounded-lg border border-slate-700 p-1.5 text-slate-300 hover:border-teal-500/50 disabled:opacity-30"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleSectionVisible(idx)}
                        className={`ml-1 inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[10px] font-semibold ${
                          sec.visible
                            ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                            : 'border-slate-600 bg-slate-800 text-slate-400'
                        }`}
                      >
                        {sec.visible ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                        {sec.visible ? 'Shown' : 'Hidden'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeSection === 'history' && (
            <div className="space-y-3">
              <h3 className="font-display text-base font-semibold text-slate-100">Immutable Version History</h3>
              <p className="text-xs text-slate-400">
                Every publish automatically stores a backup snapshot of the previous live website so you can restore at any time.
              </p>
              {versions.length === 0 ? (
                <p className="rounded-xl border border-slate-700/50 bg-[#0d131b] px-4 py-6 text-xs text-slate-400">
                  No previous published snapshots yet. Your first publish will start the version archive.
                </p>
              ) : (
                <div className="space-y-2">
                  {versions.map((ver) => (
                    <div
                      key={ver.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-700/60 bg-[#0d131b] px-4 py-3 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-slate-100">
                          v{ver.version} — {ver.label}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-400">
                          {ver.publishedBy} · {formatIstDateTime(ver.publishedAtIso || ver.createdAtMs)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setRestoreVersionTarget(ver)}
                        className="btn-tactile-secondary inline-flex min-h-[34px] items-center gap-1 rounded-lg px-3 text-[11px] font-semibold"
                      >
                        <RotateCcw className="h-3 w-3" />
                        Restore
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Live Responsive Preview Pane (renders light public aesthetic faithfully!) */}
        {showPreview && (
          <div className="xl:col-span-6">
            <div className="admin-glass-surface sticky top-20 overflow-hidden rounded-2xl">
              <div className="flex items-center justify-between border-b border-slate-700/60 bg-[#0e141c] px-4 py-2.5">
                <span className="text-xs font-semibold text-slate-300">
                  Live Draft Preview
                </span>
                <div className="inline-flex rounded-lg border border-slate-700 bg-[#161e29] p-0.5">
                  <button
                    type="button"
                    onClick={() => setPreviewMode('desktop')}
                    aria-label="Desktop preview"
                    className={`rounded-md p-1.5 ${
                      previewMode === 'desktop' ? 'bg-teal-500/25 text-teal-200' : 'text-slate-400'
                    }`}
                  >
                    <Monitor className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewMode('mobile')}
                    aria-label="Mobile preview"
                    className={`rounded-md p-1.5 ${
                      previewMode === 'mobile' ? 'bg-teal-500/25 text-teal-200' : 'text-slate-400'
                    }`}
                  >
                    <Smartphone className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex justify-center bg-[#0a0e14] p-4">
                <div
                  className={`max-h-[680px] overflow-y-auto rounded-xl border border-slate-300 bg-[#f7faf9] text-[#0f2022] shadow-2xl transition-all duration-200 ${
                    previewMode === 'mobile' ? 'w-[340px]' : 'w-full'
                  }`}
                >
                  {/* Active Announcements Strip */}
                  {activeAnnouncements.map((ann) => (
                    <div
                      key={ann.id}
                      className={`px-4 py-2 text-center text-[11px] font-medium ${
                        ann.tone === 'amber'
                          ? 'bg-amber-600 text-white'
                          : ann.tone === 'info'
                            ? 'bg-sky-700 text-white'
                            : 'bg-[#0b6b64] text-white'
                      }`}
                    >
                      {ann.text}
                    </div>
                  ))}

                  {/* Hero Preview */}
                  <div className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-12 sm:items-center">
                    <div className="sm:col-span-7">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-[#0b6b64]">
                        {content.heroEyebrow}
                      </p>
                      <h4 className="mt-1 font-display text-lg font-semibold leading-tight text-[#0f2022]">
                        {content.heroHeadline}
                      </h4>
                      <p className="mt-2 text-[11px] leading-relaxed text-[#4b5f61]">
                        {content.heroSubheadline}
                      </p>
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        <span className="rounded-lg bg-[#0b6b64] px-2.5 py-1 text-[10px] font-semibold text-white">
                          {content.primaryCtaLabel}
                        </span>
                        <span className="rounded-lg border border-[#d8e4e1] bg-white px-2.5 py-1 text-[10px] font-semibold text-[#0f2022]">
                          {content.secondaryCtaLabel}
                        </span>
                        <span className="rounded-lg border border-[#d8e4e1] bg-white px-2.5 py-1 text-[10px] font-semibold text-[#0f2022]">
                          {content.callCtaLabel}
                        </span>
                      </div>
                    </div>
                    <div className="overflow-hidden rounded-xl border border-[#d8e4e1] bg-white sm:col-span-5">
                      <img
                        src={content.heroImageUrl}
                        alt={content.heroImageAlt}
                        className="h-32 w-full object-cover"
                      />
                    </div>
                  </div>

                  {/* Ordered Section Previews */}
                  <div className="space-y-3 border-t border-[#d8e4e1] bg-white/70 p-4">
                    {content.sectionOrder
                      .filter((s) => s.visible)
                      .map((sec) => {
                        if (sec.id === 'about') {
                          return (
                            <div key={sec.id} className="rounded-xl border border-[#d8e4e1] bg-white p-3.5">
                              <p className="text-[9px] font-semibold uppercase tracking-wider text-[#0b6b64]">
                                {content.aboutEyebrow}
                              </p>
                              <p className="mt-0.5 font-display text-sm font-semibold">{content.aboutHeadline}</p>
                              <p className="mt-1 text-[11px] leading-relaxed text-[#4b5f61]">{content.introduction}</p>
                            </div>
                          );
                        }
                        if (sec.id === 'services') {
                          return (
                            <div key={sec.id} className="rounded-xl border border-[#d8e4e1] bg-white p-3.5">
                              <p className="text-[9px] font-semibold uppercase tracking-wider text-[#0b6b64]">
                                {content.servicesEyebrow}
                              </p>
                              <p className="mt-0.5 font-display text-sm font-semibold">{content.servicesHeadline}</p>
                              <p className="mt-1 text-[11px] text-[#4b5f61]">{content.servicesSubheadline}</p>
                            </div>
                          );
                        }
                        if (sec.id === 'doctors') {
                          return (
                            <div key={sec.id} className="rounded-xl border border-[#d8e4e1] bg-white p-3.5">
                              <p className="text-[9px] font-semibold uppercase tracking-wider text-[#0b6b64]">
                                {content.doctorsEyebrow}
                              </p>
                              <p className="mt-0.5 font-display text-sm font-semibold">{content.doctorsHeadline}</p>
                              <p className="mt-1 text-[11px] text-[#4b5f61]">
                                {doctors.filter((d) => d.active).length} active doctor consultation schedule(s)
                              </p>
                            </div>
                          );
                        }
                        if (sec.id === 'gallery') {
                          return (
                            <div key={sec.id} className="rounded-xl border border-[#d8e4e1] bg-white p-3.5">
                              <p className="text-[9px] font-semibold uppercase tracking-wider text-[#0b6b64]">
                                {content.galleryEyebrow}
                              </p>
                              <p className="mt-0.5 font-display text-sm font-semibold">{content.galleryHeadline}</p>
                              <div className="mt-2 grid grid-cols-2 gap-1.5">
                                <img src={content.diagnosticsImageUrl} alt={content.diagnosticsImageAlt} className="h-14 w-full rounded object-cover" />
                                <img src={content.procedureImageUrl} alt={content.procedureImageAlt} className="h-14 w-full rounded object-cover" />
                              </div>
                            </div>
                          );
                        }
                        return (
                          <div key={sec.id} className="rounded-xl border border-[#d8e4e1] bg-white p-3.5">
                            <p className="font-display text-sm font-semibold">{content.contactHeadline}</p>
                            <p className="mt-0.5 text-[11px] text-[#4b5f61]">{content.address}</p>
                            <p className="mt-0.5 text-[10px] text-[#0b6b64]">{content.openingHoursLabel}</p>
                          </div>
                        );
                      })}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Confirm Publish Modal */}
      <ConfirmModal
        open={confirmPublishOpen}
        title="Publish website changes?"
        description="Your current live website will be backed up automatically in Version History before these edits become visible to all visitors."
        confirmLabel={publishing ? 'Publishing…' : 'Publish Live'}
        busy={publishing}
        onConfirm={() => void handleConfirmPublish()}
        onCancel={() => setConfirmPublishOpen(false)}
      >
        <div className="mt-3">
          <label className="mb-1 block text-xs font-medium text-slate-300">
            Version note (optional)
          </label>
          <input
            type="text"
            value={publishLabel}
            onChange={(e) => setPublishLabel(e.target.value)}
            placeholder="e.g., Updated hero headline & Sunday hours"
            className="admin-dark-input min-h-[38px] w-full rounded-xl px-3 text-xs"
          />
        </div>
      </ConfirmModal>

      {/* Restore Version Confirmation */}
      <ConfirmModal
        open={Boolean(restoreVersionTarget)}
        title={`Load version v${restoreVersionTarget?.version || 0} into draft?`}
        description="This replaces your current draft editor fields with the selected backup snapshot. Nothing changes live until you click Publish Changes."
        confirmLabel="Load Snapshot"
        onConfirm={() => {
          if (restoreVersionTarget) handleRestoreVersion(restoreVersionTarget);
        }}
        onCancel={() => setRestoreVersionTarget(null)}
      />
    </div>
  );
};

const Field: React.FC<{
  label: string;
  value: string;
  onChange: (next: string) => void;
}> = ({ label, value, onChange }) => (
  <div>
    <label className="mb-1 block text-xs font-medium text-slate-300">{label}</label>
    <input
      type="text"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="admin-dark-input min-h-[40px] w-full rounded-xl px-3 text-xs"
    />
  </div>
);

const TextArea: React.FC<{
  label: string;
  value: string;
  rows?: number;
  onChange: (next: string) => void;
}> = ({ label, value, rows = 3, onChange }) => (
  <div>
    <label className="mb-1 block text-xs font-medium text-slate-300">{label}</label>
    <textarea
      rows={rows}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="admin-dark-input w-full rounded-xl px-3 py-2 text-xs leading-relaxed"
    />
  </div>
);
