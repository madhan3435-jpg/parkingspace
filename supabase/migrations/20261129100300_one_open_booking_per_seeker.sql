-- Enforce one open booking per Space Seeker account across hourly/monthly
-- and car/bike categories. Existing vehicle validation is preserved.
CREATE OR REPLACE FUNCTION public.check_new_booking_rules(
  _user_id uuid,
  _booking_type text,
  _vehicle_type text,
  _vehicle_number text,
  _for_self boolean,
  _driver_name text,
  _driver_phone text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _label text := CASE _vehicle_type WHEN 'bike' THEN 'bike' ELSE 'car' END;
BEGIN
  IF _vehicle_type NOT IN ('car', 'bike') THEN
    RAISE EXCEPTION 'Choose car or bike';
  END IF;

  IF NOT public.valid_vehicle_number(_vehicle_number) THEN
    RAISE EXCEPTION 'Enter a valid vehicle number, like TS 09 AB 1234';
  END IF;

  IF NOT COALESCE(_for_self, true) THEN
    IF length(trim(COALESCE(_driver_name, ''))) < 2 THEN
      RAISE EXCEPTION 'Enter the name of the person who will park';
    END IF;
    IF COALESCE(_driver_phone, '') !~ '^\+91[6-9][0-9]{9}$' THEN
      RAISE EXCEPTION 'Enter a valid 10-digit mobile number for the person who will park';
    END IF;
  END IF;

  -- Serialize requests from this account so two near-simultaneous attempts
  -- cannot both pass the one-open-booking rule.
  PERFORM pg_advisory_xact_lock(hashtextextended(_user_id::text, 0));

  IF EXISTS (
    SELECT 1
    FROM public.bookings
    WHERE user_id = _user_id
      AND status IN ('pending', 'confirmed', 'active')
  ) THEN
    RAISE EXCEPTION 'You already have an open booking. Finish or cancel it before requesting another parking space.';
  END IF;

  -- Keep the existing same-vehicle protection for bookings across accounts.
  IF EXISTS (
    SELECT 1
    FROM public.bookings
    WHERE vehicle_number = _vehicle_number
      AND status IN ('pending', 'confirmed', 'active')
  ) THEN
    RAISE EXCEPTION 'This vehicle (%) already has an open booking or pass', _vehicle_number;
  END IF;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.check_new_booking_rules(uuid, text, text, text, boolean, text, text)
FROM public, anon, authenticated;
