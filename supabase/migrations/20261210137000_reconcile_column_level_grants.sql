-- Restore explicit column-level grants after the table-level ACL reset.
-- These are the exact authenticated column grants from production, plus the
-- intentionally public, non-sensitive parking listing columns.

GRANT UPDATE (is_read) ON TABLE public.messages TO authenticated;
GRANT UPDATE (is_read) ON TABLE public.notifications TO authenticated;

GRANT SELECT (
  id, owner_id, name, description, address, city_id, area_id, latitude,
  longitude, hourly_rate, total_slots, available_slots, amenities, images,
  status, is_covered, has_cctv, has_ev_charging, operating_hours_start,
  operating_hours_end, created_at, updated_at, parking_type, min_hourly_rate,
  max_hourly_rate, car_capacity, bike_capacity, parking_category, is_available,
  bike_rate, car_rate, heavy_vehicle_rate, heavy_vehicle_capacity,
  monthly_enabled, monthly_price, car_available, bike_available, closed_from,
  closed_until, closed_for_vehicle, admin_checked, admin_checked_at, deleted_at,
  has_photo, space_kind, max_car_size, phone_visibility
) ON TABLE public.parking_spaces TO authenticated;

GRANT INSERT (user_id, full_name, phone)
ON TABLE public.profiles TO authenticated;

GRANT UPDATE (
  user_id, full_name, phone, avatar_url, govt_id_type, govt_id_number,
  preferred_role, is_first_login
) ON TABLE public.profiles TO authenticated;

GRANT UPDATE (status) ON TABLE public.support_tickets TO authenticated;

-- Anonymous visitors can read only the public listing fields through the
-- security-invoker view. RLS separately limits rows to approved/available.
GRANT SELECT (
  id, name, address, description, latitude, longitude, hourly_rate,
  min_hourly_rate, max_hourly_rate, available_slots, total_slots,
  car_capacity, bike_capacity, is_covered, has_cctv, has_ev_charging,
  images, parking_type, parking_category, amenities, is_available,
  operating_hours_start, operating_hours_end, city_id, status,
  created_at, updated_at
) ON TABLE public.parking_spaces TO anon;
