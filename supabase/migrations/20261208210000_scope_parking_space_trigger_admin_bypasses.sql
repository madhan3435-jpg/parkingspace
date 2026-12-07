CREATE OR REPLACE FUNCTION public.guard_space_admin_fields()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
BEGIN
  IF current_user NOT IN ('authenticated', 'anon')
     OR public.is_founder(auth.uid())
     OR public.has_admin_permission('approve_spaces') THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.admin_checked := false;
    NEW.admin_checked_at := NULL;
    NEW.deleted_at := NULL;
    RETURN NEW;
  END IF;
  IF OLD.deleted_at IS NOT NULL THEN
    RAISE EXCEPTION 'This space was removed by TheParkingSpace. Write to support@theparkingspace.in.';
  END IF;
  NEW.deleted_at := NULL;
  NEW.status := OLD.status;
  NEW.owner_id := OLD.owner_id;
  NEW.available_slots := OLD.available_slots;
  NEW.car_available := OLD.car_available;
  NEW.bike_available := OLD.bike_available;
  IF NEW.address IS DISTINCT FROM OLD.address
     OR NEW.latitude IS DISTINCT FROM OLD.latitude
     OR NEW.longitude IS DISTINCT FROM OLD.longitude THEN
    NEW.admin_checked := false;
    NEW.admin_checked_at := NULL;
  ELSE
    NEW.admin_checked := OLD.admin_checked;
    NEW.admin_checked_at := OLD.admin_checked_at;
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.auto_approve_listing()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
BEGIN
  IF public.is_founder(auth.uid())
     OR public.has_admin_permission('approve_spaces') THEN
    RETURN NEW;
  END IF;
  NEW.status := CASE WHEN public.setting_flag('auto_approve', 'listings', true)
    THEN 'approved'::public.parking_space_status
    ELSE 'pending'::public.parking_space_status END;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.block_listing_when_blocked()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF public.is_founder(auth.uid()) THEN RETURN NEW; END IF;
  IF EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.user_id = NEW.owner_id AND (p.is_blocked OR p.closed_at IS NOT NULL)
  ) THEN
    RAISE EXCEPTION 'Your account is blocked. Please write to support@theparkingspace.in.';
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.require_listing_contact()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
BEGIN
  IF public.is_founder(auth.uid())
     OR public.has_admin_permission('approve_spaces') THEN RETURN NEW; END IF;
  IF NEW.owner_phone IS NOT NULL AND NEW.owner_phone <> ''
     AND NEW.owner_phone !~ '^\\+91[6-9][0-9]{9}$' THEN
    RAISE EXCEPTION 'A valid 10-digit Indian mobile number is required';
  END IF;
  IF public.setting_flag('required_fields', 'listing_phone', true)
     AND (NEW.owner_phone IS NULL OR NEW.owner_phone = '') THEN
    RAISE EXCEPTION 'A valid 10-digit Indian mobile number is required';
  END IF;
  IF public.setting_flag('required_fields', 'listing_address', true)
     AND (NEW.address IS NULL OR length(trim(NEW.address)) < 15) THEN
    RAISE EXCEPTION 'Please enter the full address';
  END IF;
  IF public.setting_flag('required_fields', 'listing_title', false)
     AND (NEW.name IS NULL OR trim(NEW.name) = '' OR NEW.name = 'Parking Space') THEN
    RAISE EXCEPTION 'Please add a title for your parking space';
  END IF;
  IF public.setting_flag('required_fields', 'listing_description', false)
     AND (NEW.description IS NULL OR length(trim(NEW.description)) < 20) THEN
    RAISE EXCEPTION 'Please add a description (at least 20 characters)';
  END IF;
  IF public.setting_flag('required_fields', 'listing_photo', false)
     AND COALESCE(array_length(NEW.images, 1), 0) = 0 THEN
    RAISE EXCEPTION 'Please add at least one photo';
  END IF;
  IF public.setting_flag('required_fields', 'listing_hours', false)
     AND (NEW.operating_hours_start IS NULL OR NEW.operating_hours_end IS NULL) THEN
    RAISE EXCEPTION 'Please set opening hours';
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.listing_price_rules()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
DECLARE _has_monthly_price boolean;
BEGIN
  IF NEW.space_kind = 'commercial' THEN
    NEW.monthly_enabled := false; NEW.monthly_price := NULL;
    NEW.monthly_car_price := NULL; NEW.monthly_bike_price := NULL;
    NEW.hourly_rate := 0; NEW.car_rate := 0; NEW.bike_rate := 0;
    NEW.parking_type := 'paid';
    RETURN NEW;
  END IF;
  _has_monthly_price :=
    (COALESCE(NEW.car_capacity,0) <= 0 OR COALESCE(NEW.monthly_car_price,0) > 0)
    AND (COALESCE(NEW.bike_capacity,0) <= 0 OR COALESCE(NEW.monthly_bike_price,0) > 0)
    AND (COALESCE(NEW.car_capacity,0) > 0 OR COALESCE(NEW.bike_capacity,0) > 0 OR COALESCE(NEW.monthly_car_price,0) > 0);
  IF NOT public.hourly_enabled() THEN
    IF TG_OP = 'INSERT'
       AND NOT (public.is_founder(auth.uid()) OR public.has_admin_permission('approve_spaces'))
       AND COALESCE(NEW.monthly_enabled, false) AND NOT _has_monthly_price THEN
      RAISE EXCEPTION 'Please set a monthly price for each vehicle you accept';
    END IF;
    IF COALESCE(NEW.monthly_enabled, false) AND NEW.parking_type = 'free' THEN NEW.parking_type := 'paid'; END IF;
    NEW.monthly_price := CASE WHEN COALESCE(NEW.monthly_enabled, false)
      THEN COALESCE(NULLIF(NEW.monthly_car_price,0), NULLIF(NEW.monthly_bike_price,0), NEW.monthly_price)
      ELSE NULL END;
    RETURN NEW;
  END IF;
  IF NEW.parking_type = 'free' THEN
    NEW.hourly_rate := 0; NEW.car_rate := 0; NEW.bike_rate := 0;
  ELSIF TG_OP = 'INSERT'
        AND NOT (public.is_founder(auth.uid()) OR public.has_admin_permission('approve_spaces'))
        AND COALESCE(NEW.car_rate,0) = 0 AND COALESCE(NEW.bike_rate,0) = 0
        AND COALESCE(NEW.hourly_rate,0) = 0 THEN
    RAISE EXCEPTION 'Please set a price per hour, or choose Free';
  END IF;
  RETURN NEW;
END;
$function$;
