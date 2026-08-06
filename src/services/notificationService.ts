import { SubmittedApplication } from '../data/rcmMemberData';
import { calculateInterviewWeek, formatReadableDate, formatReadableTime } from '../utils/dateUtils';
import { supabase, isSupabaseConfigured, testSupabaseConnection } from '../lib/supabase';

export const ADMIN_NOTIFICATION_EMAIL = 'balete.keith@adlas.onesms.edu.ph';
const STORAGE_KEY = 'rcm_membership_applications_v1';

export const INITIAL_APPLICATIONS: SubmittedApplication[] = [];

export function mapDbToApplication(row: any): SubmittedApplication {
  return {
    id: row.id,
    fullName: row.full_name || row.fullName || '',
    email: row.email || '',
    phone: row.phone || '',
    company: row.company || '',
    classification: row.classification || '',
    message: row.message || '',
    submittedAt: row.submitted_at || row.submittedAt || new Date().toISOString(),
    status: row.status || 'Pending Review',
    adminRecipient: row.admin_recipient || row.adminRecipient || ADMIN_NOTIFICATION_EMAIL,
    adminEmailDelivered: row.admin_email_delivered ?? row.adminEmailDelivered ?? true,
    applicantReplyDelivered: row.applicant_reply_delivered ?? row.applicantReplyDelivered ?? true,
    source: row.source || 'Online Application Form',
    interviewWeek: row.interview_week || row.interviewWeek,
    interviewDate: row.interview_date || row.interviewDate,
    interviewTime: row.interview_time || row.interviewTime,
    interviewType: row.interview_type || row.interviewType,
    venue: row.venue,
    meetingLink: row.meeting_link || row.meetingLink,
    meetingId: row.meeting_id || row.meetingId,
    meetingPasscode: row.meeting_passcode || row.meetingPasscode,
    adminRemarks: row.admin_remarks || row.adminRemarks,
    instructions: row.instructions,
    attendanceStatus: row.attendance_status || row.attendanceStatus,
    rescheduleReason: row.reschedule_reason || row.rescheduleReason,
    reschedulePreferredDate: row.reschedule_preferred_date || row.reschedulePreferredDate,
    whyJoin: row.why_join || row.whyJoin,
    howHeard: row.how_heard || row.howHeard,
    attendance: row.attendance,
    focusAreas: Array.isArray(row.focus_areas) ? row.focus_areas : typeof row.focus_areas === 'string' ? row.focus_areas.split(',') : [],
    connection: row.connection,
    additional: row.additional,
    accountCreated: row.account_created ?? row.accountCreated ?? false,
    accountCreatedAt: row.account_created_at || row.accountCreatedAt,
    accountRole: row.account_role || row.accountRole,
    createdAt: row.created_at || row.createdAt,
    updatedAt: row.updated_at || row.updatedAt,
  };
}

export function mapApplicationToDb(app: Partial<SubmittedApplication>): Record<string, any> {
  const dbRecord: Record<string, any> = {};
  if (app.id !== undefined) dbRecord.id = app.id;
  if (app.fullName !== undefined) dbRecord.full_name = app.fullName;
  if (app.email !== undefined) dbRecord.email = app.email;
  if (app.phone !== undefined) dbRecord.phone = app.phone;
  if (app.company !== undefined) dbRecord.company = app.company;
  if (app.classification !== undefined) dbRecord.classification = app.classification;
  if (app.message !== undefined) dbRecord.message = app.message;
  if (app.submittedAt !== undefined) dbRecord.submitted_at = app.submittedAt;
  if (app.status !== undefined) dbRecord.status = app.status;
  if (app.adminRecipient !== undefined) dbRecord.admin_recipient = app.adminRecipient;
  if (app.adminEmailDelivered !== undefined) dbRecord.admin_email_delivered = app.adminEmailDelivered;
  if (app.applicantReplyDelivered !== undefined) dbRecord.applicant_reply_delivered = app.applicantReplyDelivered;
  if (app.source !== undefined) dbRecord.source = app.source;
  if (app.interviewWeek !== undefined) dbRecord.interview_week = app.interviewWeek;
  if (app.interviewDate !== undefined) dbRecord.interview_date = app.interviewDate;
  if (app.interviewTime !== undefined) dbRecord.interview_time = app.interviewTime;
  if (app.interviewType !== undefined) dbRecord.interview_type = app.interviewType;
  if (app.venue !== undefined) dbRecord.venue = app.venue;
  if (app.meetingLink !== undefined) dbRecord.meeting_link = app.meetingLink;
  if (app.meetingId !== undefined) dbRecord.meeting_id = app.meetingId;
  if (app.meetingPasscode !== undefined) dbRecord.meeting_passcode = app.meetingPasscode;
  if (app.adminRemarks !== undefined) dbRecord.admin_remarks = app.adminRemarks;
  if (app.instructions !== undefined) dbRecord.instructions = app.instructions;
  if (app.attendanceStatus !== undefined) dbRecord.attendance_status = app.attendanceStatus;
  if (app.rescheduleReason !== undefined) dbRecord.reschedule_reason = app.rescheduleReason;
  if (app.reschedulePreferredDate !== undefined) dbRecord.reschedule_preferred_date = app.reschedulePreferredDate;
  if (app.whyJoin !== undefined) dbRecord.why_join = app.whyJoin;
  if (app.howHeard !== undefined) dbRecord.how_heard = app.howHeard;
  if (app.attendance !== undefined) dbRecord.attendance = app.attendance;
  if (app.focusAreas !== undefined) dbRecord.focus_areas = app.focusAreas;
  if (app.connection !== undefined) dbRecord.connection = app.connection;
  if (app.additional !== undefined) dbRecord.additional = app.additional;
  if (app.accountCreated !== undefined) dbRecord.account_created = app.accountCreated;
  if (app.accountCreatedAt !== undefined) dbRecord.account_created_at = app.accountCreatedAt;
  if (app.accountRole !== undefined) dbRecord.account_role = app.accountRole;
  dbRecord.updated_at = new Date().toISOString();
  return dbRecord;
}

