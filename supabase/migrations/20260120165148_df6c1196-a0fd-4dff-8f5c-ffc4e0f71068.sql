-- 1. Create a public view for parking spaces that hides sensitive data
-- This view excludes owner_phone and owner_id for public access
CREATE VIEW public.parking_spaces_public
WITH (security_invoker = on) AS
SELECT 
  id,
  name,
  address,
  description,
  latitude,
  longitude,
  hourly_rate,
  min_hourly_rate,
  max_hourly_rate,
  available_slots,
  total_slots,
  car_capacity,
  bike_capacity,
  is_covered,
  has_cctv,
  has_ev_charging,
  images,
  parking_type,
  parking_category,
  amenities,
  is_available,
  operating_hours_start,
  operating_hours_end,
  city_id,
  status,
  created_at,
  updated_at
FROM public.parking_spaces
WHERE status = 'approved' AND is_available = true;

-- 2. Enable RLS on the view
ALTER VIEW public.parking_spaces_public SET (security_invoker = on);

-- 3. Create RLS policy for the view (anyone can read public parking data)
-- Note: Views inherit RLS from underlying tables, but we create specific access

-- 4. Add RLS to owner_bookings_view if it's a table, or secure it
-- First, let's drop and recreate it with proper security
DROP VIEW IF EXISTS public.owner_bookings_view;

CREATE VIEW public.owner_bookings_view
WITH (security_invoker = on) AS
SELECT 
  b.id,
  b.user_id,
  b.parking_space_id,
  b.vehicle_id,
  b.start_time,
  b.end_time,
  b.hours,
  b.amount,
  b.status,
  b.qr_code,
  b.created_at,
  b.updated_at,
  ps.owner_id
FROM public.bookings b
JOIN public.parking_spaces ps ON b.parking_space_id = ps.id
WHERE ps.owner_id = auth.uid() OR public.has_role(auth.uid(), 'admin');

-- 5. Add RLS policy for parking space owners to view bookings for their spaces
CREATE POLICY "Owners can view bookings for their parking spaces"
ON public.bookings
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM public.parking_spaces ps
    WHERE ps.id = bookings.parking_space_id
    AND ps.owner_id = auth.uid()
  )
);

-- 6. Add UPDATE policy for transactions (needed for payment status updates)
CREATE POLICY "Admins can update transactions"
ON public.transactions
FOR UPDATE
USING (public.has_role(auth.uid(), 'admin'));

-- 7. Add policy for users to update their own transaction status
CREATE POLICY "Users can update own transaction status"
ON public.transactions
FOR UPDATE
USING (auth.uid() = user_id);

-- 8. Create a function to get public parking space data (for unauthenticated users)
CREATE OR REPLACE FUNCTION public.get_public_parking_spaces(
  _city_id uuid DEFAULT NULL,
  _search_query text DEFAULT NULL
)
RETURNS TABLE (
  id uuid,
  name text,
  address text,
  description text,
  latitude numeric,
  longitude numeric,
  parking_type parking_type,
  parking_category text,
  city_id uuid,
  is_covered boolean,
  has_cctv boolean,
  has_ev_charging boolean,
  amenities text[],
  images text[],
  car_capacity integer,
  bike_capacity integer
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT 
    ps.id,
    ps.name,
    ps.address,
    ps.description,
    ps.latitude,
    ps.longitude,
    ps.parking_type,
    ps.parking_category,
    ps.city_id,
    ps.is_covered,
    ps.has_cctv,
    ps.has_ev_charging,
    ps.amenities,
    ps.images,
    ps.car_capacity,
    ps.bike_capacity
  FROM public.parking_spaces ps
  WHERE ps.status = 'approved' 
    AND ps.is_available = true
    AND (_city_id IS NULL OR ps.city_id = _city_id)
    AND (_search_query IS NULL OR ps.name ILIKE '%' || _search_query || '%' OR ps.address ILIKE '%' || _search_query || '%')
  ORDER BY ps.created_at DESC;
$$;