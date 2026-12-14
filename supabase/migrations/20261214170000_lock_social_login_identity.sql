-- Lock the name and email identity for Google/Facebook-authenticated accounts.
-- Provider is read from app_metadata (server-controlled), never user_metadata.

CREATE OR REPLACE FUNCTION public.prevent_verified_auth_email_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  _email_is_verified boolean := false;
  _provider text := COALESCE(OLD.raw_app_meta_data->>'provider', '');
BEGIN
  IF NEW.email IS DISTINCT FROM OLD.email THEN
    IF _provider IN ('google', 'facebook') THEN
      RAISE EXCEPTION USING
        ERRCODE = '55000',
        MESSAGE = 'Your Google/Facebook sign-in email is locked. Contact TheParkingSpace support if it needs correction.';
    END IF;

    SELECT COALESCE(p.email_verified, false)
      INTO _email_is_verified
      FROM public.profiles AS p
      WHERE p.user_id = OLD.id;

    IF COALESCE(_email_is_verified, false) THEN
      RAISE EXCEPTION USING
        ERRCODE = '55000',
        MESSAGE = 'This email address is locked because it has been verified. Contact TheParkingSpace support for account recovery.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION private.prevent_social_identity_name_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  _provider text := COALESCE(OLD.raw_app_meta_data->>'provider', '');
  _key text;
BEGIN
  IF _provider IN ('google', 'facebook') THEN
    FOREACH _key IN ARRAY ARRAY['full_name', 'name', 'given_name', 'family_name']
    LOOP
      IF OLD.raw_user_meta_data ? _key THEN
        NEW.raw_user_meta_data := jsonb_set(
          COALESCE(NEW.raw_user_meta_data, '{}'::jsonb),
          ARRAY[_key],
          OLD.raw_user_meta_data -> _key,
          true
        );
      ELSE
        NEW.raw_user_meta_data := COALESCE(NEW.raw_user_meta_data, '{}'::jsonb) - _key;
      END IF;
    END LOOP;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.prevent_social_identity_name_change() FROM PUBLIC, anon, authenticated, service_role;

DROP TRIGGER IF EXISTS prevent_social_identity_name_change ON auth.users;
CREATE TRIGGER prevent_social_identity_name_change
  BEFORE UPDATE OF raw_user_meta_data ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION private.prevent_social_identity_name_change();

CREATE OR REPLACE FUNCTION public.guard_profile_update()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  _provider text := COALESCE(auth.jwt() -> 'app_metadata' ->> 'provider', '');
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

  IF _provider IN ('google', 'facebook') THEN
    NEW.full_name := OLD.full_name;
  END IF;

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
  NEW.blocked_until := OLD.blocked_until;
  NEW.blocked_reason := OLD.blocked_reason;
  NEW.is_verified := OLD.is_verified;
  NEW.verified_at := OLD.verified_at;
  NEW.closed_at := OLD.closed_at;
  RETURN NEW;
END;
$$;
