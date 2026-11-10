-- =====================================================================
-- Update 11: vehicle number, who is parking, 1 car + 1 bike per person,
--            separate free counts for cars and bikes
-- Safe to run more than once.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. New columns
-- ---------------------------------------------------------------------
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS vehicle_type   text;
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS vehicle_number text;
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS for_self       boolean NOT NULL DEFAULT true;
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS driver_name    text;
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS driver_phone   text;

UPDATE public.bookings SET vehicle_type = 'car' WHERE vehicle_type IS NULL;   -- old bookings
ALTER TABLE public.bookings ALTER COLUMN vehicle_type SET DEFAULT 'car';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'bookings_vehicle_type_check') THEN
    ALTER TABLE public.bookings
      ADD CONSTRAINT bookings_vehicle_type_check CHECK (vehicle_type IN ('car', 'bike'));
  END IF;
END $$;

ALTER TABLE public.parking_spaces ADD COLUMN IF NOT EXISTS car_available  integer;
ALTER TABLE public.parking_spaces ADD COLUMN IF NOT EXISTS bike_available integer;


-- ---------------------------------------------------------------------
-- 2. Vehicle number helpers: "ts 09 ab-1234" → "TS09AB1234"
--    Accepts normal plates (TS09AB1234, KA5M1234) and BH series (22BH1234AA)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.normalize_vehicle_number(_n text)
RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT upper(regexp_replace(COALESCE(_n, ''), '[^A-Za-z0-9]', '', 'g'));
$$;

CREATE OR REPLACE FUNCTION public.valid_vehicle_number(_n text)
RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
  SELECT _n ~ '^[A-Z]{2}[0-9]{1,2}[A-Z]{0,3}[0-9]{4}$'
      OR _n ~ '^[0-9]{2}BH[0-9]{4}[A-Z]{1,2}$';
$$;