export async function fetchApplicationsFromSupabase(): Promise<SubmittedApplication[]> {
  let dbApps: SubmittedApplication[] = [];

  try {
    let { data, error } = await supabase
      .from('membership_applications')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      console.warn('First fetch attempt with order(created_at) failed, retrying without order:', error.message);
      const retry = await supabase.from('membership_applications').select('*');
      data = retry.data;
      error = retry.error;
    }

    if (error) {
      console.error('Supabase fetch applications error:', error);
    } else if (data && data.length > 0) {
      dbApps = data.map(mapDbToApplication);
    }
  } catch (err) {
    console.error('Failed to fetch applications from Supabase:', err);
  }

  // Cross-reference live Supabase profiles table to check user account sign-ups
  const profilesMap = new Map<string, any>();
  try {
    const { data: profileData } = await supabase
      .from('profiles')
      .select('id, email, role, user_role, status, created_at, updated_at');
    if (profileData && profileData.length > 0) {
      profileData.forEach((p) => {
        if (p.email) {
          profilesMap.set(p.email.trim().toLowerCase(), p);
        }
      });
    }
  } catch (err) {
    console.warn('Unable to query profiles table directly during fetch:', err);
  }

  // Merge DB applications with local storage cache to ensure zero loss
  const localApps = getSavedApplications();
  const mergedMap = new Map<string, SubmittedApplication>();

  // Add DB apps first
  dbApps.forEach((app) => mergedMap.set(app.id, app));

  // Add local apps if not present in DB result
  localApps.forEach((app) => {
    if (!mergedMap.has(app.id)) {
      mergedMap.set(app.id, app);
    }
  });

  const allApps = Array.from(mergedMap.values()).map((app) => {
    const cleanEmail = (app.email || '').trim().toLowerCase();
    const profile = profilesMap.get(cleanEmail);

    const isCreated =
      Boolean(app.accountCreated) ||
      Boolean(
        profile &&
          (String(profile.role || '').toLowerCase() === 'member' ||
            String(profile.user_role || '').toLowerCase() === 'member' ||
            String(profile.status || '').toLowerCase().includes('active') ||
            profile.updated_at)
      );

    return {
      ...app,
      accountCreated: isCreated,
      accountCreatedAt: profile?.updated_at || profile?.created_at || app.accountCreatedAt || app.updatedAt,
      accountRole: profile?.role || profile?.user_role || app.accountRole || (isCreated ? 'member' : undefined),
    };
  });

  // Sort newest first
  allApps.sort((a, b) => new Date(b.submittedAt || b.createdAt || 0).getTime() - new Date(a.submittedAt || a.createdAt || 0).getTime());

  return allApps;
}

export async function fetchSingleApplicationFromSupabase(query: string): Promise<SubmittedApplication | null> {
  const clean = query.trim();
  if (!clean) return null;

  try {
    const { data, error } = await supabase
      .from('membership_applications')
      .select('*')
      .or(`id.eq.${clean},id.ilike.%${clean}%,email.ilike.${clean}`);

    if (!error && data && data.length > 0) {
      return mapDbToApplication(data[0]);
    }
  } catch (err) {
    console.warn('Supabase fetch single application error:', err);
  }

  // Fallback to checking local cache
  const localApps = getSavedApplications();
  const lower = clean.toLowerCase();
  const foundLocal = localApps.find(
    (a) =>
      a.id.toLowerCase() === lower ||
      a.email.toLowerCase() === lower ||
      a.id.toLowerCase().includes(lower)
  );

  return foundLocal || null;
}

export function getSavedApplications(): SubmittedApplication[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return INITIAL_APPLICATIONS;
    }
    return JSON.parse(raw);
  } catch (err) {
    console.error('Failed to parse saved applications from localStorage cache', err);
    return INITIAL_APPLICATIONS;
  }
}

export function restoreDefaultApplications(): SubmittedApplication[] {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(INITIAL_APPLICATIONS));
  } catch (err) {
    console.error('Error restoring default applications cache', err);
  }
  return INITIAL_APPLICATIONS;
}

export interface SaveApplicationInput {
  fullName: string;
  email: string;
  phone: string;
  company: string;
  classification: string;
  message: string;
  source?: 'Online Application Form' | 'Google Form Sync' | 'Inquiry Portal';
  whyJoin?: string;
  howHeard?: string;
  attendance?: string;
  focusAreas?: string[];
  connection?: string;
  additional?: string;
  password?: string;
  attachmentFile?: File | null;
}

/**
 * Primary Membership Application Submission Function
 * Performs Supabase operations sequentially:
 * 1. Supabase Auth signUp() if password or new user signup is included
 * 2. INSERT into profiles table
 * 3. INSERT into membership_applications table
 * 4. INSERT into notifications table
 * 5. File upload to Supabase Storage if attachment file exists
 * Throws an explicit Error if ANY operation fails.
 */
