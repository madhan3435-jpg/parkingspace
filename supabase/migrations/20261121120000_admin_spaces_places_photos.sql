-- =====================================================================
-- Update 22: admin control of private spaces and public places, photos
-- Run AFTER 20261120120000_founder_lock_signup_alert.sql.
-- Safe to run more than once.
--
--   1. Private spaces: the admin can modify a space, mark it
--      "Checked by TheParkingSpace", remove a photo, and remove the space.
--      The space partner gets a message each time. A removed space keeps
--      its finished bookings and can be put back.
--   2. A space needs at least one photo: new listings must have one, and
--      a space without a photo is not shown in search.
--   3. Public places: the admin can delete a place, and it stays deleted
--      even if an older SQL file is run again.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. New columns on private spaces
-- ---------------------------------------------------------------------
ALTER TABLE public.parking_spaces ADD COLUMN IF NOT EXISTS admin_checked    boolean NOT NULL DEFAULT false;
ALTER TABLE public.parking_spaces ADD COLUMN IF NOT EXISTS admin_checked_at timestamptz;
ALTER TABLE public.parking_spaces ADD COLUMN IF NOT EXISTS deleted_at       timestamptz;

-- true when the space has at least one photo (worked out by the database)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                 WHERE table_schema = 'public' AND table_name = 'parking_spaces' AND column_name = 'has_photo') THEN
    ALTER TABLE public.parking_spaces
      ADD COLUMN has_photo boolean GENERATED ALWAYS AS (COALESCE(array_length(images, 1), 0) > 0) STORED;
  END IF;
END $$;

-- Space partners can't give themselves the "checked" tick or bring back a
-- removed space. If they move the address or the pin, the tick goes,
-- because what the admin checked is no longer what is listed.
CREATE OR REPLACE FUNCTION public.guard_space_admin_fields()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  -- Only restrict direct calls from the app, and never admins
  IF current_user NOT IN ('authenticated', 'anon')
     OR public.has_role(auth.uid(), 'admin') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.admin_checked    := false;
    NEW.admin_checked_at := NULL;
    NEW.deleted_at       := NULL;
    RETURN NEW;
  END IF;

  IF OLD.deleted_at IS NOT NULL THEN
    RAISE EXCEPTION 'This space was removed by TheParkingSpace. Write to support@theparkingspace.in.';
  END IF;
  NEW.deleted_at := NULL;

  IF NEW.address   IS DISTINCT FROM OLD.address
     OR NEW.latitude  IS DISTINCT FROM OLD.latitude
     OR NEW.longitude IS DISTINCT FROM OLD.longitude THEN
    NEW.admin_checked    := false;
    NEW.admin_checked_at := NULL;
  ELSE
    NEW.admin_checked    := OLD.admin_checked;
    NEW.admin_checked_at := OLD.admin_checked_at;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.guard_space_admin_fields() FROM public, anon, authenticated;

DROP TRIGGER IF EXISTS ad_guard_space_admin_fields ON public.parking_spaces;
CREATE TRIGGER ad_guard_space_admin_fields
  BEFORE INSERT OR UPDATE ON public.parking_spaces
  FOR EACH ROW EXECUTE FUNCTION public.guard_space_admin_fields();


-- ---------------------------------------------------------------------
-- 2. Photo rule
-- ---------------------------------------------------------------------
-- New listings must have a photo (Admin > Settings > "Listing: photo")
UPDATE public.app_settings
SET value = jsonb_set(value::jsonb, '{listing_photo}', 'true'::jsonb)
WHERE key = 'required_fields';

-- A space that can be booked right now: now also needs a photo, and must not be removed
CREATE OR REPLACE FUNCTION public.space_is_listed(ps public.parking_spaces)
RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT ps.status = 'approved' AND ps.is_available
     AND ps.deleted_at IS NULL
     AND COALESCE(array_length(ps.images, 1), 0) > 0
     AND ps.monthly_enabled AND COALESCE(ps.monthly_price, 0) > 0
     AND (ps.closed_from IS NULL OR ps.closed_from > now() OR ps.closed_until <= now());
$$;


