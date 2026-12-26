ALTER TABLE public.parking_spaces
  ADD COLUMN IF NOT EXISTS heavy_vehicle_available integer NOT NULL DEFAULT 0;

CREATE OR REPLACE FUNCTION public.check_new_booking_rules(
  _user_id uuid, _booking_type text, _vehicle_type text, _vehicle_number text,
  _for_self boolean, _driver_name text, _driver_phone text
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  IF _vehicle_type NOT IN ('car', 'bike', 'lorry') THEN
    RAISE EXCEPTION 'Choose car, bike or lorry';
  END IF;
  IF _booking_type = 'monthly' AND _vehicle_type = 'lorry' THEN
    RAISE EXCEPTION 'Monthly passes are not available for lorries';
  END IF;
  IF NOT public.valid_vehicle_number(_vehicle_number) THEN
    RAISE EXCEPTION 'Enter a valid vehicle number, like TS 09 AB 1234';
  END IF;
  IF NOT COALESCE(_for_self, true) THEN
    IF length(trim(COALESCE(_driver_name, ''))) < 2 THEN
      RAISE EXCEPTION 'Enter the name of the person who will park';
    END IF;
    IF COALESCE(_driver_phone, '') !~ '^[+]91[6-9][0-9]{9}$' THEN
      RAISE EXCEPTION 'Enter a valid 10-digit mobile number for the person who will park';
    END IF;
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(_user_id::text, 0));
  IF EXISTS (
    SELECT 1 FROM public.bookings
    WHERE user_id = _user_id AND status IN ('pending', 'confirmed', 'active')
      AND COALESCE(for_self, true) = COALESCE(_for_self, true)
  ) THEN
    RAISE EXCEPTION 'You already have an open booking of this type. Finish or cancel it before requesting another.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.bookings
    WHERE vehicle_number = _vehicle_number AND status IN ('pending', 'confirmed', 'active')
  ) THEN
    RAISE EXCEPTION 'This vehicle (%) already has an open booking or pass', _vehicle_number;
  END IF;
END;
$function$;

CREATE OR REPLACE FUNCTION public.recount_space_slots(_space_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  _s public.parking_spaces%ROWTYPE;
  _open int; _car int; _bike int; _lorry int;
  _ccap int; _bcap int; _lcap int; _free int;
BEGIN
  SELECT * INTO _s FROM public.parking_spaces WHERE id = _space_id;
  IF _s.id IS NULL THEN RETURN; END IF;

  SELECT COALESCE(sum(COALESCE(vehicle_count, 1)), 0),
         COALESCE(sum(COALESCE(vehicle_count, 1)) FILTER (WHERE COALESCE(vehicle_type, 'car') = 'car'), 0),
         COALESCE(sum(COALESCE(vehicle_count, 1)) FILTER (WHERE vehicle_type = 'bike'), 0),
         COALESCE(sum(COALESCE(vehicle_count, 1)) FILTER (WHERE vehicle_type = 'lorry'), 0)
  INTO _open, _car, _bike, _lorry
  FROM public.bookings
  WHERE parking_space_id = _space_id AND status IN ('pending', 'confirmed', 'active');

  _ccap := COALESCE(_s.car_capacity, 0);
  _bcap := COALESCE(_s.bike_capacity, 0);
  _lcap := COALESCE(_s.heavy_vehicle_capacity, 0);
  IF _ccap = 0 AND _bcap = 0 AND _lcap = 0 THEN _ccap := COALESCE(_s.total_slots, 0); END IF;
  _free := GREATEST(COALESCE(_s.total_slots, 0) - _open, 0);

  UPDATE public.parking_spaces
  SET available_slots = _free,
      car_available = GREATEST(LEAST(_free, _ccap - _car), 0),
      bike_available = GREATEST(LEAST(_free, _bcap - _bike), 0),
      heavy_vehicle_available = GREATEST(LEAST(_free, _lcap - _lorry), 0)
  WHERE id = _space_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.book_parking(
  _parking_space_id uuid, _hours integer, _vehicle_type text,
  _vehicle_number text, _for_self boolean DEFAULT true,
  _driver_name text DEFAULT NULL::text, _driver_phone text DEFAULT NULL::text,
  _start_time timestamp with time zone DEFAULT now()
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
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

  _free := CASE
    WHEN _vehicle_type = 'bike' THEN COALESCE(_space.bike_available, _space.available_slots)
    WHEN _vehicle_type = 'lorry' THEN COALESCE(_space.heavy_vehicle_available, 0)
    ELSE COALESCE(_space.car_available, _space.available_slots)
  END;
  IF _free < 1 THEN
    RAISE EXCEPTION 'No free % slot right now', _vehicle_type;
  END IF;

  _rate := CASE
    WHEN _vehicle_type = 'bike' THEN COALESCE(NULLIF(_space.bike_rate, 0), round(_space.hourly_rate * 0.4))
    WHEN _vehicle_type = 'lorry' THEN COALESCE(NULLIF(_space.heavy_vehicle_rate, 0), _space.hourly_rate)
    ELSE COALESCE(NULLIF(_space.car_rate, 0), _space.hourly_rate)
  END;
  _amount := _rate * _hours;
  _fee := round(_amount * public.commission_percent() / 100, 2);

  INSERT INTO public.bookings (user_id, parking_space_id, start_time, end_time, hours, amount, platform_fee,
                               total_amount, status, vehicle_count, booking_type, vehicle_type, vehicle_number,
                               for_self, driver_name, driver_phone)
  VALUES (_user_id, _parking_space_id, _start_time, _start_time + (_hours * interval '1 hour'), _hours,
          _amount, _fee, _amount + _fee, 'pending', 1, 'hourly', _vehicle_type, _number,
          COALESCE(_for_self, true),
          CASE WHEN COALESCE(_for_self, true) THEN NULL ELSE trim(_driver_name) END,
          CASE WHEN COALESCE(_for_self, true) THEN NULL ELSE _driver_phone END)
  RETURNING id INTO _id;

  RETURN _id;
END;
$function$;