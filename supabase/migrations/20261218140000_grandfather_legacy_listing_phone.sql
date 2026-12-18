-- Legacy listings are grandfathered: missing contact details must never suspend or block
-- an existing listing. New listings still require a valid Indian mobile number.
-- Existing owners are prompted in the dashboard/editor to add one.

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

  -- Enforce the contact requirement for new listings. For legacy rows, allow
  -- unrelated edits while the number is still missing; validate any phone change.
  IF TG_OP = 'INSERT' THEN
    IF NEW.owner_phone IS NULL OR trim(NEW.owner_phone) = ''
       OR NEW.owner_phone !~ '^\+91[6-9][0-9]{9}$' THEN
      RAISE EXCEPTION 'A valid 10-digit Indian mobile number is required';
    END IF;
  ELSIF NEW.owner_phone IS DISTINCT FROM OLD.owner_phone
        AND (NEW.owner_phone IS NULL OR trim(NEW.owner_phone) = ''
             OR NEW.owner_phone !~ '^\+91[6-9][0-9]{9}$') THEN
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

CREATE OR REPLACE FUNCTION public.owner_update_space(
  _space_id uuid, _name text, _address text, _owner_phone text,
  _total_slots integer, _car_capacity integer, _bike_capacity integer,
  _latitude numeric DEFAULT NULL::numeric, _longitude numeric DEFAULT NULL::numeric
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  _s public.parking_spaces;
  _name2 text := NULLIF(trim(regexp_replace(COALESCE(_name, ''), '\s+', ' ', 'g')), '');
  _addr2 text := NULLIF(trim(COALESCE(_address, '')), '');
  _phone2 text := NULLIF(trim(COALESCE(_owner_phone, '')), '');
  _open int; _open_car int; _open_bike int;
  _moved boolean;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;

  SELECT * INTO _s FROM public.parking_spaces WHERE id = _space_id FOR UPDATE;
  IF NOT FOUND OR _s.owner_id <> auth.uid() THEN RAISE EXCEPTION 'Space not found'; END IF;
  IF _s.deleted_at IS NOT NULL THEN
    RAISE EXCEPTION 'This space was removed. Write to support@theparkingspace.in.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.profiles p
             WHERE p.user_id = auth.uid() AND (p.is_blocked OR p.closed_at IS NOT NULL)) THEN
    RAISE EXCEPTION 'Your account is blocked. Please write to support@theparkingspace.in.';
  END IF;

  _name2 := COALESCE(_name2, 'Parking Space');
  IF length(_name2) > 120 THEN RAISE EXCEPTION 'The name can be up to 120 letters'; END IF;

  IF _addr2 IS NULL OR length(_addr2) < 15 THEN
    RAISE EXCEPTION 'Please enter the full address, with building, street, area and PIN code';
  END IF;
  IF length(_addr2) > 500 THEN RAISE EXCEPTION 'The address is too long'; END IF;

  -- A legacy listing with no number may still be edited. Once a number exists,
  -- owners cannot remove it; supplied numbers must always be valid.
  IF _phone2 IS NOT NULL AND _phone2 !~ '^\+91[6-9][0-9]{9}$' THEN
    RAISE EXCEPTION 'A valid 10-digit Indian mobile number is required';
  END IF;
  IF _phone2 IS NULL AND _s.owner_phone IS NOT NULL
     AND public.setting_flag('required_fields', 'listing_phone', true) THEN
    RAISE EXCEPTION 'A valid 10-digit Indian mobile number is required';
  END IF;

  IF _total_slots IS NULL OR _total_slots < 1 OR _total_slots > 1000 THEN
    RAISE EXCEPTION 'Slots must be between 1 and 1000';
  END IF;
  _car_capacity := COALESCE(_car_capacity, 0);
  _bike_capacity := COALESCE(_bike_capacity, 0);
  IF _car_capacity < 0 OR _bike_capacity < 0
     OR _car_capacity > _total_slots OR _bike_capacity > _total_slots THEN
    RAISE EXCEPTION 'Cars and bikes can each be 0 to % (the total slots)', _total_slots;
  END IF;
  IF _car_capacity = 0 AND _bike_capacity = 0 THEN
    RAISE EXCEPTION 'Allow at least one car or one bike';
  END IF;
  IF _car_capacity + _bike_capacity < _total_slots THEN
    RAISE EXCEPTION 'Cars and bikes together should cover all % slots', _total_slots;
  END IF;

  SELECT COALESCE(sum(COALESCE(vehicle_count, 1)), 0),
         COALESCE(sum(COALESCE(vehicle_count, 1)) FILTER (WHERE COALESCE(vehicle_type, 'car') = 'car'), 0),
         COALESCE(sum(COALESCE(vehicle_count, 1)) FILTER (WHERE vehicle_type = 'bike'), 0)
  INTO _open, _open_car, _open_bike
  FROM public.bookings
  WHERE parking_space_id = _space_id AND status IN ('pending', 'confirmed', 'active');

  IF _total_slots < _open THEN
    RAISE EXCEPTION 'You have % open booking(s) here, so the space needs at least % slot(s). Decline or finish them first.', _open, _open;
  END IF;
  IF _car_capacity < _open_car THEN
    RAISE EXCEPTION 'A car is booked here (% open). Keep at least % car slot(s) until it finishes.', _open_car, _open_car;
  END IF;
  IF _bike_capacity < _open_bike THEN
    RAISE EXCEPTION 'A bike is booked here (% open). Keep at least % bike slot(s) until it finishes.', _open_bike, _open_bike;
  END IF;

  IF (_latitude IS NULL) <> (_longitude IS NULL) THEN RAISE EXCEPTION 'Check the map pin'; END IF;
  IF _latitude IS NULL THEN
    _latitude := _s.latitude; _longitude := _s.longitude;
  ELSIF abs(_latitude) > 90 OR abs(_longitude) > 180 OR (_latitude = 0 AND _longitude = 0) THEN
    RAISE EXCEPTION 'Check the map pin';
  END IF;

  _moved := _addr2 IS DISTINCT FROM _s.address
         OR _latitude IS DISTINCT FROM _s.latitude
         OR _longitude IS DISTINCT FROM _s.longitude;

  BEGIN
    UPDATE public.parking_spaces
    SET name = _name2,
        address = _addr2,
        owner_phone = _phone2,
        latitude = _latitude,
        longitude = _longitude,
        total_slots = _total_slots,
        car_capacity = _car_capacity,
        bike_capacity = _bike_capacity,
        max_car_size = CASE WHEN _car_capacity = 0 THEN NULL ELSE max_car_size END,
        admin_checked = CASE WHEN _moved THEN false ELSE admin_checked END,
        admin_checked_at = CASE WHEN _moved THEN NULL ELSE admin_checked_at END
    WHERE id = _space_id;
  EXCEPTION WHEN unique_violation THEN
    RAISE EXCEPTION 'You already have a parking space at this place on the map.';
  END;

  RETURN CASE WHEN _moved AND _s.admin_checked
    THEN 'Saved. The "Checked" badge is removed until we check the new address.'
    ELSE 'Saved' END;
END;
$function$;

-- Secure, owner-scoped helper used to show a reminder only for their own legacy listings.
CREATE OR REPLACE FUNCTION public.get_my_spaces_missing_phone()
RETURNS TABLE (parking_space_id uuid)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT ps.id
  FROM public.parking_spaces ps
  WHERE auth.uid() IS NOT NULL
    AND ps.owner_id = auth.uid()
    AND ps.deleted_at IS NULL
    AND (ps.owner_phone IS NULL OR trim(ps.owner_phone) = '');
$function$;

REVOKE ALL ON FUNCTION public.get_my_spaces_missing_phone() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_spaces_missing_phone() TO authenticated;
