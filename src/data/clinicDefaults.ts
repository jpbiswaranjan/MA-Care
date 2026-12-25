import {
  ClinicInfo,
  ClinicService,
  DiagnosticService,
  DoctorProfile,
  GalleryCategory,
  GalleryItem,
  SocialLinkItem,
  WebsiteContent,
} from '../types/clinic';

export const OFFICIAL_MAPS_URL = 'https://maps.app.goo.gl/cDnrn17K81P4ARNw7';

/**
 * Centralized clinic photograph registry.
 * Updating a photograph path here updates default placements across the site without layout changes.
 */
export const CLINIC_PHOTOS = {
  diagnosticLab: '/assets/aistudio/Diagnostic_Laboratory_b919fc81.jpg',
  receptionDesk: '/assets/aistudio/Main_Reception_Desk_bbe7686a.jpg',
  opdRoom: '/assets/aistudio/Outpatient_Treatment_Room_340c1a5c.jpg',
  entryGate: '/assets/aistudio/entry_gate_2918aeb5.jpg',
} as const;

export const CLINIC_TIME_SLOTS: string[] = [
  '09:00 AM',
  '09:30 AM',
  '10:00 AM',
  '10:30 AM',
  '11:00 AM',
  '11:30 AM',
  '12:00 PM',
  '04:00 PM',
  '04:30 PM',
  '05:00 PM',
  '05:30 PM',
  '06:00 PM',
  '06:30 PM',
  '07:00 PM',
  '07:30 PM',
];

export const DEFAULT_CLINIC_INFO: ClinicInfo = {
  clinicName: 'MA Care Polyclinic',
  tagline: 'Your Health, Our Priority.',
  introduction:
    'MA Care Polyclinic is a multi-specialty healthcare facility serving patients in the Balasore district, offering diagnostic services, advanced imaging, laboratory testing, and specialist consultations under one roof.',
  mission:
    'To provide attentive, transparent, and accessible multi-specialty outpatient and diagnostic care supported by modern imaging, reliable laboratory testing, and respectful communication.',
  vision:
    'To serve families across Balasore and nearby communities as a trusted healthcare center where specialist consultations and diagnostic services are organized clearly and conveniently.',
  approach:
    'Every visit starts with clear scheduling, hygiene-first consultation and diagnostic spaces, and an organized appointment request and queue token system.',
  facilitiesSummary:
    'Advanced imaging (128 Slice CT Scan, 1.5 Tesla MRI Scan, X-Ray, Ultrasound/USG), cardiac & pulmonary diagnostics (ECHO, TMT, PFT), Video Laryngoscopy, Multispeciality Laboratory, Gastro Endoscopy, dental care, optical services, pharmacy, and super-specialist consultations.',
  additionalInfo:
    'Doctor names, specializations, opening hours, and editable slot placeholders can be updated directly through the MA Care admin dashboard.',
  phone: '+91 90783 47740',
  whatsappDisplay: '+91 90783 47740',
  whatsappNumber: '919078347740',
  email: 'contact@macareclinic.example (Editable Placeholder)',
  address: 'Balasore district, Odisha, India',
  landmark: 'View exact pin on Google Maps',
  openingHoursLabel:
    'Monday – Saturday: Hours to be confirmed by clinic · Sunday: By confirmation',
  mapsUrl: OFFICIAL_MAPS_URL,
};

export interface VerifiedServiceHighlight {
  id: string;
  name: string;
  description: string;
  iconKey:
    | 'scan'
    | 'brain'
    | 'xray'
    | 'ultrasound'
    | 'heart'
    | 'activity'
    | 'mic'
    | 'wind'
    | 'flask'
    | 'stethoscope'
    | 'tooth'
    | 'eye'
    | 'pill'
    | 'endoscopy';
  bookingCategory: 'DOCTOR' | 'LAB';
  serviceMatchId?: string;
}

