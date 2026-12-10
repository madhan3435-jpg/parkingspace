-- Defense in depth: the trigger must ignore client-supplied user codes
-- even though clients currently have no INSERT privilege on that column.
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

REVOKE EXECUTE ON FUNCTION public.assign_tps_user_code() FROM PUBLIC, anon, authenticated, service_role;
