-- Residential and commercial private-space listing rules.
-- Residential providers may choose whether to offer a monthly pass.
-- Commercial listings are location/contact listings and are never bookable.

CREATE OR REPLACE FUNCTION public.listing_price_rules()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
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
    NEW.parking_type := 'paid';
    RETURN NEW;
  END IF;

  _has_monthly_price :=
    (COALESCE(NEW.car_capacity,0) <= 0 OR COALESCE(NEW.monthly_car_price,0) > 0)
    AND (COALESCE(NEW.bike_capacity,0) <= 0 OR COALESCE(NEW.monthly_bike_price,0) > 0)
    AND (COALESCE(NEW.car_capacity,0) > 0 OR COALESCE(NEW.bike_capacity,0) > 0 OR COALESCE(NEW.monthly_car_price,0) > 0);

  IF NOT public.hourly_enabled() THEN
    IF TG_OP = 'INSERT' AND NOT public.has_role(auth.uid(), 'admin')
       AND COALESCE(NEW.monthly_enabled, false) AND NOT _has_monthly_price THEN
      RAISE EXCEPTION 'Please set a monthly price for each vehicle you accept';
    END IF;
    IF COALESCE(NEW.monthly_enabled, false) AND NEW.parking_type = 'free' THEN
      NEW.parking_type := 'paid';
    END IF;
    NEW.monthly_price := CASE WHEN COALESCE(NEW.monthly_enabled, false)
      THEN COALESCE(NULLIF(NEW.monthly_car_price,0), NULLIF(NEW.monthly_bike_price,0), NEW.monthly_price)
      ELSE NULL END;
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
  IF NEW.space_kind = 'commercial' THEN
    NEW.monthly_enabled := false;
    NEW.monthly_price := NULL;
    NEW.monthly_car_price := NULL;
    NEW.monthly_bike_price := NULL;
    RETURN NEW;
  END IF;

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
  ELSE
    NEW.monthly_price := NULL;
    NEW.monthly_car_price := NULL;
    NEW.monthly_bike_price := NULL;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.space_is_listed(ps public.parking_spaces)
RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT ps.status = 'approved' AND ps.is_available AND ps.deleted_at IS NULL
     AND (ps.space_kind = 'commercial' OR NOT COALESCE(ps.monthly_enabled, false)
          OR (COALESCE(ps.car_capacity,0) <= 0 OR COALESCE(ps.monthly_car_price,0) > 0)
             AND (COALESCE(ps.bike_capacity,0) <= 0 OR COALESCE(ps.monthly_bike_price,0) > 0))
     AND (ps.closed_from IS NULL OR ps.closed_from > now() OR ps.closed_until <= now());
$$;

UPDATE public.parking_spaces SET monthly_enabled = false, monthly_price = NULL,
  monthly_car_price = NULL, monthly_bike_price = NULL, hourly_rate = 0, car_rate = 0, bike_rate = 0
WHERE space_kind = 'commercial';

SELECT
  'Residential / commercial listing rules installed' AS status,
  (SELECT count(*) FROM public.parking_spaces WHERE space_kind IN ('residential','commercial')) AS categorized_spaces,
  (SELECT count(*) FROM public.parking_spaces WHERE space_kind = 'commercial' AND monthly_enabled) AS commercial_spaces_with_monthly_pass;
