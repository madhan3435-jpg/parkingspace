-- =====================================================================
-- Update 25: more details on a private space, and who sees the number
-- Run AFTER 20261122120000_ratings_everywhere.sql.
-- Safe to run more than once.
--
--   1. A space partner says what kind of space it is (residential,
--      commercial, open land, other), whether it is covered, and the
--      biggest car that fits (small car, sedan, big car).
--   2. The space partner chooses who sees their mobile number:
--      everyone who is logged in, or only car partners whose request
--      they have accepted. Spaces listed before this update start as
--      "only after I accept".
--   3. The number can no longer be read straight from the table by a
--      logged-in person. It only comes through the functions below.
--   4. A car partner says the size of their car when asking for a pass.
--   5. The admin can change the details of a space.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. New columns
-- ---------------------------------------------------------------------
ALTER TABLE public.parking_spaces ADD COLUMN IF NOT EXISTS space_kind       text;
ALTER TABLE public.parking_spaces ADD COLUMN IF NOT EXISTS max_car_size     text;
ALTER TABLE public.parking_spaces ADD COLUMN IF NOT EXISTS phone_visibility text NOT NULL DEFAULT 'after_accept';
ALTER TABLE public.bookings       ADD COLUMN IF NOT EXISTS car_size         text;

ALTER TABLE public.parking_spaces DROP CONSTRAINT IF EXISTS parking_spaces_space_kind_check;
ALTER TABLE public.parking_spaces ADD  CONSTRAINT parking_spaces_space_kind_check
  CHECK (space_kind IS NULL OR space_kind IN ('residential', 'commercial', 'open_land', 'other'));

ALTER TABLE public.parking_spaces DROP CONSTRAINT IF EXISTS parking_spaces_max_car_size_check;
ALTER TABLE public.parking_spaces ADD  CONSTRAINT parking_spaces_max_car_size_check
  CHECK (max_car_size IS NULL OR max_car_size IN ('small', 'sedan', 'big'));

ALTER TABLE public.parking_spaces DROP CONSTRAINT IF EXISTS parking_spaces_phone_visibility_check;
ALTER TABLE public.parking_spaces ADD  CONSTRAINT parking_spaces_phone_visibility_check
  CHECK (phone_visibility IN ('all', 'after_accept'));

ALTER TABLE public.bookings DROP CONSTRAINT IF EXISTS bookings_car_size_check;
ALTER TABLE public.bookings ADD  CONSTRAINT bookings_car_size_check
  CHECK (car_size IS NULL OR car_size IN ('small', 'sedan', 'big'));


-- ---------------------------------------------------------------------
-- 2. The number is not readable straight from the table
-- ---------------------------------------------------------------------
-- People who are logged in may read every column of a space EXCEPT
-- owner_phone. Run this again after adding a column to parking_spaces,
-- otherwise the app cannot read the new column.
CREATE OR REPLACE FUNCTION public.grant_space_columns()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _cols text;
BEGIN
  SELECT string_agg(quote_ident(attname), ', ' ORDER BY attnum) INTO _cols
  FROM pg_attribute
  WHERE attrelid = 'public.parking_spaces'::regclass
    AND attnum > 0 AND NOT attisdropped
    AND attname <> 'owner_phone';

  REVOKE SELECT ON public.parking_spaces FROM anon, authenticated;
  EXECUTE format('GRANT SELECT (%s) ON public.parking_spaces TO anon, authenticated', _cols);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.grant_space_columns() FROM public, anon, authenticated;

SELECT public.grant_space_columns();


