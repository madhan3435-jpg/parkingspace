-- Contact-first private parking listings:
-- A map pin and a valid owner phone are mandatory; a price is optional.
-- When no monthly price is supplied, keep the space visible for chat enquiries
-- but do not advertise an active monthly pass.

CREATE OR REPLACE FUNCTION public.require_listing_contact()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.latitude IS NULL OR NEW.longitude IS NULL
     OR NEW.latitude NOT BETWEEN -90 AND 90
     OR NEW.longitude NOT BETWEEN -180 AND 180
     OR (NEW.latitude = 0 AND NEW.longitude = 0) THEN
    RAISE EXCEPTION 'Please select the parking location on the map';
  END IF;

  IF NEW.owner_phone IS NULL OR trim(NEW.owner_phone) = ''
     OR NEW.owner_phone !~ '^\+91[6-9][0-9]{9}$' THEN
    RAISE EXCEPTION 'A valid 10-digit Indian mobile number is required';
  END IF;

  IF NEW.phone_visibility IS NULL OR NEW.phone_visibility NOT IN ('all', 'after_accept') THEN
    NEW.phone_visibility := 'after_accept';
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS aa_require_listing_contact ON public.parking_spaces;
CREATE TRIGGER aa_require_listing_contact
BEFORE INSERT OR UPDATE OF owner_phone, latitude, longitude, phone_visibility
ON public.parking_spaces
FOR EACH ROW EXECUTE FUNCTION public.require_listing_contact();

CREATE OR REPLACE FUNCTION public.listing_price_rules()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
DECLARE
  _has_monthly_price boolean;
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

CREATE OR REPLACE FUNCTION public.listing_monthly_rules()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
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
    _has_price :=
      (COALESCE(NEW.car_capacity,0) <= 0 OR COALESCE(NEW.monthly_car_price,0) > 0)
      AND (COALESCE(NEW.bike_capacity,0) <= 0 OR COALESCE(NEW.monthly_bike_price,0) > 0)
      AND (COALESCE(NEW.car_capacity,0) > 0 OR COALESCE(NEW.bike_capacity,0) > 0 OR COALESCE(NEW.monthly_car_price,0) > 0);
    IF NOT _has_price THEN
      NEW.monthly_enabled := false;
      NEW.monthly_price := NULL;
      NEW.monthly_car_price := NULL;
      NEW.monthly_bike_price := NULL;
      RETURN NEW;
    END IF;
    IF NEW.parking_type = 'free' THEN
      IF public.hourly_enabled() THEN RAISE EXCEPTION 'Monthly passes are for paid spaces'; END IF;
      NEW.parking_type := 'paid';
    END IF;
    NEW.monthly_price := COALESCE(NULLIF(NEW.monthly_car_price,0), NULLIF(NEW.monthly_bike_price,0), NEW.monthly_price);
  ELSE
    NEW.monthly_price := NULL;
    NEW.monthly_car_price := NULL;
    NEW.monthly_bike_price := NULL;
  END IF;
  RETURN NEW;
END;
$function$;

ALTER TABLE public.parking_spaces
  ALTER COLUMN phone_visibility SET DEFAULT 'after_accept';

UPDATE public.parking_spaces
SET phone_visibility = 'after_accept'
WHERE phone_visibility IS NULL OR phone_visibility NOT IN ('all', 'after_accept');

UPDATE public.app_settings
SET value = jsonb_set(COALESCE(value::jsonb, '{}'::jsonb), '{listing_phone}', 'true'::jsonb, true)
WHERE key = 'required_fields';
