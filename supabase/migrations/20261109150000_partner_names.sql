-- =====================================================================
-- TheParkingSpace — new names: Car Partner (books parking) and Space Partner (lists a space)
-- Updates the messages the database shows. Nothing else changes.
-- Run AFTER 20261109140000_turnover_completed_only.sql. Safe to run more than once.
-- =====================================================================

CREATE OR REPLACE FUNCTION public.check_booking_code(_booking_id uuid, _code text, _stage text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _b public.bookings%ROWTYPE;
  _c public.booking_codes%ROWTYPE;
  _expected text;
  _left int;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;

  SELECT * INTO _b FROM public.bookings WHERE id = _booking_id FOR UPDATE;
  IF _b.id IS NULL THEN RAISE EXCEPTION 'Booking not found'; END IF;

  IF NOT EXISTS (SELECT 1 FROM public.parking_spaces
                 WHERE id = _b.parking_space_id AND owner_id = auth.uid())
     AND NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Only the space partner can enter this code';
  END IF;

  IF _stage = 'check_in' AND _b.status <> 'confirmed' THEN
    RETURN jsonb_build_object('ok', false, 'message',
      CASE WHEN _b.status = 'active' THEN 'This car partner is already checked in.'
           ELSE 'This booking is ' || _b.status || '.' END);
  END IF;
  IF _stage = 'check_out' AND _b.status <> 'active' THEN
    RETURN jsonb_build_object('ok', false, 'message',
      CASE WHEN _b.status = 'completed' THEN 'This booking is already finished.'
           ELSE 'The car partner hasn''t checked in yet.' END);
  END IF;

  SELECT * INTO _c FROM public.booking_codes WHERE booking_id = _booking_id FOR UPDATE;
  IF _c.booking_id IS NULL THEN
    RAISE EXCEPTION 'No code for this booking. Please contact support.';
  END IF;

  IF _c.locked_until IS NOT NULL AND _c.locked_until > now() THEN
    RETURN jsonb_build_object('ok', false, 'message',
      'Too many wrong codes. Try again in ' ||
      GREATEST(1, ceil(extract(epoch FROM (_c.locked_until - now())) / 60))::int || ' min.');
  END IF;

  _expected := CASE WHEN _stage = 'check_in' THEN _c.check_in_code ELSE _c.check_out_code END;

  IF trim(COALESCE(_code, '')) <> _expected THEN
    _left := 5 - (_c.failed_attempts + 1);
    IF _left <= 0 THEN
      UPDATE public.booking_codes
      SET failed_attempts = 0, locked_until = now() + interval '15 minutes'
      WHERE booking_id = _booking_id;
      RETURN jsonb_build_object('ok', false, 'message',
        'Wrong code. Too many tries, so entry is paused for 15 min.');
    END IF;
    UPDATE public.booking_codes
    SET failed_attempts = failed_attempts + 1
    WHERE booking_id = _booking_id;
    RETURN jsonb_build_object('ok', false, 'message',
      'Wrong code. Ask the car partner to check My Bookings. ' || _left ||
      CASE WHEN _left = 1 THEN ' try left.' ELSE ' tries left.' END);
  END IF;

  UPDATE public.booking_codes
  SET failed_attempts = 0, locked_until = NULL
  WHERE booking_id = _booking_id;

  RETURN jsonb_build_object('ok', true);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.check_booking_code(uuid, text, text) FROM public, anon, authenticated;


CREATE OR REPLACE FUNCTION public.guard_booking_changes()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  _is_admin boolean := public.has_role(auth.uid(), 'admin');
  _is_owner boolean;
BEGIN
  IF auth.uid() IS NULL OR _is_admin THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF current_user IN ('authenticated', 'anon') THEN
      RAISE EXCEPTION 'Please book through the app';
    END IF;
    NEW.status := 'pending';
    RETURN NEW;
  END IF;

  -- UPDATE from a trusted server function (SECURITY DEFINER)
  IF current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.parking_spaces ps
    WHERE ps.id = OLD.parking_space_id AND ps.owner_id = auth.uid()
  ) INTO _is_owner;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF OLD.status IN ('cancelled', 'completed') THEN
      RAISE EXCEPTION 'This booking is already %', OLD.status;
    END IF;
    IF OLD.status = 'active' THEN
      RAISE EXCEPTION 'The car partner is still parked. Enter the leaving code to finish.';
    END IF;
    IF NEW.status = 'confirmed' THEN
      IF NOT _is_owner THEN RAISE EXCEPTION 'Only the space partner can confirm a booking'; END IF;
      IF OLD.status <> 'pending' THEN RAISE EXCEPTION 'This booking is already %', OLD.status; END IF;
    ELSIF NEW.status IN ('active', 'completed') THEN
      RAISE EXCEPTION 'Enter the car partner''s code to %',
        CASE NEW.status WHEN 'active' THEN 'start parking' ELSE 'finish parking' END;
    END IF;
    -- NEW.status = 'cancelled' from pending/confirmed: allowed for owner and driver
  END IF;

  NEW.user_id          := OLD.user_id;
  NEW.parking_space_id := OLD.parking_space_id;
  NEW.start_time       := OLD.start_time;
  NEW.end_time         := OLD.end_time;
  NEW.hours            := OLD.hours;
  NEW.amount           := OLD.amount;
  NEW.platform_fee     := OLD.platform_fee;
  NEW.total_amount     := OLD.total_amount;
  NEW.vehicle_count    := OLD.vehicle_count;
  NEW.checked_in_at    := OLD.checked_in_at;
  NEW.checked_out_at   := OLD.checked_out_at;
  NEW.paid_at          := OLD.paid_at;
  NEW.hourly_total     := OLD.hourly_total;
  NEW.fee_percent      := OLD.fee_percent;
  NEW.is_free          := OLD.is_free;
  NEW.billed_minutes   := OLD.billed_minutes;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.guard_booking_changes() FROM public, anon, authenticated;




-- Check: should say "Wrong code. Ask the car partner…"
SELECT CASE WHEN prosrc LIKE '%Ask the car partner%' THEN 'Names updated' ELSE 'Not updated' END AS result
FROM pg_proc WHERE proname = 'check_booking_code';
