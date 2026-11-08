-- =====================================================================
-- TheParkingSpace — changes 1–4 + booking safety
-- Safe to run more than once. Run the whole file in Supabase SQL Editor.
-- =====================================================================


-- ---------------------------------------------------------------------
-- A. New sign-ups: save email + phone into profiles, give "driver" role
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (user_id, full_name, email, phone)
  VALUES (
    NEW.id,
    NEW.raw_user_meta_data->>'full_name',
    NEW.email,
    NULLIF(trim(NEW.raw_user_meta_data->>'phone'), '')
  )
  ON CONFLICT (user_id) DO NOTHING;

  -- With "confirm email" on, the app can't insert this itself (no session yet)
  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, 'driver')
  ON CONFLICT (user_id, role) DO NOTHING;

  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM public, anon, authenticated;


-- ---------------------------------------------------------------------
-- B. Keep profiles.email equal to the sign-in email (read-only copy)
-- ---------------------------------------------------------------------
UPDATE public.profiles p
SET email = u.email
FROM auth.users u
WHERE p.user_id = u.id
  AND p.email IS DISTINCT FROM u.email;

CREATE OR REPLACE FUNCTION public.sync_profile_email()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.profiles SET email = NEW.email WHERE user_id = NEW.id;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.sync_profile_email() FROM public, anon, authenticated;

DROP TRIGGER IF EXISTS on_auth_user_email_changed ON auth.users;
CREATE TRIGGER on_auth_user_email_changed
  AFTER UPDATE OF email ON auth.users
  FOR EACH ROW
  WHEN (OLD.email IS DISTINCT FROM NEW.email)
  EXECUTE FUNCTION public.sync_profile_email();


-- ---------------------------------------------------------------------
-- C. Profile guard: users can't change their email, verified flags or
--    blocked status from the app; phone can't be removed once set.
--    (Admins and server-side functions are not restricted.)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.guard_profile_update()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  -- Only restrict direct calls from the app, and never admins
  IF current_user NOT IN ('authenticated', 'anon')
     OR public.has_role(auth.uid(), 'admin') THEN
    RETURN NEW;
  END IF;

  -- 1. Email is read-only
  NEW.email := OLD.email;

  -- 2. Phone is required once set, and a new number is no longer verified
  IF NEW.phone IS NULL OR trim(NEW.phone) = '' THEN
    IF OLD.phone IS NOT NULL AND trim(OLD.phone) <> '' THEN
      RAISE EXCEPTION 'Phone number is required';
    END IF;
  END IF;
  IF NEW.phone IS DISTINCT FROM OLD.phone THEN
    NEW.phone_verified := false;
  ELSE
    NEW.phone_verified := OLD.phone_verified;
  END IF;

  -- 3. Only admins can verify IDs; re-submitting an ID resets verification
  IF NEW.govt_id_number IS DISTINCT FROM OLD.govt_id_number
     OR NEW.govt_id_type IS DISTINCT FROM OLD.govt_id_type THEN
    NEW.govt_id_verified := false;
  ELSE
    NEW.govt_id_verified := OLD.govt_id_verified;
  END IF;

  -- 4. Users can't unblock themselves
  NEW.is_blocked     := OLD.is_blocked;
  NEW.blocked_at     := OLD.blocked_at;
  NEW.blocked_reason := OLD.blocked_reason;

  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.guard_profile_update() FROM public, anon, authenticated;

DROP TRIGGER IF EXISTS guard_profile_update ON public.profiles;
CREATE TRIGGER guard_profile_update
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_profile_update();


-- ---------------------------------------------------------------------
-- D. New listings must have a valid phone and a full address.
--    Named "aa_" so it runs before zz_auto_approve_parking_space.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.require_listing_contact()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF public.has_role(auth.uid(), 'admin') THEN
    RETURN NEW;
  END IF;

  IF NEW.owner_phone IS NULL OR NEW.owner_phone !~ '^\+91[6-9][0-9]{9}$' THEN
    RAISE EXCEPTION 'A valid 10-digit Indian mobile number is required';
  END IF;

  IF NEW.address IS NULL OR length(trim(NEW.address)) < 15 THEN
    RAISE EXCEPTION 'Please enter the full address';
  END IF;

  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.require_listing_contact() FROM public, anon, authenticated;

