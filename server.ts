import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

app.disable('x-powered-by');
app.use(express.json({ limit: '64kb' }));

// Official Ma Care clinic WhatsApp notification destination number
const CLINIC_WHATSAPP_FALLBACK = '919078347740';

// Bounded idempotency caches to prevent duplicate WhatsApp sends per booking reference
const SENT_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_SENT_CACHE = 5000;
const sentNotifications = new Map<string, { sentAt: number; messageId?: string }>();
const inFlightNotifications = new Set<string>();

function pruneSentNotifications(): void {
  const now = Date.now();
  for (const [ref, entry] of sentNotifications) {
    if (now - entry.sentAt > SENT_TTL_MS) {
      sentNotifications.delete(ref);
    }
  }
  while (sentNotifications.size > MAX_SENT_CACHE) {
    const oldestKey = sentNotifications.keys().next().value;
    if (!oldestKey) break;
    sentNotifications.delete(oldestKey);
  }
}

function getClinicWhatsAppDigits(): string {
  const raw = process.env.CLINIC_WHATSAPP_NUMBER || CLINIC_WHATSAPP_FALLBACK;
  return raw.replace(/[^\d]/g, '') || CLINIC_WHATSAPP_FALLBACK;
}

function getClinicWhatsAppDisplay(digits: string): string {
  if (digits.length === 12 && digits.startsWith('91')) {
    return `+91 ${digits.slice(2, 7)} ${digits.slice(7)}`;
  }
  return `+${digits}`;
}

function isWhatsAppApiConfigured(): boolean {
  return Boolean(
    process.env.WHATSAPP_ACCESS_TOKEN?.trim() &&
      process.env.WHATSAPP_PHONE_NUMBER_ID?.trim(),
  );
}

