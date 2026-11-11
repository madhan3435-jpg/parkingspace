-- =====================================================================
-- Update 13: booking pass, close / open a space, extend a booking,
--            offer a price for a monthly pass
-- Run AFTER 20261112120000_vehicle_rules.sql. Safe to run more than once.
--
--   Booking pass   one pass per accepted booking, with both partners,
--                  vehicle number, booked time, check-in time and place.
--   Close a space  the space partner closes a space for days or months
--                  (or until they open it), and can keep it for one
--                  vehicle number. A closed space takes no new bookings.
--   Extension      the car partner asks for more time (hourly) or 30 more
--                  days (monthly). It counts only after the space partner
--                  approves.
--   Price offer    the car partner can offer a lower price for a monthly
--                  pass. The space partner accepts or declines.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. New columns and the extensions table
-- ---------------------------------------------------------------------
ALTER TABLE public.parking_spaces ADD COLUMN IF NOT EXISTS closed_from        timestamptz;
ALTER TABLE public.parking_spaces ADD COLUMN IF NOT EXISTS closed_until       timestamptz;  -- NULL = until opened again
ALTER TABLE public.parking_spaces ADD COLUMN IF NOT EXISTS closed_for_vehicle text;

-- The listing price when the car partner offered a different one
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS listed_amount numeric(10,2);

