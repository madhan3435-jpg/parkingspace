-- Profile rows are user-editable, but system identity and verification fields are not.
REVOKE INSERT, UPDATE ON TABLE public.profiles FROM anon, authenticated;

GRANT INSERT (user_id, full_name, phone)
ON TABLE public.profiles TO authenticated;

GRANT UPDATE (user_id, full_name, phone, avatar_url, govt_id_type, govt_id_number, preferred_role, is_first_login)
ON TABLE public.profiles TO authenticated;

-- Protect system-managed profile fields even if a future grant is widened.
CREATE OR REPLACE FUNCTION public.guard_profile_update()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;

  NEW.id := OLD.id;
  NEW.user_id := OLD.user_id;
  NEW.created_at := OLD.created_at;
  NEW.updated_at := now();
  NEW.email := OLD.email;
  NEW.user_code := OLD.user_code;
  NEW.email_verified := OLD.email_verified;
  NEW.email_verified_at := OLD.email_verified_at;

  IF public.setting_flag('required_fields', 'profile_phone', true)
     AND (NEW.phone IS NULL OR trim(NEW.phone) = '')
     AND OLD.phone IS NOT NULL AND trim(OLD.phone) <> '' THEN
    RAISE EXCEPTION 'Phone number is required';
  END IF;

  IF NEW.phone IS DISTINCT FROM OLD.phone THEN
    NEW.phone_verified := false;
  ELSE
    NEW.phone_verified := OLD.phone_verified;
  END IF;

  IF NEW.govt_id_number IS DISTINCT FROM OLD.govt_id_number
     OR NEW.govt_id_type IS DISTINCT FROM OLD.govt_id_type THEN
    NEW.govt_id_verified := false;
  ELSE
    NEW.govt_id_verified := OLD.govt_id_verified;
  END IF;

  NEW.is_blocked := OLD.is_blocked;
  NEW.blocked_at := OLD.blocked_at;
  NEW.blocked_reason := OLD.blocked_reason;
  NEW.is_verified := OLD.is_verified;
  NEW.verified_at := OLD.verified_at;
  NEW.govt_id_verified := OLD.govt_id_verified;
  NEW.closed_at := OLD.closed_at;
  RETURN NEW;
END;
$$;

-- Client-supplied TPS IDs are ignored; the server assigns the permanent ID.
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

-- Trigger functions do not need client EXECUTE grants. Revoke the default
-- PUBLIC grant after assign_tps_user_code() has been created.
REVOKE EXECUTE ON FUNCTION public.assign_tps_user_code() FROM PUBLIC, anon, authenticated, service_role;

-- The profile trigger uses the protected server-side user-code allocator.
DROP TRIGGER IF EXISTS assign_tps_user_code_before_insert ON public.profiles;
CREATE TRIGGER assign_tps_user_code_before_insert
BEFORE INSERT ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.assign_tps_user_code();
