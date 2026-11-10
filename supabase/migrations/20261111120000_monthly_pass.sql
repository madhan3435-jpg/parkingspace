-- =====================================================================
-- Update 10: monthly passes
-- Safe to run more than once.
--
--   Space partner switches on "Offer monthly pass" and sets a price.
--   Car partner asks for a pass (start date) → space partner accepts →
--   arrival code on the first day starts 30 days → car partner pays the
--   month at the location → space partner taps "Got the money" →
--   come and go with no codes → pass ends by itself after 30 days.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. New columns
-- ---------------------------------------------------------------------
ALTER TABLE public.parking_spaces ADD COLUMN IF NOT EXISTS monthly_enabled boolean NOT NULL DEFAULT false;
ALTER TABLE public.parking_spaces ADD COLUMN IF NOT EXISTS monthly_price   numeric(10,2);
ALTER TABLE public.bookings       ADD COLUMN IF NOT EXISTS booking_type    text NOT NULL DEFAULT 'hourly';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'bookings_booking_type_check') THEN
    ALTER TABLE public.bookings
      ADD CONSTRAINT bookings_booking_type_check CHECK (booking_type IN ('hourly', 'monthly'));
  END IF;
END $$;


-- ---------------------------------------------------------------------
-- 2. Listing rule: a monthly pass needs a price, and only on paid spaces
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.listing_monthly_rules()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.monthly_enabled THEN
    IF NEW.parking_type = 'free' THEN
      RAISE EXCEPTION 'Monthly passes are for paid spaces';
    END IF;
    IF COALESCE(NEW.monthly_price, 0) <= 0 THEN
      RAISE EXCEPTION 'Please set the monthly price';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.listing_monthly_rules() FROM public, anon, authenticated;

DROP TRIGGER IF EXISTS ac_listing_monthly_rules ON public.parking_spaces;
CREATE TRIGGER ac_listing_monthly_rules
  BEFORE INSERT OR UPDATE OF monthly_enabled, monthly_price, parking_type ON public.parking_spaces
  FOR EACH ROW EXECUTE FUNCTION public.listing_monthly_rules();


-- ---------------------------------------------------------------------
-- 3. Car partner asks for a monthly pass
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_monthly_booking(_parking_space_id uuid, _start_date date)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _user_id uuid := auth.uid();
  _today date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
  _space RECORD;
  _start timestamptz;
  _amount numeric;
  _fee numeric;
  _id uuid;
BEGIN
  IF _user_id IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF EXISTS (SELECT 1 FROM public.profiles WHERE user_id = _user_id AND is_blocked) THEN
    RAISE EXCEPTION 'Your account is blocked. Please contact support.';
  END IF;
  IF _start_date IS NULL OR _start_date < _today THEN
    RAISE EXCEPTION 'Pick a start date from today onwards';
  END IF;
  IF _start_date > _today + 30 THEN
    RAISE EXCEPTION 'You can start a monthly pass up to 30 days ahead';
  END IF;

  SELECT * INTO _space FROM public.parking_spaces
  WHERE id = _parking_space_id AND status = 'approved' AND is_available = true
  FOR UPDATE;
  IF _space IS NULL THEN RAISE EXCEPTION 'Parking space not found or unavailable'; END IF;
  IF _space.owner_id = _user_id THEN RAISE EXCEPTION 'You cannot book your own parking space'; END IF;
  IF NOT _space.monthly_enabled OR COALESCE(_space.monthly_price, 0) <= 0 THEN
    RAISE EXCEPTION 'This space does not offer a monthly pass';
  END IF;
  IF _space.available_slots < 1 THEN
    RAISE EXCEPTION 'No free slot left for a monthly pass';
  END IF;
  IF EXISTS (SELECT 1 FROM public.bookings
             WHERE user_id = _user_id AND parking_space_id = _parking_space_id
               AND booking_type = 'monthly' AND status IN ('pending', 'confirmed', 'active')) THEN
    RAISE EXCEPTION 'You already have a monthly pass or request for this space';
  END IF;

  -- Today → starts now; a later date → starts at midnight (India time)
  _start := CASE WHEN _start_date = _today THEN now()
                 ELSE (_start_date::timestamp AT TIME ZONE 'Asia/Kolkata') END;

  _amount := _space.monthly_price;
  _fee    := round(_amount * public.commission_percent() / 100, 2);

  INSERT INTO public.bookings (user_id, parking_space_id, start_time, end_time, hours,
                               amount, platform_fee, total_amount, status, vehicle_count, booking_type)
  VALUES (_user_id, _parking_space_id, _start, _start + interval '30 days', 720,
          _amount, _fee, _amount + _fee, 'pending', 1, 'monthly')
  RETURNING id INTO _id;

  -- The slot stays reserved until the pass ends or is cancelled
  UPDATE public.parking_spaces SET available_slots = available_slots - 1 WHERE id = _parking_space_id;
  RETURN _id;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.create_monthly_booking(uuid, date) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.create_monthly_booking(uuid, date) TO authenticated;