CREATE TABLE IF NOT EXISTS public.booking_extensions (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id    uuid NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  extra_minutes integer NOT NULL,
  amount        numeric(10,2) NOT NULL DEFAULT 0,   -- space partner's share (monthly only)
  platform_fee  numeric(10,2) NOT NULL DEFAULT 0,
  status        text NOT NULL DEFAULT 'pending',
  new_end_time  timestamptz,
  requested_at  timestamptz NOT NULL DEFAULT now(),
  decided_at    timestamptz,
  paid_at       timestamptz
);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'booking_extensions_status_check') THEN
    ALTER TABLE public.booking_extensions
      ADD CONSTRAINT booking_extensions_status_check
      CHECK (status IN ('pending', 'approved', 'declined', 'expired'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS booking_extensions_booking_idx ON public.booking_extensions (booking_id, requested_at DESC);

-- No direct access from the app: everything goes through the functions below
ALTER TABLE public.booking_extensions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.booking_extensions FROM anon, authenticated;


-- ---------------------------------------------------------------------
-- 2. Close / open a space
-- ---------------------------------------------------------------------
-- Is the space closed for this time and this vehicle?
CREATE OR REPLACE FUNCTION public.space_closed_between(
  _closed_from timestamptz, _closed_until timestamptz, _closed_for text,
  _from timestamptz, _to timestamptz, _vehicle text
)
RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
  SELECT _closed_from IS NOT NULL
     AND _to > _closed_from
     AND (_closed_until IS NULL OR _from < _closed_until)
     AND (_closed_for IS NULL OR _closed_for IS DISTINCT FROM _vehicle);
$$;

-- "This space is closed until 9 Dec."
CREATE OR REPLACE FUNCTION public.space_closed_message(_closed_until timestamptz, _closed_for text)
RETURNS text LANGUAGE sql STABLE AS $$
  SELECT 'This space is closed'
      || CASE WHEN _closed_until IS NULL THEN ' for now'
              ELSE ' until ' || to_char(_closed_until AT TIME ZONE 'Asia/Kolkata', 'FMDD Mon') END
      || CASE WHEN _closed_for IS NULL THEN '.' ELSE '. It is kept for one vehicle.' END;
$$;

-- _unit: 'days' | 'months' | 'open' (until the space partner opens it again)
CREATE OR REPLACE FUNCTION public.close_space(
  _space_id uuid,
  _from date DEFAULT NULL,
  _amount integer DEFAULT NULL,
  _unit text DEFAULT 'days',
  _vehicle_number text DEFAULT NULL
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _today date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
  _start date := COALESCE(_from, _today);
  _number text := NULLIF(public.normalize_vehicle_number(_vehicle_number), '');
  _closed_from timestamptz; _closed_until timestamptz; _open int;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.parking_spaces WHERE id = _space_id AND owner_id = auth.uid())
     AND NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Only the space partner can close this space';
  END IF;

  IF _start < _today THEN RAISE EXCEPTION 'Pick a date from today onwards'; END IF;
  IF _start > _today + 365 THEN RAISE EXCEPTION 'Pick a date within one year'; END IF;

  IF _unit = 'days' THEN
    IF _amount IS NULL OR _amount < 1 OR _amount > 365 THEN RAISE EXCEPTION 'Enter 1 to 365 days'; END IF;
    _closed_until := ((_start + _amount)::timestamp AT TIME ZONE 'Asia/Kolkata');
  ELSIF _unit = 'months' THEN
    IF _amount IS NULL OR _amount < 1 OR _amount > 24 THEN RAISE EXCEPTION 'Enter 1 to 24 months'; END IF;
    _closed_until := (((_start + make_interval(months => _amount))::date)::timestamp AT TIME ZONE 'Asia/Kolkata');
  ELSIF _unit = 'open' THEN
    _closed_until := NULL;
  ELSE
    RAISE EXCEPTION 'Choose days or months';
  END IF;

  IF _number IS NOT NULL AND NOT public.valid_vehicle_number(_number) THEN
    RAISE EXCEPTION 'Enter a valid vehicle number, like TS 09 AB 1234';
  END IF;

  _closed_from := CASE WHEN _start = _today THEN now()
                       ELSE (_start::timestamp AT TIME ZONE 'Asia/Kolkata') END;

  UPDATE public.parking_spaces
  SET closed_from = _closed_from, closed_until = _closed_until, closed_for_vehicle = _number
  WHERE id = _space_id;

  -- Bookings already accepted or waiting stay as they are
  SELECT count(*) INTO _open FROM public.bookings
  WHERE parking_space_id = _space_id AND status IN ('pending', 'confirmed', 'active');

  RETURN jsonb_build_object('closed_from', _closed_from, 'closed_until', _closed_until,
                            'closed_for_vehicle', _number, 'open_bookings', _open);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.close_space(uuid, date, integer, text, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.close_space(uuid, date, integer, text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.open_space(_space_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  UPDATE public.parking_spaces
  SET closed_from = NULL, closed_until = NULL, closed_for_vehicle = NULL
  WHERE id = _space_id
    AND (owner_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));
  IF NOT FOUND THEN RAISE EXCEPTION 'Only the space partner can open this space'; END IF;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.open_space(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.open_space(uuid) TO authenticated;


-- ---------------------------------------------------------------------
-- 3. Hourly booking: same as before, plus the closed check
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.book_parking(
  _parking_space_id uuid,
  _hours integer,
  _vehicle_type text,
  _vehicle_number text,
  _for_self boolean DEFAULT true,
  _driver_name text DEFAULT NULL,
  _driver_phone text DEFAULT NULL,
  _start_time timestamptz DEFAULT now()
)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _user_id uuid := auth.uid();
  _space RECORD;
  _number text := public.normalize_vehicle_number(_vehicle_number);
  _rate numeric; _amount numeric; _fee numeric; _free int; _id uuid;
BEGIN
  IF _user_id IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF EXISTS (SELECT 1 FROM public.profiles WHERE user_id = _user_id AND is_blocked) THEN
    RAISE EXCEPTION 'Your account is blocked. Please contact support.';
  END IF;
  IF _hours < 1 OR _hours > 24 THEN RAISE EXCEPTION 'Hours must be between 1 and 24'; END IF;
  IF _start_time < now() - interval '15 minutes' THEN RAISE EXCEPTION 'Start time is in the past'; END IF;
  IF _start_time > now() + interval '60 days' THEN RAISE EXCEPTION 'You can book up to 60 days ahead'; END IF;

  SELECT * INTO _space FROM public.parking_spaces
  WHERE id = _parking_space_id AND status = 'approved' AND is_available = true
  FOR UPDATE;
  IF _space IS NULL THEN RAISE EXCEPTION 'Parking space not found or unavailable'; END IF;
  IF _space.owner_id = _user_id THEN RAISE EXCEPTION 'You cannot book your own parking space'; END IF;

  IF public.space_closed_between(_space.closed_from, _space.closed_until, _space.closed_for_vehicle,
                                 _start_time, _start_time + (_hours * interval '1 hour'), _number) THEN
    RAISE EXCEPTION '%', public.space_closed_message(_space.closed_until, _space.closed_for_vehicle);
  END IF;

  PERFORM public.check_new_booking_rules(_user_id, 'hourly', _vehicle_type, _number,
                                         _for_self, _driver_name, _driver_phone);

  _free := CASE WHEN _vehicle_type = 'bike' THEN COALESCE(_space.bike_available, _space.available_slots)
                ELSE COALESCE(_space.car_available, _space.available_slots) END;
  IF _free < 1 THEN
    RAISE EXCEPTION 'No free % slot right now', CASE WHEN _vehicle_type = 'bike' THEN 'bike' ELSE 'car' END;
  END IF;

  _rate := CASE WHEN _vehicle_type = 'bike'
                THEN COALESCE(NULLIF(_space.bike_rate, 0), round(_space.hourly_rate * 0.4))
                ELSE COALESCE(NULLIF(_space.car_rate, 0), _space.hourly_rate) END;
  _amount := _rate * _hours;
  _fee    := round(_amount * public.commission_percent() / 100, 2);

  INSERT INTO public.bookings (user_id, parking_space_id, start_time, end_time, hours, amount, platform_fee,
                               total_amount, status, vehicle_count, booking_type, vehicle_type, vehicle_number,
                               for_self, driver_name, driver_phone)
  VALUES (_user_id, _parking_space_id, _start_time, _start_time + (_hours * interval '1 hour'), _hours,
          _amount, _fee, _amount + _fee, 'pending', 1, 'hourly', _vehicle_type, _number,
          COALESCE(_for_self, true),
          CASE WHEN COALESCE(_for_self, true) THEN NULL ELSE trim(_driver_name) END,
          CASE WHEN COALESCE(_for_self, true) THEN NULL ELSE _driver_phone END)
  RETURNING id INTO _id;

  RETURN _id;   -- free slots are recounted by the trigger
END;
$$;
REVOKE EXECUTE ON FUNCTION public.book_parking(uuid, integer, text, text, boolean, text, text, timestamptz) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.book_parking(uuid, integer, text, text, boolean, text, text, timestamptz) TO authenticated;


-- ---------------------------------------------------------------------
-- 4. Monthly pass: plus the closed check and an optional price offer
--    (the old 7-value version is removed so there is only one)
-- ---------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.book_monthly_pass(uuid, date, text, text, boolean, text, text);

CREATE OR REPLACE FUNCTION public.book_monthly_pass(
  _parking_space_id uuid,
  _start_date date,
  _vehicle_type text,
  _vehicle_number text,
  _for_self boolean DEFAULT true,
  _driver_name text DEFAULT NULL,
  _driver_phone text DEFAULT NULL,
  _offer_price numeric DEFAULT NULL
)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _user_id uuid := auth.uid();
  _today date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
  _number text := public.normalize_vehicle_number(_vehicle_number);
  _space RECORD; _start timestamptz; _amount numeric; _fee numeric; _free int; _id uuid;
  _listed numeric := NULL;
BEGIN
  IF _user_id IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF EXISTS (SELECT 1 FROM public.profiles WHERE user_id = _user_id AND is_blocked) THEN
    RAISE EXCEPTION 'Your account is blocked. Please contact support.';
  END IF;
  IF _start_date IS NULL OR _start_date < _today THEN RAISE EXCEPTION 'Pick a start date from today onwards'; END IF;
  IF _start_date > _today + 30 THEN RAISE EXCEPTION 'You can start a monthly pass up to 30 days ahead'; END IF;

  SELECT * INTO _space FROM public.parking_spaces
  WHERE id = _parking_space_id AND status = 'approved' AND is_available = true
  FOR UPDATE;
  IF _space IS NULL THEN RAISE EXCEPTION 'Parking space not found or unavailable'; END IF;
  IF _space.owner_id = _user_id THEN RAISE EXCEPTION 'You cannot book your own parking space'; END IF;
  IF NOT _space.monthly_enabled OR COALESCE(_space.monthly_price, 0) <= 0 THEN
    RAISE EXCEPTION 'This space does not offer a monthly pass';
  END IF;

  _start := CASE WHEN _start_date = _today THEN now()
                 ELSE (_start_date::timestamp AT TIME ZONE 'Asia/Kolkata') END;

  IF public.space_closed_between(_space.closed_from, _space.closed_until, _space.closed_for_vehicle,
                                 _start, _start + interval '30 days', _number) THEN
    RAISE EXCEPTION '%', public.space_closed_message(_space.closed_until, _space.closed_for_vehicle);
  END IF;

  PERFORM public.check_new_booking_rules(_user_id, 'monthly', _vehicle_type, _number,
                                         _for_self, _driver_name, _driver_phone);

  _free := CASE WHEN _vehicle_type = 'bike' THEN COALESCE(_space.bike_available, _space.available_slots)
                ELSE COALESCE(_space.car_available, _space.available_slots) END;
  IF _free < 1 THEN
    RAISE EXCEPTION 'No free % slot for a monthly pass', CASE WHEN _vehicle_type = 'bike' THEN 'bike' ELSE 'car' END;
  END IF;

  -- Price: the listed price, or the car partner's lower offer
  _amount := _space.monthly_price;
  IF _offer_price IS NOT NULL AND round(_offer_price) <> round(_space.monthly_price) THEN
    IF round(_offer_price) < 1 THEN RAISE EXCEPTION 'Enter the price you want to offer'; END IF;
    IF round(_offer_price) > _space.monthly_price THEN
      RAISE EXCEPTION 'Your offer is more than the price (₹%)', trim(to_char(_space.monthly_price, 'FM999999990'));
    END IF;
    _listed := _space.monthly_price;
    _amount := round(_offer_price);
  END IF;
  _fee := round(_amount * public.commission_percent() / 100, 2);

  INSERT INTO public.bookings (user_id, parking_space_id, start_time, end_time, hours, amount, platform_fee,
                               total_amount, status, vehicle_count, booking_type, vehicle_type, vehicle_number,
                               for_self, driver_name, driver_phone, listed_amount)
  VALUES (_user_id, _parking_space_id, _start, _start + interval '30 days', 720,
          _amount, _fee, _amount + _fee, 'pending', 1, 'monthly', _vehicle_type, _number,
          COALESCE(_for_self, true),
          CASE WHEN COALESCE(_for_self, true) THEN NULL ELSE trim(_driver_name) END,
          CASE WHEN COALESCE(_for_self, true) THEN NULL ELSE _driver_phone END,
          _listed)
  RETURNING id INTO _id;

  RETURN _id;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.book_monthly_pass(uuid, date, text, text, boolean, text, text, numeric) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.book_monthly_pass(uuid, date, text, text, boolean, text, text, numeric) TO authenticated;

-- The space partner's alert says when it is an offer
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
    CASE WHEN NEW.booking_type = 'monthly' AND NEW.listed_amount IS NOT NULL
      THEN 'Someone offers ₹' || trim(to_char(NEW.amount, 'FM999999990')) || ' for a monthly pass at '
           || COALESCE(_name, 'your space') || ' (your price is ₹' || trim(to_char(NEW.listed_amount, 'FM999999990')) || ')'
      WHEN NEW.booking_type = 'monthly'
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
-- 5. Booking guard: the listed price can't be changed from the app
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
        RAISE EXCEPTION 'This monthly pass has started. It ends by itself when its days are over.';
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
  NEW.vehicle_type     := OLD.vehicle_type;
  NEW.vehicle_number   := OLD.vehicle_number;
  NEW.for_self         := OLD.for_self;
  NEW.driver_name      := OLD.driver_name;
  NEW.driver_phone     := OLD.driver_phone;
  NEW.listed_amount    := OLD.listed_amount;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.guard_booking_changes() FROM public, anon, authenticated;


-- ---------------------------------------------------------------------
-- 6. Extensions
--    hourly : more time in 30-minute steps. Nothing to pay now; the bill
--             is still worked out from the in time and out time.
--    monthly: 30 more days at the same price, paid to the space partner.
-- ---------------------------------------------------------------------
-- Tell one person, in the app and as a push (a failed push never blocks)
CREATE OR REPLACE FUNCTION public.tell_user(_user_id uuid, _type text, _title text, _message text, _path text, _data jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.notifications (user_id, type, title, message, data)
  VALUES (_user_id, _type, _title, _message, COALESCE(_data, '{}'::jsonb));
  BEGIN
    PERFORM public.push_send(_user_id, _title, _message, _path);
  EXCEPTION WHEN others THEN NULL;
  END;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.tell_user(uuid, text, text, text, text, jsonb) FROM public, anon, authenticated;

-- "30 min", "1 hour", "1 h 30 min", "30 days"
CREATE OR REPLACE FUNCTION public.extension_label(_minutes integer)
RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE
    WHEN _minutes >= 1440 THEN (_minutes / 1440) || ' days'
    WHEN _minutes % 60 = 0 THEN (_minutes / 60) || CASE WHEN _minutes = 60 THEN ' hour' ELSE ' hours' END
    WHEN _minutes < 60 THEN _minutes || ' min'
    ELSE (_minutes / 60) || ' h ' || (_minutes % 60) || ' min' END;
$$;

-- Car partner asks. _minutes is used for hourly bookings only.
CREATE OR REPLACE FUNCTION public.request_extension(_booking_id uuid, _minutes integer DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _b public.bookings%ROWTYPE;
  _owner uuid; _space_name text;
  _mins int; _amount numeric := 0; _fee numeric := 0; _id uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;

  SELECT * INTO _b FROM public.bookings WHERE id = _booking_id FOR UPDATE;
  IF _b.id IS NULL OR _b.user_id <> auth.uid() THEN RAISE EXCEPTION 'Booking not found'; END IF;

  IF EXISTS (SELECT 1 FROM public.booking_extensions WHERE booking_id = _booking_id AND status = 'pending') THEN
    RAISE EXCEPTION 'You have already asked. Please wait for the space partner to answer.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.booking_extensions
             WHERE booking_id = _booking_id AND status = 'approved' AND amount + platform_fee > 0 AND paid_at IS NULL) THEN
    RAISE EXCEPTION 'Please pay for the last extension first.';
  END IF;

  IF _b.booking_type = 'monthly' THEN
    IF _b.status <> 'active' THEN RAISE EXCEPTION 'You can extend a monthly pass once it has started'; END IF;
    IF _b.paid_at IS NULL THEN RAISE EXCEPTION 'Please pay for this month first'; END IF;
    _mins := 30 * 24 * 60;
    -- Same price as the pass: the first extension uses the pass price, later ones reuse it
    SELECT e.amount, e.platform_fee INTO _amount, _fee
    FROM public.booking_extensions e
    WHERE e.booking_id = _booking_id AND e.status = 'approved'
    ORDER BY e.requested_at LIMIT 1;
    IF NOT FOUND THEN
      _amount := _b.amount;
      _fee    := COALESCE(_b.platform_fee, 0);
    END IF;
  ELSE
    IF _b.status NOT IN ('confirmed', 'active') THEN
      RAISE EXCEPTION 'You can ask for more time once the booking is accepted';
    END IF;
    IF _minutes IS NULL OR _minutes < 30 OR _minutes > 720 OR _minutes % 30 <> 0 THEN
      RAISE EXCEPTION 'Choose how much more time you need';
    END IF;
    _mins := _minutes;
  END IF;

  INSERT INTO public.booking_extensions (booking_id, extra_minutes, amount, platform_fee)
  VALUES (_booking_id, _mins, _amount, _fee)
  RETURNING id INTO _id;

  SELECT ps.owner_id, ps.name INTO _owner, _space_name
  FROM public.parking_spaces ps WHERE ps.id = _b.parking_space_id;

  PERFORM public.tell_user(
    _owner, 'extension_request', 'Extension request',
    CASE WHEN _b.booking_type = 'monthly'
      THEN 'A car partner asks for 30 more days on the monthly pass at ' || COALESCE(_space_name, 'your space')
      ELSE 'A car partner asks for ' || public.extension_label(_mins) || ' more at ' || COALESCE(_space_name, 'your space') END,
    '/owner/dashboard',
    jsonb_build_object('booking_id', _booking_id, 'extension_id', _id));

  RETURN jsonb_build_object('ok', true, 'id', _id);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.request_extension(uuid, integer) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.request_extension(uuid, integer) TO authenticated;

-- Space partner approves or declines
CREATE OR REPLACE FUNCTION public.answer_extension(_extension_id uuid, _approve boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _e public.booking_extensions%ROWTYPE;
  _b public.bookings%ROWTYPE;
  _space_name text; _new_end timestamptz;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;

  SELECT * INTO _e FROM public.booking_extensions WHERE id = _extension_id FOR UPDATE;
  IF _e.id IS NULL THEN RAISE EXCEPTION 'Request not found'; END IF;
  SELECT * INTO _b FROM public.bookings WHERE id = _e.booking_id FOR UPDATE;

  SELECT ps.name INTO _space_name FROM public.parking_spaces ps
  WHERE ps.id = _b.parking_space_id
    AND (ps.owner_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));
  IF NOT FOUND THEN RAISE EXCEPTION 'Only the space partner can answer this request'; END IF;

  IF _e.status <> 'pending' THEN RAISE EXCEPTION 'This request was already answered'; END IF;

  IF NOT _approve THEN
    UPDATE public.booking_extensions SET status = 'declined', decided_at = now() WHERE id = _extension_id;
    PERFORM public.tell_user(_b.user_id, 'extension_answer', 'Extension declined',
      'The space partner at ' || COALESCE(_space_name, 'the space') || ' could not give you more time.',
      '/bookings', jsonb_build_object('booking_id', _b.id, 'extension_id', _extension_id));
    RETURN jsonb_build_object('ok', true, 'status', 'declined');
  END IF;

  IF _b.status NOT IN ('confirmed', 'active') THEN
    UPDATE public.booking_extensions SET status = 'expired', decided_at = now() WHERE id = _extension_id;
    RETURN jsonb_build_object('ok', false, 'message', 'This booking has already ended.');
  END IF;

  -- If the booked time is already over, the extra time counts from now
  _new_end := CASE WHEN _b.booking_type = 'monthly' THEN _b.end_time
                   ELSE GREATEST(_b.end_time, now()) END
              + (_e.extra_minutes * interval '1 minute');

  UPDATE public.bookings SET end_time = _new_end WHERE id = _b.id;
  UPDATE public.booking_extensions
  SET status = 'approved', decided_at = now(), new_end_time = _new_end
  WHERE id = _extension_id;

  PERFORM public.tell_user(_b.user_id, 'extension_answer', 'Extension approved',
    CASE WHEN _b.booking_type = 'monthly'
      THEN 'Your monthly pass at ' || COALESCE(_space_name, 'the space') || ' now runs till '
           || to_char(_new_end AT TIME ZONE 'Asia/Kolkata', 'FMDD Mon') || '. Pay ₹'
           || trim(to_char(_e.amount + _e.platform_fee, 'FM999999990')) || ' to the space partner.'
      ELSE 'You can park at ' || COALESCE(_space_name, 'the space') || ' till '
           || to_char(_new_end AT TIME ZONE 'Asia/Kolkata', 'FMHH12:MI am') || '.' END,
    '/bookings', jsonb_build_object('booking_id', _b.id, 'extension_id', _extension_id));

  RETURN jsonb_build_object('ok', true, 'status', 'approved', 'new_end_time', _new_end);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.answer_extension(uuid, boolean) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.answer_extension(uuid, boolean) TO authenticated;

-- "Got the money" for a monthly extension: it is added to the pass total,
-- so earnings and admin turnover count it only once it is collected
CREATE OR REPLACE FUNCTION public.extension_mark_paid(_extension_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _e public.booking_extensions%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;

  SELECT e.* INTO _e
  FROM public.booking_extensions e
  JOIN public.bookings b ON b.id = e.booking_id
  JOIN public.parking_spaces ps ON ps.id = b.parking_space_id
  WHERE e.id = _extension_id
    AND e.status = 'approved' AND e.paid_at IS NULL
    AND e.amount + e.platform_fee > 0
    AND (ps.owner_id = auth.uid() OR public.has_role(auth.uid(), 'admin'))
  FOR UPDATE OF e;
  IF _e.id IS NULL THEN RAISE EXCEPTION 'Couldn''t mark this extension as paid'; END IF;

  UPDATE public.booking_extensions SET paid_at = now() WHERE id = _extension_id;
  UPDATE public.bookings
  SET amount       = amount + _e.amount,
      platform_fee = COALESCE(platform_fee, 0) + _e.platform_fee,
      total_amount = total_amount + _e.amount + _e.platform_fee
  WHERE id = _e.booking_id;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.extension_mark_paid(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.extension_mark_paid(uuid) TO authenticated;

-- The latest extension of each of my bookings (as car partner or space partner)
CREATE OR REPLACE FUNCTION public.get_my_extensions()
RETURNS TABLE (id uuid, booking_id uuid, extra_minutes integer, total numeric, status text,
               new_end_time timestamptz, requested_at timestamptz, decided_at timestamptz, paid_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT DISTINCT ON (e.booking_id)
         e.id, e.booking_id, e.extra_minutes, e.amount + e.platform_fee, e.status,
         e.new_end_time, e.requested_at, e.decided_at, e.paid_at
  FROM public.booking_extensions e
  JOIN public.bookings b ON b.id = e.booking_id
  JOIN public.parking_spaces ps ON ps.id = b.parking_space_id
  WHERE (b.user_id = auth.uid() OR ps.owner_id = auth.uid())
    AND e.requested_at > now() - interval '180 days'
  ORDER BY e.booking_id, e.requested_at DESC;
$$;
REVOKE EXECUTE ON FUNCTION public.get_my_extensions() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_my_extensions() TO authenticated;


-- ---------------------------------------------------------------------
-- 7. Auto-tidy: same rules as before, plus requests on bookings that
--    have ended are closed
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

  UPDATE public.booking_extensions e SET status = 'expired', decided_at = now()
  FROM public.bookings b
  WHERE b.id = e.booking_id AND e.status = 'pending' AND b.status IN ('completed', 'cancelled');

  RETURN _a + _b + _c + _d + _e + _f;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.finish_expired_bookings() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.finish_expired_bookings() TO authenticated;


-- ---------------------------------------------------------------------
-- 8. Booking pass: everything both partners need, in one read.
--    Only the car partner, the space partner or an admin can open it,
--    and only once the booking is accepted.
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
    'space_partner_name', (SELECT NULLIF(trim(p.full_name), '') FROM public.profiles p WHERE p.user_id = _s.owner_id),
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
  'Update 13 installed' AS status,
  (SELECT count(*) FROM public.parking_spaces WHERE closed_from IS NOT NULL) AS closed_spaces,
  (SELECT count(*) FROM public.booking_extensions) AS extension_requests;
