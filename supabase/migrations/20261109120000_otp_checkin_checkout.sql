-- =====================================================================
-- TheParkingSpace — OTP check-in / check-out + Paid/Free listings
-- Run AFTER 20261108140000_founder.sql
-- Safe to run more than once. Run the whole file in Supabase SQL Editor.
--
-- Flow:
--   pending   → owner taps Accept      → confirmed (driver gets check-in code)
--   confirmed → owner enters the code  → active    (clock starts, new leaving code)
--   active    → owner enters the code  → completed (charge calculated, slot freed)
--   completed → owner taps Got the money → paid_at is set (free: set automatically)
-- Only the driver can see the codes. Only the owner can enter them.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. New booking columns
-- ---------------------------------------------------------------------
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS checked_in_at  timestamptz;
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS checked_out_at timestamptz;
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS paid_at        timestamptz;
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS hourly_total   numeric(10,2);  -- price per hour for the whole booking (all vehicles)
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS fee_percent    numeric(5,2) NOT NULL DEFAULT 0;
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS is_free        boolean NOT NULL DEFAULT false;

-- Fill in existing bookings
UPDATE public.bookings
SET hourly_total = round(amount / NULLIF(hours, 0), 2),
    fee_percent  = CASE WHEN amount > 0 THEN round(COALESCE(platform_fee, 0) * 100 / amount, 2) ELSE 0 END,
    is_free      = (total_amount = 0)
WHERE hourly_total IS NULL;

-- New bookings: remember the hourly price, fee % and whether it's free.
-- "aa_" so it runs before zzz_guard_booking_changes.
CREATE OR REPLACE FUNCTION public.set_booking_rate()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  NEW.hourly_total := round(NEW.amount / NULLIF(NEW.hours, 0), 2);
  NEW.fee_percent  := CASE WHEN NEW.amount > 0
                           THEN round(COALESCE(NEW.platform_fee, 0) * 100 / NEW.amount, 2)
                           ELSE 0 END;
  NEW.is_free      := NEW.total_amount = 0
                      OR EXISTS (SELECT 1 FROM public.parking_spaces
                                 WHERE id = NEW.parking_space_id AND parking_type = 'free');
  NEW.checked_in_at  := NULL;
  NEW.checked_out_at := NULL;
  NEW.paid_at        := NULL;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.set_booking_rate() FROM public, anon, authenticated;

DROP TRIGGER IF EXISTS aa_set_booking_rate ON public.bookings;
CREATE TRIGGER aa_set_booking_rate
  BEFORE INSERT ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.set_booking_rate();


