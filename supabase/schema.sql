-- ================================================================================
-- ROTARY CLUB OF MAKATI — SUPABASE DATABASE SCHEMA & RLS POLICIES
-- Complete, Idempotent, Production-Ready Migration
-- Run this SQL script in your Supabase SQL Editor (https://app.supabase.com)
-- ================================================================================

-- 1. PROFILES TABLE (Linked directly to auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  phone TEXT,
  company TEXT,
  classification TEXT,
  role TEXT DEFAULT 'Candidate Member',
  user_role TEXT DEFAULT 'member',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public read access on profiles" ON public.profiles;
CREATE POLICY "Allow public read access on profiles"
  ON public.profiles FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Allow public insert/update on profiles" ON public.profiles;
CREATE POLICY "Allow public insert/update on profiles"
  ON public.profiles FOR ALL
  USING (true)
  WITH CHECK (true);

-- 2. MEMBERSHIP APPLICATIONS TABLE
CREATE TABLE IF NOT EXISTS public.membership_applications (
  id TEXT PRIMARY KEY,
  applicant_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  company TEXT NOT NULL DEFAULT 'N/A',
  classification TEXT NOT NULL DEFAULT 'N/A',
  message TEXT DEFAULT '',
  why_join TEXT DEFAULT '',
  how_heard TEXT DEFAULT '',
  attendance TEXT DEFAULT '',
  focus_areas JSONB DEFAULT '[]'::jsonb,
  connection TEXT DEFAULT '',
  additional TEXT DEFAULT '',
  submitted_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Pending Review',
  admin_recipient TEXT NOT NULL DEFAULT 'balete.keith@adlas.onesms.edu.ph',
  admin_email_delivered BOOLEAN DEFAULT true,
  applicant_reply_delivered BOOLEAN DEFAULT true,
  source TEXT DEFAULT 'Online Application Form',
  interview_week TEXT,
  interview_date TEXT,
  interview_time TEXT,
  interview_type TEXT,
  venue TEXT,
  meeting_link TEXT,
  meeting_id TEXT,
  meeting_passcode TEXT,
  admin_remarks TEXT,
  instructions TEXT,
  attendance_status TEXT,
  reschedule_reason TEXT,
  reschedule_preferred_date TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.membership_applications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public select on membership_applications" ON public.membership_applications;
CREATE POLICY "Allow public select on membership_applications"
  ON public.membership_applications FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Allow public insert on membership_applications" ON public.membership_applications;
CREATE POLICY "Allow public insert on membership_applications"
  ON public.membership_applications FOR INSERT
  WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public update on membership_applications" ON public.membership_applications;
CREATE POLICY "Allow public update on membership_applications"
  ON public.membership_applications FOR UPDATE
  USING (true);

DROP POLICY IF EXISTS "Allow public delete on membership_applications" ON public.membership_applications;
CREATE POLICY "Allow public delete on membership_applications"
  ON public.membership_applications FOR DELETE
  USING (true);

-- 3. NOTIFICATIONS TABLE
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id TEXT REFERENCES public.membership_applications(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  subject TEXT NOT NULL,
  recipient TEXT NOT NULL,
  body TEXT,
  status TEXT DEFAULT 'SENT',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public select on notifications" ON public.notifications;
CREATE POLICY "Allow public select on notifications"
  ON public.notifications FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Allow public insert on notifications" ON public.notifications;
CREATE POLICY "Allow public insert on notifications"
  ON public.notifications FOR INSERT
  WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public update on notifications" ON public.notifications;
CREATE POLICY "Allow public update on notifications"
  ON public.notifications FOR UPDATE
  USING (true);

-- 4. INTERVIEW SCHEDULES TABLE
CREATE TABLE IF NOT EXISTS public.interview_schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id TEXT REFERENCES public.membership_applications(id) ON DELETE CASCADE,
  interview_date TEXT NOT NULL,
  interview_time TEXT NOT NULL,
  interview_type TEXT DEFAULT 'In-Person',
  venue TEXT,
  meeting_link TEXT,
  meeting_id TEXT,
  meeting_passcode TEXT,
  status TEXT DEFAULT 'Scheduled',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.interview_schedules ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public select on interview_schedules" ON public.interview_schedules;
CREATE POLICY "Allow public select on interview_schedules"
  ON public.interview_schedules FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Allow public insert on interview_schedules" ON public.interview_schedules;
CREATE POLICY "Allow public insert on interview_schedules"
  ON public.interview_schedules FOR INSERT
  WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public update on interview_schedules" ON public.interview_schedules;
CREATE POLICY "Allow public update on interview_schedules"
  ON public.interview_schedules FOR UPDATE
  USING (true);

-- 5. ADMIN LOGS TABLE
CREATE TABLE IF NOT EXISTS public.admin_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_email TEXT NOT NULL,
  action TEXT NOT NULL,
  target_id TEXT,
  details TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.admin_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public select on admin_logs" ON public.admin_logs;
CREATE POLICY "Allow public select on admin_logs"
  ON public.admin_logs FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Allow public insert on admin_logs" ON public.admin_logs;
CREATE POLICY "Allow public insert on admin_logs"
  ON public.admin_logs FOR INSERT
  WITH CHECK (true);

-- 6. APPLICANT STATUS HISTORY TABLE
CREATE TABLE IF NOT EXISTS public.applicant_status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id TEXT REFERENCES public.membership_applications(id) ON DELETE CASCADE,
  previous_status TEXT,
  new_status TEXT NOT NULL,
  changed_by TEXT NOT NULL,
  remarks TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.applicant_status_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public select on applicant_status_history" ON public.applicant_status_history;
CREATE POLICY "Allow public select on applicant_status_history"
  ON public.applicant_status_history FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Allow public insert on applicant_status_history" ON public.applicant_status_history;
CREATE POLICY "Allow public insert on applicant_status_history"
  ON public.applicant_status_history FOR INSERT
  WITH CHECK (true);

-- 7. STORAGE BUCKET FOR APPLICATION ATTACHMENTS
INSERT INTO storage.buckets (id, name, public)
VALUES ('application-attachments', 'application-attachments', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Allow public upload to application-attachments" ON storage.objects;
CREATE POLICY "Allow public upload to application-attachments"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'application-attachments');

DROP POLICY IF EXISTS "Allow public read from application-attachments" ON storage.objects;
CREATE POLICY "Allow public read from application-attachments"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'application-attachments');

DROP POLICY IF EXISTS "Allow public update on application-attachments" ON storage.objects;
CREATE POLICY "Allow public update on application-attachments"
  ON storage.objects FOR UPDATE
  USING (bucket_id = 'application-attachments');