export const ADVANCED_DIAGNOSTIC_HIGHLIGHTS: VerifiedServiceHighlight[] = [
  {
    id: 'diag-ct-scan',
    name: '128 Slice CT Scan',
    description:
      'Advanced computed tomography imaging supporting rapid, detailed cross-sectional diagnostic evaluation.',
    iconKey: 'scan',
    bookingCategory: 'LAB',
    serviceMatchId: 'lab-ct-128',
  },
  {
    id: 'diag-mri-scan',
    name: '1.5 Tesla MRI Scan',
    description:
      'High-resolution magnetic resonance imaging for detailed soft-tissue, neurological, and musculoskeletal assessment.',
    iconKey: 'brain',
    bookingCategory: 'LAB',
    serviceMatchId: 'lab-mri-1-5t',
  },
  {
    id: 'diag-xray',
    name: 'X-Ray',
    description:
      'Diagnostic radiographic imaging available for routine chest, bone, joint, and clinical evaluations.',
    iconKey: 'xray',
    bookingCategory: 'LAB',
    serviceMatchId: 'lab-xray',
  },
  {
    id: 'diag-usg',
    name: 'Ultrasound / USG',
    description:
      'Non-invasive ultrasound imaging across general abdominal, pelvic, and clinical diagnostic needs.',
    iconKey: 'ultrasound',
    bookingCategory: 'LAB',
    serviceMatchId: 'lab-ultrasound-usg',
  },
  {
    id: 'diag-echo',
    name: 'Echocardiography (ECHO)',
    description:
      'Cardiac ultrasound evaluation assisting doctors in assessing heart structure and function.',
    iconKey: 'heart',
    bookingCategory: 'LAB',
    serviceMatchId: 'lab-echo',
  },
  {
    id: 'diag-tmt',
    name: 'TMT (Treadmill Test)',
    description:
      'Exercise stress testing supporting cardiac evaluation under supervised clinical protocols.',
    iconKey: 'activity',
    bookingCategory: 'LAB',
    serviceMatchId: 'lab-tmt',
  },
  {
    id: 'diag-laryngoscopy',
    name: 'Video Laryngoscopy',
    description:
      'Endoscopic visualization assisting ENT and specialist evaluation of the throat and vocal cords.',
    iconKey: 'mic',
    bookingCategory: 'LAB',
    serviceMatchId: 'lab-video-laryngoscopy',
  },
  {
    id: 'diag-pft',
    name: 'Pulmonary Function Test (PFT)',
    description:
      'Lung capacity and airflow assessment supporting respiratory evaluation and follow-up.',
    iconKey: 'wind',
    bookingCategory: 'LAB',
    serviceMatchId: 'lab-pft',
  },
  {
    id: 'diag-multispeciality-lab',
    name: 'Multispeciality Laboratory',
    description:
      'Dedicated laboratory testing services covering blood tests, urine examinations, and routine pathology.',
    iconKey: 'flask',
    bookingCategory: 'LAB',
    serviceMatchId: 'lab-blood-tests',
  },
];

export const ADDITIONAL_FACILITY_HIGHLIGHTS: VerifiedServiceHighlight[] = [
  {
    id: 'fac-super-specialist',
    name: 'Super-Specialist Consultations',
    description:
      'Multi-disciplinary specialist consultations organized with clear appointment scheduling and queue tracking.',
    iconKey: 'stethoscope',
    bookingCategory: 'DOCTOR',
  },
  {
    id: 'fac-dental-care',
    name: 'Dental Care',
    description:
      'Comprehensive dental consultations and care, including cleaning and orthodontics.',
    iconKey: 'tooth',
    bookingCategory: 'DOCTOR',
  },
  {
    id: 'fac-optical-services',
    name: 'Optical Services & Eye Examinations',
    description:
      'Eye examinations for refractive conditions including myopia, hyperopia, and astigmatism, along with optical services.',
    iconKey: 'eye',
    bookingCategory: 'DOCTOR',
  },
  {
    id: 'fac-pharmacy',
    name: 'Pharmacy',
    description:
      'On-site pharmacy support providing convenient access alongside clinic consultations.',
    iconKey: 'pill',
    bookingCategory: 'DOCTOR',
  },
  {
    id: 'fac-gastro-endoscopy',
    name: 'Gastro Endoscopy',
    description:
      'Diagnostic gastrointestinal endoscopy services scheduled through MA Care Polyclinic.',
    iconKey: 'endoscopy',
    bookingCategory: 'LAB',
    serviceMatchId: 'lab-gastro-endoscopy',
  },
];

