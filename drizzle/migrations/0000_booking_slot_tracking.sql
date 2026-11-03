ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS vehicle_count integer NOT NULL DEFAULT 1;

CREATE OR REPLACE FUNCTION public.create_booking(_parking_space_id uuid, _hours integer, _vehicle_type text DEFAULT 'car'::text, _vehicle_count integer DEFAULT 1, _start_time timestamp with time zone DEFAULT now())
 RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  _user_id uuid; _rate numeric; _amount numeric; _platform_fee numeric := 0;
  _total_amount numeric; _end_time timestamptz; _booking_id uuid; _space RECORD;
BEGIN
  _user_id := auth.uid();
  IF _user_id IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF _hours < 1 OR _hours > 24 THEN RAISE EXCEPTION 'Hours must be between 1 and 24'; END IF;
  IF _vehicle_count < 1 OR _vehicle_count > 5 THEN RAISE EXCEPTION 'Vehicle count must be between 1 and 5'; END IF;
  IF _vehicle_type NOT IN ('car', 'bike', 'heavy') THEN RAISE EXCEPTION 'Invalid vehicle type'; END IF;

  SELECT * INTO _space FROM public.parking_spaces
  WHERE id = _parking_space_id AND status = 'approved' AND is_available = true
  FOR UPDATE;
  IF _space IS NULL THEN RAISE EXCEPTION 'Parking space not found or unavailable'; END IF;
  IF _space.available_slots < _vehicle_count THEN
    RAISE EXCEPTION 'Not enough free slots left. Only % available.', GREATEST(_space.available_slots, 0);
  END IF;

  CASE _vehicle_type
    WHEN 'car' THEN _rate := COALESCE(_space.car_rate, _space.hourly_rate);
    WHEN 'bike' THEN _rate := COALESCE(_space.bike_rate, round(_space.hourly_rate * 0.4));
    WHEN 'heavy' THEN _rate := COALESCE(_space.heavy_vehicle_rate, round(_space.hourly_rate * 2));
  END CASE;

  _amount := _vehicle_count * _rate * _hours;
  _total_amount := _amount + _platform_fee;
  _end_time := _start_time + (_hours * interval '1 hour');

  INSERT INTO public.bookings (user_id, parking_space_id, start_time, end_time, hours, amount, platform_fee, total_amount, status, vehicle_count)
  VALUES (_user_id, _parking_space_id, _start_time, _end_time, _hours, _amount, _platform_fee, _total_amount, 'pending', _vehicle_count)
  RETURNING id INTO _booking_id;

  UPDATE public.parking_spaces SET available_slots = available_slots - _vehicle_count WHERE id = _parking_space_id;

  RETURN _booking_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.restore_slots_on_booking_end()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF OLD.status IN ('pending','confirmed','active') AND NEW.status IN ('cancelled','completed') THEN
      UPDATE public.parking_spaces
      SET available_slots = LEAST(total_slots, available_slots + COALESCE(NEW.vehicle_count,1))
      WHERE id = NEW.parking_space_id;
    END IF;
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    IF OLD.status IN ('pending','confirmed','active') THEN
      UPDATE public.parking_spaces
      SET available_slots = LEAST(total_slots, available_slots + COALESCE(OLD.vehicle_count,1))
      WHERE id = OLD.parking_space_id;
    END IF;
    RETURN OLD;
  END IF;
  RETURN NULL;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.restore_slots_on_booking_end() FROM public, anon, authenticated;

DROP TRIGGER IF EXISTS on_booking_end_restore_slots ON public.bookings;
CREATE TRIGGER on_booking_end_restore_slots
AFTER UPDATE OF status OR DELETE ON public.bookings
FOR EACH ROW EXECUTE FUNCTION public.restore_slots_on_booking_end();