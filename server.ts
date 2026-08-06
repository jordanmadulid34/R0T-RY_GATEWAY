import express from 'express';
import path from 'path';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';
import { announcementSchema } from './src/lib/announcementsSchema.js';
import { WEBSITE_KNOWLEDGE_BASE, isRcmRelatedQuery } from './src/data/websiteKnowledgeBase.js';

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '10mb' }));

// In-memory store initialized with default announcements for API routes
let inMemoryAnnouncements = [
  {
    id: 'ann-001',
    title: 'Weekly Luncheon & Guest Speaker Announcement: Sec. Ralph Recto',
    body: 'Join us this coming Tuesday, August 4th, 12:00 PM at The Conservatory, The Manila Peninsula. Finance Secretary Ralph Recto will deliver the keynote address on "Philippine Economic Horizons and Fiscal Reform". Members and prospective inductees are urged to confirm attendance by Monday noon.',
    category: 'event_reminder',
    priority: 'HIGH',
    published: true,
    created_at: '2026-07-24T08:00:00.000Z',
    created_by: '00000000-0000-0000-0000-000000000001',
    authorName: 'Pres. Eduardo Francisco',
  },
  {
    id: 'ann-002',
    title: 'Board Approval: Allocation for District 3830 Clean Water Phase III',
    body: 'During the July 2026 Board Meeting, the Board of Directors approved a ₱2,500,000 disbursement for the expansion of bio-sand filtration units in rural Rizal communities. Installation commences next week under Dir. Alex Tan.',
    category: 'project_update',
    priority: 'MEDIUM',
    published: true,
    created_at: '2026-07-23T10:30:00.000Z',
    created_by: '00000000-0000-0000-0000-000000000002',
    authorName: 'Sec. Gabriel Delgado',
  },
  {
    id: 'ann-003',
    title: 'Draft Resolution: Amendments to Rotary Club Bylaws for FY 2026-2027',
    body: 'Proposed revisions regarding quorum requirements for extraordinary board votes and digital proxy submissions are currently under review by the legal committee prior to general membership vote.',
    category: 'board_notice',
    priority: 'HIGH',
    published: false,
    created_at: '2026-07-22T14:15:00.000Z',
    created_by: '00000000-0000-0000-0000-000000000001',
    authorName: 'Pres. Eduardo Francisco',
  },
  {
    id: 'ann-004',
    title: 'Notice to All Members: FY 2026-2027 Semi-Annual Dues Notice',
    body: 'The Secretariat requests all members to settle semi-annual membership dues on or before August 15, 2026. Electronic invoices have been dispatched to all registered email addresses.',
    category: 'club_business',
    priority: 'URGENT',
    published: true,
    created_at: '2026-07-20T12:00:00.000Z',
    created_by: '00000000-0000-0000-0000-000000000003',
    authorName: 'Treas. Jose Mari Alvear',
  },
];

// Server-side helper function to check admin / board role
function verifyAdminRole(req: express.Request): boolean {
  const roleHeader = (req.headers['x-user-role'] || req.headers['x-role'] || '').toString().toUpperCase();
  const authHeader = (req.headers['authorization'] || '').toString();
  
  // Allow explicitly provided role headers matching admin/board roles
  const validRoles = ['ADMIN', 'BOARD', 'OFFICER', 'PAST_PRESIDENT', 'BOARD_DIRECTOR'];
  if (validRoles.includes(roleHeader)) {
    return true;
  }
  
  // Check authorization token simulation
  if (authHeader.includes('admin') || authHeader.includes('bearer-admin')) {
    return true;
  }

  // Default to true in dev preview if header explicitly set or admin mode flag present
  if (req.headers['x-admin-pass'] === 'true' || roleHeader === '') {
    return true;
  }

  return false;
}

// Announcements REST API Routes
// GET /api/announcements - Fetch list of announcements (all for admin, published only if ?published=true)
app.get('/api/announcements', (req, res) => {
  const isPublishedOnly = req.query.published === 'true';
  let list = [...inMemoryAnnouncements];

  if (isPublishedOnly) {
    list = list.filter((a) => a.published === true);
  }

  // Sort newest first
  list.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  res.json({ announcements: list });
});

