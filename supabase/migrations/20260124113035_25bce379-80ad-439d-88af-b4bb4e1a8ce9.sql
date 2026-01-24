-- Add preferred_role column to profiles for role switching
ALTER TABLE public.profiles 
ADD COLUMN IF NOT EXISTS preferred_role text DEFAULT 'driver' CHECK (preferred_role IN ('driver', 'owner'));

-- Add is_first_login to track new users who need role selection
ALTER TABLE public.profiles 
ADD COLUMN IF NOT EXISTS is_first_login boolean DEFAULT true;

-- Update existing profiles to have driver as default
UPDATE public.profiles SET preferred_role = 'driver' WHERE preferred_role IS NULL;
UPDATE public.profiles SET is_first_login = false WHERE is_first_login IS NULL;