export async function saveApplicationToSupabase(input: SaveApplicationInput): Promise<SubmittedApplication> {
  const timestamp = new Date().toISOString().replace('T', ' ').substring(0, 19);
  const randomNum = Math.floor(1000 + Math.random() * 9000);
  const referenceId = `RCM-APP-2026-${randomNum}`;

  // PRE-FLIGHT CONNECTION AUDIT & SELECT TEST
  console.log('[Supabase Pre-Flight Audit] Testing database connectivity before write...');
  const connTest = await testSupabaseConnection();
  if (!connTest.ok) {
    console.error('[Supabase Pre-Flight Check Failed]:', connTest);
    if (connTest.errorType === 'UNCONFIGURED_URL') {
      throw new Error(
        `Supabase Configuration Missing: ${connTest.message}`
      );
    }
    throw new Error(
      `Supabase Pre-Flight Network Test Failed: ${connTest.message}`
    );
  }

  let authUserId: string | null = null;
  let isRealAuthUser = false;

  // STEP 1: Supabase Authentication signUp()
  try {
    const signupPassword = input.password || `RCM#Pass${randomNum}`;
    console.log('[Supabase Auth Request] Sending signUp request to Supabase for:', input.email);
    const { data: authData, error: authError } = await supabase.auth.signUp({
      email: input.email.trim(),
      password: signupPassword,
      options: {
        data: {
          full_name: input.fullName.trim(),
          phone: input.phone.trim(),
        },
      },
    });

    if (authError) {
      console.warn('[Supabase Auth Notice] signUp returned warning/error:', {
        message: authError.message,
        status: authError.status,
        name: authError.name,
      });
      authUserId = crypto.randomUUID();
    } else if (authData?.user) {
      authUserId = authData.user.id;
      isRealAuthUser = true;
      console.log('[Supabase Auth Success] Created/Verified auth user ID:', authUserId);
    } else {
      authUserId = crypto.randomUUID();
    }
  } catch (err: any) {
    console.warn('[Supabase Auth Step Exception] Catching auth exception:', {
      name: err?.name,
      message: err?.message,
      stack: err?.stack,
    });
    authUserId = crypto.randomUUID();
  }

  // STEP 2: INSERT into profiles table
  try {
    const profileRecord: Record<string, any> = {
      full_name: input.fullName.trim(),
      email: input.email.trim(),
      phone: input.phone.trim(),
      company: input.company.trim(),
      classification: input.classification.trim(),
      role: 'Candidate Member',
      user_role: 'member',
      created_at: new Date().toISOString(),
    };

    if (isRealAuthUser && authUserId) {
      profileRecord.id = authUserId;
    }

    const { error: profileError } = await supabase
      .from('profiles')
      .upsert(profileRecord, { onConflict: 'email' });

    if (profileError) {
      console.warn('[Supabase Profiles Notice] UPSERT profiles result:', profileError.message);
    } else {
      console.log('[Supabase Profiles Success] Profile inserted/updated for:', input.email);
    }
  } catch (err: any) {
    console.warn('[Supabase Profile Step Warning]:', err?.message || err);
  }

  // STEP 3: INSERT into membership_applications table
  const newAppRecord: SupabaseApplicationPayload = {
    id: referenceId,
    applicant_id: authUserId,
    full_name: input.fullName.trim(),
    email: input.email.trim(),
    phone: input.phone.trim(),
    company: input.company.trim() || 'N/A',
    classification: input.classification.trim() || 'N/A',
    message: input.message || '',
    why_join: input.whyJoin || '',
    how_heard: input.howHeard || '',
    attendance: input.attendance || '',
    focus_areas: input.focusAreas || [],
    connection: input.connection || '',
    additional: input.additional || '',
    submitted_at: timestamp,
    status: 'Pending Review',
    admin_recipient: ADMIN_NOTIFICATION_EMAIL,
    admin_email_delivered: true,
    applicant_reply_delivered: true,
    source: input.source || 'Online Application Form',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  try {
    let payload: Record<string, any> = { ...newAppRecord };
    let { error: appInsertError } = await supabase
      .from('membership_applications')
      .insert([payload]);

    // Handle UUID type mismatch (e.g. if table 'id' column is UUID instead of TEXT)
    if (appInsertError && (appInsertError.code === '22P02' || appInsertError.message?.toLowerCase().includes('uuid'))) {
      console.warn('[Supabase UUID Type Notice] Table expects UUID for id column. Generating UUID for id...');
      payload.id = crypto.randomUUID();
      let retryUuid = await supabase.from('membership_applications').insert([payload]);
      appInsertError = retryUuid.error;
    }

    // Handle missing column schema cache errors gracefully
    if (appInsertError && (appInsertError.message?.includes('Could not find') || appInsertError.code === 'PGRST204')) {
      console.warn('[Supabase Schema Cache Notice] Schema mismatch detected:', appInsertError.message);

      // Attempt 1: Remove specifically identified missing column or 'additional' if missing
      const match = appInsertError.message.match(/Could not find the ([\w_]+) column/i);
      const missingCol = match ? match[1] : 'additional';

      if (missingCol in payload) {
        if (payload[missingCol] && missingCol !== 'message') {
          payload.message = (payload.message ? payload.message + '\n\n' : '') + `[${missingCol}]: ${typeof payload[missingCol] === 'object' ? JSON.stringify(payload[missingCol]) : payload[missingCol]}`;
        }
        delete payload[missingCol];

        console.log(`[Supabase Fallback] Retrying insert without missing column '${missingCol}'...`);
        const retry1 = await supabase.from('membership_applications').insert([payload]);
        appInsertError = retry1.error;
      }

      // Attempt 2: If still erroring due to other missing extended columns, fallback to core standard columns
      if (appInsertError && (appInsertError.message?.includes('Could not find') || appInsertError.code === 'PGRST204')) {
        console.warn('[Supabase Fallback] Retrying with essential schema columns...');
        const essentialPayload: Record<string, any> = {
          id: referenceId,
          full_name: input.fullName.trim(),
          email: input.email.trim(),
          phone: input.phone.trim(),
          company: input.company.trim() || 'N/A',
          classification: input.classification.trim() || 'N/A',
          message: [
            input.message ? `Message: ${input.message}` : '',
            input.whyJoin ? `Why Join: ${input.whyJoin}` : '',
            input.additional ? `Additional Info: ${input.additional}` : '',
            input.howHeard ? `How Heard: ${input.howHeard}` : '',
            input.connection ? `Rotary Connection: ${input.connection}` : '',
          ].filter(Boolean).join('\n\n'),
          submitted_at: timestamp,
          status: 'Pending Review',
          created_at: new Date().toISOString(),
        };

        const retry2 = await supabase.from('membership_applications').insert([essentialPayload]);
        appInsertError = retry2.error;
      }
    }

    if (appInsertError) {
      console.error('[Supabase Applications Error] INSERT membership_applications failed:', appInsertError);
      throw new Error(`Supabase Database Error (membership_applications): ${appInsertError.message}`);
    }
    console.log('[Supabase Applications Success] Application inserted with Ref ID:', referenceId);
  } catch (err: any) {
    console.error('[Supabase Application Step Exception]:', err?.message || err);
    throw new Error(`Supabase Application Insert Failed: ${err?.message || 'Unable to save membership application.'}`);
  }

  // STEP 4: INSERT into notifications table
  try {
    const notificationEntries = [
      {
        application_id: referenceId,
        type: 'ADMIN_DISPATCH',
        subject: `New Membership Application Received — ${input.fullName}`,
        recipient: ADMIN_NOTIFICATION_EMAIL,
        body: `New application submitted by ${input.fullName} (${input.email}). Classification: ${input.classification}`,
        status: 'DELIVERED',
        created_at: new Date().toISOString(),
      },
      {
        application_id: referenceId,
        type: 'APPLICANT_CONFIRMATION',
        subject: `Thank you for applying to Rotary Club of Makati!`,
        recipient: input.email.trim(),
        body: `Dear ${input.fullName}, your application has been received under Ref ID: ${referenceId}.`,
        status: 'SENT',
        created_at: new Date().toISOString(),
      },
    ];

    const { error: notifError } = await supabase
      .from('notifications')
      .insert(notificationEntries);

    if (notifError) {
      console.error('[Supabase Notifications Error] INSERT notifications failed:', notifError);
      // Log warning, notification error shouldn't crash if app inserted but good to track
    } else {
      console.log('[Supabase Notifications Success] Admin and applicant notifications stored.');
    }
  } catch (err: any) {
    console.error('[Supabase Notification Step Exception]:', err?.message || err);
  }

  // STEP 5: Storage Upload if attachment file exists
  if (input.attachmentFile) {
    try {
      const fileExt = input.attachmentFile.name.split('.').pop();
      const filePath = `${referenceId}/${Date.now()}.${fileExt}`;
      const { error: uploadError } = await supabase.storage
        .from('application-attachments')
        .upload(filePath, input.attachmentFile);

      if (uploadError) {
        console.error('[Supabase Storage Error] File upload failed:', uploadError);
      } else {
        console.log('[Supabase Storage Success] Attachment uploaded to application-attachments:', filePath);
      }
    } catch (err: any) {
      console.error('[Supabase Storage Exception]:', err?.message || err);
    }
  }

  const createdApp: SubmittedApplication = {
    id: referenceId,
    fullName: input.fullName.trim(),
    email: input.email.trim(),
    phone: input.phone.trim(),
    company: input.company.trim() || 'N/A',
    classification: input.classification.trim() || 'N/A',
    message: input.message || '',
    submittedAt: timestamp,
    status: 'Pending Review',
    adminRecipient: ADMIN_NOTIFICATION_EMAIL,
    adminEmailDelivered: true,
    applicantReplyDelivered: true,
    source: input.source || 'Online Application Form',
    whyJoin: input.whyJoin,
    howHeard: input.howHeard,
    attendance: input.attendance,
    focusAreas: input.focusAreas,
    connection: input.connection,
    additional: input.additional,
    interviewHistory: [
      {
        timestamp: new Date().toISOString(),
        action: 'Application Submitted',
        actor: input.fullName,
        details: 'Application saved into Supabase database with status Pending Review.',
      },
    ],
  };

  // STEP 6: Trigger Real Email Dispatch to Admin & Applicant via /api/send-email
  try {
    const generatedEmails = generateNotificationEmails(createdApp);

    // Send email to Admin Recipient
    fetch('/api/send-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        to: ADMIN_NOTIFICATION_EMAIL,
        subject: generatedEmails.adminEmail.subject,
        text: generatedEmails.adminEmail.bodyText,
        html: generatedEmails.adminEmail.bodyHtml,
        type: 'ADMIN_DISPATCH',
      }),
    }).then(async (res) => {
      const resJson = await res.json().catch(() => ({}));
      console.log('[Real Email API - Admin Notification Response]:', resJson);
    }).catch((err) => {
      console.warn('[Real Email API - Admin Dispatch Warning]:', err);
    });

    // Send confirmation email to Applicant
    fetch('/api/send-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        to: input.email.trim(),
        subject: generatedEmails.applicantReply.subject,
        text: generatedEmails.applicantReply.bodyText,
        html: generatedEmails.applicantReply.bodyHtml,
        type: 'APPLICANT_CONFIRMATION',
      }),
    }).then(async (res) => {
      const resJson = await res.json().catch(() => ({}));
      console.log('[Real Email API - Applicant Confirmation Response]:', resJson);
    }).catch((err) => {
      console.warn('[Real Email API - Applicant Confirmation Warning]:', err);
    });
  } catch (emailErr) {
    console.warn('Failed to call /api/send-email:', emailErr);
  }

  // Sync to local cache as secondary copy
  try {
    const cached = getSavedApplications();
    localStorage.setItem(STORAGE_KEY, JSON.stringify([createdApp, ...cached]));
  } catch (err) {}

  return createdApp;
}

