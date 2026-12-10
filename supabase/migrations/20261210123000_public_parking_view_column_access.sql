-- Make the intentionally public, security-invoker parking view usable by
-- anonymous visitors without granting access to private owner/customer columns.
DROP POLICY IF EXISTS "Anon users cannot read parking spaces directly"
ON public.parking_spaces;

CREATE POLICY "Anon users can read approved available parking spaces"
ON public.parking_spaces
FOR SELECT
TO anon
USING (
  status = 'approved'::public.parking_space_status
  AND is_available = true
);

GRANT SELECT (
  id, name, address, description, latitude, longitude, hourly_rate,
  min_hourly_rate, max_hourly_rate, available_slots, total_slots,
  car_capacity, bike_capacity, is_covered, has_cctv, has_ev_charging,
  images, parking_type, parking_category, amenities, is_available,
  operating_hours_start, operating_hours_end, city_id, status,
  created_at, updated_at
)
ON TABLE public.parking_spaces
TO anon;