-- ---------------------------------------------------------------------
-- 4. Codes: a monthly pass uses only the arrival code
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_my_booking_codes()
RETURNS TABLE (booking_id uuid, stage text, code text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT b.id,
         CASE WHEN b.status = 'confirmed' THEN 'check_in' ELSE 'check_out' END,
         CASE WHEN b.status = 'confirmed' THEN c.check_in_code ELSE c.check_out_code END
  FROM public.bookings b
  JOIN public.booking_codes c ON c.booking_id = b.id
  WHERE b.user_id = auth.uid()
    AND (b.status = 'confirmed' OR (b.status = 'active' AND b.booking_type = 'hourly'));
$$;
REVOKE EXECUTE ON FUNCTION public.get_my_booking_codes() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_my_booking_codes() TO authenticated;

-- Same as before, plus: no leaving code for a monthly pass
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

  IF _stage = 'check_out' AND _b.booking_type = 'monthly' THEN
    RETURN jsonb_build_object('ok', false, 'message',
      'A monthly pass has no leaving code. It ends by itself after 30 days.');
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

-- Check-in: for a monthly pass the 30 days start now
CREATE OR REPLACE FUNCTION public.owner_check_in(_booking_id uuid, _code text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _r jsonb;
BEGIN
  _r := public.check_booking_code(_booking_id, _code, 'check_in');
  IF NOT (_r->>'ok')::boolean THEN RETURN _r; END IF;

  UPDATE public.bookings
  SET status = 'active',
      checked_in_at = now(),
      end_time = CASE WHEN booking_type = 'monthly' THEN now() + interval '30 days' ELSE end_time END
  WHERE id = _booking_id;

  RETURN jsonb_build_object('ok', true, 'checked_in_at', now());
END;
$$;
REVOKE EXECUTE ON FUNCTION public.owner_check_in(uuid, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.owner_check_in(uuid, text) TO authenticated;

-- "Got the money": a monthly pass is paid at the start, while it is running
CREATE OR REPLACE FUNCTION public.owner_mark_paid(_booking_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  UPDATE public.bookings b
  SET paid_at = now()
  WHERE b.id = _booking_id
    AND (b.status = 'completed' OR (b.status = 'active' AND b.booking_type = 'monthly'))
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
-- 5. Booking guard: booking_type can't be changed from the app,
--    and a running monthly pass can't be cancelled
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
      IF OLD.booking_type = 'monthly' THEN
        RAISE EXCEPTION 'This monthly pass has started. It ends by itself after 30 days.';
      END IF;
      RAISE EXCEPTION 'The driver is parked. Enter the leaving code to finish.';
    END IF;
    IF NEW.status = 'confirmed' THEN
      IF NOT _is_owner THEN RAISE EXCEPTION 'Only the parking owner can confirm a booking'; END IF;
      IF OLD.status <> 'pending' THEN RAISE EXCEPTION 'This booking is already %', OLD.status; END IF;
    ELSIF NEW.status IN ('active', 'completed') THEN
      RAISE EXCEPTION 'Enter the driver''s code to %',
        CASE NEW.status WHEN 'active' THEN 'start parking' ELSE 'finish parking' END;
    END IF;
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
  NEW.booking_type     := OLD.booking_type;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.guard_booking_changes() FROM public, anon, authenticated;


-- ---------------------------------------------------------------------
-- 6. Auto-tidy, now with monthly passes
--    hourly: same rules as before
--    monthly pending, not answered within a day of the start → cancelled
--    monthly accepted, nobody came within 2 days of the start → cancelled
--    monthly running, 30 days over → completed (slot comes back)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.finish_expired_bookings()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _a int := 0; _b int := 0; _c int := 0; _d int := 0; _e int := 0; _f int := 0;
BEGIN
  UPDATE public.bookings SET status = 'cancelled'
  WHERE booking_type = 'hourly' AND status = 'confirmed' AND checked_in_at IS NULL AND end_time < now();
  GET DIAGNOSTICS _a = ROW_COUNT;

  UPDATE public.bookings SET status = 'completed'
  WHERE booking_type = 'hourly' AND status = 'active' AND checked_in_at IS NULL AND end_time < now();
  GET DIAGNOSTICS _b = ROW_COUNT;

  UPDATE public.bookings SET status = 'cancelled'
  WHERE booking_type = 'hourly' AND status = 'pending' AND start_time < now() - interval '30 minutes';
  GET DIAGNOSTICS _c = ROW_COUNT;

  UPDATE public.bookings SET status = 'cancelled'
  WHERE booking_type = 'monthly' AND status = 'pending' AND start_time < now() - interval '1 day';
  GET DIAGNOSTICS _d = ROW_COUNT;

  UPDATE public.bookings SET status = 'cancelled'
  WHERE booking_type = 'monthly' AND status = 'confirmed' AND checked_in_at IS NULL
    AND start_time < now() - interval '2 days';
  GET DIAGNOSTICS _e = ROW_COUNT;

  UPDATE public.bookings SET status = 'completed', checked_out_at = end_time
  WHERE booking_type = 'monthly' AND status = 'active' AND end_time < now();
  GET DIAGNOSTICS _f = ROW_COUNT;

  RETURN _a + _b + _c + _d + _e + _f;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.finish_expired_bookings() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.finish_expired_bookings() TO authenticated;


-- ---------------------------------------------------------------------
-- 7. Space partner's alert says when it's a monthly pass
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.notify_owner_on_booking()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _owner uuid; _name text;
BEGIN
  SELECT ps.owner_id, ps.name INTO _owner, _name
  FROM public.parking_spaces ps WHERE ps.id = NEW.parking_space_id;

  INSERT INTO public.notifications (user_id, type, title, message, data)
  VALUES (
    _owner,
    'new_booking',
    CASE WHEN NEW.booking_type = 'monthly' THEN 'New Monthly Pass Request' ELSE 'New Booking Request' END,
    CASE WHEN NEW.booking_type = 'monthly'
      THEN 'Someone wants a monthly pass (₹' || trim(to_char(NEW.amount, 'FM999999990')) || ') at ' || COALESCE(_name, 'your space')
      ELSE 'You have a new booking request for ' || COALESCE(_name, 'your space') END,
    jsonb_build_object('booking_id', NEW.id, 'parking_space_id', NEW.parking_space_id,
                       'start_time', NEW.start_time, 'end_time', NEW.end_time, 'amount', NEW.amount)
  );
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.notify_owner_on_booking() FROM public, anon, authenticated;


-- ---------------------------------------------------------------------
-- 8. Admin turnover: hourly when finished, monthly when paid
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.booking_is_earned(b public.bookings)
RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
  SELECT (b.booking_type = 'hourly' AND b.status = 'completed')
      OR (b.booking_type = 'monthly' AND b.paid_at IS NOT NULL AND b.status IN ('active', 'completed'));
$$;

CREATE OR REPLACE FUNCTION public.admin_stats(_from timestamptz DEFAULT NULL, _to timestamptz DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _f timestamptz := COALESCE(_from, '-infinity'::timestamptz);
  _t timestamptz := COALESCE(_to,   'infinity'::timestamptz);
  _result jsonb;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Admins only';
  END IF;

  SELECT jsonb_build_object(
    'bookings', (SELECT jsonb_build_object(
        'total',     count(*),
        'pending',   count(*) FILTER (WHERE status = 'pending'),
        'confirmed', count(*) FILTER (WHERE status IN ('confirmed','active')),
        'in_progress', count(*) FILTER (WHERE status IN ('confirmed','active')),
        'unpaid',    count(*) FILTER (WHERE paid_at IS NULL AND total_amount > 0
                                        AND (status = 'completed' OR (status = 'active' AND booking_type = 'monthly'))),
        'completed', count(*) FILTER (WHERE status = 'completed'),
        'cancelled', count(*) FILTER (WHERE status = 'cancelled'),
        'monthly',   count(*) FILTER (WHERE booking_type = 'monthly' AND status IN ('active','completed')),
        'revenue',          COALESCE(sum(total_amount) FILTER (WHERE public.booking_is_earned(b)), 0),
        'owner_earnings',   COALESCE(sum(amount)       FILTER (WHERE public.booking_is_earned(b)), 0),
        'platform_earnings',COALESCE(sum(platform_fee) FILTER (WHERE public.booking_is_earned(b)), 0)
      ) FROM public.bookings b WHERE created_at >= _f AND created_at < _t),
    'users', (SELECT jsonb_build_object(
        'new',   count(*) FILTER (WHERE created_at >= _f AND created_at < _t),
        'total', count(*)
      ) FROM public.profiles),
    'owners', (SELECT jsonb_build_object(
        'with_listings_new', count(DISTINCT owner_id) FILTER (WHERE created_at >= _f AND created_at < _t),
        'with_listings_total', count(DISTINCT owner_id)
      ) FROM public.parking_spaces),
    'listings', (SELECT jsonb_build_object(
        'new',       count(*) FILTER (WHERE created_at >= _f AND created_at < _t),
        'total',     count(*),
        'approved',  count(*) FILTER (WHERE status = 'approved'),
        'pending',   count(*) FILTER (WHERE status = 'pending'),
        'rejected',  count(*) FILTER (WHERE status = 'rejected'),
        'suspended', count(*) FILTER (WHERE status = 'suspended')
      ) FROM public.parking_spaces),
    'daily', COALESCE((SELECT jsonb_agg(d ORDER BY d->>'day') FROM (
        SELECT jsonb_build_object(
          'day', to_char(date_trunc('day', created_at AT TIME ZONE 'Asia/Kolkata'), 'YYYY-MM-DD'),
          'bookings', count(*),
          'revenue', COALESCE(sum(total_amount) FILTER (WHERE public.booking_is_earned(b)), 0),
          'platform', COALESCE(sum(platform_fee) FILTER (WHERE public.booking_is_earned(b)), 0)
        ) AS d
        FROM public.bookings b
        WHERE created_at >= GREATEST(_f, now() - interval '400 days') AND created_at < _t
        GROUP BY date_trunc('day', created_at AT TIME ZONE 'Asia/Kolkata')
      ) x), '[]'::jsonb),
    'top_spaces', COALESCE((SELECT jsonb_agg(t) FROM (
        SELECT ps.name, ps.address, count(b.*) AS bookings,
               COALESCE(sum(b.total_amount) FILTER (WHERE public.booking_is_earned(b)), 0) AS revenue
        FROM public.bookings b JOIN public.parking_spaces ps ON ps.id = b.parking_space_id
        WHERE b.created_at >= _f AND b.created_at < _t
        GROUP BY ps.id, ps.name, ps.address
        ORDER BY revenue DESC, bookings DESC
        LIMIT 5
      ) t), '[]'::jsonb)
  ) INTO _result;

  RETURN _result;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_stats(timestamptz, timestamptz) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_stats(timestamptz, timestamptz) TO authenticated;


-- ---------------------------------------------------------------------
-- Result row
-- ---------------------------------------------------------------------
SELECT
  'Monthly pass installed' AS status,
  (SELECT count(*) FROM public.parking_spaces WHERE monthly_enabled) AS spaces_with_monthly,
  (SELECT count(*) FROM public.bookings WHERE booking_type = 'monthly') AS monthly_bookings;