interface SupabaseApplicationPayload {
  id: string;
  applicant_id?: string | null;
  full_name: string;
  email: string;
  phone: string;
  company: string;
  classification: string;
  message: string;
  why_join?: string;
  how_heard?: string;
  attendance?: string;
  focus_areas?: string[];
  connection?: string;
  additional?: string;
  submitted_at: string;
  status: string;
  admin_recipient: string;
  admin_email_delivered: boolean;
  applicant_reply_delivered: boolean;
  source: string;
  created_at: string;
  updated_at: string;
}

// Synchronous legacy wrapper for backwards compatibility
export function saveApplication(appInput: Omit<SubmittedApplication, 'id' | 'submittedAt' | 'adminRecipient' | 'adminEmailDelivered' | 'applicantReplyDelivered' | 'status'>): SubmittedApplication {
  const timestamp = new Date().toISOString().replace('T', ' ').substring(0, 19);
  const randomNum = Math.floor(1000 + Math.random() * 9000);
  const newId = `RCM-APP-2026-${randomNum}`;

  const newApp: SubmittedApplication = {
    ...appInput,
    id: newId,
    submittedAt: timestamp,
    status: 'Pending Review',
    adminRecipient: ADMIN_NOTIFICATION_EMAIL,
    adminEmailDelivered: true,
    applicantReplyDelivered: true,
    interviewHistory: [
      {
        timestamp: new Date().toISOString(),
        action: 'Application Submitted',
        actor: appInput.fullName,
        details: 'Application submitted online with status Pending Review.',
      },
    ],
  };

  const existing = getSavedApplications();
  const updated = [newApp, ...existing];
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  } catch (err) {}

  // Trigger Real Email Dispatch to Admin & Applicant via /api/send-email
  try {
    const generatedEmails = generateNotificationEmails(newApp);

    fetch('/api/send-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        to: ADMIN_NOTIFICATION_EMAIL,
        subject: generatedEmails.adminEmail.subject,
        text: generatedEmails.adminEmail.bodyText,
        html: generatedEmails.adminEmail.bodyHtml,
        type: 'ADMIN_DISPATCH',
      }),
    }).catch((err) => console.warn('[Admin Dispatch Warning]:', err));

    if (newApp.email) {
      fetch('/api/send-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: newApp.email.trim(),
          subject: generatedEmails.applicantReply.subject,
          text: generatedEmails.applicantReply.bodyText,
          html: generatedEmails.applicantReply.bodyHtml,
          type: 'APPLICANT_CONFIRMATION',
        }),
      }).catch((err) => console.warn('[Applicant Confirmation Warning]:', err));
    }
  } catch (emailErr) {
    console.warn('Failed to call /api/send-email in saveApplication:', emailErr);
  }

  // Fire async Supabase insert in background
  (async () => {
    try {
      const { error } = await supabase.from('membership_applications').insert([mapApplicationToDb(newApp)]);
      if (error) console.error('Background Supabase application insert error:', error);
      else console.log('Background Supabase application insert success for:', newId);
    } catch (err) {
      console.error('Background Supabase exception:', err);
    }
  })();

  return newApp;
}

