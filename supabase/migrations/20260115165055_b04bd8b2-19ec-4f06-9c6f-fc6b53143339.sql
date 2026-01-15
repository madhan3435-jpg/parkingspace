-- Fix 1: Create a view for owners to see bookings without sensitive payment fields
CREATE OR REPLACE VIEW public.owner_bookings_view
WITH (security_invoker=on) AS
SELECT 
  b.id,
  b.user_id,
  b.parking_space_id,
  b.vehicle_id,
  b.start_time,
  b.end_time,
  b.hours,
  b.amount,  -- Base amount is OK for owners
  b.status,
  b.qr_code,
  b.created_at,
  b.updated_at
  -- Excludes: payment_id, platform_fee, total_amount
FROM public.bookings b
JOIN public.parking_spaces ps ON b.parking_space_id = ps.id
WHERE ps.owner_id = auth.uid();

-- Fix 2: Create a secure function for transaction insertion (for webhook use)
CREATE OR REPLACE FUNCTION public.insert_payment_transaction(
  _user_id UUID,
  _booking_id UUID,
  _amount NUMERIC,
  _type TEXT,
  _razorpay_payment_id TEXT DEFAULT NULL,
  _razorpay_order_id TEXT DEFAULT NULL,
  _status TEXT DEFAULT 'completed'
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  transaction_id UUID;
BEGIN
  -- Validate booking exists and belongs to user
  IF NOT EXISTS (
    SELECT 1 FROM public.bookings 
    WHERE id = _booking_id AND user_id = _user_id
  ) THEN
    RAISE EXCEPTION 'Invalid booking or user mismatch';
  END IF;
  
  -- Validate amount is positive
  IF _amount <= 0 THEN
    RAISE EXCEPTION 'Amount must be positive';
  END IF;
  
  -- Validate type
  IF _type NOT IN ('payment', 'refund', 'payout') THEN
    RAISE EXCEPTION 'Invalid transaction type';
  END IF;
  
  INSERT INTO public.transactions (
    user_id, booking_id, amount, type,
    razorpay_payment_id, razorpay_order_id, status
  ) VALUES (
    _user_id, _booking_id, _amount, _type,
    _razorpay_payment_id, _razorpay_order_id, _status
  ) RETURNING id INTO transaction_id;
  
  RETURN transaction_id;
END;
$$;

-- Fix 3: Create functions for secure OTP handling
-- Enable pgcrypto for hashing
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Function to hash OTP codes
CREATE OR REPLACE FUNCTION public.hash_otp(otp_code TEXT)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public
AS $$
BEGIN
  RETURN encode(digest(otp_code, 'sha256'), 'hex');
END;
$$;

-- Function to securely create phone verification with hashed OTP
CREATE OR REPLACE FUNCTION public.create_phone_verification(
  _user_id UUID,
  _phone TEXT,
  _otp_code TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  hashed_otp TEXT;
  expires TIMESTAMPTZ;
BEGIN
  -- Validate user is calling for themselves
  IF auth.uid() IS NULL OR auth.uid() != _user_id THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;
  
  -- Validate phone format (basic check)
  IF length(_phone) < 10 THEN
    RAISE EXCEPTION 'Invalid phone number';
  END IF;
  
  -- Hash the OTP
  hashed_otp := public.hash_otp(_otp_code);
  
  -- Set expiry to 10 minutes from now
  expires := now() + interval '10 minutes';
  
  -- Delete any existing unverified OTPs for this user/phone
  DELETE FROM public.phone_verifications 
  WHERE user_id = _user_id AND phone = _phone AND verified = false;
  
  -- Insert new verification with hashed OTP
  INSERT INTO public.phone_verifications (user_id, phone, otp_code, expires_at)
  VALUES (_user_id, _phone, hashed_otp, expires);
  
  RETURN true;
END;
$$;

-- Function to verify OTP (compare hashes)
CREATE OR REPLACE FUNCTION public.verify_phone_otp(
  _user_id UUID,
  _phone TEXT,
  _otp_code TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  verification_record RECORD;
  hashed_input TEXT;
BEGIN
  -- Validate user is calling for themselves
  IF auth.uid() IS NULL OR auth.uid() != _user_id THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;
  
  -- Hash the input OTP for comparison
  hashed_input := public.hash_otp(_otp_code);
  
  -- Find matching verification record
  SELECT * INTO verification_record
  FROM public.phone_verifications
  WHERE user_id = _user_id 
    AND phone = _phone 
    AND otp_code = hashed_input
    AND verified = false
    AND expires_at > now()
  ORDER BY created_at DESC
  LIMIT 1;
  
  IF verification_record IS NULL THEN
    RETURN false;
  END IF;
  
  -- Mark as verified
  UPDATE public.phone_verifications 
  SET verified = true 
  WHERE id = verification_record.id;
  
  -- Update user profile
  UPDATE public.profiles 
  SET phone = _phone, phone_verified = true 
  WHERE user_id = _user_id;
  
  RETURN true;
END;
$$;

-- Update the owners policy to deny direct SELECT on bookings (force use of view)
-- First drop the existing policy
DROP POLICY IF EXISTS "Owners can view bookings for their spaces" ON public.bookings;

-- Recreate with explicit denial for non-admins and non-users
-- Owners must use the view instead
-- Note: Users can still see their own bookings, admins see all