-- =====================================================================
-- Update 14: car partners see the space partner's name and phone number
--            before booking (search, space page) and after booking
--            (My Bookings, the pass).
-- Run AFTER 20261113120000_pass_close_extend_offer.sql. Safe to run more than once.
--
--   Who can see them: anyone who is logged in, for approved spaces, and
--   anyone with a booking at the space (even if the listing is later
--   taken down). Not shown to visitors who aren't logged in.
--   Closed accounts: name and number are never shown.
--   The car partner's own number is still shared only after accepting.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. Name, number and badge for a list of spaces (one call per screen)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_space_partners(_space_ids uuid[])
RETURNS TABLE (space_id uuid, owner_id uuid, name text, phone text, verified boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT ps.id,
         ps.owner_id,
         NULLIF(trim(p.full_name), ''),
         ps.owner_phone,
         COALESCE(p.is_verified, false)
  FROM public.parking_spaces ps
  JOIN public.profiles p ON p.user_id = ps.owner_id AND p.closed_at IS NULL
  WHERE ps.id = ANY(_space_ids)
    AND auth.uid() IS NOT NULL
    AND (
      ps.status = 'approved'
      OR ps.owner_id = auth.uid()
      OR public.has_role(auth.uid(), 'admin')
      OR EXISTS (SELECT 1 FROM public.bookings b
                 WHERE b.parking_space_id = ps.id AND b.user_id = auth.uid())
    );
$$;
REVOKE EXECUTE ON FUNCTION public.get_space_partners(uuid[]) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_space_partners(uuid[]) TO authenticated;


-- ---------------------------------------------------------------------
-- 2. The single-space phone lookup follows the same rule
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_owner_phone(_parking_space_id uuid)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT phone FROM public.get_space_partners(ARRAY[_parking_space_id]) LIMIT 1;
$$;
REVOKE EXECUTE ON FUNCTION public.get_owner_phone(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_owner_phone(uuid) TO authenticated;


-- ---------------------------------------------------------------------
-- 3. The pass also carries the space partner's number
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_booking_pass(_booking_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _b public.bookings%ROWTYPE;
  _s public.parking_spaces%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;

  SELECT * INTO _b FROM public.bookings WHERE id = _booking_id;
  IF _b.id IS NULL THEN RAISE EXCEPTION 'Booking not found'; END IF;
  SELECT * INTO _s FROM public.parking_spaces WHERE id = _b.parking_space_id;

  IF _b.user_id <> auth.uid()
     AND COALESCE(_s.owner_id <> auth.uid(), true)
     AND NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Booking not found';
  END IF;

  IF _b.status NOT IN ('confirmed', 'active', 'completed') THEN
    RAISE EXCEPTION 'The pass is ready once the booking is accepted';
  END IF;

  RETURN jsonb_build_object(
    'id', _b.id,
    'booking_type', _b.booking_type,
    'status', _b.status,
    'vehicle_type', COALESCE(_b.vehicle_type, 'car'),
    'vehicle_number', _b.vehicle_number,
    'for_self', _b.for_self,
    'driver_name', _b.driver_name,
    'start_time', _b.start_time,
    'end_time', _b.end_time,
    'checked_in_at', _b.checked_in_at,
    'checked_out_at', _b.checked_out_at,
    'paid_at', _b.paid_at,
    'total_amount', _b.total_amount,
    'hourly_total', _b.hourly_total,
    'fee_percent', _b.fee_percent,
    'is_free', _b.is_free,
    'created_at', _b.created_at,
    'space_name', _s.name,
    'address', _s.address,
    'latitude', _s.latitude,
    'longitude', _s.longitude,
    'car_partner_name', (SELECT NULLIF(trim(p.full_name), '') FROM public.profiles p WHERE p.user_id = _b.user_id),
    'space_partner_name', (SELECT NULLIF(trim(p.full_name), '') FROM public.profiles p
                           WHERE p.user_id = _s.owner_id AND p.closed_at IS NULL),
    'space_partner_phone', CASE WHEN EXISTS (SELECT 1 FROM public.profiles p
                                             WHERE p.user_id = _s.owner_id AND p.closed_at IS NULL)
                                THEN _s.owner_phone END,
    'extended', EXISTS (SELECT 1 FROM public.booking_extensions e WHERE e.booking_id = _b.id AND e.status = 'approved')
  );
END;
$$;
REVOKE EXECUTE ON FUNCTION public.get_booking_pass(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_booking_pass(uuid) TO authenticated;


-- ---------------------------------------------------------------------
-- Result row
-- ---------------------------------------------------------------------
SELECT
  'Update 14 installed' AS status,
  (SELECT count(*) FROM public.parking_spaces WHERE status = 'approved' AND owner_phone IS NOT NULL) AS spaces_with_a_number;