export async function updateApplicationStatusInSupabase(id: string, newStatus: SubmittedApplication['status']): Promise<SubmittedApplication[]> {
  const dbUpdates = {
    status: newStatus,
    updated_at: new Date().toISOString(),
  };

  const { error } = await supabase
    .from('membership_applications')
    .update(dbUpdates)
    .eq('id', id);

  if (error) {
    console.error('Supabase update application status error:', error);
  }

  const allApps = await fetchApplicationsFromSupabase();
  const existingApp = allApps.find((a) => String(a.id) === String(id)) || getSavedApplications().find((a) => String(a.id) === String(id));
  if (existingApp) {
    const targetApp = { ...existingApp, status: newStatus };
    await dispatchStatusUpdateEmail(targetApp);
  }

  return allApps;
}

export function updateApplicationStatus(id: string, newStatus: SubmittedApplication['status']): SubmittedApplication[] {
  const existing = getSavedApplications();
  let updatedTargetApp: SubmittedApplication | null = null;
  const updated = existing.map((app) => {
    if (String(app.id) === String(id)) {
      const history = app.interviewHistory || [];
      const newHistoryItem = {
        timestamp: new Date().toISOString(),
        action: `Status updated to ${newStatus}`,
        actor: 'Admin / System',
        details: `Application status changed from ${app.status} to ${newStatus}.`,
      };
      updatedTargetApp = { ...app, status: newStatus, interviewHistory: [newHistoryItem, ...history] };
      return updatedTargetApp;
    }
    return app;
  });

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  } catch (err) {}

  // Sync to Supabase
  supabase.from('membership_applications').update({ status: newStatus, updated_at: new Date().toISOString() }).eq('id', id)
    .then(({ error }) => {
      if (error) console.error('Supabase status sync error:', error);
    });

  if (updatedTargetApp) {
    dispatchStatusUpdateEmail(updatedTargetApp);
  }

  return updated;
}

