-- Reapply deliberate TPS-specific hardening after importing the reviewed
-- production function bodies.

CREATE OR REPLACE FUNCTION public.assign_tps_user_code()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  _month_key text;
  _next integer;
BEGIN
  -- current_user changes to the SECURITY DEFINER owner. auth.role() retains
  -- the caller's JWT role, so clients cannot self-assign a user_code.
  IF auth.role() IN ('authenticated', 'anon') THEN
    NEW.user_code := NULL;
  END IF;

  IF NEW.user_code IS NOT NULL THEN
    RETURN NEW;
  END IF;

  _month_key := to_char(COALESCE(NEW.created_at, now()) AT TIME ZONE 'Asia/Kolkata', 'YYMM');

  INSERT INTO private.tps_user_code_counters (month_key, last_number)
  VALUES (_month_key, 1)
  ON CONFLICT (month_key) DO UPDATE
    SET last_number = private.tps_user_code_counters.last_number + 1
  RETURNING last_number INTO _next;

  NEW.user_code := public.tps_user_code_for_number(_month_key, _next);
  RETURN NEW;
END;
$$;

-- The trigger body schema-qualifies its dependencies, so an empty search_path
-- is safe and prevents object-shadowing.
ALTER FUNCTION public.guard_message_insert() SET search_path = '';

-- Do not reveal whether a booking exists to a user who does not own its space.
CREATE OR REPLACE FUNCTION public.check_booking_code(_booking_id uuid, _code text, _stage text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  _b public.bookings%ROWTYPE;
  _c public.booking_codes%ROWTYPE;
  _expected text;
  _left int;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.bookings b
    JOIN public.parking_spaces ps ON ps.id = b.parking_space_id
    WHERE b.id = _booking_id AND ps.owner_id = auth.uid()
  ) THEN
    RAISE EXCEPTION 'Only the parking owner can enter this code';
  END IF;

  SELECT * INTO _b FROM public.bookings WHERE id = _booking_id FOR UPDATE;
  IF _b.id IS NULL THEN RAISE EXCEPTION 'Booking not found'; END IF;

  IF _stage = 'check_out' AND _b.booking_type = 'monthly' THEN
    RETURN jsonb_build_object('ok', false, 'message',
      'A monthly pass has no leaving code. It ends by itself after 30 days.');
  END IF;

  IF _stage = 'check_in' AND _b.status <> 'confirmed' THEN
    RETURN jsonb_build_object('ok', false, 'message',
      CASE WHEN _b.status = 'active' THEN 'This driver is already checked in.'
           ELSE 'This booking is ' || _b.status || '.' END);
  END IF;
  IF _stage = 'check_out' AND _b.status <> 'active' THEN
    RETURN jsonb_build_object('ok', false, 'message',
      CASE WHEN _b.status = 'completed' THEN 'This booking is already finished.'
           ELSE 'The driver hasn''t checked in yet.' END);
  END IF;

  SELECT * INTO _c FROM public.booking_codes WHERE booking_id = _booking_id FOR UPDATE;
  IF _c.booking_id IS NULL THEN
    RAISE EXCEPTION 'No code for this booking. Please contact support.';
  END IF;

  IF _c.locked_until IS NOT NULL AND _c.locked_until > now() THEN
    RETURN jsonb_build_object('ok', false, 'message',
      'Too many wrong codes. Try again in ' ||
      GREATEST(1, ceil(extract(epoch FROM (_c.locked_until - now())) / 60))::int || ' min.');
  END IF;

  _expected := CASE WHEN _stage = 'check_in' THEN _c.check_in_code ELSE _c.check_out_code END;

  IF trim(COALESCE(_code, '')) <> _expected THEN
    _left := 5 - (_c.failed_attempts + 1);
    IF _left <= 0 THEN
      UPDATE public.booking_codes
      SET failed_attempts = 0, locked_until = now() + interval '15 minutes'
      WHERE booking_id = _booking_id;
      RETURN jsonb_build_object('ok', false, 'message',
        'Wrong code. Too many tries, so entry is paused for 15 min.');
    END IF;
    UPDATE public.booking_codes
    SET failed_attempts = failed_attempts + 1
    WHERE booking_id = _booking_id;
    RETURN jsonb_build_object('ok', false, 'message',
      'Wrong code. Ask the driver to check My Bookings. ' || _left ||
      CASE WHEN _left = 1 THEN ' try left.' ELSE ' tries left.' END);
  END IF;

  UPDATE public.booking_codes
  SET failed_attempts = 0, locked_until = NULL
  WHERE booking_id = _booking_id;

  RETURN jsonb_build_object('ok', true);
END;
$$;


-- Store a phone-only account as having no email address in the profile.
-- A synthetic Auth alias must never appear as a verified/contactable email.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  _name text := COALESCE(
    NULLIF(trim(NEW.raw_user_meta_data->>'full_name'), ''),
    NULLIF(trim(NEW.raw_user_meta_data->>'name'), '')
  );
  _phone text := NULLIF(trim(COALESCE(NEW.raw_user_meta_data->>'phone', NEW.phone)), '');
  _email text := CASE
    WHEN NEW.email ILIKE '%@phone.theparkingspace.in' THEN NULL
    ELSE NEW.email
  END;
  _email_verified boolean := (
    NEW.email_confirmed_at IS NOT NULL
    AND NEW.email IS NOT NULL
    AND NEW.email NOT ILIKE '%@phone.theparkingspace.in'
  );
BEGIN
  INSERT INTO public.profiles (
    user_id, full_name, email, phone, email_verified, email_verified_at
  )
  VALUES (
    NEW.id, _name, _email, _phone, _email_verified,
    CASE WHEN _email_verified THEN NEW.email_confirmed_at ELSE NULL END
  )
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, 'driver'::public.app_role)
  ON CONFLICT (user_id, role) DO NOTHING;

  BEGIN
    PERFORM public.tell_admins(
      'new_signup',
      'New sign-up',
      concat_ws(' · ', COALESCE(_name, 'No name given'), COALESCE(_phone, 'No mobile number'), _email),
      '/admin/users',
      jsonb_build_object('user_id', NEW.id),
      NEW.id
    );
  EXCEPTION WHEN others THEN
    RAISE NOTICE 'Sign-up admin alert not sent: %', SQLERRM;
  END;

  RETURN NEW;
END;
$$;

-- Changing the Auth email invalidates verification for the old address.
-- Phone-only synthetic aliases are normalised to NULL in profiles.
CREATE OR REPLACE FUNCTION public.sync_profile_email()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  _email text := CASE
    WHEN NEW.email ILIKE '%@phone.theparkingspace.in' THEN NULL
    ELSE NEW.email
  END;
  _verified boolean := (
    NEW.email_confirmed_at IS NOT NULL
    AND NEW.email IS NOT NULL
    AND NEW.email NOT ILIKE '%@phone.theparkingspace.in'
  );
BEGIN
  UPDATE public.profiles
  SET email = _email,
      email_verified = _verified,
      email_verified_at = CASE WHEN _verified THEN NEW.email_confirmed_at ELSE NULL END
  WHERE user_id = NEW.id;
  RETURN NEW;
END;
$$;