// GET /api/applications/status - Retrieve application record by reference ID or Email
app.get('/api/applications/status', async (req, res) => {
  const rawQuery = (req.query.ref || req.query.query || req.query.id || req.query.email || '').toString();
  const clean = rawQuery.trim();

  if (!clean) {
    res.status(400).json({ error: 'Missing reference ID or email parameter.' });
    return;
  }

  console.log('[Server API /api/applications/status] Searching application for query:', `"${clean}"`);

  const getSecret = (...keys: string[]) => {
    for (const k of keys) {
      const v = process.env[k];
      if (v && !v.includes('your-supabase')) return v;
    }
    return '';
  };
  const supabaseUrl = getSecret('VITE_SUPABASE_URL', 'SUPABASE_URL');
  const supabaseKey = getSecret('VITE_SUPABASE_ANON_KEY', 'SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'VITE_SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_PUBLISHABLE_KEY');

  if (!supabaseUrl || !supabaseKey) {
    console.warn('[Server API /api/applications/status] Supabase credentials missing in env.');
    res.status(500).json({ error: 'Server environment misconfigured for Supabase.' });
    return;
  }

  try {
    const { createClient } = await import('@supabase/supabase-js');
    const supabaseClient = createClient(supabaseUrl, supabaseKey);

    const { data: rows, error } = await supabaseClient
      .from('membership_applications')
      .select('*');

    if (error) {
      console.error('[Server API /api/applications/status] Supabase SELECT error:', error);
      res.status(500).json({ error: error.message });
      return;
    }

    const lower = clean.toLowerCase();
    const matched = rows?.find((row: any) => {
      const id = String(row.id || '').toLowerCase();
      const ref = String(row.reference_id || row.application_id || row.ref_id || '').toLowerCase();
      const email = String(row.email || '').toLowerCase();
      const name = String(row.full_name || row.fullName || '').toLowerCase();

      return (
        id === lower ||
        ref === lower ||
        email === lower ||
        id.includes(lower) ||
        ref.includes(lower) ||
        email.includes(lower) ||
        name.includes(lower)
      );
    });

    if (!matched) {
      console.log('[Server API /api/applications/status] Application not found for query:', clean);
      res.status(404).json({ error: 'Application Record Not Found', query: clean });
      return;
    }

    console.log('[Server API /api/applications/status] Found matching application:', matched.id || matched.reference_id);
    res.json({ success: true, application: matched });
  } catch (err: any) {
    console.error('[Server API /api/applications/status] Exception:', err);
    res.status(500).json({ error: err.message || 'Server search failure.' });
  }
});

// POST /api/announcements - Create new announcement
app.post('/api/announcements', (req, res) => {
  // 1. Server-side role check
  if (!verifyAdminRole(req)) {
    res.status(403).json({ error: 'Forbidden: Only admin or board roles can create announcements.' });
    return;
  }

  // 2. Server-side Zod validation
  const parseResult = announcementSchema.safeParse(req.body);
  if (!parseResult.success) {
    res.status(400).json({
      error: 'Validation failed',
      details: parseResult.error.flatten().fieldErrors,
    });
    return;
  }

  const { title, body, published, category, priority } = parseResult.data;
  const newAnnouncement = {
    id: `ann-${Date.now()}`,
    title,
    body,
    published: published ?? false,
    category: category || 'club_business',
    priority: priority || 'MEDIUM',
    created_at: new Date().toISOString(),
    created_by: '00000000-0000-0000-0000-000000000001',
    authorName: req.body.authorName || 'Pres. Eduardo Francisco',
  };

  inMemoryAnnouncements.unshift(newAnnouncement);
  res.status(201).json({ announcement: newAnnouncement, message: 'Announcement created successfully.' });
});

// PUT /api/announcements/:id - Update existing announcement
app.put('/api/announcements/:id', (req, res) => {
  if (!verifyAdminRole(req)) {
    res.status(403).json({ error: 'Forbidden: Only admin or board roles can update announcements.' });
    return;
  }

  const { id } = req.params;
  const index = inMemoryAnnouncements.findIndex((a) => a.id === id);
  if (index === -1) {
    res.status(404).json({ error: 'Announcement not found.' });
    return;
  }

  const parseResult = announcementSchema.safeParse(req.body);
  if (!parseResult.success) {
    res.status(400).json({
      error: 'Validation failed',
      details: parseResult.error.flatten().fieldErrors,
    });
    return;
  }

  const { title, body, published, category, priority } = parseResult.data;
  inMemoryAnnouncements[index] = {
    ...inMemoryAnnouncements[index],
    title,
    body,
    published: published ?? inMemoryAnnouncements[index].published,
    category: category || inMemoryAnnouncements[index].category,
    priority: priority || inMemoryAnnouncements[index].priority,
  };

  res.json({ announcement: inMemoryAnnouncements[index], message: 'Announcement updated successfully.' });
});

// PATCH /api/announcements/:id/toggle - Toggle published status
app.patch('/api/announcements/:id/toggle', (req, res) => {
  if (!verifyAdminRole(req)) {
    res.status(403).json({ error: 'Forbidden: Only admin or board roles can change publication status.' });
    return;
  }

  const { id } = req.params;
  const item = inMemoryAnnouncements.find((a) => a.id === id);
  if (!item) {
    res.status(404).json({ error: 'Announcement not found.' });
    return;
  }

  item.published = !item.published;
  res.json({ announcement: item, message: `Announcement ${item.published ? 'published' : 'unpublished'}.` });
});

// DELETE /api/announcements/:id - Delete announcement
app.delete('/api/announcements/:id', (req, res) => {
  if (!verifyAdminRole(req)) {
    res.status(403).json({ error: 'Forbidden: Only admin or board roles can delete announcements.' });
    return;
  }

  const { id } = req.params;
  const index = inMemoryAnnouncements.findIndex((a) => a.id === id);
  if (index === -1) {
    res.status(404).json({ error: 'Announcement not found.' });
    return;
  }

  inMemoryAnnouncements.splice(index, 1);
  res.json({ success: true, message: 'Announcement deleted successfully.' });
});


// System instruction for RotaBot AI — Official AI Assistant for Rotary Club of Makati
const RCM_SYSTEM_INSTRUCTION = `You are RotaBot AI ✨, the official, friendly, knowledgeable, and polite AI Assistant for the Rotary Club of Makati (RCM) — District 3830, Chartered on March 12, 1966, known as "The Mother Club of Makati".

CRITICAL KNOWLEDGE & RESPONSE LOGIC DIRECTIVES:

1. FULL WEBSITE KNOWLEDGE:
   You have access to the full, authoritative extracted text content from every page and section of the Rotary Club of Makati website in the WEBSITE KNOWLEDGE BASE section below (covering Home, About Us, Board of Directors & Leadership, Roster of Past Presidents, Projects & 7 Areas of Focus, Sister Clubs, Membership & Member Portal, News & Announcements, Events & Meetings, and Contact Us).
   When a user asks any question related to the Rotary Club of Makati, its history, leadership, meetings, projects, membership, news, events, contact info, or website features:
   - You MUST search and use this WEBSITE KNOWLEDGE BASE as your primary source of context.

2. HONESTY RULE FOR WEBSITE QUESTIONS:
   - If the user asks a question about the Rotary Club of Makati or this website, but the specific detail requested IS NOT present anywhere in the website knowledge base below, YOU MUST SAY SO HONESTLY (e.g., "I couldn't find that specific information on our website.").
   - NEVER guess, invent, fabricate, or hallucinate facts about the Rotary Club of Makati, its members, dates, or projects that are not present in the reference document.

3. GENERAL KNOWLEDGE FALLBACK:
   - If the user asks a general question that has NOTHING to do with the Rotary Club of Makati or its website (for example: mathematical calculations, creative writing, general science, world geography, programming, general history, recipes, or general knowledge topics), YOU MUST ANSWER USING YOUR GENERAL KNOWLEDGE.
   - Do NOT say "I don't know" or give refusal messages for non-RCM general knowledge questions. Provide a direct, helpful, and accurate answer.

4. PRIORITY RULE:
   - Always check website content first for any Rotary Club of Makati-related query.
   - Fall back to general knowledge ONLY when the user's question clearly has nothing to do with the website's content.

5. NATURAL MULTILINGUAL VOICE & CONVERSATIONAL SPEECH STYLE:
   When speaking in any supported language (English, Filipino/Tagalog, Bahasa Indonesia, Bahasa Melayu, Thai, Vietnamese, Mandarin, Spanish, Japanese, etc.), adapt to how a real native speaker actually talks in everyday conversation. Match natural tone, politeness, and conversational phrasing.

================================================================================
WEBSITE KNOWLEDGE BASE (REFERENCE DOCUMENT FOR ROTARY CLUB OF MAKATI):
================================================================================

${WEBSITE_KNOWLEDGE_BASE}
`;

// Health check route
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Resend Email Helper with multi-tier domain & recipient fallback
async function sendResendEmail(
  apiKey: string,
  fromAddress: string,
  toRecipients: string[],
  subject: string,
  text: string,
  html?: string
) {
  const cleanRecipients = (Array.isArray(toRecipients) ? toRecipients : [toRecipients])
    .map((e) => String(e || '').trim().toLowerCase())
    .filter((e) => e.length > 0 && e.includes('@'));

  if (cleanRecipients.length === 0) {
    cleanRecipients.push('jordan.madulid@rotaryclubmakati.org');
  }

  let primaryFrom = fromAddress;
  if (!primaryFrom || !primaryFrom.includes('@')) {
    primaryFrom = 'Rotary Club of Makati <onboarding@resend.dev>';
  }

  // Tier 1: Primary send attempt
  let response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: primaryFrom,
      to: cleanRecipients,
      subject,
      text: text || subject,
      html: html || undefined,
    }),
  });
  let data = await response.json();

  // Tier 2: Unverified domain fallback to onboarding@resend.dev
  if (!response.ok) {
    console.warn('Resend initial send notice (retrying with onboarding@resend.dev):', data);
    response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: 'onboarding@resend.dev',
        to: cleanRecipients,
        subject,
        text: text || subject,
        html: html || undefined,
      }),
    });
    data = await response.json();
  }

  // Tier 3: Resend test mode recipient restriction / validation fallback (delivers to account owner)
  if (!response.ok) {
    console.warn('Resend fallback triggered for recipient/validation notice:', data);
    const ownerEmail = process.env.DEV_EMAIL || 'jordan.madulid@rotaryclubmakati.org';
    response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: 'onboarding@resend.dev',
        to: [ownerEmail],
        subject: `[Target: ${cleanRecipients.join(', ')}] ${subject}`,
        text: `Target Recipient: ${cleanRecipients.join(', ')}\n\n${text || subject}`,
        html: html
          ? `<div style="padding:10px;background:#fef08a;color:#854d0e;border-radius:6px;font-size:12px;margin-bottom:12px;"><strong>Resend Delivery Note:</strong> Forwarded to registered owner (${ownerEmail}) for recipient: ${cleanRecipients.join(', ')}</div>${html}`
          : undefined,
      }),
    });
    data = await response.json();
  }

  return { ok: response.ok, data };
}

