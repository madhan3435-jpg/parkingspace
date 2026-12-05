-- Separate 30-day parking prices for cars and bikes.
-- Existing shared monthly prices are copied to every vehicle type the space accepts.

ALTER TABLE public.parking_spaces
  ADD COLUMN IF NOT EXISTS monthly_car_price numeric(10,2),
  ADD COLUMN IF NOT EXISTS monthly_bike_price numeric(10,2);

UPDATE public.parking_spaces
SET monthly_car_price = CASE
      WHEN COALESCE(car_capacity,0) > 0 OR COALESCE(bike_capacity,0) = 0 THEN COALESCE(monthly_car_price, monthly_price)
      ELSE monthly_car_price END,
    monthly_bike_price = CASE
      WHEN COALESCE(bike_capacity,0) > 0 THEN COALESCE(monthly_bike_price, monthly_price)
      ELSE monthly_bike_price END
WHERE monthly_enabled;

CREATE OR REPLACE FUNCTION public.listing_price_rules()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE _has_monthly_price boolean;
BEGIN
  _has_monthly_price :=
    (COALESCE(NEW.car_capacity,0) <= 0 OR COALESCE(NEW.monthly_car_price,0) > 0)
    AND (COALESCE(NEW.bike_capacity,0) <= 0 OR COALESCE(NEW.monthly_bike_price,0) > 0)
    AND (COALESCE(NEW.car_capacity,0) > 0 OR COALESCE(NEW.bike_capacity,0) > 0 OR COALESCE(NEW.monthly_car_price,0) > 0);

  IF NOT public.hourly_enabled() THEN
    IF TG_OP = 'INSERT' AND NOT public.has_role(auth.uid(), 'admin')
       AND (NOT COALESCE(NEW.monthly_enabled, false) OR NOT _has_monthly_price) THEN
      RAISE EXCEPTION 'Please set a monthly price for each vehicle you accept';
    END IF;
    IF COALESCE(NEW.monthly_enabled, false) AND NEW.parking_type = 'free' THEN
      NEW.parking_type := 'paid';
    END IF;
    NEW.monthly_price := COALESCE(NULLIF(NEW.monthly_car_price,0), NULLIF(NEW.monthly_bike_price,0), NEW.monthly_price);
    RETURN NEW;
  END IF;
  IF NEW.parking_type = 'free' THEN
    NEW.hourly_rate := 0; NEW.car_rate := 0; NEW.bike_rate := 0;
  ELSIF TG_OP = 'INSERT' AND NOT public.has_role(auth.uid(), 'admin')
        AND COALESCE(NEW.car_rate,0) = 0 AND COALESCE(NEW.bike_rate,0) = 0 AND COALESCE(NEW.hourly_rate,0) = 0 THEN
    RAISE EXCEPTION 'Please set a price per hour, or choose Free';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.listing_monthly_rules()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE _has_price boolean;
BEGIN
  IF NEW.monthly_enabled THEN
    IF NEW.parking_type = 'free' THEN
      IF public.hourly_enabled() THEN RAISE EXCEPTION 'Monthly passes are for paid spaces'; END IF;
      NEW.parking_type := 'paid';
    END IF;
    _has_price :=
      (COALESCE(NEW.car_capacity,0) <= 0 OR COALESCE(NEW.monthly_car_price,0) > 0)
      AND (COALESCE(NEW.bike_capacity,0) <= 0 OR COALESCE(NEW.monthly_bike_price,0) > 0)
      AND (COALESCE(NEW.car_capacity,0) > 0 OR COALESCE(NEW.bike_capacity,0) > 0 OR COALESCE(NEW.monthly_car_price,0) > 0);
    IF NOT _has_price THEN RAISE EXCEPTION 'Please set a separate monthly price for every vehicle you accept'; END IF;
    NEW.monthly_price := COALESCE(NULLIF(NEW.monthly_car_price,0), NULLIF(NEW.monthly_bike_price,0), NEW.monthly_price);
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.space_is_listed(ps public.parking_spaces)
RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT ps.status = 'approved' AND ps.is_available AND ps.deleted_at IS NULL
     AND ps.monthly_enabled
     AND (COALESCE(ps.car_capacity,0) <= 0 OR COALESCE(ps.monthly_car_price,0) > 0)
     AND (COALESCE(ps.bike_capacity,0) <= 0 OR COALESCE(ps.monthly_bike_price,0) > 0)
     AND (COALESCE(ps.car_capacity,0) > 0 OR COALESCE(ps.bike_capacity,0) > 0 OR COALESCE(ps.monthly_car_price,0) > 0)
     AND (ps.closed_from IS NULL OR ps.closed_from > now() OR ps.closed_until <= now());
$$;

CREATE OR REPLACE FUNCTION public.book_monthly_pass(
  _parking_space_id uuid, _start_date date, _vehicle_type text, _vehicle_number text,
  _for_self boolean DEFAULT true, _driver_name text DEFAULT NULL, _driver_phone text DEFAULT NULL,
  _offer_price numeric DEFAULT NULL
)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _user_id uuid := auth.uid();
  _today date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
  _number text := public.normalize_vehicle_number(_vehicle_number);
  _space RECORD; _start timestamptz; _amount numeric; _fee numeric; _free int; _id uuid;
  _listed numeric := NULL; _base_price numeric;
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

  _base_price := CASE WHEN _vehicle_type = 'bike' THEN _space.monthly_bike_price ELSE _space.monthly_car_price END;
  IF NOT _space.monthly_enabled OR COALESCE(_base_price,0) <= 0 THEN
    RAISE EXCEPTION 'This space does not offer a monthly pass for a %', _vehicle_type;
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
  IF _free < 1 THEN RAISE EXCEPTION 'No free % slot for a monthly pass', _vehicle_type; END IF;

  _amount := _base_price;
  IF _offer_price IS NOT NULL AND round(_offer_price) <> round(_base_price) THEN
    IF round(_offer_price) < 1 THEN RAISE EXCEPTION 'Enter the price you want to offer'; END IF;
    IF round(_offer_price) > _base_price THEN
      RAISE EXCEPTION 'Your offer is more than the price (₹%)', trim(to_char(_base_price, 'FM999999990'));
    END IF;
    _listed := _base_price;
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
          CASE WHEN COALESCE(_for_self, true) THEN NULL ELSE _driver_phone END, _listed)
  RETURNING id INTO _id;
  RETURN _id;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.book_monthly_pass(uuid,date,text,text,boolean,text,text,numeric) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.book_monthly_pass(uuid,date,text,text,boolean,text,text,numeric) TO authenticated;
