import { createClient, SupabaseClient } from '@supabase/supabase-js';

const getRawUrl = (): string => {
  const urlFromMeta = import.meta.env.VITE_SUPABASE_URL || import.meta.env.SUPABASE_URL;
  if (urlFromMeta && !urlFromMeta.includes('your-supabase')) return urlFromMeta;

  if (typeof process !== 'undefined' && process.env) {
    const urlFromProc = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
    if (urlFromProc && !urlFromProc.includes('your-supabase')) return urlFromProc;
  }
  return '';
};

const getRawKey = (): string => {
  const keyFromMeta =
    import.meta.env.VITE_SUPABASE_ANON_KEY ||
    import.meta.env.SUPABASE_ANON_KEY ||
    import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    import.meta.env.SUPABASE_PUBLISHABLE_KEY;
  if (keyFromMeta && !keyFromMeta.includes('your-supabase')) return keyFromMeta;

  if (typeof process !== 'undefined' && process.env) {
    const keyFromProc =
      process.env.VITE_SUPABASE_ANON_KEY ||
      process.env.SUPABASE_ANON_KEY ||
      process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
      process.env.SUPABASE_PUBLISHABLE_KEY;
    if (keyFromProc && !keyFromProc.includes('your-supabase')) return keyFromProc;
  }
  return '';
};

export const SUPABASE_URL = getRawUrl();
export const SUPABASE_ANON_KEY = getRawKey();

export const isSupabaseConfigured = (): boolean => {
  return (
    Boolean(SUPABASE_URL) &&
    !SUPABASE_URL.includes('your-supabase-project') &&
    !SUPABASE_URL.includes('example.com') &&
    Boolean(SUPABASE_ANON_KEY) &&
    !SUPABASE_ANON_KEY.includes('your-supabase-anon-key')
  );
};

export interface ConnectionTestResult {
  ok: boolean;
  errorType?: 'UNCONFIGURED_URL' | 'NETWORK_FETCH_ERROR' | 'DB_ERROR' | 'UNKNOWN';
  message: string;
  details?: any;
}

export async function testSupabaseConnection(): Promise<ConnectionTestResult> {
  console.log('[Supabase Connection Audit] Checking connection setup...');
  console.log('[Supabase Connection Audit] Target URL:', SUPABASE_URL);
  console.log('[Supabase Connection Audit] Key present:', Boolean(SUPABASE_ANON_KEY));
  console.log('[Supabase Connection Audit] Is Configured:', isSupabaseConfigured());

  if (!isSupabaseConfigured()) {
    const msg = `Supabase URL is unconfigured or set to placeholder (${SUPABASE_URL}). Please set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in your .env file or AI Studio secrets to your actual Supabase project.`;
    console.error('[Supabase Connection Audit ERROR]:', msg);
    return {
      ok: false,
      errorType: 'UNCONFIGURED_URL',
      message: msg,
    };
  }

  try {
    const startTime = Date.now();
    // Test simple HEAD/COUNT query on membership_applications
    const { count, error } = await supabase
      .from('membership_applications')
      .select('id', { count: 'exact', head: true });

    const duration = Date.now() - startTime;

    if (error) {
      console.error('[Supabase SELECT Test Error]:', error);
      // If table doesn't exist yet or RLS error, it's still reachable
      return {
        ok: true,
        message: `Connected to Supabase in ${duration}ms (Response code: ${error.code || 'RLS/Table Warning'} - ${error.message})`,
        details: error,
      };
    }

    console.log(`[Supabase Connection Test SUCCESS] Reached Supabase in ${duration}ms. Rows count:`, count);
    return {
      ok: true,
      message: `Successfully connected to Supabase in ${duration}ms. Table reachable.`,
    };
  } catch (err: any) {
    console.error('[Supabase Fetch Exception]:', err);
    const errMessage = err?.message || String(err);
    return {
      ok: false,
      errorType: 'NETWORK_FETCH_ERROR',
      message: `Failed to fetch from Supabase at ${SUPABASE_URL}: ${errMessage}. Check network connectivity, HTTPS URL, and CORS.`,
      details: {
        targetUrl: SUPABASE_URL,
        name: err?.name,
        stack: err?.stack,
        cause: err?.cause,
      },
    };
  }
}

export const supabase: SupabaseClient = createClient(
  SUPABASE_URL || 'https://placeholder.supabase.co',
  SUPABASE_ANON_KEY || 'placeholder-key',
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
    },
  }
);

export interface SupabaseProfile {
  id?: string;
  full_name: string;
  email: string;
  phone?: string;
  company?: string;
  role?: string;
  user_role?: 'admin' | 'member';
  classification?: string;
  created_at?: string;
}

export interface SupabaseApplication {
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
  focus_areas?: string[] | string;
  connection?: string;
  additional?: string;
  submitted_at: string;
  status: string;
  admin_recipient: string;
  admin_email_delivered: boolean;
  applicant_reply_delivered: boolean;
  source: string;
  interview_week?: string;
  interview_date?: string;
  interview_time?: string;
  interview_type?: string;
  venue?: string;
  meeting_link?: string;
  meeting_id?: string;
  meeting_passcode?: string;
  admin_remarks?: string;
  instructions?: string;
  attendance_status?: string;
  reschedule_reason?: string;
  reschedule_preferred_date?: string;
  created_at?: string;
  updated_at?: string;
}

export interface SupabaseNotification {
  id?: string;
  application_id: string;
  type: string;
  subject: string;
  recipient: string;
  body?: string;
  status?: string;
  created_at?: string;
}
