-- Seeker cancellation: pending requests, or confirmed bookings before start.
CREATE OR REPLACE FUNCTION public.cancel_my_booking(_booking_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _b public.bookings%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;

  SELECT * INTO _b
  FROM public.bookings
  WHERE id = _booking_id AND user_id = auth.uid()
  FOR UPDATE;

  IF _b.id IS NULL THEN RAISE EXCEPTION 'Booking not found'; END IF;
  IF _b.status = 'pending' THEN
    UPDATE public.bookings SET status = 'cancelled' WHERE id = _booking_id;
    RETURN;
  END IF;
  IF _b.status = 'confirmed' AND now() < _b.start_time THEN
    UPDATE public.bookings SET status = 'cancelled' WHERE id = _booking_id;
    RETURN;
  END IF;

  RAISE EXCEPTION 'A confirmed booking can be cancelled only before its start time';
END;
$$;

REVOKE EXECUTE ON FUNCTION public.cancel_my_booking(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.cancel_my_booking(uuid) TO authenticated;