/**
 * Editable schedule-only doctor placeholders.
 * No invented doctor names, qualifications, biographies, or photographs.
 */
export const DEFAULT_DOCTORS: DoctorProfile[] = [
  {
    id: 'doctor-placeholder-1',
    fullName: 'Doctor Slot 1 (Editable Placeholder)',
    specialization: 'General Physician (Placeholder)',
    availableWeekdays: [1, 3, 5],
    timeSlots: ['10:00 AM', '10:30 AM', '11:00 AM', '11:30 AM', '05:00 PM', '05:30 PM'],
    isPlaceholder: true,
    active: true,
    sortOrder: 1,
  },
  {
    id: 'doctor-placeholder-2',
    fullName: 'Doctor Slot 2 (Editable Placeholder)',
    specialization: 'Specialist Consultation (Placeholder)',
    availableWeekdays: [2, 4, 6],
    timeSlots: ['09:30 AM', '10:00 AM', '10:30 AM', '04:30 PM', '05:00 PM', '06:00 PM'],
    isPlaceholder: true,
    active: true,
    sortOrder: 2,
  },
  {
    id: 'doctor-placeholder-3',
    fullName: 'Doctor Slot 3 (Editable Placeholder)',
    specialization: 'Follow-Up & Preventive Care (Placeholder)',
    availableWeekdays: [1, 2, 4, 5],
    timeSlots: ['11:00 AM', '11:30 AM', '12:00 PM', '06:00 PM', '06:30 PM', '07:00 PM'],
    isPlaceholder: true,
    active: true,
    sortOrder: 3,
  },
];

export const DEFAULT_SERVICES: ClinicService[] = [
  {
    id: 'general-consultation',
    name: 'General Consultation',
    description:
      'Placeholder listing for primary outpatient consultations, symptom evaluation, and follow-up visits with assigned clinic doctors.',
    details:
      'Editable via Phase 2 admin panel to reflect exact consultation scope and preparation guidelines.',
    iconKey: 'stethoscope',
    relatedDoctorId: 'doctor-placeholder-1',
    isPlaceholder: true,
    active: true,
    sortOrder: 1,
  },
  {
    id: 'preventive-checkup',
    name: 'Health Check & Screening',
    description:
      'Placeholder listing for routine wellness checks, vital-sign reviews, and preventive outpatient counseling.',
    details:
      'Replace with verified screening options once confirmed by MA Care.',
    iconKey: 'heart',
    relatedDoctorId: 'doctor-placeholder-3',
    isPlaceholder: true,
    active: true,
    sortOrder: 2,
  },
  {
    id: 'diagnostic-lab',
    name: 'Diagnostic Laboratory',
    description:
      'Placeholder listing for clinic sample collection and routine pathology testing inside the dedicated laboratory wing.',
    details:
      'Editable to list exact approved lab panels and report turnaround details.',
    iconKey: 'flask',
    relatedDoctorId: 'doctor-placeholder-1',
    isPlaceholder: true,
    active: true,
    sortOrder: 3,
  },
  {
    id: 'outpatient-treatment',
    name: 'Outpatient Treatment Care',
    description:
      'Placeholder listing for minor clinical procedures, dressings, and nurse-assisted outpatient care inside treatment rooms.',
    details:
      'Only display procedures actually offered once verified by the clinic owner.',
    iconKey: 'activity',
    relatedDoctorId: 'doctor-placeholder-2',
    isPlaceholder: true,
    active: true,
    sortOrder: 4,
  },
  {
    id: 'follow-up-visits',
    name: 'Follow-Up & Report Review',
    description:
      'Placeholder listing for scheduled follow-up consultations and structured review of completed lab or diagnostic reports.',
    details:
      'Patients booking follow-ups receive a sequential queue token matched to their selected date and time slot.',
    iconKey: 'shield',
    relatedDoctorId: 'doctor-placeholder-3',
    isPlaceholder: true,
    active: true,
    sortOrder: 5,
  },
  {
    id: 'family-care-guidance',
    name: 'Family & Senior Care Support',
    description:
      'Placeholder listing for attentive outpatient scheduling and guidance designed for elders, families, and recurring visits.',
    details:
      'Update this card in Phase 2 to specify clinic accessibility features or dedicated senior consultation windows.',
    iconKey: 'user',
    relatedDoctorId: 'doctor-placeholder-2',
    isPlaceholder: true,
    active: true,
    sortOrder: 6,
  },
];