const WhatsAppNotificationSchema = z.object({
  patientName: z.string().trim().min(2).max(120),
  mobileNumber: z
    .string()
    .trim()
    .regex(/^\+?[0-9]{10,15}$/, 'Invalid mobile number'),
  tokenDisplay: z
    .string()
    .trim()
    .regex(/^(#[0-9]{2,6}|PENDING|Pending Approval|)$/, 'Invalid token format'),
  appointmentNumber: z.string().trim().max(24).optional().default(''),
  bookingCategory: z.enum(['DOCTOR', 'LAB']).optional().default('DOCTOR'),
  testName: z.string().trim().max(160).optional().default(''),
  confirmationRecipient: z.enum(['clinic', 'patient']).optional().default('clinic'),
  doctorName: z.string().trim().min(2).max(160),
  specialization: z.string().trim().min(2).max(120),
  appointmentDay: z.string().trim().min(2).max(32),
  date: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid date format'),
  timeSlot: z.string().trim().min(4).max(24),
  reason: z.string().trim().max(500).optional().default(''),
  referenceId: z
    .string()
    .trim()
    .regex(/^MC-[0-9]{6}-[A-Z0-9]{8}$/, 'Invalid booking reference'),
});

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function formatReadableDate(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return isoDate;
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  const monthName = MONTH_NAMES[monthIdx];
  if (!monthName || day < 1 || day > 31) return isoDate;
  return `${day} ${monthName} ${year}`;
}

function normalizeToWhatsAppDigits(input: string): string {
  const cleaned = input.trim().replace(/[\s\-()]/g, '');
  if (/^\d{10}$/.test(cleaned)) {
    return `91${cleaned}`;
  }
  if (/^0\d{10}$/.test(cleaned)) {
    return `91${cleaned.slice(1)}`;
  }
  return cleaned.replace(/[^\d]/g, '');
}

function formatClinicNotificationMessage(
  data: z.infer<typeof WhatsAppNotificationSchema>,
): string {
  const categoryLabel =
    data.bookingCategory === 'LAB' ? 'Laboratory & Diagnostic' : 'Doctor Appointment';
  const doctorOrTestName =
    data.bookingCategory === 'LAB' && data.testName
      ? data.testName
      : data.doctorName;
  const fullDate = formatReadableDate(data.date);

  if (data.confirmationRecipient === 'patient') {
    const lines = [
      'MA CARE – APPOINTMENT CONFIRMATION',
      '',
      `Dear ${data.patientName},`,
      '',
      'Your appointment at Ma Care has been confirmed!',
      '',
      'Appointment Details:',
      '',
      `- Patient Name: ${data.patientName}`,
      `- Appointment Number: ${data.appointmentNumber || data.referenceId}`,
      `- Token Number: ${data.tokenDisplay}`,
      `- Booking Category: ${categoryLabel}`,
      `- Doctor / Test Name: ${doctorOrTestName}`,
    ];
    if (data.specialization && data.specialization.trim()) {
      lines.push(`- Specialization: ${data.specialization.trim()}`);
    }
    lines.push(
      `- Appointment Date: ${fullDate}`,
      `- Appointment Time: ${data.timeSlot}`,
      `- Request Number: ${data.referenceId}`,
      '- Status: CONFIRMED',
      '',
      'Thank you for choosing Ma Care.',
      '',
      'For assistance, contact: +91 90783 47740.',
    );
    return lines.join('\n');
  }

  const lines = [
    'HELLO MA CARE – APPOINTMENT REQUEST',
    '',
    'Dear Ma Care Team,',
    '',
    'I have submitted an appointment request through your website.',
    '',
    'My Details:',
    '',
    `- Patient Name: ${data.patientName}`,
    `- Patient Mobile Number: ${data.mobileNumber}`,
    `- Request Number: ${data.referenceId}`,
    `- Booking Category: ${categoryLabel}`,
    `- Doctor / Test Name: ${doctorOrTestName}`,
  ];
  if (data.specialization && data.specialization.trim()) {
    lines.push(`- Specialization: ${data.specialization.trim()}`);
  }
  lines.push(
    `- Appointment Date: ${fullDate}`,
    `- Appointment Time: ${data.timeSlot}`,
    '',
    'My appointment request is currently awaiting approval.',
    '',
    'Please assist me with the further process.',
    '',
    'Thank you.',
  );
  return lines.join('\n');
}

function buildClickToChatUrl(message: string, recipientDigits?: string): string {
  const digits = recipientDigits || getClinicWhatsAppDigits();
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'ma-care-api' });
});

app.get('/api/config/status', (_req, res) => {
  const digits = getClinicWhatsAppDigits();
  res.json({
    whatsappApiConfigured: isWhatsAppApiConfigured(),
    clinicPhoneDisplay: '+91 90783 47740',
    clinicWhatsappDigits: digits,
    clinicWhatsappDisplay: getClinicWhatsAppDisplay(digits),
  });
});