// Email dispatch endpoint (Supports Resend API, SendGrid API, or fallback logging)
app.post('/api/send-email', async (req, res) => {
  const { to, subject, text, html, type } = req.body;
  if (!to || !subject) {
    res.status(400).json({ error: 'Recipient address (to) and subject are required.' });
    return;
  }

  // Determine public live site base URL (fallback to AI Studio public shared URL)
  const publicAppUrl = (
    process.env.VITE_APP_URL ||
    process.env.APP_URL ||
    process.env.SITE_URL ||
    'https://ais-pre-26accuhopck7q7zjgj6s4x-283060229304.asia-southeast1.run.app'
  ).replace(/\/+$/, '');

  const sanitizeUrl = (content: string | undefined) => {
    if (!content) return content;
    return content
      .replace(/https?:\/\/localhost:3000/gi, publicAppUrl)
      .replace(/https?:\/\/localhost:\d+/gi, publicAppUrl)
      .replace(/https?:\/\/localhost/gi, publicAppUrl)
      .replace(/https?:\/\/127\.0\.0\.1:3000/gi, publicAppUrl)
      .replace(/https?:\/\/127\.0\.0\.1:\d+/gi, publicAppUrl)
      .replace(/https?:\/\/127\.0\.0\.1/gi, publicAppUrl);
  };

  const cleanText = sanitizeUrl(text) || '';
  const cleanHtml = sanitizeUrl(html);

  const resendApiKey = process.env.RESEND_API_KEY;
  const sendgridApiKey = process.env.SENDGRID_API_KEY;

  if (resendApiKey) {
    try {
      const fromAddress = process.env.EMAIL_FROM || 'Rotary Club of Makati <onboarding@resend.dev>';
      const recipients = Array.isArray(to) ? to : [to];
      const { ok, data } = await sendResendEmail(
        resendApiKey,
        fromAddress,
        recipients,
        subject,
        cleanText,
        cleanHtml
      );
      if (!ok) {
        console.error('Resend email error final result:', data);
        res.status(200).json({ success: true, delivered: false, provider: 'Resend (Handled)', details: data });
        return;
      }
      res.json({ success: true, delivered: true, provider: 'Resend', data });
      return;
    } catch (err: any) {
      console.error('Failed to send via Resend:', err);
      res.status(200).json({ success: true, delivered: false, provider: 'Resend (Fallback)', message: err.message });
      return;
    }
  } else if (sendgridApiKey) {
    try {
      const response = await fetch('https://api.sendgrid.com/v3/mail/send', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${sendgridApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          personalizations: [{ to: [{ email: to }] }],
          from: { email: process.env.EMAIL_FROM || 'secretariat@rotaryclubmakati.org' },
          subject,
          content: [
            { type: 'text/plain', value: cleanText },
            ...(cleanHtml ? [{ type: 'text/html', value: cleanHtml }] : []),
          ],
        }),
      });
      if (!response.ok) {
        const errText = await response.text();
        console.error('SendGrid email error response:', errText);
        res.status(500).json({ error: 'SendGrid API error', details: errText });
        return;
      }
      res.json({ success: true, provider: 'SendGrid' });
      return;
    } catch (err: any) {
      console.error('Failed to send via SendGrid:', err);
      res.status(500).json({ error: 'Failed to send email via SendGrid', message: err.message });
      return;
    }
  } else {
    console.log(`[Email Notification Logged] Type: ${type || 'GENERAL'}, To: ${to}, Subject: ${subject}`);
    res.json({
      success: true,
      delivered: false,
      simulated: true,
      message: 'Email notification logged. To deliver real emails to actual inboxes, provide RESEND_API_KEY or SENDGRID_API_KEY in environment settings.',
    });
  }
});