-- ---------------------------------------------------------------------
-- 3. Admin: private spaces
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_list_spaces()
RETURNS TABLE (
  id uuid, name text, address text, city text,
  owner_id uuid, partner_name text, partner_phone text,
  monthly_enabled boolean, monthly_price numeric,
  status text, is_available boolean, closed_from timestamptz, closed_until timestamptz,
  images text[], latitude numeric, longitude numeric,
  admin_checked boolean, deleted_at timestamptz, created_at timestamptz,
  open_bookings integer
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Admins only'; END IF;
  RETURN QUERY
  SELECT ps.id, ps.name, ps.address, c.name,
         ps.owner_id, p.full_name, COALESCE(NULLIF(trim(ps.owner_phone), ''), p.phone),
         COALESCE(ps.monthly_enabled, false), ps.monthly_price,
         ps.status::text, COALESCE(ps.is_available, false), ps.closed_from, ps.closed_until,
         COALESCE(ps.images, '{}'), ps.latitude, ps.longitude,
         ps.admin_checked, ps.deleted_at, ps.created_at,
         (SELECT count(*)::int FROM public.bookings b
           WHERE b.parking_space_id = ps.id AND b.status IN ('pending', 'confirmed', 'active'))
  FROM public.parking_spaces ps
  LEFT JOIN public.cities c   ON c.id = ps.city_id
  LEFT JOIN public.profiles p ON p.user_id = ps.owner_id
  ORDER BY ps.created_at DESC;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_list_spaces() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_list_spaces() TO authenticated;

-- Tell the space partner what the admin did (not when the admin owns the space)
CREATE OR REPLACE FUNCTION public.tell_space_partner(_owner uuid, _type text, _title text, _message text, _space uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF _owner IS NULL OR _owner = auth.uid() THEN RETURN; END IF;
  PERFORM public.tell_user(_owner, _type, _title, _message, '/owner/dashboard',
                           jsonb_build_object('parking_space_id', _space));
EXCEPTION WHEN others THEN
  RAISE NOTICE 'Space partner not told: %', SQLERRM;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.tell_space_partner(uuid, text, text, text, uuid) FROM public, anon, authenticated;

-- Modify. A value left empty (NULL) is not changed.
CREATE OR REPLACE FUNCTION public.admin_update_space(
  _space_id uuid, _name text DEFAULT NULL, _address text DEFAULT NULL, _monthly_price numeric DEFAULT NULL,
  _latitude numeric DEFAULT NULL, _longitude numeric DEFAULT NULL)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _s       public.parking_spaces;
  _name2   text := NULLIF(trim(_name), '');
  _addr2   text := NULLIF(trim(_address), '');
  _changes text[] := '{}';
  _summary text;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Admins only'; END IF;
  SELECT * INTO _s FROM public.parking_spaces WHERE id = _space_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Space not found'; END IF;
  IF _s.deleted_at IS NOT NULL THEN RAISE EXCEPTION 'This space was removed. Put it back first.'; END IF;

  IF _name2 IS NOT NULL AND _name2 IS DISTINCT FROM _s.name THEN
    IF length(_name2) < 2 OR length(_name2) > 120 THEN RAISE EXCEPTION 'The name must be 2 to 120 letters'; END IF;
    _changes := array_append(_changes, 'name'::text);
  ELSE _name2 := _s.name; END IF;

  IF _addr2 IS NOT NULL AND _addr2 IS DISTINCT FROM _s.address THEN
    IF length(_addr2) < 15 THEN RAISE EXCEPTION 'Please enter the full address'; END IF;
    _changes := array_append(_changes, 'address'::text);
  ELSE _addr2 := _s.address; END IF;

  IF _monthly_price IS NOT NULL AND _monthly_price IS DISTINCT FROM _s.monthly_price THEN
    IF _monthly_price <= 0 OR _monthly_price > 100000 THEN RAISE EXCEPTION 'The price for 30 days must be between 1 and 1,00,000'; END IF;
    _changes := array_append(_changes, ('price for 30 days (now ₹' || trim(to_char(_monthly_price, '999G999G999')) || ')')::text);
  ELSE _monthly_price := _s.monthly_price; END IF;

  IF (_latitude IS NULL) <> (_longitude IS NULL) THEN RAISE EXCEPTION 'Give both numbers of the map pin'; END IF;
  IF _latitude IS NOT NULL AND (_latitude IS DISTINCT FROM _s.latitude OR _longitude IS DISTINCT FROM _s.longitude) THEN
    IF abs(_latitude) > 90 OR abs(_longitude) > 180 THEN RAISE EXCEPTION 'Check the map pin'; END IF;
    _changes := array_append(_changes, 'map pin'::text);
  ELSE _latitude := _s.latitude; _longitude := _s.longitude; END IF;

  IF cardinality(_changes) = 0 THEN RETURN 'Nothing changed'; END IF;

  UPDATE public.parking_spaces
  SET name = _name2, address = _addr2, latitude = _latitude, longitude = _longitude,
      monthly_price = _monthly_price,
      monthly_enabled = CASE WHEN COALESCE(_monthly_price, 0) > 0 THEN true ELSE monthly_enabled END
  WHERE id = _space_id;

  _summary := array_to_string(_changes, ', ');
  PERFORM public.tell_space_partner(_s.owner_id, 'space_changed_by_admin', 'Your space was updated',
    'TheParkingSpace changed "' || _name2 || '": ' || _summary || '. Write to support@theparkingspace.in if this is wrong.', _space_id);
  RETURN 'Changed: ' || _summary;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_update_space(uuid, text, text, numeric, numeric, numeric) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_update_space(uuid, text, text, numeric, numeric, numeric) TO authenticated;

-- "Checked by TheParkingSpace"
CREATE OR REPLACE FUNCTION public.admin_set_space_checked(_space_id uuid, _checked boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _s public.parking_spaces;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Admins only'; END IF;
  SELECT * INTO _s FROM public.parking_spaces WHERE id = _space_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Space not found'; END IF;
  IF _s.deleted_at IS NOT NULL THEN RAISE EXCEPTION 'This space was removed. Put it back first.'; END IF;
  IF _s.admin_checked = COALESCE(_checked, false) THEN RETURN; END IF;

  UPDATE public.parking_spaces
  SET admin_checked = COALESCE(_checked, false),
      admin_checked_at = CASE WHEN _checked THEN now() ELSE NULL END
  WHERE id = _space_id;

  IF _checked THEN
    PERFORM public.tell_space_partner(_s.owner_id, 'space_checked', 'Your space is checked',
      'TheParkingSpace has checked "' || _s.name || '". Car partners now see "Checked by TheParkingSpace" on it.', _space_id);
  END IF;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_set_space_checked(uuid, boolean) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_space_checked(uuid, boolean) TO authenticated;

-- Remove one photo
CREATE OR REPLACE FUNCTION public.admin_remove_space_photo(_space_id uuid, _url text)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _s public.parking_spaces; _left text[];
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Admins only'; END IF;
  SELECT * INTO _s FROM public.parking_spaces WHERE id = _space_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Space not found'; END IF;
  IF NOT (_url = ANY (COALESCE(_s.images, '{}'))) THEN RAISE EXCEPTION 'That photo is not on this space'; END IF;

  _left := array_remove(_s.images, _url);
  UPDATE public.parking_spaces SET images = _left WHERE id = _space_id;

  PERFORM public.tell_space_partner(_s.owner_id, 'space_photo_removed', 'A photo was removed',
    'TheParkingSpace removed a photo from "' || _s.name || '".'
    || CASE WHEN cardinality(_left) = 0
            THEN ' Your space is hidden from search until you add a new photo: My Spaces > Add photo.'
            ELSE ' Please check that the other photos show the parking spot clearly.' END, _space_id);
  RETURN cardinality(_left);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_remove_space_photo(uuid, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_remove_space_photo(uuid, text) TO authenticated;

-- Remove a space. Not while a booking is open, so nobody who paid loses their parking.
CREATE OR REPLACE FUNCTION public.admin_delete_space(_space_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _s public.parking_spaces; _open integer;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Admins only'; END IF;
  SELECT * INTO _s FROM public.parking_spaces WHERE id = _space_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Space not found'; END IF;
  IF _s.deleted_at IS NOT NULL THEN RETURN; END IF;

  SELECT count(*) INTO _open FROM public.bookings
  WHERE parking_space_id = _space_id AND status IN ('pending', 'confirmed', 'active');
  IF _open > 0 THEN
    RAISE EXCEPTION 'This space has % open booking(s). It can be removed after they finish or are cancelled.', _open;
  END IF;

  UPDATE public.parking_spaces
  SET deleted_at = now(), status = 'rejected', is_available = false,
      admin_checked = false, admin_checked_at = NULL
  WHERE id = _space_id;

  PERFORM public.tell_space_partner(_s.owner_id, 'space_removed', 'Your space was removed',
    'TheParkingSpace removed "' || _s.name || '" from the app. Finished bookings are kept. Write to support@theparkingspace.in if this is wrong.', _space_id);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_delete_space(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_delete_space(uuid) TO authenticated;

-- People keep seeing the name and address of a space they booked, also
-- after it is removed (their finished bookings stay readable).
CREATE OR REPLACE FUNCTION public.i_booked_space(_space_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.bookings b
                 WHERE b.parking_space_id = _space_id AND b.user_id = auth.uid());
$$;
REVOKE EXECUTE ON FUNCTION public.i_booked_space(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.i_booked_space(uuid) TO authenticated;

DROP POLICY IF EXISTS "People can view spaces they booked" ON public.parking_spaces;
CREATE POLICY "People can view spaces they booked"
  ON public.parking_spaces FOR SELECT TO authenticated
  USING (status <> 'approved' AND public.i_booked_space(id));

-- Put a removed space back. It comes back with "Taking bookings" off,
-- so the space partner decides when it is shown again.
CREATE OR REPLACE FUNCTION public.admin_restore_space(_space_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _s public.parking_spaces;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Admins only'; END IF;
  SELECT * INTO _s FROM public.parking_spaces WHERE id = _space_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Space not found'; END IF;
  IF _s.deleted_at IS NULL THEN RETURN; END IF;

  UPDATE public.parking_spaces
  SET deleted_at = NULL, status = 'approved', is_available = false
  WHERE id = _space_id;

  PERFORM public.tell_space_partner(_s.owner_id, 'space_restored', 'Your space is back',
    'TheParkingSpace put "' || _s.name || '" back. Turn on "Taking bookings" in My Spaces when you are ready.', _space_id);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_restore_space(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_restore_space(uuid) TO authenticated;


-- ---------------------------------------------------------------------
-- 4. Public places: delete, and stay deleted
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.public_places_removed (
  kind       text NOT NULL,
  name       text NOT NULL,
  removed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (kind, name)
);
ALTER TABLE public.public_places_removed ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.public_places_removed FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.admin_delete_public_place(_place_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _p public.public_places;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Admins only'; END IF;
  SELECT * INTO _p FROM public.public_places WHERE id = _place_id;
  IF NOT FOUND THEN RETURN; END IF;
  INSERT INTO public.public_places_removed (kind, name) VALUES (_p.kind, _p.name)
  ON CONFLICT (kind, name) DO UPDATE SET removed_at = now();
  DELETE FROM public.public_places WHERE id = _place_id;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_delete_public_place(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_delete_public_place(uuid) TO authenticated;

-- An SQL file can't bring a deleted place back. The admin adding it again
-- in the app can.
CREATE OR REPLACE FUNCTION public.skip_removed_public_place()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.public_places_removed r WHERE r.kind = NEW.kind AND r.name = NEW.name) THEN
    IF auth.uid() IS NULL THEN
      RETURN NULL;  -- skip this row quietly
    END IF;
    DELETE FROM public.public_places_removed r WHERE r.kind = NEW.kind AND r.name = NEW.name;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.skip_removed_public_place() FROM public, anon, authenticated;

DROP TRIGGER IF EXISTS aa_skip_removed_public_place ON public.public_places;
CREATE TRIGGER aa_skip_removed_public_place
  BEFORE INSERT ON public.public_places
  FOR EACH ROW EXECUTE FUNCTION public.skip_removed_public_place();


-- ---------------------------------------------------------------------
-- Result row
-- ---------------------------------------------------------------------
SELECT
  'Update 22 installed' AS status,
  (SELECT count(*) FROM public.parking_spaces WHERE deleted_at IS NULL) AS private_spaces,
  (SELECT count(*) FROM public.parking_spaces WHERE deleted_at IS NULL AND NOT has_photo) AS spaces_without_a_photo,
  (SELECT count(*) FROM public.parking_spaces ps WHERE public.space_is_listed(ps)) AS spaces_shown_in_search,
  (SELECT count(*) FROM public.public_places) AS public_places,
  (SELECT value::jsonb->>'listing_photo' FROM public.app_settings WHERE key = 'required_fields') AS photo_required;
