ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS seeker_self_checked boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS provider_self_checked boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS self_check_confirmed_at timestamptz;

-- The status trigger must not create codes when a booking is first accepted.
CREATE OR REPLACE FUNCTION public.make_booking_codes()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _in text; _out text;
BEGIN
  IF NEW.status = 'confirmed'
     AND OLD.status IS DISTINCT FROM 'confirmed'
     AND NEW.seeker_self_checked
     AND NEW.provider_self_checked THEN
    _in := public.random_4_digit_code();
    LOOP
      _out := public.random_4_digit_code();
      EXIT WHEN _out <> _in;
    END LOOP;
    INSERT INTO public.booking_codes (booking_id, check_in_code, check_out_code)
    VALUES (NEW.id, _in, _out)
    ON CONFLICT (booking_id) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.make_booking_codes() FROM public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.confirm_booking_self_check(_booking_id uuid)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _b public.bookings%ROWTYPE;
  _owner uuid;
  _in text;
  _out text;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  SELECT * INTO _b FROM public.bookings WHERE id = _booking_id FOR UPDATE;
  IF _b.id IS NULL THEN RAISE EXCEPTION 'Booking not found'; END IF;
  IF _b.status <> 'confirmed' THEN RAISE EXCEPTION 'Only confirmed bookings can be checked'; END IF;

  SELECT owner_id INTO _owner FROM public.parking_spaces WHERE id = _b.parking_space_id;
  IF auth.uid() = _b.user_id THEN
    UPDATE public.bookings SET seeker_self_checked = true WHERE id = _booking_id;
  ELSIF auth.uid() = _owner THEN
    UPDATE public.bookings SET provider_self_checked = true WHERE id = _booking_id;
  ELSE
    RAISE EXCEPTION 'You are not part of this booking';
  END IF;

  UPDATE public.bookings
  SET self_check_confirmed_at = COALESCE(self_check_confirmed_at, now())
  WHERE id = _booking_id AND seeker_self_checked AND provider_self_checked;

  IF EXISTS (
    SELECT 1 FROM public.bookings
    WHERE id = _booking_id AND seeker_self_checked AND provider_self_checked
  ) AND NOT EXISTS (SELECT 1 FROM public.booking_codes WHERE booking_id = _booking_id) THEN
    _in := public.random_4_digit_code();
    LOOP
      _out := public.random_4_digit_code();
      EXIT WHEN _out <> _in;
    END LOOP;
    INSERT INTO public.booking_codes (booking_id, check_in_code, check_out_code)
    VALUES (_booking_id, _in, _out)
    ON CONFLICT (booking_id) DO NOTHING;
  END IF;

  RETURN (
    SELECT jsonb_build_object(
      'seeker_self_checked', seeker_self_checked,
      'provider_self_checked', provider_self_checked,
      'both_confirmed', seeker_self_checked AND provider_self_checked
    )
    FROM public.bookings WHERE id = _booking_id
  );
END;
$$;
REVOKE EXECUTE ON FUNCTION public.confirm_booking_self_check(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.confirm_booking_self_check(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_my_booking_codes()
RETURNS TABLE (booking_id uuid, stage text, code text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT b.id,
         CASE WHEN b.status = 'confirmed' THEN 'check_in' ELSE 'check_out' END,
         CASE WHEN b.status = 'confirmed' THEN c.check_in_code ELSE c.check_out_code END
  FROM public.bookings b
  JOIN public.booking_codes c ON c.booking_id = b.id
  WHERE b.user_id = auth.uid()
    AND (b.status = 'active' OR (
      b.status = 'confirmed' AND b.seeker_self_checked AND b.provider_self_checked
    ));
$$;
REVOKE EXECUTE ON FUNCTION public.get_my_booking_codes() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_my_booking_codes() TO authenticated;

CREATE OR REPLACE FUNCTION public.owner_check_in(_booking_id uuid, _code text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _r jsonb;
  _b public.bookings%ROWTYPE;
BEGIN
  SELECT * INTO _b FROM public.bookings WHERE id = _booking_id;
  IF _b.id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'message', 'Booking not found');
  END IF;
  IF NOT (_b.seeker_self_checked AND _b.provider_self_checked) THEN
    RETURN jsonb_build_object('ok', false, 'message', 'Both parties must confirm their checks before parking starts.');
  END IF;

  _r := public.check_booking_code(_booking_id, _code, 'check_in');
  IF NOT COALESCE((_r->>'ok')::boolean, false) THEN RETURN _r; END IF;

  SELECT * INTO _b FROM public.bookings WHERE id = _booking_id FOR UPDATE;
  IF now() > _b.end_time THEN
    RETURN jsonb_build_object('ok', false, 'message', 'The booked parking time has ended. The booking cannot be started now.');
  END IF;

  UPDATE public.bookings SET status = 'active', checked_in_at = now()
  WHERE id = _booking_id;
  RETURN jsonb_build_object('ok', true, 'checked_in_at', now());
END;
$$;
REVOKE EXECUTE ON FUNCTION public.owner_check_in(uuid, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.owner_check_in(uuid, text) TO authenticated;
