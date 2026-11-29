-- Accept a request only while its 15-minute response window is open.
-- Also enforce time overlap at acceptance so two confirmed bookings cannot
-- reserve the same space for intersecting periods.
CREATE OR REPLACE FUNCTION public.accept_booking_request(_booking_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _booking public.bookings%ROWTYPE;
  _owner_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT b.*
  INTO _booking
  FROM public.bookings b
  WHERE b.id = _booking_id
  FOR UPDATE OF b;

  IF _booking.id IS NULL THEN
    RAISE EXCEPTION 'Booking not found or you are not the Space Provider';
  END IF;

  SELECT ps.owner_id
  INTO _owner_id
  FROM public.parking_spaces ps
  WHERE ps.id = _booking.parking_space_id;

  IF _owner_id IS NULL OR _owner_id <> auth.uid() THEN
    RAISE EXCEPTION 'Booking not found or you are not the Space Provider';
  END IF;

  IF _booking.status <> 'pending' THEN
    RAISE EXCEPTION 'This request is no longer pending';
  END IF;

  IF _booking.created_at <= now() - interval '15 minutes' THEN
    RAISE EXCEPTION 'The 15-minute response window has ended';
  END IF;

  -- Serialize accepts for this parking space to prevent concurrent overlap races.
  PERFORM pg_advisory_xact_lock(hashtextextended(_booking.parking_space_id::text, 1));

  IF EXISTS (
    SELECT 1
    FROM public.bookings other_booking
    WHERE other_booking.parking_space_id = _booking.parking_space_id
      AND other_booking.id <> _booking.id
      AND other_booking.status IN ('confirmed', 'active')
      AND other_booking.start_time < _booking.end_time
      AND other_booking.end_time > _booking.start_time
  ) THEN
    RAISE EXCEPTION 'This space already has a confirmed booking during that time';
  END IF;

  UPDATE public.bookings SET status = 'confirmed'
  WHERE id = _booking_id AND status = 'pending';
END;
$$;

REVOKE EXECUTE ON FUNCTION public.accept_booking_request(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.accept_booking_request(uuid) TO authenticated;