/**
 * Diagnostic & Laboratory services — preserves existing IDs and adds verified
 * MA Care Polyclinic services. Admin Dashboard controls active status & capacity.
 */
export const DEFAULT_DIAGNOSTIC_SERVICES: DiagnosticService[] = [
  {
    id: 'lab-ultrasound-usg',
    category: 'Ultrasound / USG',
    name: 'Ultrasound / USG',
    description: 'Ultrasound / USG diagnostic imaging appointments.',
    availableWeekdays: [1, 2, 3, 4, 5, 6],
    timeSlots: ['09:00 AM', '09:30 AM', '10:00 AM', '10:30 AM', '11:00 AM', '04:30 PM', '05:00 PM'],
    defaultSlotCapacity: 2,
    isPlaceholder: false,
    active: true,
    sortOrder: 1,
  },
  {
    id: 'lab-ct-128',
    category: 'CT & MRI Imaging',
    name: '128 Slice CT Scan',
    description: '128 Slice CT Scan diagnostic imaging request.',
    availableWeekdays: [1, 2, 3, 4, 5, 6],
    timeSlots: ['09:00 AM', '10:00 AM', '11:00 AM', '04:00 PM', '05:00 PM', '06:00 PM'],
    defaultSlotCapacity: 2,
    isPlaceholder: false,
    active: true,
    sortOrder: 2,
  },
  {
    id: 'lab-mri-1-5t',
    category: 'CT & MRI Imaging',
    name: '1.5 Tesla MRI Scan',
    description: '1.5 Tesla MRI Scan diagnostic imaging request.',
    availableWeekdays: [1, 2, 3, 4, 5, 6],
    timeSlots: ['09:00 AM', '10:00 AM', '11:00 AM', '04:00 PM', '05:00 PM', '06:00 PM'],
    defaultSlotCapacity: 1,
    isPlaceholder: false,
    active: true,
    sortOrder: 3,
  },
  {
    id: 'lab-xray',
    category: 'X-Ray',
    name: 'X-Ray',
    description: 'X-Ray diagnostic imaging appointments.',
    availableWeekdays: [1, 2, 3, 4, 5, 6],
    timeSlots: ['09:30 AM', '10:00 AM', '10:30 AM', '11:00 AM', '04:30 PM', '05:00 PM', '05:30 PM'],
    defaultSlotCapacity: 2,
    isPlaceholder: false,
    active: true,
    sortOrder: 4,
  },
  {
    id: 'lab-echo',
    category: 'Cardiac & Pulmonary',
    name: 'Echocardiography (ECHO)',
    description: 'Echocardiography (ECHO) cardiac imaging request.',
    availableWeekdays: [1, 2, 3, 4, 5, 6],
    timeSlots: ['09:30 AM', '10:30 AM', '11:30 AM', '04:30 PM', '05:30 PM'],
    defaultSlotCapacity: 2,
    isPlaceholder: false,
    active: true,
    sortOrder: 5,
  },
  {
    id: 'lab-tmt',
    category: 'Cardiac & Pulmonary',
    name: 'TMT (Treadmill Test)',
    description: 'Treadmill Test (TMT) cardiac stress evaluation request.',
    availableWeekdays: [1, 2, 3, 4, 5, 6],
    timeSlots: ['09:30 AM', '10:30 AM', '11:30 AM', '04:30 PM', '05:30 PM'],
    defaultSlotCapacity: 2,
    isPlaceholder: false,
    active: true,
    sortOrder: 6,
  },
  {
    id: 'lab-pft',
    category: 'Cardiac & Pulmonary',
    name: 'Pulmonary Function Test (PFT)',
    description: 'Pulmonary Function Test (PFT) appointment request.',
    availableWeekdays: [1, 2, 3, 4, 5, 6],
    timeSlots: ['09:30 AM', '10:30 AM', '11:30 AM', '04:30 PM', '05:30 PM'],
    defaultSlotCapacity: 2,
    isPlaceholder: false,
    active: true,
    sortOrder: 7,
  },
  {
    id: 'lab-video-laryngoscopy',
    category: 'Endoscopy & ENT',
    name: 'Video Laryngoscopy',
    description: 'Video Laryngoscopy appointment request.',
    availableWeekdays: [1, 2, 3, 4, 5, 6],
    timeSlots: ['10:00 AM', '11:00 AM', '05:00 PM', '06:00 PM'],
    defaultSlotCapacity: 2,
    isPlaceholder: false,
    active: true,
    sortOrder: 8,
  },
  {
    id: 'lab-gastro-endoscopy',
    category: 'Endoscopy & ENT',
    name: 'Gastro Endoscopy',
    description: 'Gastro Endoscopy appointment request.',
    availableWeekdays: [1, 2, 3, 4, 5, 6],
    timeSlots: ['09:30 AM', '10:30 AM', '11:30 AM'],
    defaultSlotCapacity: 2,
    isPlaceholder: false,
    active: true,
    sortOrder: 9,
  },
  {
    id: 'lab-blood-tests',
    category: 'Multispeciality Laboratory',
    name: 'Blood Tests',
    description: 'Blood sample collection and pathology testing.',
    availableWeekdays: [1, 2, 3, 4, 5, 6],
    timeSlots: ['09:00 AM', '09:30 AM', '10:00 AM', '10:30 AM', '11:00 AM', '11:30 AM'],
    defaultSlotCapacity: 3,
    isPlaceholder: false,
    active: true,
    sortOrder: 10,
  },
  {
    id: 'lab-urine-tests',
    category: 'Multispeciality Laboratory',
    name: 'Urine Tests',
    description: 'Urine laboratory examination requests.',
    availableWeekdays: [1, 2, 3, 4, 5, 6],
    timeSlots: ['09:00 AM', '09:30 AM', '10:00 AM', '10:30 AM', '11:00 AM', '11:30 AM'],
    defaultSlotCapacity: 3,
    isPlaceholder: false,
    active: true,
    sortOrder: 11,
  },
  {
    id: 'lab-ecg',
    category: 'ECG',
    name: 'ECG Test (Editable Placeholder)',
    description:
      'Placeholder category for Electrocardiogram (ECG) scheduling. Confirm availability in Admin Dashboard.',
    availableWeekdays: [1, 2, 3, 4, 5, 6],
    timeSlots: ['09:30 AM', '10:00 AM', '10:30 AM', '11:00 AM', '05:00 PM', '05:30 PM', '06:00 PM'],
    defaultSlotCapacity: 2,
    isPlaceholder: true,
    active: true,
    sortOrder: 12,
  },
  {
    id: 'lab-other',
    category: 'Other',
    name: 'Other Laboratory / Diagnostic Service',
    description:
      'General option for any other diagnostic test confirmed by MA Care reception.',
    availableWeekdays: [1, 2, 3, 4, 5, 6],
    timeSlots: ['09:30 AM', '10:00 AM', '10:30 AM', '11:00 AM', '04:30 PM', '05:00 PM', '05:30 PM'],
    defaultSlotCapacity: 2,
    isPlaceholder: true,
    active: true,
    sortOrder: 13,
  },
];

