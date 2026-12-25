# Ma Care — Customer-Facing Website (Phase 1)

A mobile-first healthcare website for **Ma Care** (Januganj / Remuna Golei Junction, near National Highway 16, Balasore, Odisha, India), built with React, Vite, TypeScript, Tailwind CSS, Framer Motion, Express, Firebase Firestore, and Google Maps Platform.

## Phase 1 Scope
- Official **Ma Care** branding and logo preserved across header, footer, confirmation page, and favicon.
- Mobile-first interface with lightweight transitions and subtle tactile 3D button styling (no heavy 3D environment).
- Public clinic overview, mission, vision, and approach (editable placeholders ready for Phase 2).
- Schedule-only doctors directory displaying strictly name, specialization, dynamic available dates, and available slot times.
- Outpatient services catalog and interactive clinic & facilities gallery with category filtering and fullscreen lightbox viewer.
- Single-page cascading appointment booking backed by **atomic Firestore transactions** (`runTransaction`) with concurrency-safe double-booking prevention and **automatic sequential patient tokens** (`#01`, `#02`, `#03`…).
- Dedicated confirmation page with the official Ma Care logo, prominent token display, patient summary, print/save support, copyable booking reference, and official WhatsApp Business Platform API notification routing to **`+91 90783 47740`** (with click-to-chat fallback when credentials are not configured).
- Privacy-isolated live appointment status tracker using a split PII-free `publicStatus` collection.
- Contact section with click-to-call and WhatsApp chat (`+91 90783 47740`), Google Maps live location, and directions link.
- Phase 1 customer-facing website + Phase 2 private Clinic Management Operating System (`#admin`, linked via **Staff Portal** in the footer).

## Phase 2 Scope (Clinic Management OS)
- Private role-based portal at `#admin` using Google Sign-In (`super_admin`, `receptionist`, `lab_staff`).
- Live overview KPIs, lightweight status/doctor charts, walk-in registration (atomic token transactions), and clinic-wide/doctor-wise token queues.
- Laboratory request workflow (`Test Requested` → `Pending` → `In Progress` → `Completed`) with IST completion timestamps and audit history.
- Doctors & specializations directory with weekday/holiday rules and slot auto-generator synced live to Phase 1.
- Building & clinic photo gallery manager with compressed image uploads or HTTPS URLs synced to Phase 1.
- Google Sheets backup sync across 8 tabs with idempotent Column-A upserts, offline operation queue, and conflict resolution review.
- Searchable activity/audit logs in `Asia/Kolkata` (IST) and clinic/WhatsApp settings status panel.

## Local Development

```bash
npm install
npm run dev
```

The Express server mounts Vite middleware and listens on port `3000`.

## Environment Variables

Copy `.env.example` to `.env` and populate as needed:

- `VITE_GOOGLE_MAPS_API_KEY`: Client-side Google Maps Platform API key (restrict by HTTP referrer in Google Cloud Console).
- `GOOGLE_SHEETS_SPREADSHEET_ID`: Optional default Google Spreadsheet ID for Phase 2 Sheets backups.
- `WHATSAPP_ACCESS_TOKEN`: Server-side Meta WhatsApp Business Platform permanent access token (never prefix with `VITE_`).
- `WHATSAPP_PHONE_NUMBER_ID`: Server-side Meta WhatsApp Business phone number ID.
- `WHATSAPP_API_VERSION`: Meta Graph API version (defaults to `v21.0`).
- `WHATSAPP_TEMPLATE_NAME`: Optional approved WhatsApp template name.
- `WHATSAPP_TEMPLATE_LANGUAGE`: Template language code (defaults to `en`).
- `CLINIC_WHATSAPP_NUMBER`: Clinic WhatsApp notification destination digits (default `919078347740`).

## Firebase Setup & Security Rules
- Database schema blueprint: `firebase-blueprint.json`
- Firestore security rules: `firestore.rules`
- Client config: `firebase-applet-config.json` (project ID, app ID, and explicit `firestoreDatabaseId`)

Collections managed by the app:
`doctors`, `specializations`, `services`, `clinicInformation`, `clinicSettings`, `galleryItems`, `socialLinks`, `availability`, `tokenCounters`, `appointments` (PII isolated), `publicStatus` (PII-free), `laboratoryRequests`, `activityLogs`, `syncLogs`, `staffDirectory`, and `admins`.

## Deploying to GitHub & Vercel
1. Push the repository to GitHub (never commit `.env` or secret tokens).
2. Import the repository into Vercel and configure the environment variables listed above in Project Settings → Environment Variables.
3. Build command: `npm run build`
4. Review and tighten `firestore.rules` in Firebase Console before broad public launch.