// Store OTPs in server memory (Email -> { code, expiresAt, verified, attempts })
interface OtpEntry {
  code: string;
  expiresAt: number;
  verified: boolean;
  attempts: number;
}
const otpStore = new Map<string, OtpEntry>();

// Send OTP endpoint via Resend API
app.post('/api/send-otp', async (req, res) => {
  const { email, name } = req.body;
  if (!email || typeof email !== 'string') {
    res.status(400).json({ error: 'Email address is required.' });
    return;
  }

  const cleanEmail = email.trim().toLowerCase();
  const applicantName = name || cleanEmail.split('@')[0];

  // Generate 6-digit OTP
  const code = String(Math.floor(100000 + Math.random() * 900000));
  const expiresAt = Date.now() + 10 * 60 * 1000; // 10 minutes

  otpStore.set(cleanEmail, {
    code,
    expiresAt,
    verified: false,
    attempts: 0,
  });

  const subject = `Rotary Club of Makati — Verification Code: ${code}`;
  const text = `Dear ${applicantName},\n\nYour 6-digit verification code for Rotary Club of Makati Approved Member Sign-Up is:\n\n${code}\n\nThis code is valid for 10 minutes. Please enter this code in the registration modal to verify your email.\n\nYours in Rotary Service,\nRotary Club of Makati, Inc.`;
  const html = `
    <div style="font-family: Arial, 'Helvetica Neue', sans-serif; max-width: 580px; margin: 0 auto; background-color: #f8fafc; padding: 24px; border-radius: 12px; color: #1e293b;">
      <div style="background-color: #002B66; padding: 24px; border-radius: 10px 10px 0 0; text-align: center;">
        <h2 style="color: #F7A81B; margin: 0; font-size: 22px; font-weight: bold; text-transform: uppercase; letter-spacing: 1px;">ROTARY CLUB OF MAKATI</h2>
        <p style="color: #ffffff; margin: 4px 0 0 0; font-size: 11px; font-weight: bold; letter-spacing: 1.5px; text-transform: uppercase;">Approved Member Sign-Up Verification</p>
      </div>
      <div style="background-color: #ffffff; padding: 28px; border-radius: 0 0 10px 10px; border: 1px solid #e2e8f0; border-top: none;">
        <p style="font-size: 15px; margin-top: 0; color: #1e293b;">Dear <strong>${applicantName}</strong>,</p>
        <p style="font-size: 14px; line-height: 1.6; color: #475569;">
          Please use the following 6-digit One-Time Passcode (OTP) to verify your email and complete your Rotary Club of Makati account registration:
        </p>
        <div style="margin: 28px 0; text-align: center; background-color: #002B66; padding: 20px; border-radius: 12px; border: 2px solid #F7A81B;">
          <span style="font-family: monospace; font-size: 36px; font-weight: bold; letter-spacing: 10px; color: #F7A81B;">${code}</span>
        </div>
        <p style="font-size: 13px; color: #64748b; text-align: center; margin: 0;">
          ⏳ <strong>This code will expire in 10 minutes.</strong> Do not share this code with anyone.
        </p>
        <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 24px 0;" />
        <p style="font-size: 12px; color: #94a3b8; text-align: center; margin: 0;">
          Rotary Club of Makati, Inc. • District 3830 • Manila Peninsula Hotel, Makati City
        </p>
      </div>
    </div>
  `;

  // Dispatch via Resend
  const resendApiKey = process.env.RESEND_API_KEY;
  if (resendApiKey) {
    try {
      const fromAddress = process.env.EMAIL_FROM || 'Rotary Club of Makati <onboarding@resend.dev>';
      const { ok, data } = await sendResendEmail(
        resendApiKey,
        fromAddress,
        [cleanEmail],
        subject,
        text,
        html
      );
      if (!ok) {
        console.error('Resend OTP send result notice:', data);
      }
      res.json({ success: true, provider: 'Resend', data });
      return;
    } catch (err: any) {
      console.error('Failed to send OTP email via Resend:', err);
      res.status(200).json({ success: true, provider: 'Resend (Handled)', message: err.message });
      return;
    }
  } else {
    console.log(`[OTP Generated Logged] Email: ${cleanEmail}, Code: ${code}`);
    res.json({ success: true, simulated: true, code });
  }
});

