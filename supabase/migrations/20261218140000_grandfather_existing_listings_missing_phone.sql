-- Existing parking listings are grandfathered for contact details.
-- New listings still require a valid Indian mobile number. Existing owners may
-- save other edits while their number is missing and are prompted in the app.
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

  IF (TG_OP = 'INSERT' OR NULLIF(trim(NEW.owner_phone), '') IS NOT NULL)
     AND (
       NULLIF(trim(NEW.owner_phone), '') IS NULL
       OR trim(NEW.owner_phone) !~ '^\\+91[6-9][0-9]{9}$'
     ) THEN
    RAISE EXCEPTION 'A valid 10-digit Indian mobile number is required';
  END IF;

  IF NEW.phone_visibility IS NULL OR NEW.phone_visibility NOT IN ('all', 'after_accept') THEN
    NEW.phone_visibility := 'after_accept';
  END IF;
  RETURN NEW;
END;
$function$;
