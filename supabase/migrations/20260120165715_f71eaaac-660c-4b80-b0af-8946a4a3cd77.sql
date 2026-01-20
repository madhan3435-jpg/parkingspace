-- Fix: Restrict parking_spaces SELECT to only show public fields to unauthenticated users
-- The current policy allows anyone to read approved spaces including owner_phone

-- Drop the current permissive policy
DROP POLICY IF EXISTS "Authenticated users can view approved parking spaces" ON public.parking_spaces;

-- Create separate policies for authenticated and unauthenticated access
-- Authenticated users can see approved parking spaces
CREATE POLICY "Authenticated users can view approved spaces"
ON public.parking_spaces
FOR SELECT
TO authenticated
USING (
  status = 'approved' OR 
  owner_id = auth.uid() OR 
  public.has_role(auth.uid(), 'admin')
);

-- Anonymous users can ONLY use the secure function, not direct table access
-- This effectively blocks direct SELECT for anon role
CREATE POLICY "Anon users cannot read parking spaces directly"
ON public.parking_spaces
FOR SELECT
TO anon
USING (false);

-- Update the public function to work for everyone but return limited data for anon
CREATE OR REPLACE FUNCTION public.get_public_parking_spaces(
  _city_id uuid DEFAULT NULL,
  _search_query text DEFAULT NULL,
  _limit integer DEFAULT 50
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
  bike_capacity integer,
  city_name text,
  city_state text,
  -- Only for authenticated users
  hourly_rate numeric,
  available_slots integer,
  total_slots integer,
  owner_phone text,
  owner_id uuid,
  operating_hours_start time,
  operating_hours_end time
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  is_authenticated boolean;
BEGIN
  is_authenticated := auth.uid() IS NOT NULL;
  
  RETURN QUERY
  SELECT 
    ps.id,
    ps.name,
    ps.address,
    ps.description,
    CASE WHEN is_authenticated THEN ps.latitude ELSE round(ps.latitude, 2) END as latitude,
    CASE WHEN is_authenticated THEN ps.longitude ELSE round(ps.longitude, 2) END as longitude,
    ps.parking_type,
    ps.parking_category,
    ps.city_id,
    ps.is_covered,
    ps.has_cctv,
    ps.has_ev_charging,
    ps.amenities,
    ps.images,
    ps.car_capacity,
    ps.bike_capacity,
    c.name as city_name,
    c.state as city_state,
    -- Private data (null for anonymous)
    CASE WHEN is_authenticated THEN ps.hourly_rate ELSE NULL END as hourly_rate,
    CASE WHEN is_authenticated THEN ps.available_slots ELSE NULL END as available_slots,
    CASE WHEN is_authenticated THEN ps.total_slots ELSE NULL END as total_slots,
    CASE WHEN is_authenticated THEN ps.owner_phone ELSE NULL END as owner_phone,
    CASE WHEN is_authenticated THEN ps.owner_id ELSE NULL END as owner_id,
    CASE WHEN is_authenticated THEN ps.operating_hours_start ELSE NULL END as operating_hours_start,
    CASE WHEN is_authenticated THEN ps.operating_hours_end ELSE NULL END as operating_hours_end
  FROM public.parking_spaces ps
  LEFT JOIN public.cities c ON ps.city_id = c.id
  WHERE ps.status = 'approved' 
    AND ps.is_available = true
    AND (_city_id IS NULL OR ps.city_id = _city_id)
    AND (_search_query IS NULL OR ps.name ILIKE '%' || _search_query || '%' OR ps.address ILIKE '%' || _search_query || '%')
  ORDER BY ps.created_at DESC
  LIMIT _limit;
END;
$$;

-- Grant execute to both roles
GRANT EXECUTE ON FUNCTION public.get_public_parking_spaces(uuid, text, integer) TO anon, authenticated;