-- ---------------------------------------------------------------------
-- 3. Name, number and badge for a list of spaces
-- ---------------------------------------------------------------------
-- The name is shown to anyone who is logged in. The number is shown to:
--   the space partner themselves and admins, always;
--   a car partner whose request was accepted (confirmed, running or finished);
--   everyone who is logged in, only when the space partner chose that.
CREATE OR REPLACE FUNCTION public.get_space_partners(_space_ids uuid[])
RETURNS TABLE (space_id uuid, owner_id uuid, name text, phone text, verified boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT ps.id,
         ps.owner_id,
         NULLIF(trim(p.full_name), ''),
         CASE WHEN ps.phone_visibility = 'all'
                OR ps.owner_id = auth.uid()
                OR public.has_role(auth.uid(), 'admin')
                OR EXISTS (SELECT 1 FROM public.bookings b
                           WHERE b.parking_space_id = ps.id AND b.user_id = auth.uid()
                             AND b.status IN ('confirmed', 'active', 'completed'))
              THEN ps.owner_phone END,
         COALESCE(p.is_verified, false)
  FROM public.parking_spaces ps
  JOIN public.profiles p ON p.user_id = ps.owner_id AND p.closed_at IS NULL
  WHERE ps.id = ANY(_space_ids)
    AND auth.uid() IS NOT NULL
    AND (
      ps.status = 'approved'
      OR ps.owner_id = auth.uid()
      OR public.has_role(auth.uid(), 'admin')
      OR EXISTS (SELECT 1 FROM public.bookings b
                 WHERE b.parking_space_id = ps.id AND b.user_id = auth.uid())
    );
$$;
REVOKE EXECUTE ON FUNCTION public.get_space_partners(uuid[]) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_space_partners(uuid[]) TO authenticated;

-- The single-space lookup follows the same rule
CREATE OR REPLACE FUNCTION public.get_owner_phone(_parking_space_id uuid)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT phone FROM public.get_space_partners(ARRAY[_parking_space_id]) LIMIT 1;
$$;
REVOKE EXECUTE ON FUNCTION public.get_owner_phone(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_owner_phone(uuid) TO authenticated;


-- ---------------------------------------------------------------------
-- 4. Car size on a pass request
-- ---------------------------------------------------------------------
-- Called by the app right after the request is made. Only the car
-- partner who made the request, only for a car, only while it waits.
CREATE OR REPLACE FUNCTION public.set_booking_car_size(_booking_id uuid, _car_size text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _b public.bookings%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF _car_size IS NULL OR _car_size NOT IN ('small', 'sedan', 'big') THEN
    RAISE EXCEPTION 'Choose the size of the car';
  END IF;
  SELECT * INTO _b FROM public.bookings WHERE id = _booking_id;
  IF _b.id IS NULL OR _b.user_id <> auth.uid() THEN RAISE EXCEPTION 'Booking not found'; END IF;
  IF _b.status <> 'pending' THEN RAISE EXCEPTION 'The car size can be set only while the request is waiting'; END IF;
  IF COALESCE(_b.vehicle_type, 'car') <> 'car' THEN RETURN; END IF;
  UPDATE public.bookings SET car_size = _car_size WHERE id = _booking_id;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.set_booking_car_size(uuid, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.set_booking_car_size(uuid, text) TO authenticated;


-- ---------------------------------------------------------------------
-- 5. Admin: change the details of a space
-- ---------------------------------------------------------------------
-- A value left out (NULL) is not changed. _note = '' clears the note.
CREATE OR REPLACE FUNCTION public.admin_set_space_details(
  _space_id uuid,
  _kind text DEFAULT NULL,
  _covered boolean DEFAULT NULL,
  _max_car_size text DEFAULT NULL,
  _note text DEFAULT NULL,
  _phone_visibility text DEFAULT NULL
)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _s       public.parking_spaces;
  _changes text[] := '{}';
  _note2   text := CASE WHEN _note IS NULL THEN NULL ELSE trim(_note) END;
  _summary text;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Admins only'; END IF;
  SELECT * INTO _s FROM public.parking_spaces WHERE id = _space_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Space not found'; END IF;
  IF _s.deleted_at IS NOT NULL THEN RAISE EXCEPTION 'This space was removed. Put it back first.'; END IF;

  IF _kind IS NOT NULL AND _kind IS DISTINCT FROM _s.space_kind THEN
    IF _kind NOT IN ('residential', 'commercial', 'open_land', 'other') THEN RAISE EXCEPTION 'Choose the kind of space'; END IF;
    _changes := array_append(_changes, 'kind of space'::text);
  ELSE _kind := _s.space_kind; END IF;

  IF _covered IS NOT NULL AND _covered IS DISTINCT FROM COALESCE(_s.is_covered, false) THEN
    _changes := array_append(_changes, (CASE WHEN _covered THEN 'covered' ELSE 'open to sky' END)::text);
  ELSE _covered := COALESCE(_s.is_covered, false); END IF;

  IF _max_car_size IS NOT NULL AND _max_car_size IS DISTINCT FROM _s.max_car_size THEN
    IF _max_car_size NOT IN ('small', 'sedan', 'big') THEN RAISE EXCEPTION 'Choose the biggest car that fits'; END IF;
    _changes := array_append(_changes, 'biggest car that fits'::text);
  ELSE _max_car_size := _s.max_car_size; END IF;

  IF _note2 IS NOT NULL AND _note2 IS DISTINCT FROM COALESCE(trim(_s.description), '') THEN
    IF length(_note2) > 200 THEN RAISE EXCEPTION 'The note can be up to 200 letters'; END IF;
    _changes := array_append(_changes, (CASE WHEN _note2 = '' THEN 'note removed' ELSE 'note' END)::text);
  ELSE _note2 := _s.description; END IF;

  IF _phone_visibility IS NOT NULL AND _phone_visibility IS DISTINCT FROM _s.phone_visibility THEN
    IF _phone_visibility NOT IN ('all', 'after_accept') THEN RAISE EXCEPTION 'Choose who sees the number'; END IF;
    _changes := array_append(_changes, (CASE WHEN _phone_visibility = 'all'
                                             THEN 'your number now shows to everyone who is logged in'
                                             ELSE 'your number now shows only after you accept a request' END)::text);
  ELSE _phone_visibility := _s.phone_visibility; END IF;

  IF cardinality(_changes) = 0 THEN RETURN 'Nothing changed'; END IF;

  UPDATE public.parking_spaces
  SET space_kind = _kind, is_covered = _covered, max_car_size = _max_car_size,
      description = _note2, phone_visibility = _phone_visibility
  WHERE id = _space_id;

  _summary := array_to_string(_changes, ', ');
  PERFORM public.tell_space_partner(_s.owner_id, 'space_changed_by_admin', 'Your space was updated',
    'TheParkingSpace changed "' || _s.name || '": ' || _summary || '. Write to support@theparkingspace.in if this is wrong.', _space_id);
  RETURN 'Changed: ' || _summary;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_set_space_details(uuid, text, boolean, text, text, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_space_details(uuid, text, boolean, text, text, text) TO authenticated;


-- ---------------------------------------------------------------------
-- Result row
-- ---------------------------------------------------------------------
SELECT
  'Update 25 installed' AS status,
  (SELECT count(*) FROM public.parking_spaces WHERE deleted_at IS NULL AND space_kind IS NULL) AS spaces_without_details,
  (SELECT count(*) FROM public.parking_spaces WHERE deleted_at IS NULL AND phone_visibility = 'after_accept') AS number_only_after_accept,
  NOT has_column_privilege('authenticated', 'public.parking_spaces', 'owner_phone', 'SELECT') AS number_locked;