app.post('/api/whatsapp/send-confirmation', async (req, res) => {
  const parsed = WhatsAppNotificationSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      configured: isWhatsAppApiConfigured(),
      delivered: false,
      status: 'invalid_payload',
      destinationNumber: getClinicWhatsAppDisplay(getClinicWhatsAppDigits()),
      error: 'Please check the appointment details and try again.',
    });
    return;
  }

  const data = parsed.data;
  const clinicDigits = getClinicWhatsAppDigits();
  const isPatientRecipient = data.confirmationRecipient === 'patient';
  const targetDigits = isPatientRecipient
    ? normalizeToWhatsAppDigits(data.mobileNumber)
    : clinicDigits;
  const targetDisplay = isPatientRecipient
    ? `+${targetDigits}`
    : getClinicWhatsAppDisplay(clinicDigits);
  const formattedMessage = formatClinicNotificationMessage(data);
  const clickToChatUrl = buildClickToChatUrl(formattedMessage, targetDigits);
  const idempotencyKey = `${data.referenceId}:${data.confirmationRecipient}`;

  if (!isWhatsAppApiConfigured()) {
    res.json({
      configured: false,
      delivered: false,
      status: 'unconfigured',
      recipientType: data.confirmationRecipient,
      destinationNumber: targetDisplay,
      message: isPatientRecipient
        ? `Automated WhatsApp Business API credentials are not configured. Send confirmation to patient (${targetDisplay}) via WhatsApp.`
        : `Automated WhatsApp Business API credentials (WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID) are not yet configured. Notification destination is ${targetDisplay}.`,
      clickToChatUrl,
    });
    return;
  }

  pruneSentNotifications();
  const previousSend = sentNotifications.get(idempotencyKey);
  if (previousSend) {
    res.json({
      configured: true,
      delivered: true,
      status: 'sent',
      duplicatePrevented: true,
      recipientType: data.confirmationRecipient,
      destinationNumber: targetDisplay,
      messageId: previousSend.messageId,
      clickToChatUrl,
    });
    return;
  }

  if (inFlightNotifications.has(idempotencyKey)) {
    res.status(409).json({
      configured: true,
      delivered: false,
      status: 'pending',
      duplicatePrevented: true,
      recipientType: data.confirmationRecipient,
      destinationNumber: targetDisplay,
      message: `A WhatsApp notification for ${data.referenceId} is already in progress.`,
      clickToChatUrl,
    });
    return;
  }

  inFlightNotifications.add(idempotencyKey);

  const token = process.env.WHATSAPP_ACCESS_TOKEN!.trim();
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID!.trim();
  const rawVersion = (process.env.WHATSAPP_API_VERSION || 'v21.0').trim();
  const apiVersion = /^v\d+\.\d+$/.test(rawVersion) ? rawVersion : 'v21.0';
  const templateName = process.env.WHATSAPP_TEMPLATE_NAME?.trim() || '';
  const templateLanguage = process.env.WHATSAPP_TEMPLATE_LANGUAGE?.trim() || 'en';

  const endpoint = `https://graph.facebook.com/${apiVersion}/${encodeURIComponent(phoneNumberId)}/messages`;

  const payload = templateName
    ? {
        messaging_product: 'whatsapp',
        to: targetDigits,
        type: 'template',
        template: {
          name: templateName,
          language: { code: templateLanguage },
          components: [
            {
              type: 'body',
              parameters: [
                { type: 'text', text: data.patientName },
                { type: 'text', text: data.appointmentNumber || data.referenceId },
                { type: 'text', text: data.tokenDisplay || 'Pending' },
                { type: 'text', text: data.bookingCategory === 'LAB' ? 'Laboratory & Diagnostic' : 'Doctor Appointment' },
                { type: 'text', text: data.bookingCategory === 'LAB' && data.testName ? data.testName : data.doctorName },
                { type: 'text', text: data.specialization },
                { type: 'text', text: formatReadableDate(data.date) },
                { type: 'text', text: data.timeSlot },
                { type: 'text', text: data.referenceId },
              ],
            },
          ],
        },
      }
    : {
        messaging_product: 'whatsapp',
        to: targetDigits,
        type: 'text',
        text: { preview_url: false, body: formattedMessage },
      };

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const json = (await response.json().catch(() => ({}))) as {
      messages?: Array<{ id?: string }>;
      error?: { message?: string };
    };

    if (!response.ok || !json.messages?.[0]?.id) {
      res.status(502).json({
        configured: true,
        delivered: false,
        status: 'failed',
        recipientType: data.confirmationRecipient,
        destinationNumber: targetDisplay,
        error: `WhatsApp notification to ${targetDisplay} could not be confirmed by the provider. The appointment remains saved; open WhatsApp manually to send it.`,
        clickToChatUrl,
      });
      return;
    }

    const messageId = json.messages[0].id;
    sentNotifications.set(idempotencyKey, { sentAt: Date.now(), messageId });

    res.json({
      configured: true,
      delivered: true,
      status: 'sent',
      recipientType: data.confirmationRecipient,
      destinationNumber: targetDisplay,
      messageId,
      clickToChatUrl,
    });
  } catch {
    res.status(502).json({
      configured: true,
      delivered: false,
      status: 'failed',
      recipientType: data.confirmationRecipient,
      destinationNumber: targetDisplay,
      error: `Unable to reach the WhatsApp provider right now. The appointment remains saved; open WhatsApp manually to send it to ${targetDisplay}.`,
      clickToChatUrl,
    });
  } finally {
    inFlightNotifications.delete(idempotencyKey);
  }
});