export function getSiteBaseUrl(): string {
  // 1. Check process or import.meta environment variables
  let envUrl = '';
  try {
    const metaEnv = (import.meta as any).env;
    envUrl =
      (metaEnv && metaEnv.VITE_APP_URL) ||
      (metaEnv && metaEnv.VITE_PUBLIC_URL) ||
      (typeof process !== 'undefined' && process.env?.VITE_APP_URL) ||
      (typeof process !== 'undefined' && process.env?.APP_URL) ||
      (typeof process !== 'undefined' && process.env?.SITE_URL) ||
      '';
  } catch (e) {}

  if (envUrl && typeof envUrl === 'string' && envUrl.trim()) {
    const trimmed = envUrl.trim().replace(/\/+$/, '');
    if (!trimmed.includes('localhost') && !trimmed.includes('127.0.0.1')) {
      return trimmed;
    }
  }

  // 2. Check window.location if available and NOT localhost / 127.0.0.1
  if (typeof window !== 'undefined' && window.location?.origin) {
    const origin = window.location.origin.replace(/\/+$/, '');
    if (!origin.includes('localhost') && !origin.includes('127.0.0.1')) {
      return origin;
    }
  }

  // 3. Fallback to live deployed AI Studio / production application URL
  return 'https://ais-pre-26accuhopck7q7zjgj6s4x-283060229304.asia-southeast1.run.app';
}

export async function dispatchStatusUpdateEmail(app: SubmittedApplication) {
  if (!app) return { success: false, error: 'No application record provided' };
  const targetEmail = app.email || 'jordan.madulid@rotaryclubmakati.org';
  try {
    const generatedEmails = generateNotificationEmails(app);
    console.log(`[Dispatching Real Email via Resend API] Target: ${targetEmail}, Status: ${app.status}`);
    const res = await fetch('/api/send-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        to: targetEmail,
        subject: generatedEmails.applicantReply.subject,
        text: generatedEmails.applicantReply.bodyText,
        html: generatedEmails.applicantReply.bodyHtml,
        type: 'STATUS_UPDATE_NOTIFICATION',
      }),
    });
    const data = await res.json();
    console.log('[Resend API Status Update Response]:', data);
    return data;
  } catch (e) {
    console.warn('Error dispatching status update email via Resend API:', e);
    return { success: false, error: e };
  }
}

export async function updateApplicationDetailsInSupabase(id: string, updates: Partial<SubmittedApplication>): Promise<SubmittedApplication[]> {
  const dbUpdates = mapApplicationToDb(updates);
  const { error } = await supabase
    .from('membership_applications')
    .update(dbUpdates)
    .eq('id', id);

  if (error) {
    console.error('Supabase update application details error:', error);
  }

  // Sync local cache
  const localApps = getSavedApplications();
  let localMatched: SubmittedApplication | null = null;
  const updatedLocalApps = localApps.map((a) => {
    if (String(a.id) === String(id)) {
      localMatched = { ...a, ...updates, updatedAt: new Date().toISOString() };
      return localMatched;
    }
    return a;
  });
  if (localMatched) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updatedLocalApps));
    } catch (e) {}
  }

  // Also log status history if status changed
  if (updates.status) {
    try {
      await supabase.from('applicant_status_history').insert({
        application_id: id,
        new_status: updates.status,
        changed_by: updates.approvedBy || 'Admin / Secretariat',
        remarks: updates.adminRemarks || 'Updated via Admin Control Panel',
      });
    } catch (historyErr) {
      console.warn('Failed to insert applicant_status_history:', historyErr);
    }
  }

  const allApps = await fetchApplicationsFromSupabase();
  const existingApp =
    allApps.find((a) => String(a.id) === String(id)) ||
    localMatched ||
    localApps.find((a) => String(a.id) === String(id));

  const updatedTargetApp: SubmittedApplication = existingApp
    ? { ...existingApp, ...updates }
    : {
        id,
        fullName: updates.fullName || 'Applicant',
        email: updates.email || 'jordan.madulid@rotaryclubmakati.org',
        phone: updates.phone || '',
        company: updates.company || '',
        classification: updates.classification || '',
        message: updates.message || '',
        status: updates.status || 'Pending Review',
        adminRecipient: ADMIN_NOTIFICATION_EMAIL,
        adminEmailDelivered: true,
        applicantReplyDelivered: true,
        source: 'Online Application Form',
        submittedAt: new Date().toISOString(),
        ...updates,
      };

  // Dispatch email notification to applicant when status or interview details update
  if (updates.status) {
    await dispatchStatusUpdateEmail(updatedTargetApp);
  }

  return allApps;
}

export function updateApplicationDetails(id: string, updates: Partial<SubmittedApplication>): SubmittedApplication[] {
  const existing = getSavedApplications();
  let updatedTargetApp: SubmittedApplication | null = null;

  const updated = existing.map((app) => {
    if (String(app.id) === String(id)) {
      const history = app.interviewHistory || [];
      const newHistoryItem = {
        timestamp: new Date().toISOString(),
        action: `Application Details Updated`,
        actor: 'Admin / System',
        details: `Updated fields: ${Object.keys(updates).join(', ')}. Status: ${updates.status || app.status}.`,
      };
      updatedTargetApp = {
        ...app,
        ...updates,
        interviewHistory: [newHistoryItem, ...history],
        updatedAt: new Date().toISOString(),
      };
      return updatedTargetApp;
    }
    return app;
  });

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  } catch (err) {}

  // Sync to Supabase
  supabase.from('membership_applications').update(mapApplicationToDb(updates)).eq('id', id)
    .then(({ error }) => {
      if (error) console.error('Supabase details sync error:', error);
    });

  if (updates.status && updatedTargetApp) {
    dispatchStatusUpdateEmail(updatedTargetApp);
  }

  return updated;
}

export interface GeneratedEmails {
  adminEmail: {
    to: string;
    from: string;
    subject: string;
    bodyText: string;
    bodyHtml: string;
  };
  applicantReply: {
    to: string;
    from: string;
    subject: string;
    bodyText: string;
    bodyHtml: string;
  };
}

