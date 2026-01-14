-- 1. Add min/max hourly rates and vehicle capacity fields to parking_spaces
ALTER TABLE public.parking_spaces 
ADD COLUMN IF NOT EXISTS min_hourly_rate numeric DEFAULT NULL,
ADD COLUMN IF NOT EXISTS max_hourly_rate numeric DEFAULT NULL,
ADD COLUMN IF NOT EXISTS car_capacity integer DEFAULT 0,
ADD COLUMN IF NOT EXISTS bike_capacity integer DEFAULT 0,
ADD COLUMN IF NOT EXISTS parking_category text DEFAULT NULL;

-- 2. Add owner verification fields to profiles
ALTER TABLE public.profiles
ADD COLUMN IF NOT EXISTS phone_verified boolean DEFAULT false,
ADD COLUMN IF NOT EXISTS govt_id_type text DEFAULT NULL,
ADD COLUMN IF NOT EXISTS govt_id_number text DEFAULT NULL,
ADD COLUMN IF NOT EXISTS govt_id_verified boolean DEFAULT false;

-- 3. Create phone_verifications table for OTP verification
CREATE TABLE IF NOT EXISTS public.phone_verifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  phone text NOT NULL,
  otp_code text NOT NULL,
  verified boolean DEFAULT false,
  expires_at timestamp with time zone NOT NULL,
  created_at timestamp with time zone DEFAULT now()
);

-- Enable RLS on phone_verifications
ALTER TABLE public.phone_verifications ENABLE ROW LEVEL SECURITY;

-- Users can only manage their own verification records
CREATE POLICY "Users can manage own phone verifications"
ON public.phone_verifications
FOR ALL
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

-- 4. Add Hyderabad city if not exists
INSERT INTO public.cities (name, state, is_active)
SELECT 'Hyderabad', 'Telangana', true
WHERE NOT EXISTS (
  SELECT 1 FROM public.cities WHERE name = 'Hyderabad' AND state = 'Telangana'
);

-- 5. Update parking_type enum to include more categories
-- First check if the values exist, if not add them
DO $$
BEGIN
  -- Add new enum values if they don't exist
  IF NOT EXISTS (SELECT 1 FROM pg_enum WHERE enumlabel = 'hotel' AND enumtypid = 'parking_type'::regtype) THEN
    ALTER TYPE parking_type ADD VALUE 'hotel';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_enum WHERE enumlabel = 'highway' AND enumtypid = 'parking_type'::regtype) THEN
    ALTER TYPE parking_type ADD VALUE 'highway';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_enum WHERE enumlabel = 'restaurant' AND enumtypid = 'parking_type'::regtype) THEN
    ALTER TYPE parking_type ADD VALUE 'restaurant';
  END IF;
END
$$;