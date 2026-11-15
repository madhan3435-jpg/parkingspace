-- =====================================================================
-- Update 31: a space partner can change or remove their own space
--
--  owner_update_space  name, address, map pin, mobile number, how many
--                      slots, and whether it takes cars, bikes or both.
--  owner_remove_space  takes the space off the app. Finished bookings,
--                      ratings and chats are kept.
--
-- Both check that the caller owns the space, and neither can break a
-- booking that is waiting, accepted or running.
--
-- Safe to run more than once.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. Change a space
--    _car_capacity / _bike_capacity: how many of the slots may be used by
--    cars / bikes. 0 = that vehicle is not taken. Both equal to the total
--    = any slot can take either.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.owner_update_space(
  _space_id      uuid,
  _name          text,
  _address       text,
  _owner_phone   text,
  _total_slots   integer,
  _car_capacity  integer,
  _bike_capacity integer,
  _latitude      numeric DEFAULT NULL,
  _longitude     numeric DEFAULT NULL
)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _s      public.parking_spaces;
  _name2  text := NULLIF(trim(regexp_replace(COALESCE(_name, ''), '\s+', ' ', 'g')), '');
  _addr2  text := NULLIF(trim(COALESCE(_address, '')), '');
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

  -- Name (optional, as when listing)
  _name2 := COALESCE(_name2, 'Parking Space');
  IF length(_name2) > 120 THEN RAISE EXCEPTION 'The name can be up to 120 letters'; END IF;

  -- Address
  IF _addr2 IS NULL OR length(_addr2) < 15 THEN
    RAISE EXCEPTION 'Please enter the full address, with building, street, area and PIN code';
  END IF;
  IF length(_addr2) > 500 THEN RAISE EXCEPTION 'The address is too long'; END IF;

  -- Mobile number
  IF _phone2 IS NOT NULL AND _phone2 !~ '^\+91[6-9][0-9]{9}$' THEN
    RAISE EXCEPTION 'A valid 10-digit Indian mobile number is required';
  END IF;
  IF _phone2 IS NULL AND public.setting_flag('required_fields', 'listing_phone', true) THEN
    RAISE EXCEPTION 'A valid 10-digit Indian mobile number is required';
  END IF;

  -- Slots
  IF _total_slots IS NULL OR _total_slots < 1 OR _total_slots > 1000 THEN
    RAISE EXCEPTION 'Slots must be between 1 and 1000';
  END IF;
  _car_capacity  := COALESCE(_car_capacity, 0);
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

  -- Bookings that are waiting, accepted or running keep their slot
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

  -- Map pin (optional: left as it is when not given)
  IF (_latitude IS NULL) <> (_longitude IS NULL) THEN RAISE EXCEPTION 'Check the map pin'; END IF;
  IF _latitude IS NULL THEN
    _latitude := _s.latitude; _longitude := _s.longitude;
  ELSIF abs(_latitude) > 90 OR abs(_longitude) > 180 OR (_latitude = 0 AND _longitude = 0) THEN
    RAISE EXCEPTION 'Check the map pin';
  END IF;

  -- A new address or pin has to be checked by TheParkingSpace again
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
        -- a space that no longer takes cars has no "biggest car that fits"
        max_car_size = CASE WHEN _car_capacity = 0 THEN NULL ELSE max_car_size END,
        admin_checked = CASE WHEN _moved THEN false ELSE admin_checked END,
        admin_checked_at = CASE WHEN _moved THEN NULL ELSE admin_checked_at END
    WHERE id = _space_id;       -- free slots are recounted by the trigger
  EXCEPTION WHEN unique_violation THEN
    RAISE EXCEPTION 'You already have a parking space at this place on the map.';
  END;

  RETURN CASE WHEN _moved AND _s.admin_checked
    THEN 'Saved. The "Checked" badge is removed until we check the new address.'
    ELSE 'Saved' END;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.owner_update_space(uuid, text, text, text, integer, integer, integer, numeric, numeric) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.owner_update_space(uuid, text, text, text, integer, integer, integer, numeric, numeric) TO authenticated;


-- ---------------------------------------------------------------------
-- 2. Remove a space
--    Not while a booking is waiting, accepted or running. The space goes
--    off the app; its finished bookings, ratings and chats are kept.
--    The admins are told.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.owner_remove_space(_space_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _s public.parking_spaces; _open integer;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;

  SELECT * INTO _s FROM public.parking_spaces WHERE id = _space_id FOR UPDATE;
  IF NOT FOUND OR _s.owner_id <> auth.uid() THEN RAISE EXCEPTION 'Space not found'; END IF;
  IF _s.deleted_at IS NOT NULL THEN RETURN; END IF;

  SELECT count(*) INTO _open FROM public.bookings
  WHERE parking_space_id = _space_id AND status IN ('pending', 'confirmed', 'active');
  IF _open > 0 THEN
    RAISE EXCEPTION 'This space has % open booking(s). Decline or finish them first, then remove the space.', _open;
  END IF;

  UPDATE public.parking_spaces
  SET deleted_at = now(), status = 'rejected', is_available = false,
      admin_checked = false, admin_checked_at = NULL
  WHERE id = _space_id;

  PERFORM public.tell_admins(
    'owner_removed_space', 'A space partner removed a space',
    '"' || _s.name || '" · ' || left(_s.address, 120),
    '/admin/spaces', jsonb_build_object('parking_space_id', _space_id), auth.uid());
END;
$$;
REVOKE EXECUTE ON FUNCTION public.owner_remove_space(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.owner_remove_space(uuid) TO authenticated;


-- ---------------------------------------------------------------------
-- Result row
-- ---------------------------------------------------------------------
SELECT 'Update 31 installed' AS status;