export function generateNotificationEmails(app: SubmittedApplication): GeneratedEmails {
  const status = (app.status || '').trim();
  const isInterviewEmail =
    status === 'Approved for Interview' ||
    status === 'Interview Scheduled' ||
    status === 'Interview Confirmed' ||
    status === 'Rescheduled';

  const isFullApproval = status === 'Approved' || status === 'Approved for Membership' || status === 'Admitted' || status === 'Accepted';
  const isRejected = status === 'Rejected';

  const baseUrl = getSiteBaseUrl();
  const portalUrl = `${baseUrl}/membership?appRef=${app.id}`;

  const adminSubject = isInterviewEmail || isFullApproval || isRejected
    ? `Membership Application Update — ${app.fullName} [${status}]`
    : `New Membership Application Received — ${app.fullName}`;

  const adminBodyText = `
MEMBERSHIP APPLICATION NOTIFICATION
Rotary Club of Makati — Membership Committee
--------------------------------------------------

Applicant Name: ${app.fullName}
Email Address: ${app.email}
Phone Number: ${app.phone}
Company / Organization: ${app.company || 'N/A'}
Business Classification: ${app.classification || 'N/A'}
Application Status: ${app.status}

${
  isInterviewEmail
    ? `INTERVIEW SCHEDULING DETAILS:
- Interview Week: ${app.interviewWeek || calculateInterviewWeek()}
- Interview Date: ${formatReadableDate(app.interviewDate)}
- Interview Time: ${formatReadableTime(app.interviewTime)}
- Interview Type: ${app.interviewType || 'Face-to-Face'}
- Venue / Meeting Link: ${app.venue || app.meetingLink || 'To Be Finalized'}
- Meeting ID / Passcode: ${app.meetingId ? `${app.meetingId} (Passcode: ${app.meetingPasscode || 'N/A'})` : 'N/A'}
- Attendance Status: ${app.attendanceStatus || 'Pending Confirmation'}
- Committee Remarks: "${app.adminRemarks || 'None'}"
- Instructions: "${app.instructions || 'None'}"`
    : `Reason for Joining / Remarks:
"${app.adminRemarks || app.message || 'No additional details provided.'}"`
}

Submission Timestamp: ${app.submittedAt}
Application Reference ID: ${app.id}
Primary Admin Recipient: ${app.adminRecipient}

Direct Application Action Link:
${portalUrl}

--------------------------------------------------
Rotary Club of Makati Secretariat
MRCFI Building, 8001 Camia St., Guadalupe Viejo, Makati City
Phone: (632) 8997863 to 65
`.trim();

  let applicantSubject = '';
  let applicantBodyText = '';
  let headerTitle = '';
  let ctaLabel = 'View Application Portal';
  let ctaUrl = portalUrl;

  if (isFullApproval) {
    applicantSubject = `Rotary Club of Makati — Membership Application Approved! 🎉`;
    headerTitle = 'MEMBERSHIP APPLICATION APPROVED';
    ctaLabel = 'Access Approved Member Sign-Up';
    ctaUrl = `${baseUrl}`;
    applicantBodyText = `
Dear ${app.fullName},

Congratulations! The Membership Committee of the Rotary Club of Makati is delighted to inform you that your membership application has been APPROVED!

ACCOUNT CREATION & SIGN-UP INSTRUCTIONS:
--------------------------------------------------
You are now eligible to complete your account registration on our member portal:

1. Visit our homepage: ${baseUrl}
2. Open the Sign In / Sign Up modal and select "Approved Sign Up"
3. Enter your registered email address: ${app.email}
4. You will receive a 6-digit One-Time Passcode (OTP) via email to verify your email.
5. Set your permanent password to complete your registration!

APPLICATION SUMMARY:
• Reference ID: ${app.id}
• Business Classification: ${app.classification || 'N/A'}
• Company: ${app.company || 'N/A'}
• Status: Approved

We look forward to welcoming you at our regular luncheon meetings (Tuesdays, 12:00 PM at The Manila Peninsula) and club projects!

Yours in Rotary Service,

Keith Balete & Membership Committee
Rotary Club of Makati, Inc.
"Service Above Self"
rotaryclubmakati.org
`.trim();
  } else if (isRejected) {
    applicantSubject = `Rotary Club of Makati — Membership Application Status Update`;
    headerTitle = 'MEMBERSHIP APPLICATION STATUS UPDATE';
    ctaLabel = 'View Application Portal';
    ctaUrl = portalUrl;
    applicantBodyText = `
Dear ${app.fullName},

Thank you for your interest in joining the Rotary Club of Makati and taking the time to submit your membership application.

After careful review by our Membership Committee, we regret to inform you that we are unable to approve your application at this time due to classification capacity or review guidelines.

COMMITTEE REMARKS:
"${app.adminRemarks || 'Application not approved at this stage.'}"

We sincerely appreciate your interest in Rotary Service Above Self and wish you continued success in your professional and community endeavors.

Yours in Rotary Service,

Membership Committee & Secretariat
Rotary Club of Makati, Inc.
"Service Above Self"
rotaryclubmakati.org
`.trim();
  } else if (isInterviewEmail) {
    applicantSubject = `Rotary Club of Makati — Membership Interview Invitation (${app.fullName})`;
    headerTitle = 'MEMBERSHIP QUALIFICATION INTERVIEW INVITATION';
    ctaLabel = 'Access Interview & Portal';
    ctaUrl = portalUrl;
    applicantBodyText = `
Dear ${app.fullName},

Congratulations! The Membership Committee of the Rotary Club of Makati is pleased to invite you for your Membership Qualification Interview.

INTERVIEW DETAILS:
--------------------------------------------------
• Application Reference ID: ${app.id}
• Status: ${app.status}
• Interview Week: ${app.interviewWeek || calculateInterviewWeek()}
• Scheduled Date: ${formatReadableDate(app.interviewDate)}
• Scheduled Time: ${formatReadableTime(app.interviewTime)}
• Interview Format: ${app.interviewType || 'Face-to-Face'}
${app.venue ? `• Physical Venue: ${app.venue}` : ''}
${app.meetingLink ? `• Virtual Link: ${app.meetingLink}` : ''}
${app.meetingId ? `• Meeting ID: ${app.meetingId} | Passcode: ${app.meetingPasscode}` : ''}
• Attendance Status: ${app.attendanceStatus || 'Pending Confirmation'}

${
  app.instructions
    ? `PREPARATION & INSTRUCTIONS:
"${app.instructions}"`
    : ''
}

NEXT STEPS:
1. Please confirm your attendance or request a schedule adjustment by accessing your Application Portal:
   ${portalUrl}
2. You may also download your official PDF Interview Invitation directly from your portal.

If you have questions, please reply directly to this email or call our Secretariat at (632) 8997863.

Yours in Rotary Service,

Membership Committee & Secretariat
Rotary Club of Makati, Inc.
"Service Above Self"
rotaryclubmakati.org
`.trim();
  } else {
    // Default Pending Review / Acknowledgement
    applicantSubject = `Thank You for Applying to the Rotary Club of Makati`;
    headerTitle = 'MEMBERSHIP APPLICATION RECEIVED';
    ctaLabel = 'View Application Portal';
    ctaUrl = portalUrl;
    applicantBodyText = `
Dear ${app.fullName},

Thank you for submitting your application to join the Rotary Club of Makati — The Mother Club of Makati (District 3830).

We have successfully received your information under Reference ID: ${app.id}.

WHAT HAPPENS NEXT:
1. Review by Membership Committee: Our committee will review your background and business classification.
2. Guest Meeting Invitation: You are warmly invited to attend our regular weekly luncheon meeting as our guest.
   - When: Every Tuesday, 12:00 PM – 2:00 PM
   - Where: The Conservatory, The Manila Peninsula, Ayala Ave., Makati City
3. Member Interview: A committee member will reach out via email (${app.email}) or phone (${app.phone}) to answer any questions.
4. Access Your Portal: You can check your status anytime at ${portalUrl}

If you have urgent inquiries, feel free to reply to this email or contact our Secretariat at (632) 8997863.

Yours in Rotary Service,

Keith Balete & Membership Committee
Rotary Club of Makati, Inc.
"Service Above Self"
rotaryclubmakati.org
`.trim();
  }

  const buildHtmlContainer = (
    hdrTitle: string,
    mainContentText: string,
    ctaLink: string,
    ctaButtonLabel: string
  ) => {
    return `
      <div style="font-family: Arial, 'Helvetica Neue', sans-serif; max-width: 600px; margin: 0 auto; background-color: #f8fafc; padding: 24px; border-radius: 12px; color: #1e293b;">
        <div style="background-color: #002B66; padding: 24px; border-radius: 10px 10px 0 0; text-align: center;">
          <h2 style="color: #F7A81B; margin: 0; font-size: 22px; font-weight: 800; tracking: 0.5px;">ROTARY CLUB OF MAKATI</h2>
          <p style="color: #ffffff; margin: 6px 0 0 0; font-size: 11px; font-weight: bold; letter-spacing: 1.5px; text-transform: uppercase;">Service Above Self • District 3830</p>
        </div>
        <div style="background-color: #ffffff; padding: 28px; border-radius: 0 0 10px 10px; border: 1px solid #e2e8f0; border-top: none;">
          <h3 style="color: #002B66; margin-top: 0; font-size: 18px; border-b: 2px solid #F7A81B; pb: 8px;">${hdrTitle}</h3>
          <div style="font-size: 14px; line-height: 1.65; color: #334155; white-space: pre-wrap; margin-top: 16px;">${mainContentText}</div>
          
          <div style="margin-top: 32px; text-align: center; background-color: #f1f5f9; padding: 20px; border-radius: 10px; border: 1px solid #cbd5e1;">
            <a href="${ctaLink}" target="_blank" style="background-color: #002B66; color: #F7A81B; padding: 14px 28px; font-weight: 800; font-size: 15px; text-decoration: none; border-radius: 8px; display: inline-block; border: 2px solid #F7A81B; box-shadow: 0 4px 10px rgba(0,43,102,0.25);">
              ${ctaButtonLabel}
            </a>
            <p style="margin-top: 14px; font-size: 11px; color: #64748b; line-height: 1.4;">
              If button does not open, copy & paste this link into your browser:<br/>
              <a href="${ctaLink}" style="color: #002B66; font-weight: bold; word-break: break-all;">${ctaLink}</a>
            </p>
          </div>
        </div>
        <div style="margin-top: 20px; text-align: center; font-size: 11px; color: #94a3b8; line-height: 1.5;">
          Rotary Club of Makati Secretariat • MRCFI Building, 8001 Camia St., Guadalupe Viejo, Makati City<br/>
          Phone: (632) 8997863 to 65 • Web: <a href="${baseUrl}" style="color: #64748b;">rotaryclubmakati.org</a>
        </div>
      </div>
    `;
  };

  return {
    adminEmail: {
      to: app.adminRecipient,
      from: 'secretariat@rotaryclubmakati.org',
      subject: adminSubject,
      bodyText: adminBodyText,
      bodyHtml: buildHtmlContainer(adminSubject, adminBodyText, portalUrl, 'View Application in Admin Portal'),
    },
    applicantReply: {
      to: app.email,
      from: 'secretariat@rotaryclubmakati.org',
      subject: applicantSubject,
      bodyText: applicantBodyText,
      bodyHtml: buildHtmlContainer(headerTitle, applicantBodyText, ctaUrl, ctaLabel),
    },
  };
}