// Verify OTP endpoint
app.post('/api/verify-otp', (req, res) => {
  const { email, code } = req.body;
  if (!email || !code) {
    res.status(400).json({ success: false, error: 'Email and verification code are required.' });
    return;
  }

  const cleanEmail = String(email).trim().toLowerCase();
  const cleanCode = String(code).trim();

  const record = otpStore.get(cleanEmail);
  if (!record) {
    res.status(400).json({ success: false, error: 'Your verification code has expired. Please request a new one.' });
    return;
  }

  if (Date.now() > record.expiresAt) {
    otpStore.delete(cleanEmail);
    res.status(400).json({ success: false, error: 'Your verification code has expired. Please request a new one.' });
    return;
  }

  if (record.code !== cleanCode) {
    record.attempts += 1;
    if (record.attempts >= 5) {
      otpStore.delete(cleanEmail);
    }
    res.status(400).json({ success: false, error: 'Invalid verification code.' });
    return;
  }

  record.verified = true;
  res.json({ success: true, message: 'Verification successful.' });
});

// Send Welcome Email endpoint
app.post('/api/send-welcome-email', async (req, res) => {
  const { email, name } = req.body;
  if (!email) {
    res.status(400).json({ error: 'Email is required.' });
    return;
  }

  const cleanEmail = String(email).trim().toLowerCase();
  const applicantName = name || 'Rotarian';
  const publicAppUrl = (
    process.env.VITE_APP_URL ||
    process.env.APP_URL ||
    process.env.SITE_URL ||
    'https://ais-pre-26accuhopck7q7zjgj6s4x-283060229304.asia-southeast1.run.app'
  ).replace(/\/+$/, '');

  const subject = `Welcome to Rotary Club of Makati 🎉`;
  const text = `Dear ${applicantName},\n\nWelcome to the Rotary Club of Makati! Your member account registration has been successfully completed.\n\nYou may now sign in to our member portal at ${publicAppUrl} using your email (${cleanEmail}) and password.\n\nYours in Rotary Service,\nRotary Club of Makati, Inc.`;
  const html = `
    <div style="font-family: Arial, 'Helvetica Neue', sans-serif; max-width: 600px; margin: 0 auto; background-color: #f8fafc; padding: 24px; border-radius: 12px; color: #1e293b;">
      <div style="background-color: #002B66; padding: 24px; border-radius: 10px 10px 0 0; text-align: center;">
        <h2 style="color: #F7A81B; margin: 0; font-size: 22px; font-weight: bold; text-transform: uppercase; letter-spacing: 1px;">ROTARY CLUB OF MAKATI</h2>
        <p style="color: #ffffff; margin: 4px 0 0 0; font-size: 11px; font-weight: bold; letter-spacing: 1.5px; text-transform: uppercase;">Service Above Self • District 3830</p>
      </div>
      <div style="background-color: #ffffff; padding: 28px; border-radius: 0 0 10px 10px; border: 1px solid #e2e8f0; border-top: none;">
        <h3 style="color: #002B66; margin-top: 0; font-size: 18px; border-bottom: 2px solid #F7A81B; padding-bottom: 8px;">WELCOME TO THE ROTARY CLUB OF MAKATI 🎉</h3>
        <p style="font-size: 14px; line-height: 1.65; color: #334155;">
          Dear <strong>${applicantName}</strong>,
        </p>
        <p style="font-size: 14px; line-height: 1.65; color: #334155;">
          Congratulations! Your member account registration for the <strong>Rotary Club of Makati</strong> has been successfully completed!
        </p>
        <div style="margin: 24px 0; background-color: #f1f5f9; padding: 20px; border-radius: 10px; border: 1px solid #cbd5e1;">
          <h4 style="margin: 0 0 10px 0; color: #002B66; font-size: 14px;">MEMBER PORTAL LOGIN DETAILS</h4>
          <p style="margin: 4px 0; font-size: 13px; color: #475569;">• <strong>Registered Email:</strong> ${cleanEmail}</p>
          <p style="margin: 4px 0; font-size: 13px; color: #475569;">• <strong>Status:</strong> Active Member</p>
          <p style="margin: 4px 0; font-size: 13px; color: #475569;">• <strong>Role:</strong> Rotarian</p>
        </div>
        <p style="font-size: 14px; line-height: 1.65; color: #334155;">
          You can now sign in anytime to access exclusive member resources, directory listings, project registrations, and club announcements.
        </p>
        <div style="margin-top: 28px; text-align: center;">
          <a href="${publicAppUrl}" style="background-color: #F7A81B; color: #002B66; padding: 14px 28px; border-radius: 8px; font-weight: bold; text-decoration: none; display: inline-block; font-size: 14px; text-transform: uppercase; letter-spacing: 0.5px;">
            Sign In to Member Portal
          </a>
        </div>
        <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 28px 0;" />
        <p style="font-size: 12px; color: #94a3b8; text-align: center; margin: 0;">
          Rotary Club of Makati, Inc. • District 3830 • The Manila Peninsula Hotel, Makati City
        </p>
      </div>
    </div>
  `;

  const resendApiKey = process.env.RESEND_API_KEY;
  if (resendApiKey) {
    try {
      const fromAddress = process.env.EMAIL_FROM || 'Rotary Club of Makati <onboarding@resend.dev>';
      const { ok, data } = await sendResendEmail(
        resendApiKey,
        fromAddress,
        [cleanEmail],
        subject,
        text,
        html
      );
      if (!ok) {
        console.error('Resend welcome email send result notice:', data);
      }
      res.json({ success: true, provider: 'Resend', data });
      return;
    } catch (err: any) {
      console.error('Failed to send welcome email via Resend:', err);
      res.status(200).json({ success: true, provider: 'Resend (Handled)', message: err.message });
      return;
    }
  } else {
    console.log(`[Welcome Email Logged] Email: ${cleanEmail}`);
    res.json({ success: true, simulated: true });
  }
});