-- ---------------------------------------------------------------------
-- 2. Codes live in their own table that the app can't read directly.
--    Drivers get their own code through get_my_booking_codes().
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.booking_codes (
  booking_id      uuid PRIMARY KEY REFERENCES public.bookings(id) ON DELETE CASCADE,
  check_in_code   text NOT NULL,
  check_out_code  text NOT NULL,
  failed_attempts integer NOT NULL DEFAULT 0,
  locked_until    timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.booking_codes ENABLE ROW LEVEL SECURITY;
-- No policies on purpose: nobody can read or change this table from the app.
REVOKE ALL ON public.booking_codes FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.random_4_digit_code()
RETURNS text LANGUAGE sql VOLATILE AS $$
  SELECT lpad((floor(random() * 10000))::int::text, 4, '0');
$$;
REVOKE EXECUTE ON FUNCTION public.random_4_digit_code() FROM public, anon, authenticated;

-- When the owner accepts, make both codes (the driver sees the leaving
-- code only after check-in).
CREATE OR REPLACE FUNCTION public.make_booking_codes()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _in text; _out text;
BEGIN
  IF NEW.status = 'confirmed' AND OLD.status IS DISTINCT FROM 'confirmed' THEN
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

DROP TRIGGER IF EXISTS on_booking_confirmed_make_codes ON public.bookings;
CREATE TRIGGER on_booking_confirmed_make_codes
  AFTER UPDATE OF status ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.make_booking_codes();

-- Bookings that are already confirmed get codes now
INSERT INTO public.booking_codes (booking_id, check_in_code, check_out_code)
SELECT b.id, c.a, CASE WHEN c.b = c.a THEN lpad(((c.b::int + 1) % 10000)::text, 4, '0') ELSE c.b END
FROM public.bookings b
CROSS JOIN LATERAL (SELECT public.random_4_digit_code() AS a, public.random_4_digit_code() AS b) c
WHERE b.status IN ('confirmed', 'active')
ON CONFLICT (booking_id) DO NOTHING;

-- Driver: the code to show right now for each current booking
--   confirmed → arrival code, active → leaving code
CREATE OR REPLACE FUNCTION public.get_my_booking_codes()
RETURNS TABLE (booking_id uuid, stage text, code text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT b.id,
         CASE WHEN b.status = 'confirmed' THEN 'check_in' ELSE 'check_out' END,
         CASE WHEN b.status = 'confirmed' THEN c.check_in_code ELSE c.check_out_code END
  FROM public.bookings b
  JOIN public.booking_codes c ON c.booking_id = b.id
  WHERE b.user_id = auth.uid()
    AND b.status IN ('confirmed', 'active');
$$;
REVOKE EXECUTE ON FUNCTION public.get_my_booking_codes() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_my_booking_codes() TO authenticated;


-- ---------------------------------------------------------------------
-- 3. Owner enters a code. 5 wrong tries locks it for 15 minutes.
--    Returns {ok, message, ...} instead of raising, so wrong tries are counted.
-- ---------------------------------------------------------------------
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
    RAISE EXCEPTION 'Only the parking owner can enter this code';
  END IF;

  IF _stage = 'check_in' AND _b.status <> 'confirmed' THEN
    RETURN jsonb_build_object('ok', false, 'message',
      CASE WHEN _b.status = 'active' THEN 'This driver is already checked in.'
           ELSE 'This booking is ' || _b.status || '.' END);
  END IF;
  IF _stage = 'check_out' AND _b.status <> 'active' THEN
    RETURN jsonb_build_object('ok', false, 'message',
      CASE WHEN _b.status = 'completed' THEN 'This booking is already finished.'
           ELSE 'The driver hasn''t checked in yet.' END);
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
      'Wrong code. Ask the driver to check My Bookings. ' || _left ||
      CASE WHEN _left = 1 THEN ' try left.' ELSE ' tries left.' END);
  END IF;

  UPDATE public.booking_codes
  SET failed_attempts = 0, locked_until = NULL
  WHERE booking_id = _booking_id;

  RETURN jsonb_build_object('ok', true);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.check_booking_code(uuid, text, text) FROM public, anon, authenticated;

-- Check-in: clock starts now
CREATE OR REPLACE FUNCTION public.owner_check_in(_booking_id uuid, _code text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _r jsonb;
BEGIN
  _r := public.check_booking_code(_booking_id, _code, 'check_in');
  IF NOT (_r->>'ok')::boolean THEN RETURN _r; END IF;

  UPDATE public.bookings
  SET status = 'active', checked_in_at = now()
  WHERE id = _booking_id;

  RETURN jsonb_build_object('ok', true, 'checked_in_at', now());
END;
$$;
REVOKE EXECUTE ON FUNCTION public.owner_check_in(uuid, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.owner_check_in(uuid, text) TO authenticated;

-- Check-out: clock stops, charge = hours parked (rounded up, 10 min grace, minimum 1)
--            × hourly price + platform fee. Slot is freed by the
--            existing on_booking_end_restore_slots trigger.
CREATE OR REPLACE FUNCTION public.owner_check_out(_booking_id uuid, _code text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _r jsonb;
  _b public.bookings%ROWTYPE;
  _hours int;
  _amount numeric;
  _fee numeric;
  _total numeric;
BEGIN
  _r := public.check_booking_code(_booking_id, _code, 'check_out');
  IF NOT (_r->>'ok')::boolean THEN RETURN _r; END IF;

  SELECT * INTO _b FROM public.bookings WHERE id = _booking_id;

  -- Rounded up to the next hour, with 10 minutes of grace:
  -- 50 min → 1h, 1h 08m → 1h, 1h 15m → 2h
  _hours  := GREATEST(1, ceil((extract(epoch FROM (now() - COALESCE(_b.checked_in_at, now()))) / 60 - 10) / 60))::int;
  IF _b.is_free THEN
    _amount := 0;
  ELSE
    _amount := round(COALESCE(_b.hourly_total, _b.amount / NULLIF(_b.hours, 0), 0) * _hours, 2);
  END IF;
  _fee    := round(_amount * _b.fee_percent / 100, 2);
  _total  := _amount + _fee;

  UPDATE public.bookings
  SET status         = 'completed',
      checked_out_at = now(),
      hours          = _hours,
      amount         = _amount,
      platform_fee   = _fee,
      total_amount   = _total,
      paid_at        = CASE WHEN _total = 0 THEN now() ELSE NULL END
  WHERE id = _booking_id;

  RETURN jsonb_build_object('ok', true, 'hours', _hours, 'total_amount', _total, 'is_free', _total = 0);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.owner_check_out(uuid, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.owner_check_out(uuid, text) TO authenticated;

-- Owner taps "Got the money"
CREATE OR REPLACE FUNCTION public.owner_mark_paid(_booking_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  UPDATE public.bookings b
  SET paid_at = now()
  WHERE b.id = _booking_id
    AND b.status = 'completed'
    AND b.paid_at IS NULL
    AND (EXISTS (SELECT 1 FROM public.parking_spaces ps
                 WHERE ps.id = b.parking_space_id AND ps.owner_id = auth.uid())
         OR public.has_role(auth.uid(), 'admin'));
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Couldn''t mark this booking as paid';
  END IF;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.owner_mark_paid(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.owner_mark_paid(uuid) TO authenticated;


-- ---------------------------------------------------------------------
-- 4. Booking guard: from the app, status can only move like this
--      pending   → confirmed  (owner)
--      pending   → cancelled  (owner or driver)
--      confirmed → cancelled  (owner or driver, before check-in)
--    Check-in, check-out and "paid" only happen through the functions above.
-- ---------------------------------------------------------------------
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
      RAISE EXCEPTION 'The driver is parked. Enter the leaving code to finish.';
    END IF;
    IF NEW.status = 'confirmed' THEN
      IF NOT _is_owner THEN RAISE EXCEPTION 'Only the parking owner can confirm a booking'; END IF;
      IF OLD.status <> 'pending' THEN RAISE EXCEPTION 'This booking is already %', OLD.status; END IF;
    ELSIF NEW.status IN ('active', 'completed') THEN
      RAISE EXCEPTION 'Enter the driver''s code to %',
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
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.guard_booking_changes() FROM public, anon, authenticated;


-- ---------------------------------------------------------------------
-- 5. Auto-tidy, updated for check-in:
--    confirmed but never checked in, past end time → cancelled (no-show)
--    active (checked in)                           → left alone: still parked
--    active from the old flow (no check-in time)   → completed at end time
--    pending past start time                       → cancelled
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.finish_expired_bookings()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _a integer := 0; _b integer := 0; _c integer := 0;
BEGIN
  UPDATE public.bookings SET status = 'cancelled'
  WHERE status = 'confirmed' AND checked_in_at IS NULL AND end_time < now();
  GET DIAGNOSTICS _a = ROW_COUNT;

  UPDATE public.bookings SET status = 'completed'
  WHERE status = 'active' AND checked_in_at IS NULL AND end_time < now();
  GET DIAGNOSTICS _b = ROW_COUNT;

  UPDATE public.bookings SET status = 'cancelled'
  WHERE status = 'pending' AND start_time < now() - interval '30 minutes';
  GET DIAGNOSTICS _c = ROW_COUNT;

  RETURN _a + _b + _c;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.finish_expired_bookings() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.finish_expired_bookings() TO authenticated;


-- ---------------------------------------------------------------------
-- 6. Driver's "confirmed" notification points to the arrival code
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.notify_user_on_booking_status_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE space_name text;
BEGIN
  IF OLD.status IS DISTINCT FROM NEW.status AND NEW.status IN ('confirmed', 'cancelled') THEN
    SELECT ps.name INTO space_name FROM public.parking_spaces ps WHERE ps.id = NEW.parking_space_id;

    INSERT INTO public.notifications (user_id, type, title, message, data)
    VALUES (
      NEW.user_id,
      CASE WHEN NEW.status = 'confirmed' THEN 'booking_confirmed' ELSE 'booking_rejected' END,
      CASE WHEN NEW.status = 'confirmed' THEN 'Booking confirmed ✅' ELSE 'Booking cancelled' END,
      CASE WHEN NEW.status = 'confirmed'
        THEN 'Your booking at ' || COALESCE(space_name, 'a parking space') || ' is confirmed. Open My Bookings to see your arrival code.'
        ELSE 'Your booking at ' || COALESCE(space_name, 'a parking space') || ' was cancelled.'
      END,
      jsonb_build_object('booking_id', NEW.id, 'parking_space_id', NEW.parking_space_id, 'amount', NEW.amount)
    );

    INSERT INTO public.notifications (user_id, type, title, message, data)
    SELECT ps.owner_id,
      'booking_status_update',
      'Booking ' || CASE WHEN NEW.status = 'confirmed' THEN 'confirmed' ELSE 'cancelled' END,
      'Booking at ' || COALESCE(space_name, 'your space') || ' was ' || NEW.status || '.',
      jsonb_build_object('booking_id', NEW.id, 'parking_space_id', NEW.parking_space_id, 'amount', NEW.amount)
    FROM public.parking_spaces ps
    WHERE ps.id = NEW.parking_space_id;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.notify_user_on_booking_status_change() FROM public, anon, authenticated;


-- ---------------------------------------------------------------------
-- 7. Listings: Free means ₹0; Paid needs a price.
--    "ab_" so it runs after aa_require_listing_contact.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.listing_price_rules()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.parking_type = 'free' THEN
    NEW.hourly_rate := 0;
    NEW.car_rate    := 0;
    NEW.bike_rate   := 0;
  ELSIF TG_OP = 'INSERT'
        AND NOT public.has_role(auth.uid(), 'admin')
        AND COALESCE(NEW.car_rate, 0) = 0
        AND COALESCE(NEW.bike_rate, 0) = 0
        AND COALESCE(NEW.hourly_rate, 0) = 0 THEN
    RAISE EXCEPTION 'Please set a price per hour, or choose Free';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.listing_price_rules() FROM public, anon, authenticated;

DROP TRIGGER IF EXISTS ab_listing_price_rules ON public.parking_spaces;
CREATE TRIGGER ab_listing_price_rules
  BEFORE INSERT OR UPDATE OF parking_type, hourly_rate, car_rate, bike_rate ON public.parking_spaces
  FOR EACH ROW EXECUTE FUNCTION public.listing_price_rules();


-- ---------------------------------------------------------------------
-- 8. Check: you should see the new triggers and functions listed
-- ---------------------------------------------------------------------
SELECT 'trigger' AS kind, trigger_name AS name
FROM information_schema.triggers
WHERE event_object_schema = 'public'
  AND trigger_name IN ('aa_set_booking_rate', 'on_booking_confirmed_make_codes', 'ab_listing_price_rules')
UNION
SELECT 'function', routine_name
FROM information_schema.routines
WHERE routine_schema = 'public'
  AND routine_name IN ('get_my_booking_codes', 'owner_check_in', 'owner_check_out', 'owner_mark_paid')
ORDER BY 1, 2;
