-- =====================================================================
-- Update 8: verified badge + sign up without email
-- Safe to run more than once.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Verified badge (only the admin can give or remove it)
-- ---------------------------------------------------------------------
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS is_verified boolean NOT NULL DEFAULT false;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS verified_at timestamptz;

-- Same profile guard as before, plus: users can't change their own badge
CREATE OR REPLACE FUNCTION public.guard_profile_update()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF current_user NOT IN ('authenticated', 'anon')
     OR public.has_role(auth.uid(), 'admin') THEN
    RETURN NEW;
  END IF;

  NEW.email := OLD.email;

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

  NEW.is_blocked     := OLD.is_blocked;
  NEW.blocked_at     := OLD.blocked_at;
  NEW.blocked_reason := OLD.blocked_reason;
  NEW.is_verified    := OLD.is_verified;
  NEW.verified_at    := OLD.verified_at;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.guard_profile_update() FROM public, anon, authenticated;

-- A new profile always starts without the badge
CREATE OR REPLACE FUNCTION public.guard_profile_insert()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF current_user IN ('authenticated', 'anon') AND NOT public.has_role(auth.uid(), 'admin') THEN
    NEW.is_verified := false;
    NEW.verified_at := NULL;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.guard_profile_insert() FROM public, anon, authenticated;

DROP TRIGGER IF EXISTS guard_profile_insert ON public.profiles;
CREATE TRIGGER guard_profile_insert
  BEFORE INSERT ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_profile_insert();

-- Admin gives / removes the badge
CREATE OR REPLACE FUNCTION public.admin_set_verified(_user_id uuid, _verified boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Only the admin can do this';
  END IF;

  UPDATE public.profiles
  SET is_verified = _verified,
      verified_at = CASE WHEN _verified THEN now() ELSE NULL END
  WHERE user_id = _user_id;

  IF _verified THEN
    INSERT INTO public.notifications (user_id, type, title, message, data)
    VALUES (_user_id, 'account_verified', 'You are verified',
            'TheParkingSpace has verified your account. People now see a blue tick next to your name.',
            '{}'::jsonb);
    BEGIN
      PERFORM public.push_send(_user_id, 'You are verified',
        'People now see a blue tick next to your name.', '/profile');
    EXCEPTION WHEN others THEN NULL;  -- a failed push never blocks the badge
    END;
  END IF;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_set_verified(uuid, boolean) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_verified(uuid, boolean) TO authenticated;

-- Anyone can ask "which of these people are verified?" (shows nothing else)
CREATE OR REPLACE FUNCTION public.get_verified_user_ids(_user_ids uuid[])
RETURNS uuid[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE(array_agg(user_id), '{}')
  FROM public.profiles
  WHERE user_id = ANY(_user_ids)
    AND is_verified
    AND closed_at IS NULL;
$$;
REVOKE EXECUTE ON FUNCTION public.get_verified_user_ids(uuid[]) FROM public;
GRANT EXECUTE ON FUNCTION public.get_verified_user_ids(uuid[]) TO anon, authenticated;

-- Closing an account removes the badge
UPDATE public.profiles SET is_verified = false, verified_at = NULL
WHERE closed_at IS NOT NULL AND is_verified;


-- ---------------------------------------------------------------------
-- 2. Sign up with mobile number only (no email)
--    The app signs these people in with a hidden login address
--    <number>@phone.theparkingspace.in. It is not a real mailbox,
--    so it is never shown or stored as their email.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.hide_phone_login_email()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.email ILIKE '%@phone.theparkingspace.in' THEN
    NEW.email := NULL;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.hide_phone_login_email() FROM public, anon, authenticated;

-- "zz_" so it runs after the other profile triggers
DROP TRIGGER IF EXISTS zz_hide_phone_login_email ON public.profiles;
CREATE TRIGGER zz_hide_phone_login_email
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.hide_phone_login_email();

UPDATE public.profiles SET email = NULL WHERE email ILIKE '%@phone.theparkingspace.in';


-- ---------------------------------------------------------------------
-- Result row
-- ---------------------------------------------------------------------
SELECT
  'Update 8 installed' AS status,
  (SELECT count(*) FROM public.profiles WHERE is_verified) AS verified_users,
  (SELECT count(*) FROM public.profiles) AS all_users;