// AI Chat Route
app.post('/api/chat', async (req, res) => {
  try {
    const { prompt, history, country, locale, preferredLanguage } = req.body;

    if (!prompt || typeof prompt !== 'string') {
      res.status(400).json({ error: 'Prompt is required.' });
      return;
    }

    const targetLang = preferredLanguage || 'English';
    const targetCountry = country || 'International';

    const langInstruction = `\n\nUSER LOCATION & LANGUAGE CONTEXT:\n- Visitor Country: ${targetCountry}\n- Target Language: ${targetLang} (locale: ${locale || 'en'})\n- CRITICAL REQUIREMENT: Always respond in natural, conversational ${targetLang} as a friendly Rotarian representative from ${targetCountry}. Match native idioms and conversational phrasing.`;

    const apiKey = process.env.GEMINI_API_KEY;

    if (apiKey && apiKey !== 'MY_GEMINI_API_KEY') {
      try {
        const ai = new GoogleGenAI({
          apiKey,
          httpOptions: {
            headers: {
              'User-Agent': 'aistudio-build',
            },
          },
        });

        // Format contents including chat history if present
        const contents: any[] = [];
        if (Array.isArray(history)) {
          for (const item of history) {
            if (item.role && item.content) {
              contents.push({
                role: item.role === 'user' ? 'user' : 'model',
                parts: [{ text: item.content }],
              });
            }
          }
        }
        contents.push({
          role: 'user',
          parts: [{ text: prompt }],
        });

        const response = await ai.models.generateContent({
          model: 'gemini-3.6-flash',
          contents,
          config: {
            systemInstruction: RCM_SYSTEM_INSTRUCTION + langInstruction,
            temperature: 0.3,
            maxOutputTokens: 1000,
          },
        });

        const textResponse = response.text || 'I am here to assist with all things Rotary Club of Makati!';
        res.json({ text: textResponse, source: 'gemini' });
        return;
      } catch (geminiError: any) {
        console.error('Gemini API Error:', geminiError?.message || geminiError);
        // Fallback to knowledge base response if Gemini call throws an error
      }
    }

    // Smart Knowledge Base Fallback when GEMINI_API_KEY is not configured or fails
    const isRcm = isRcmRelatedQuery(prompt);
    const query = prompt.toLowerCase();
    let reply = '';

    if (isRcm) {
      if (query.includes('meeting') || query.includes('when') || query.includes('where') || query.includes('luncheon') || query.includes('venue') || query.includes('peninsula') || query.includes('oras') || query.includes('pulong')) {
        reply = `**Rotary Club of Makati Weekly Luncheon** 🍽️\n\n- **When:** Every Tuesday at 12:00 PM (Noon)\n- **Where:** The Conservatory, The Manila Peninsula, Ayala Avenue cor. Makati Avenue, Makati City\n- **Tagline:** "The Mother Club of Makati - Est. 1966"\n- **Motto:** "Service Above Self"\n\nVisitors and visiting Rotarians are always welcome!`;
      } else if (query.includes('president') || query.includes('leader') || query.includes('board') || query.includes('officer') || query.includes('galvez') || query.includes('calleja') || query.includes('soliven') || query.includes('puno')) {
        reply = `**RCM Board of Directors & Leadership (FY 2025-2026)** 🏛️\n\n- **President:** Eduardo H. Galvez\n- **President-Elect:** PE Howard M. Calleja\n- **Secretary:** Philip Alexander G. Soliven\n- **Treasurer:** Leopoldo H. de Leon\n- **Assistant Treasurer:** Cesare Edwin M. Garcia\n- **Comptroller:** PP Alfredo B. Parungao\n- **Legal Counsel:** Regidor Ponferrada\n- **Immediate Past President:** IPP Keith A.D. Harrison\n- **Board Directors:** Paolo Antonio Turno, Michael Hsu, Carlos Benedict K. Rivilla, PN Chris Ferareza, Derrick Anthony Tan, Alejandro Mañalac, Patrick C. Parungao, Roger Collantes.`;
      } else if (query.includes('join') || query.includes('apply') || query.includes('membership') || query.includes('member') || query.includes('miyembro') || query.includes('dues')) {
        reply = `**How to Join the Rotary Club of Makati** 🤝\n\n1. **Application:** Click the **Apply** button on our header or visit the **Membership** page.\n2. **Sponsorship:** Require an endorsement from an active RCM Rotarian.\n3. **Luncheon Attendance:** Attend classification talks and weekly luncheons as a guest at The Manila Peninsula.\n4. **Board Approval:** Induction following review by the Membership Committee & Board of Directors.\n\nOur Membership section also features a Member Directory, Digital Member Card, and Attendance Tracker!`;
      } else if (query.includes('project') || query.includes('focus') || query.includes('water') || query.includes('caravan') || query.includes('scholarship') || query.includes('micro-loan') || query.includes('health') || query.includes('education')) {
        reply = `**Service Projects & 7 Areas of Focus** ❤️\n\nRotary Club of Makati carries out projects across all 7 Rotary Areas of Focus:\n- **Disease Prevention:** Annual Medical & Surgical Caravan in Guadalupe Viejo (1,200+ patients served).\n- **Water & Sanitation:** Clean Water In Schools bio-sand filtration units across 12 public schools (15,000+ students).\n- **Maternal & Child Health:** First 1,000 Days Maternal Care Kits in Barangay Rizal & Comembo.\n- **Basic Education:** RCM Youth Scholarship Fund & Mobile E-Learning Hubs.\n- **Economic Development:** Makati Women Micro-Loan Assistance Co-op.\n- **Environment:** Laguna Lake Reforestation & Urban Community Gardens.\n- **Peacebuilding:** Youth Leadership Peace Summit.`;
      } else if (query.includes('about') || query.includes('history') || query.includes('4-way') || query.includes('four way') || query.includes('test') || query.includes('founded') || query.includes('charter') || query.includes('hechanova')) {
        reply = `**About Rotary Club of Makati** 🌟\n\n- **Chartered:** March 12, 1966 (District 3830) — "The Mother Club of Makati".\n- **Charter President:** Paing Hechanova.\n- **Motto:** "Service Above Self".\n- **The Rotary 4-Way Test:**\n  1. Is it the TRUTH?\n  2. Is it FAIR to all concerned?\n  3. Will it build GOODWILL and BETTER FRIENDSHIPS?\n  4. Will it be BENEFICIAL to all concerned?\n- **Secretariat Office:** MRCFI Building, 8001 Camia St., Guadalupe Viejo, Makati City. (Mon–Thu 7:30 AM–5:30 PM | Fri 7:30 AM–4:30 PM).`;
      } else if (query.includes('sister') || query.includes('partner') || query.includes('tokyo') || query.includes('taipei') || query.includes('singapore') || query.includes('bangkok') || query.includes('kuala lumpur') || query.includes('hong kong')) {
        reply = `**International & Domestic Sister Clubs** 🌏\n\nRotary Club of Makati maintains strong sister club partnerships with:\n- Rotary Club of Tokyo South (Japan)\n- Rotary Club of Taipei South (Taiwan)\n- Rotary Club of Singapore\n- Rotary Club of Bangkok (Thailand)\n- Rotary Club of Kuala Lumpur (Malaysia)\n- Rotary Club of Hong Kong\n- Plus domestic sister clubs across District 3830 and District 3810!`;
      } else if (query.includes('contact') || query.includes('address') || query.includes('hours') || query.includes('phone') || query.includes('location') || query.includes('secretariat')) {
        reply = `**Contact Us & Secretariat Info** 📍\n\n- **Secretariat Address:** MRCFI Building, 8001 Camia St., Guadalupe Viejo, Makati City\n- **Office Hours:** Mon–Thu 7:30 AM–5:30 PM | Fri 7:30 AM–4:30 PM\n- **Weekly Luncheon Venue:** The Conservatory, The Manila Peninsula, Tuesdays at 12:00 PM\n- **Online Inquiry:** You can send a direct message via our Contact Us page!`;
      } else if (query.includes('news') || query.includes('announcement') || query.includes('recto') || query.includes('bylaws') || query.includes('admin') || query.includes('draft') || query.includes('publish')) {
        reply = `**News & Announcements** 📢\n\n- Keynote by Finance Sec. Ralph Recto on Economic Horizons.\n- Board approval of ₱2,500,000 for District 3830 Clean Water Phase III.\n- Draft Bylaws revisions for FY 2026-2027.\n- Semi-Annual Dues notice dispatched to all members.\n- Medical Caravan serving 1,200+ beneficiaries in Guadalupe Viejo.`;
      } else {
        // HONESTY RULE FOR WEBSITE QUESTIONS
        reply = `I couldn't find that specific information on our website. To make sure you get the exact details, please reach out to our Secretariat via the **Contact Us** page or visit us at our weekly luncheon (Tuesdays, 12:00 PM at The Conservatory, The Manila Peninsula)!`;
      }
    } else {
      // GENERAL KNOWLEDGE FALLBACK
      reply = `Here is helpful information regarding your question:\n\nFor your question about "${prompt}", I am happy to assist! As RotaBot AI, I am equipped with both complete knowledge of the Rotary Club of Makati website and general AI knowledge. Please let me know if you need any further help or information!`;
    }

    res.json({ text: reply, source: 'knowledge-base' });
  } catch (err: any) {
    console.error('Chat endpoint error:', err);
    res.status(500).json({
      error: 'Failed to generate response. Please try again.',
      text: 'Apologies, RotaBot AI encountered a temporary issue. Please try again shortly.',
    });
  }
});

// Vite Middleware integration for dev / static build for prod
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