// ---------- Phase 2 Admin Status & Google Sheets Sync Routes ----------
const ALLOWED_SHEET_TABS = new Set([
  'Patients',
  'Appointments',
  'Tokens',
  'Doctors',
  'Doctor Schedules',
  'Laboratory Requests',
  'Activity Logs',
  'Sync Logs',
]);

const SPREADSHEET_ID_REGEX = /^[a-zA-Z0-9_-]{10,120}$/;

const SheetSyncSchema = z.object({
  spreadsheetId: z.string().trim().regex(SPREADSHEET_ID_REGEX, 'Invalid Spreadsheet ID'),
  tabs: z
    .array(
      z.object({
        tabName: z.string().refine((name) => ALLOWED_SHEET_TABS.has(name), 'Unsupported sheet tab'),
        headers: z.array(z.string().max(80)).min(1).max(25),
        rows: z.array(z.array(z.string().max(800)).max(25)).max(1500),
      }),
    )
    .min(1)
    .max(8),
});

function extractBearerToken(authHeader?: string): string | null {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  return token.length > 20 ? token : null;
}

app.get('/api/admin/status', (_req, res) => {
  const digits = getClinicWhatsAppDigits();
  res.json({
    whatsappApiConfigured: isWhatsAppApiConfigured(),
    clinicWhatsappDisplay: getClinicWhatsAppDisplay(digits),
    clinicWhatsappDigits: digits,
    defaultSpreadsheetConfigured: Boolean(process.env.GOOGLE_SHEETS_SPREADSHEET_ID?.trim()),
    timeZone: 'Asia/Kolkata',
    supportedTabs: Array.from(ALLOWED_SHEET_TABS),
  });
});

app.post('/api/sheets/create', express.json({ limit: '64kb' }), async (req, res) => {
  const token = extractBearerToken(req.headers.authorization);
  if (!token) {
    res.status(401).json({ error: 'Missing Google authorization token.' });
    return;
  }
  const titleRaw =
    typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 120) : '';
  const title = titleRaw || 'Ma Care Clinic Management Backup';

  try {
    const response = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        properties: { title, timeZone: 'Asia/Kolkata' },
        sheets: Array.from(ALLOWED_SHEET_TABS).map((tab) => ({
          properties: { title: tab },
        })),
      }),
    });

    const json = (await response.json().catch(() => ({}))) as {
      spreadsheetId?: string;
      spreadsheetUrl?: string;
      error?: { message?: string };
    };

    if (response.status === 401 || response.status === 403) {
      res.status(401).json({
        error: json.error?.message || 'Google Sheets authorization denied or expired.',
      });
      return;
    }
    if (!response.ok || !json.spreadsheetId) {
      res.status(502).json({
        error: json.error?.message || 'Failed to create Google Spreadsheet.',
      });
      return;
    }

    res.json({
      spreadsheetId: json.spreadsheetId,
      spreadsheetUrl: json.spreadsheetUrl,
    });
  } catch {
    res.status(502).json({ error: 'Could not reach Google Sheets API.' });
  }
});

