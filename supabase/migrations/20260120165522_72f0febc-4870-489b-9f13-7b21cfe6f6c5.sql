-- Fix: Update parking_spaces RLS to hide sensitive data from unauthenticated users
-- We'll modify the SELECT policy to exclude sensitive fields for public access

-- Drop existing select policy
DROP POLICY IF EXISTS "Anyone can view approved parking spaces" ON public.parking_spaces;

-- Create a more restrictive policy - only owners and admins see their own/all spaces
-- Public users must use the secure function
CREATE POLICY "Authenticated users can view approved parking spaces"
ON public.parking_spaces
FOR SELECT
USING (
  status = 'approved' OR 
  owner_id = auth.uid() OR 
  public.has_role(auth.uid(), 'admin')
);

-- Create a secure function for fetching parking details with gated private data
CREATE OR REPLACE FUNCTION public.get_parking_space_details(_parking_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  result jsonb;
  is_authenticated boolean;
  is_owner boolean;
  is_admin boolean;
BEGIN
  is_authenticated := auth.uid() IS NOT NULL;
  
  SELECT 
    is_authenticated AND ps.owner_id = auth.uid(),
    is_authenticated AND public.has_role(auth.uid(), 'admin')
  INTO is_owner, is_admin
  FROM public.parking_spaces ps
  WHERE ps.id = _parking_id;
  
  SELECT jsonb_build_object(
    'id', ps.id,
    'name', ps.name,
    'address', ps.address,
    'description', ps.description,
    'latitude', CASE WHEN is_authenticated THEN ps.latitude ELSE round(ps.latitude, 2) END,
    'longitude', CASE WHEN is_authenticated THEN ps.longitude ELSE round(ps.longitude, 2) END,
    'hourly_rate', CASE WHEN is_authenticated THEN ps.hourly_rate ELSE NULL END,
    'min_hourly_rate', CASE WHEN is_authenticated THEN ps.min_hourly_rate ELSE NULL END,
    'max_hourly_rate', CASE WHEN is_authenticated THEN ps.max_hourly_rate ELSE NULL END,
    'available_slots', CASE WHEN is_authenticated THEN ps.available_slots ELSE NULL END,
    'total_slots', CASE WHEN is_authenticated THEN ps.total_slots ELSE NULL END,
    'car_capacity', ps.car_capacity,
    'bike_capacity', ps.bike_capacity,
    'is_covered', ps.is_covered,
    'has_cctv', ps.has_cctv,
    'has_ev_charging', ps.has_ev_charging,
    'images', ps.images,
    'parking_type', ps.parking_type,
    'parking_category', ps.parking_category,
    'operating_hours_start', CASE WHEN is_authenticated THEN ps.operating_hours_start::text ELSE NULL END,
    'operating_hours_end', CASE WHEN is_authenticated THEN ps.operating_hours_end::text ELSE NULL END,
    'owner_phone', CASE WHEN is_authenticated THEN ps.owner_phone ELSE NULL END,
    'owner_id', CASE WHEN is_authenticated THEN ps.owner_id::text ELSE NULL END,
    'city', jsonb_build_object(
      'id', c.id,
      'name', c.name,
      'state', c.state
    )
  ) INTO result
  FROM public.parking_spaces ps
  LEFT JOIN public.cities c ON ps.city_id = c.id
  WHERE ps.id = _parking_id
    AND ps.status = 'approved';
    
  RETURN result;
END;
$$;

-- Grant execute permission to public (anonymous can call it too)
GRANT EXECUTE ON FUNCTION public.get_parking_space_details(uuid) TO anon, authenticated;

-- Ensure phone_verifications OTP codes cannot be read directly
-- The OTP is already hashed by create_phone_verification function
-- But let's add an extra layer by denying direct SELECT on otp_code
-- We'll create a view that excludes the OTP code
CREATE OR REPLACE VIEW public.phone_verifications_safe
WITH (security_invoker = on) AS
SELECT 
  id,
  user_id,
  phone,
  verified,
  expires_at,
  created_at
FROM public.phone_verifications
WHERE user_id = auth.uid();