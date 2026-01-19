-- Add user management columns to profiles table
ALTER TABLE public.profiles 
ADD COLUMN IF NOT EXISTS is_blocked boolean DEFAULT false,
ADD COLUMN IF NOT EXISTS blocked_at timestamp with time zone,
ADD COLUMN IF NOT EXISTS blocked_reason text;

-- Create warnings table for user warnings
CREATE TABLE IF NOT EXISTS public.user_warnings (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL,
    admin_id uuid NOT NULL,
    warning_message text NOT NULL,
    severity text DEFAULT 'low' CHECK (severity IN ('low', 'medium', 'high')),
    is_read boolean DEFAULT false,
    created_at timestamp with time zone DEFAULT now()
);

-- Enable RLS on user_warnings
ALTER TABLE public.user_warnings ENABLE ROW LEVEL SECURITY;

-- Policies for user_warnings
CREATE POLICY "Admins can manage all warnings"
ON public.user_warnings
FOR ALL
USING (has_role(auth.uid(), 'admin'));

CREATE POLICY "Users can view own warnings"
ON public.user_warnings
FOR SELECT
USING (auth.uid() = user_id);

-- Policy for admins to update profiles (block users)
DROP POLICY IF EXISTS "Admins can update any profile" ON public.profiles;
CREATE POLICY "Admins can update any profile"
ON public.profiles
FOR UPDATE
USING (has_role(auth.uid(), 'admin'));

-- Policy for admins to delete profiles
DROP POLICY IF EXISTS "Admins can delete profiles" ON public.profiles;
CREATE POLICY "Admins can delete profiles"
ON public.profiles
FOR DELETE
USING (has_role(auth.uid(), 'admin'));