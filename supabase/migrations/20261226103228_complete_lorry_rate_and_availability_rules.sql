CREATE OR REPLACE FUNCTION public.listing_price_rules()
RETURNS trigger
LANGUAGE plpgsql SET search_path TO 'public'
AS $function$
DECLARE _has_monthly_price boolean;
BEGIN
  IF NEW.space_kind = 'commercial' THEN
    NEW.monthly_enabled := false;
    NEW.monthly_price := NULL;
    NEW.monthly_car_price := NULL;
    NEW.monthly_bike_price := NULL;
    NEW.hourly_rate := 0;
    NEW.car_rate := 0;
    NEW.bike_rate := 0;
    NEW.heavy_vehicle_rate := 0;
    NEW.parking_type := 'paid';
    RETURN NEW;
  END IF;

  _has_monthly_price :=
    (COALESCE(NEW.car_capacity,0) <= 0 OR COALESCE(NEW.monthly_car_price,0) > 0)
    AND (COALESCE(NEW.bike_capacity,0) <= 0 OR COALESCE(NEW.monthly_bike_price,0) > 0)
    AND (COALESCE(NEW.car_capacity,0) > 0 OR COALESCE(NEW.bike_capacity,0) > 0 OR COALESCE(NEW.monthly_car_price,0) > 0);

  IF NOT public.hourly_enabled() THEN
    IF COALESCE(NEW.monthly_enabled, false) AND NOT _has_monthly_price THEN
      NEW.monthly_enabled := false;
      NEW.monthly_price := NULL;
      NEW.monthly_car_price := NULL;
      NEW.monthly_bike_price := NULL;
    ELSIF COALESCE(NEW.monthly_enabled, false) AND NEW.parking_type = 'free' THEN
      NEW.parking_type := 'paid';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.parking_type = 'free' THEN
    NEW.hourly_rate := 0;
    NEW.car_rate := 0;
    NEW.bike_rate := 0;
    NEW.heavy_vehicle_rate := 0;
  END IF;

  IF COALESCE(NEW.monthly_enabled, false) AND NOT _has_monthly_price THEN
    NEW.monthly_enabled := false;
    NEW.monthly_price := NULL;
    NEW.monthly_car_price := NULL;
    NEW.monthly_bike_price := NULL;
  END IF;
  RETURN NEW;
END;
$function$;

UPDATE public.parking_spaces
SET heavy_vehicle_available = 0
WHERE COALESCE(heavy_vehicle_capacity, 0) = 0;

DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT id FROM public.parking_spaces LOOP
    PERFORM public.recount_space_slots(r.id);
  END LOOP;
END;
$$;