-- ---------------------------------------------------------------------
-- 3. Free slots are worked out from open bookings (no more +1 / -1 counting)
--    available_slots = all free slots; car_available / bike_available per type
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.recount_space_slots(_space_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _s public.parking_spaces%ROWTYPE;
  _open int; _car int; _bike int; _ccap int; _bcap int; _free int;
BEGIN
  SELECT * INTO _s FROM public.parking_spaces WHERE id = _space_id;
  IF _s.id IS NULL THEN RETURN; END IF;

  SELECT COALESCE(sum(COALESCE(vehicle_count, 1)), 0),
         COALESCE(sum(COALESCE(vehicle_count, 1)) FILTER (WHERE COALESCE(vehicle_type, 'car') = 'car'), 0),
         COALESCE(sum(COALESCE(vehicle_count, 1)) FILTER (WHERE vehicle_type = 'bike'), 0)
  INTO _open, _car, _bike
  FROM public.bookings
  WHERE parking_space_id = _space_id AND status IN ('pending', 'confirmed', 'active');

  _ccap := COALESCE(_s.car_capacity, 0);
  _bcap := COALESCE(_s.bike_capacity, 0);
  IF _ccap = 0 AND _bcap = 0 THEN _ccap := COALESCE(_s.total_slots, 0); END IF;
  _free := GREATEST(COALESCE(_s.total_slots, 0) - _open, 0);

  UPDATE public.parking_spaces
  SET available_slots = _free,
      car_available   = GREATEST(LEAST(_free, _ccap - _car), 0),
      bike_available  = GREATEST(LEAST(_free, _bcap - _bike), 0)
  WHERE id = _space_id;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.recount_space_slots(uuid) FROM public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.recount_on_booking_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP IN ('INSERT', 'UPDATE') THEN
    PERFORM public.recount_space_slots(NEW.parking_space_id);
  END IF;
  IF TG_OP = 'DELETE' OR (TG_OP = 'UPDATE' AND OLD.parking_space_id IS DISTINCT FROM NEW.parking_space_id) THEN
    PERFORM public.recount_space_slots(OLD.parking_space_id);
  END IF;
  RETURN NULL;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.recount_on_booking_change() FROM public, anon, authenticated;

-- The old +1 trigger is replaced by the recount
DROP TRIGGER IF EXISTS on_booking_end_restore_slots ON public.bookings;
DROP TRIGGER IF EXISTS recount_slots_on_booking ON public.bookings;
CREATE TRIGGER recount_slots_on_booking
  AFTER INSERT OR UPDATE OF status, vehicle_type, vehicle_count OR DELETE ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.recount_on_booking_change();

-- When a listing is created or its slots change
CREATE OR REPLACE FUNCTION public.recount_on_space_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.recount_space_slots(NEW.id);
  RETURN NULL;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.recount_on_space_change() FROM public, anon, authenticated;

DROP TRIGGER IF EXISTS recount_slots_on_space ON public.parking_spaces;
CREATE TRIGGER recount_slots_on_space
  AFTER INSERT OR UPDATE OF total_slots, car_capacity, bike_capacity ON public.parking_spaces
  FOR EACH ROW EXECUTE FUNCTION public.recount_on_space_change();

-- Fix every listing's counts now
DO $$
DECLARE _id uuid;
BEGIN
  FOR _id IN SELECT id FROM public.parking_spaces LOOP
    PERFORM public.recount_space_slots(_id);
  END LOOP;
END $$;


-- ---------------------------------------------------------------------
-- 4. Shared checks for every new booking
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.check_new_booking_rules(
  _user_id uuid, _booking_type text, _vehicle_type text, _vehicle_number text,
  _for_self boolean, _driver_name text, _driver_phone text
)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _label text := CASE _vehicle_type WHEN 'bike' THEN 'bike' ELSE 'car' END;
BEGIN
  IF _vehicle_type NOT IN ('car', 'bike') THEN RAISE EXCEPTION 'Choose car or bike'; END IF;

  IF NOT public.valid_vehicle_number(_vehicle_number) THEN
    RAISE EXCEPTION 'Enter a valid vehicle number, like TS 09 AB 1234';
  END IF;

  IF NOT COALESCE(_for_self, true) THEN
    IF length(trim(COALESCE(_driver_name, ''))) < 2 THEN
      RAISE EXCEPTION 'Enter the name of the person who will park';
    END IF;
    IF COALESCE(_driver_phone, '') !~ '^\+91[6-9][0-9]{9}$' THEN
      RAISE EXCEPTION 'Enter a valid 10-digit mobile number for the person who will park';
    END IF;
  END IF;

  -- One account: at most 1 car and 1 bike open at a time (hourly and monthly counted separately)
  IF EXISTS (SELECT 1 FROM public.bookings
             WHERE user_id = _user_id AND booking_type = _booking_type
               AND COALESCE(vehicle_type, 'car') = _vehicle_type
               AND status IN ('pending', 'confirmed', 'active')) THEN
    RAISE EXCEPTION '%', CASE WHEN _booking_type = 'monthly'
      THEN 'You already have a monthly pass for a ' || _label || '. You can have one car and one bike pass at a time.'
      ELSE 'You already have a ' || _label || ' booking. Finish or cancel it first. You can have one car and one bike booking at a time.' END;
  END IF;

  -- The same vehicle can't have two open bookings
  IF EXISTS (SELECT 1 FROM public.bookings
             WHERE vehicle_number = _vehicle_number AND booking_type = _booking_type
               AND status IN ('pending', 'confirmed', 'active')) THEN
    RAISE EXCEPTION 'This vehicle (%) already has an open %', _vehicle_number,
      CASE WHEN _booking_type = 'monthly' THEN 'monthly pass' ELSE 'booking' END;
  END IF;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.check_new_booking_rules(uuid, text, text, text, boolean, text, text) FROM public, anon, authenticated;


-- ---------------------------------------------------------------------
-- 5. Hourly booking (replaces create_booking)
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
-- 6. Monthly pass (replaces create_monthly_booking)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.book_monthly_pass(
  _parking_space_id uuid,
  _start_date date,
  _vehicle_type text,
  _vehicle_number text,
  _for_self boolean DEFAULT true,
  _driver_name text DEFAULT NULL,
  _driver_phone text DEFAULT NULL
)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _user_id uuid := auth.uid();
  _today date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
  _number text := public.normalize_vehicle_number(_vehicle_number);
  _space RECORD; _start timestamptz; _amount numeric; _fee numeric; _free int; _id uuid;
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

  PERFORM public.check_new_booking_rules(_user_id, 'monthly', _vehicle_type, _number,
                                         _for_self, _driver_name, _driver_phone);

  _free := CASE WHEN _vehicle_type = 'bike' THEN COALESCE(_space.bike_available, _space.available_slots)
                ELSE COALESCE(_space.car_available, _space.available_slots) END;
  IF _free < 1 THEN
    RAISE EXCEPTION 'No free % slot for a monthly pass', CASE WHEN _vehicle_type = 'bike' THEN 'bike' ELSE 'car' END;
  END IF;

  _start  := CASE WHEN _start_date = _today THEN now()
                  ELSE (_start_date::timestamp AT TIME ZONE 'Asia/Kolkata') END;
  _amount := _space.monthly_price;
  _fee    := round(_amount * public.commission_percent() / 100, 2);

  INSERT INTO public.bookings (user_id, parking_space_id, start_time, end_time, hours, amount, platform_fee,
                               total_amount, status, vehicle_count, booking_type, vehicle_type, vehicle_number,
                               for_self, driver_name, driver_phone)
  VALUES (_user_id, _parking_space_id, _start, _start + interval '30 days', 720,
          _amount, _fee, _amount + _fee, 'pending', 1, 'monthly', _vehicle_type, _number,
          COALESCE(_for_self, true),
          CASE WHEN COALESCE(_for_self, true) THEN NULL ELSE trim(_driver_name) END,
          CASE WHEN COALESCE(_for_self, true) THEN NULL ELSE _driver_phone END)
  RETURNING id INTO _id;

  RETURN _id;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.book_monthly_pass(uuid, date, text, text, boolean, text, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.book_monthly_pass(uuid, date, text, text, boolean, text, text) TO authenticated;


-- ---------------------------------------------------------------------
-- 7. The old booking functions now ask people to refresh
--    (the new screens use book_parking / book_monthly_pass)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_booking(
  _parking_space_id uuid, _hours integer, _vehicle_type text DEFAULT 'car',
  _vehicle_count integer DEFAULT 1, _start_time timestamptz DEFAULT now()
)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  RAISE EXCEPTION 'The app was updated. Please refresh the page and book again.';
END;
$$;

CREATE OR REPLACE FUNCTION public.create_monthly_booking(_parking_space_id uuid, _start_date date)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  RAISE EXCEPTION 'The app was updated. Please refresh the page and book again.';
END;
$$;


-- ---------------------------------------------------------------------
-- 8. Booking guard: the new details can't be changed from the app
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
  NEW.vehicle_type     := OLD.vehicle_type;
  NEW.vehicle_number   := OLD.vehicle_number;
  NEW.for_self         := OLD.for_self;
  NEW.driver_name      := OLD.driver_name;
  NEW.driver_phone     := OLD.driver_phone;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.guard_booking_changes() FROM public, anon, authenticated;


-- ---------------------------------------------------------------------
-- Result row
-- ---------------------------------------------------------------------
SELECT
  'Vehicle rules installed' AS status,
  (SELECT count(*) FROM public.parking_spaces) AS spaces_recounted,
  (SELECT count(*) FROM public.bookings WHERE status IN ('pending', 'confirmed', 'active')) AS open_bookings;
