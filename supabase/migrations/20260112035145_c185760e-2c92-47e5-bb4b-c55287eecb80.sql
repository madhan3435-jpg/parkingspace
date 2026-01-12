-- Create enum for parking types
CREATE TYPE public.parking_type AS ENUM ('paid', 'free', 'government', 'mall');

-- Add parking_type column to parking_spaces
ALTER TABLE public.parking_spaces 
ADD COLUMN parking_type public.parking_type DEFAULT 'paid';

-- Add email to profiles for easier access
ALTER TABLE public.profiles ADD COLUMN email TEXT;

-- Create page_visits table for tracking website visitors
CREATE TABLE public.page_visits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID,
  page_path TEXT NOT NULL,
  ip_address TEXT,
  user_agent TEXT,
  referrer TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Enable RLS on page_visits
ALTER TABLE public.page_visits ENABLE ROW LEVEL SECURITY;

-- Allow anyone to insert page visits (for anonymous tracking)
CREATE POLICY "Anyone can insert page visits"
ON public.page_visits
FOR INSERT
WITH CHECK (true);

-- Only admins can view page visits
CREATE POLICY "Admins can view page visits"
ON public.page_visits
FOR SELECT
USING (has_role(auth.uid(), 'admin'::app_role));

-- Create user_activity_log table for tracking user actions
CREATE TABLE public.user_activity_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID,
  action TEXT NOT NULL,
  resource_type TEXT,
  resource_id UUID,
  metadata JSONB,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Enable RLS on user_activity_log
ALTER TABLE public.user_activity_log ENABLE ROW LEVEL SECURITY;

-- Allow authenticated users to insert their own activity
CREATE POLICY "Users can insert own activity"
ON public.user_activity_log
FOR INSERT
WITH CHECK (auth.uid() = user_id OR user_id IS NULL);

-- Only admins can view all activity
CREATE POLICY "Admins can view all activity"
ON public.user_activity_log
FOR SELECT
USING (has_role(auth.uid(), 'admin'::app_role));