export const DEFAULT_GALLERY_ITEMS: GalleryItem[] = [
  {
    id: 'gallery-laboratory',
    title: 'Diagnostic Laboratory',
    category: GalleryCategory.LABORATORY,
    caption: 'Diagnostic laboratory testing area inside MA Care Polyclinic.',
    imageUrl: '/assets/aistudio/Diagnostic_Laboratory_b919fc81.jpg',
    isPlaceholderNotice: false,
    isRealPhoto: true,
    active: true,
    sortOrder: 1,
  },
  {
    id: 'gallery-reception',
    title: 'Main Reception Desk',
    category: GalleryCategory.RECEPTION,
    caption: 'Main reception desk, seating area, and sample collection desk at MA Care Polyclinic.',
    imageUrl: '/assets/aistudio/Main_Reception_Desk_bbe7686a.jpg',
    isPlaceholderNotice: false,
    isRealPhoto: true,
    active: true,
    sortOrder: 2,
  },
  {
    id: 'gallery-treatment',
    title: 'Outpatient Treatment Room',
    category: GalleryCategory.TREATMENT,
    caption: 'Outpatient procedure and examination room at MA Care Polyclinic.',
    imageUrl: '/assets/aistudio/Outpatient_Treatment_Room_340c1a5c.jpg',
    isPlaceholderNotice: false,
    isRealPhoto: true,
    active: true,
    sortOrder: 3,
  },
  {
    id: 'gallery-exterior',
    title: 'Clinic Entrance & Building Front',
    category: GalleryCategory.EXTERIOR,
    caption: 'MA Care Diagnostics & Polyclinic and Pharmacy exterior front view.',
    imageUrl: '/assets/aistudio/entry_gate_2918aeb5.jpg',
    isPlaceholderNotice: false,
    isRealPhoto: true,
    active: true,
    sortOrder: 4,
  },
];

