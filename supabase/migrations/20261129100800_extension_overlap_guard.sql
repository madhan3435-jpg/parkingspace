-- Prevent an approved extension from overlapping another confirmed booking.
CREATE OR REPLACE FUNCTION public.answer_extension(_extension_id uuid, _approve boolean)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _e public.booking_extensions%ROWTYPE;
  _b public.bookings%ROWTYPE;
  _space_name text;
  _owner_id uuid;
  _new_end timestamptz;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;

  SELECT * INTO _e FROM public.booking_extensions WHERE id = _extension_id FOR UPDATE;
  IF _e.id IS NULL THEN RAISE EXCEPTION 'Request not found'; END IF;
  SELECT * INTO _b FROM public.bookings WHERE id = _e.booking_id FOR UPDATE;

  SELECT ps.name, ps.owner_id INTO _space_name, _owner_id
  FROM public.parking_spaces ps
  WHERE ps.id = _b.parking_space_id
    AND (ps.owner_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));
  IF NOT FOUND THEN RAISE EXCEPTION 'Only the Space Provider can answer this request'; END IF;
  IF _e.status <> 'pending' THEN RAISE EXCEPTION 'This request was already answered'; END IF;

  IF NOT _approve THEN
    UPDATE public.booking_extensions SET status = 'declined', decided_at = now() WHERE id = _extension_id;
    PERFORM public.tell_user(_b.user_id, 'extension_answer', 'Extension declined',
      'The Space Provider at ' || COALESCE(_space_name, 'the space') || ' could not give you more time.',
      '/bookings', jsonb_build_object('booking_id', _b.id, 'extension_id', _extension_id));
    RETURN jsonb_build_object('ok', true, 'status', 'declined');
  END IF;

  IF _b.status NOT IN ('confirmed', 'active') THEN
    UPDATE public.booking_extensions SET status = 'expired', decided_at = now() WHERE id = _extension_id;
    RETURN jsonb_build_object('ok', false, 'message', 'This booking has already ended.');
  END IF;

  _new_end := CASE WHEN _b.booking_type = 'monthly' THEN _b.end_time
                   ELSE GREATEST(_b.end_time, now()) END
              + (_e.extra_minutes * interval '1 minute');

  PERFORM pg_advisory_xact_lock(hashtextextended(_b.parking_space_id::text, 1));
  IF EXISTS (
    SELECT 1 FROM public.bookings other_booking
    WHERE other_booking.parking_space_id = _b.parking_space_id
      AND other_booking.id <> _b.id
      AND other_booking.status IN ('confirmed', 'active')
      AND other_booking.start_time < _new_end
      AND other_booking.end_time > _b.end_time
  ) THEN
    RAISE EXCEPTION 'This extension would overlap another confirmed booking for the space';
  END IF;

  UPDATE public.bookings SET end_time = _new_end WHERE id = _b.id;
  UPDATE public.booking_extensions
  SET status = 'approved', decided_at = now(), new_end_time = _new_end
  WHERE id = _extension_id;

  PERFORM public.tell_user(_b.user_id, 'extension_answer', 'Extension approved',
    CASE WHEN _b.booking_type = 'monthly'
      THEN 'Your monthly pass at ' || COALESCE(_space_name, 'the space') || ' now runs till '
           || to_char(_new_end AT TIME ZONE 'Asia/Kolkata', 'FMDD Mon') || '. Pay ₹'
           || trim(to_char(_e.amount + _e.platform_fee, 'FM999999990')) || ' to the Space Provider.'
      ELSE 'You can park at ' || COALESCE(_space_name, 'the space') || ' till '
           || to_char(_new_end AT TIME ZONE 'Asia/Kolkata', 'FMHH12:MI am') || '.' END,
    '/bookings', jsonb_build_object('booking_id', _b.id, 'extension_id', _extension_id));

  RETURN jsonb_build_object('ok', true, 'status', 'approved', 'new_end_time', _new_end);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.answer_extension(uuid, boolean) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.answer_extension(uuid, boolean) TO authenticated;
