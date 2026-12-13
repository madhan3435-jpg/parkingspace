-- Permanently lock Auth email changes after TPS email verification.
-- This protects the actual auth.users.email field, not only the profiles mirror.
CREATE OR REPLACE FUNCTION public.prevent_verified_auth_email_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  _email_is_verified boolean := false;
BEGIN
  IF NEW.email IS DISTINCT FROM OLD.email THEN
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

REVOKE ALL ON FUNCTION public.prevent_verified_auth_email_change() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS prevent_verified_auth_email_change ON auth.users;
CREATE TRIGGER prevent_verified_auth_email_change
  BEFORE UPDATE OF email ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_verified_auth_email_change();