DROP TRIGGER IF EXISTS aa_require_listing_contact ON public.parking_spaces;
CREATE TRIGGER aa_require_listing_contact
  BEFORE INSERT ON public.parking_spaces
  FOR EACH ROW EXECUTE FUNCTION public.require_listing_contact();


-- ---------------------------------------------------------------------
-- E. Booking function: no more "heavy" vehicles. Also includes free-slot
--    tracking from drizzle/migrations (safe if that was already run).
-- ---------------------------------------------------------------------
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS vehicle_count integer NOT NULL DEFAULT 1;

CREATE OR REPLACE FUNCTION public.create_booking(
  _parking_space_id uuid,
  _hours integer,
  _vehicle_type text DEFAULT 'car',
  _vehicle_count integer DEFAULT 1,
  _start_time timestamptz DEFAULT now()
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  _user_id uuid; _rate numeric; _amount numeric; _platform_fee numeric := 0;
  _total_amount numeric; _end_time timestamptz; _booking_id uuid; _space RECORD;
BEGIN
  _user_id := auth.uid();
  IF _user_id IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF _hours < 1 OR _hours > 24 THEN RAISE EXCEPTION 'Hours must be between 1 and 24'; END IF;
  IF _vehicle_count < 1 OR _vehicle_count > 5 THEN RAISE EXCEPTION 'Vehicle count must be between 1 and 5'; END IF;
  IF _vehicle_type NOT IN ('car', 'bike') THEN RAISE EXCEPTION 'Invalid vehicle type'; END IF;

  SELECT * INTO _space FROM public.parking_spaces
  WHERE id = _parking_space_id AND status = 'approved' AND is_available = true
  FOR UPDATE;
  IF _space IS NULL THEN RAISE EXCEPTION 'Parking space not found or unavailable'; END IF;
  IF _space.owner_id = _user_id THEN RAISE EXCEPTION 'You cannot book your own parking space'; END IF;
  IF _space.available_slots < _vehicle_count THEN
    RAISE EXCEPTION 'Not enough free slots left. Only % available.', GREATEST(_space.available_slots, 0);
  END IF;

  CASE _vehicle_type
    WHEN 'car'  THEN _rate := COALESCE(NULLIF(_space.car_rate, 0), _space.hourly_rate);
    WHEN 'bike' THEN _rate := COALESCE(NULLIF(_space.bike_rate, 0), round(_space.hourly_rate * 0.4));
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
$$;
REVOKE EXECUTE ON FUNCTION public.create_booking(uuid, integer, text, integer, timestamptz) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.create_booking(uuid, integer, text, integer, timestamptz) TO authenticated;

CREATE OR REPLACE FUNCTION public.restore_slots_on_booking_end()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF OLD.status IN ('pending','confirmed','active') AND NEW.status IN ('cancelled','completed') THEN
      UPDATE public.parking_spaces
      SET available_slots = LEAST(total_slots, available_slots + COALESCE(NEW.vehicle_count, 1))
      WHERE id = NEW.parking_space_id;
    END IF;
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    IF OLD.status IN ('pending','confirmed','active') THEN
      UPDATE public.parking_spaces
      SET available_slots = LEAST(total_slots, available_slots + COALESCE(OLD.vehicle_count, 1))
      WHERE id = OLD.parking_space_id;
    END IF;
    RETURN OLD;
  END IF;
  RETURN NULL;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.restore_slots_on_booking_end() FROM public, anon, authenticated;

DROP TRIGGER IF EXISTS on_booking_end_restore_slots ON public.bookings;
CREATE TRIGGER on_booking_end_restore_slots
  AFTER UPDATE OF status OR DELETE ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.restore_slots_on_booking_end();


-- ---------------------------------------------------------------------
-- F. Bookings stay "pending" until the owner approves
-- ---------------------------------------------------------------------

-- F1. Undo any earlier auto-confirm: default back to pending, and drop any
--     extra trigger on bookings that sets 'confirmed' (known triggers kept).
ALTER TABLE public.bookings ALTER COLUMN status SET DEFAULT 'pending';

DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT t.tgname, p.proname
    FROM pg_trigger t
    JOIN pg_proc p ON p.oid = t.tgfoid
    WHERE t.tgrelid = 'public.bookings'::regclass
      AND NOT t.tgisinternal
      AND p.proname NOT IN (
        'update_updated_at_column',
        'notify_owner_on_booking',
        'notify_user_on_booking_status_change',
        'restore_slots_on_booking_end',
        'guard_booking_changes'
      )
      AND p.prosrc ILIKE '%confirmed%'
  LOOP
    EXECUTE format('DROP TRIGGER %I ON public.bookings', r.tgname);
    RAISE NOTICE 'Removed auto-confirm trigger % (function %)', r.tgname, r.proname;
  END LOOP;
END $$;

-- F2. Security trigger:
--   * bookings can only be created via create_booking(), always as pending
--   * only the space owner or an admin can confirm / activate / complete
--   * drivers can only cancel; nobody but admins can change prices or times
CREATE OR REPLACE FUNCTION public.guard_booking_changes()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  _is_admin boolean := public.has_role(auth.uid(), 'admin');
  _is_owner boolean;
BEGIN
  -- Server jobs / SQL Editor (no logged-in user) and admins are not restricted
  IF auth.uid() IS NULL OR _is_admin THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    -- The app must book through create_booking(), which sets the price
    -- server-side. Direct inserts from the browser are refused.
    IF current_user IN ('authenticated', 'anon') THEN
      RAISE EXCEPTION 'Please book through the app';
    END IF;
    NEW.status := 'pending';
    RETURN NEW;
  END IF;

  -- UPDATE
  SELECT EXISTS (
    SELECT 1 FROM public.parking_spaces ps
    WHERE ps.id = OLD.parking_space_id AND ps.owner_id = auth.uid()
  ) INTO _is_owner;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF OLD.status IN ('cancelled', 'completed') THEN
      RAISE EXCEPTION 'This booking is already %', OLD.status;
    END IF;
    IF NOT _is_owner AND NEW.status <> 'cancelled' THEN
      RAISE EXCEPTION 'Only the parking owner can % a booking',
        CASE NEW.status WHEN 'confirmed' THEN 'confirm' ELSE 'change the status of' END;
    END IF;
  END IF;

  -- Price, time, space and driver can't be edited from the app
  NEW.user_id          := OLD.user_id;
  NEW.parking_space_id := OLD.parking_space_id;
  NEW.start_time       := OLD.start_time;
  NEW.end_time         := OLD.end_time;
  NEW.hours            := OLD.hours;
  NEW.amount           := OLD.amount;
  NEW.platform_fee     := OLD.platform_fee;
  NEW.total_amount     := OLD.total_amount;
  NEW.vehicle_count    := OLD.vehicle_count;

  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.guard_booking_changes() FROM public, anon, authenticated;

-- "zzz_" so it runs after any other BEFORE trigger and has the final say
DROP TRIGGER IF EXISTS zzz_guard_booking_changes ON public.bookings;
CREATE TRIGGER zzz_guard_booking_changes
  BEFORE INSERT OR UPDATE ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.guard_booking_changes();


-- ---------------------------------------------------------------------
-- G. Check: what's now on listings and bookings
-- ---------------------------------------------------------------------
SELECT event_object_table AS table_name,
       trigger_name,
       action_timing || ' ' || string_agg(event_manipulation, ' / ') AS fires
FROM information_schema.triggers
WHERE event_object_schema = 'public'
  AND event_object_table IN ('parking_spaces', 'bookings', 'profiles')
GROUP BY event_object_table, trigger_name, action_timing
ORDER BY 1, 2;