app.post('/api/sheets/sync-tabs', express.json({ limit: '2mb' }), async (req, res) => {
  const token = extractBearerToken(req.headers.authorization);
  if (!token) {
    res.status(401).json({ error: 'Missing Google authorization token.' });
    return;
  }

  const parsed = SheetSyncSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid Google Sheets sync payload.' });
    return;
  }

  const { spreadsheetId, tabs } = parsed.data;
  const baseUrl = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}`;

  try {
    // 1. Inspect existing sheet tabs
    const metaRes = await fetch(`${baseUrl}?fields=sheets.properties(title,sheetId)`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (metaRes.status === 401 || metaRes.status === 403) {
      res.status(401).json({ error: 'Google Sheets permission expired or insufficient.' });
      return;
    }
    if (!metaRes.ok) {
      res.status(502).json({ error: 'Unable to read target Google Spreadsheet metadata.' });
      return;
    }

    const metaJson = (await metaRes.json()) as {
      sheets?: Array<{ properties?: { title?: string } }>;
    };
    const existingTabs = new Set(
      (metaJson.sheets || [])
        .map((s) => s.properties?.title)
        .filter((t): t is string => Boolean(t)),
    );

    // 2. Create any missing required Ma Care tabs
    const missingTabs = tabs
      .map((t) => t.tabName)
      .filter((name) => !existingTabs.has(name));

    if (missingTabs.length > 0) {
      const addRes = await fetch(`${baseUrl}:batchUpdate`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          requests: missingTabs.map((title) => ({
            addSheet: { properties: { title } },
          })),
        }),
      });
      if (!addRes.ok) {
        res.status(502).json({ error: 'Failed to initialize missing tabs in Google Sheets.' });
        return;
      }
    }

    // 3. Idempotent upsert per tab using Column A as primary key (prevents duplicate rows on retry)
    let updatedRows = 0;
    let appendedRows = 0;

    for (const tab of tabs) {
      const colARange = encodeURIComponent(`'${tab.tabName}'!A:A`);
      const existingColRes = await fetch(`${baseUrl}/values/${colARange}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const existingColJson = (await existingColRes.json().catch(() => ({}))) as {
        values?: string[][];
      };
      const existingColValues = existingColJson.values || [];
      const rowIndexById = new Map<string, number>();

      for (let i = 1; i < existingColValues.length; i++) {
        const key = String(existingColValues[i]?.[0] || '').trim();
        if (key) {
          rowIndexById.set(key, i + 1); // 1-indexed spreadsheet row
        }
      }

      const valueUpdates: Array<{ range: string; values: string[][] }> = [
        { range: `'${tab.tabName}'!A1`, values: [tab.headers] },
      ];
      const rowsToAppend: string[][] = [];

      for (const row of tab.rows) {
        const pk = String(row[0] || '').trim();
        if (!pk) continue;
        const foundRow = rowIndexById.get(pk);
        if (foundRow) {
          valueUpdates.push({
            range: `'${tab.tabName}'!A${foundRow}`,
            values: [row],
          });
          updatedRows += 1;
        } else {
          rowsToAppend.push(row);
          rowIndexById.set(pk, -1); // guard duplicate within same batch
        }
      }

      if (valueUpdates.length > 0) {
        const batchRes = await fetch(`${baseUrl}/values:batchUpdate`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            valueInputOption: 'USER_ENTERED',
            data: valueUpdates,
          }),
        });
        if (!batchRes.ok) {
          res.status(502).json({ error: `Failed updating ${tab.tabName} in Google Sheets.` });
          return;
        }
      }

      if (rowsToAppend.length > 0) {
        const appendRange = encodeURIComponent(`'${tab.tabName}'!A1`);
        const appendRes = await fetch(
          `${baseUrl}/values/${appendRange}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ values: rowsToAppend }),
          },
        );
        if (!appendRes.ok) {
          res.status(502).json({ error: `Failed appending rows to ${tab.tabName}.` });
          return;
        }
        appendedRows += rowsToAppend.length;
      }
    }

    res.json({
      ok: true,
      spreadsheetId,
      updatedRows,
      appendedRows,
      syncedAt: new Date().toISOString(),
    });
  } catch {
    res.status(502).json({ error: 'Network error communicating with Google Sheets API.' });
  }
});

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Ma Care server running at http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Ma Care server:', err);
  process.exit(1);
});
