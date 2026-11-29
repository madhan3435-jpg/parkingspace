-- Check-in is performed by the Space Provider, so entering the Seeker's code
-- is the explicit approval for early arrival. Do not allow check-in after the
-- confirmed booking window has already ended.
CREATE OR REPLACE FUNCTION public.owner_check_in(_booking_id uuid, _code text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _r jsonb;
  _b public.bookings%ROWTYPE;
BEGIN
  _r := public.check_booking_code(_booking_id, _code, 'check_in');
  IF NOT COALESCE((_r->>'ok')::boolean, false) THEN RETURN _r; END IF;

  SELECT * INTO _b FROM public.bookings WHERE id = _booking_id FOR UPDATE;
  IF _b.id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'message', 'Booking not found');
  END IF;
  IF now() > _b.end_time THEN
    RETURN jsonb_build_object('ok', false, 'message', 'The booked parking time has ended. The booking cannot be started now.');
  END IF;

  -- Preserve the originally booked end_time. Monthly passes already have a
  -- fixed 30-day window from their selected start date; check-in must not reset it.
  UPDATE public.bookings
  SET status = 'active',
      checked_in_at = now()
  WHERE id = _booking_id;

  RETURN jsonb_build_object('ok', true, 'checked_in_at', now());
END;
$$;

REVOKE EXECUTE ON FUNCTION public.owner_check_in(uuid, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.owner_check_in(uuid, text) TO authenticated;