export const DEFAULT_SOCIAL_LINKS: SocialLinkItem[] = [
  {
    id: 'whatsapp',
    platform: 'whatsapp',
    label: 'WhatsApp',
    handle: '+91 90783 47740',
    url: 'https://wa.me/919078347740',
    isPlaceholder: false,
    active: true,
  },
  {
    id: 'instagram',
    platform: 'instagram',
    label: 'Instagram',
    handle: '@macare_handle_placeholder',
    url: 'https://instagram.com/',
    isPlaceholder: true,
    active: true,
  },
  {
    id: 'facebook',
    platform: 'facebook',
    label: 'Facebook',
    handle: 'Ma Care (Link Placeholder)',
    url: 'https://facebook.com/',
    isPlaceholder: true,
    active: true,
  },
  {
    id: 'youtube',
    platform: 'youtube',
    label: 'YouTube',
    handle: 'Ma Care Channel (Link Placeholder)',
    url: 'https://youtube.com/',
    isPlaceholder: true,
    active: true,
  },
];

/**
 * Initial Website Editor content faithfully mirrored from the current public MA Care Polyclinic site.
 * Never overwrites published Firestore content when already saved by Super Admin.
 */
export const DEFAULT_WEBSITE_CONTENT: WebsiteContent = {
  heroEyebrow: DEFAULT_CLINIC_INFO.tagline,
  heroHeadline: 'Multi-specialty care & advanced diagnostics in Balasore',
  heroSubheadline:
    'Book doctor consultations or diagnostic imaging & laboratory tests online, track your queue token status in real time, and connect directly with MA Care Polyclinic.',
  primaryCtaLabel: 'Book Appointment',
  secondaryCtaLabel: 'Chat on WhatsApp',
  callCtaLabel: 'Call Now',
  heroImageUrl: CLINIC_PHOTOS.entryGate,
  heroImageAlt:
    'MA Care Diagnostics & Polyclinic exterior building entrance and pharmacy front view',
  aboutEyebrow: 'About MA Care Polyclinic',
  aboutHeadline: 'Diagnostics, imaging & specialist care in one center',
  aboutImageUrl: CLINIC_PHOTOS.receptionDesk,
  aboutImageAlt:
    'MA Care Polyclinic main reception desk and sample collection area',
  introduction: DEFAULT_CLINIC_INFO.introduction,
  mission: DEFAULT_CLINIC_INFO.mission,
  vision: DEFAULT_CLINIC_INFO.vision,
  approach: DEFAULT_CLINIC_INFO.approach,
  facilitiesSummary: DEFAULT_CLINIC_INFO.facilitiesSummary,
  servicesEyebrow: 'Services & Facilities',
  servicesHeadline: 'Multi-specialty diagnostics & healthcare',
  servicesSubheadline:
    'Serving patients across the Balasore district with advanced imaging, laboratory testing, specialist consultations, and outpatient facilities.',
  diagnosticsImageUrl: CLINIC_PHOTOS.diagnosticLab,
  diagnosticsImageAlt: 'MA Care Polyclinic diagnostic laboratory',
  procedureImageUrl: CLINIC_PHOTOS.opdRoom,
  procedureImageAlt: 'MA Care Polyclinic outpatient treatment and procedure room',
  doctorsEyebrow: 'Doctors & Availability',
  doctorsHeadline: 'Consultation schedules',
  doctorsSubheadline:
    'Select a doctor below to view available days, dates, and open appointment timings managed directly by MA Care Polyclinic.',
  galleryEyebrow: 'Clinic & Facilities Gallery',
  galleryHeadline: 'Explore MA Care Polyclinic',
  gallerySubheadline:
    'Actual photographs of our Diagnostic Laboratory, Main Reception Desk, Outpatient Treatment Room, and Clinic Entrance.',
  contactHeadline: 'Visit MA Care Polyclinic',
  contactSubheadline:
    'Find our verified Google Maps location, call reception directly, or message us on WhatsApp.',
  email: DEFAULT_CLINIC_INFO.email,
  address: DEFAULT_CLINIC_INFO.address,
  landmark: DEFAULT_CLINIC_INFO.landmark,
  openingHoursLabel: DEFAULT_CLINIC_INFO.openingHoursLabel,
  mapsUrl: OFFICIAL_MAPS_URL,
  announcements: [],
  sectionOrder: [
    { id: 'about', label: 'About Us', visible: true },
    { id: 'services', label: 'Services & Diagnostics', visible: true },
    { id: 'doctors', label: 'Doctors & Schedules', visible: true },
    { id: 'gallery', label: 'Clinic Gallery', visible: true },
    { id: 'contact', label: 'Contact & Maps', visible: true },
  ],
  seoTitle: 'MA Care Polyclinic — Your Health, Our Priority',
  seoDescription:
    'MA Care Polyclinic in Balasore district, Odisha. Multi-specialty healthcare offering diagnostic services, advanced imaging (128 Slice CT, 1.5T MRI, X-Ray, USG), laboratory testing, specialist consultations, and online appointment requests.',
  ogTitle: 'MA Care Polyclinic — Your Health, Our Priority',
  ogDescription:
    'Request doctor consultations and diagnostic tests online at MA Care Polyclinic, Balasore district, Odisha. Track your live queue token status online.',
  publishedVersion: 0,
};
