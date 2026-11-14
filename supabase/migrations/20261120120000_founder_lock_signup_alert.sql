-- =====================================================================
-- Update 21: founder lock, account repair at login, new sign-up alert
-- Run AFTER 20261119120000_counts_profile_repair_city_interest.sql.
-- Safe to run more than once.
--
--   1. The founder's profile can be changed only by the founder. Nobody
--      else (not even another admin) can edit, block, close or delete it,
--      and nobody can delete it from the app at all.
--   2. Every time someone logs in, the app asks the database to check the
--      account: a missing profile or role is put back. The founder also
--      gets the admin role put back if it is missing.
--   3. Every admin gets a message (bell + push) when a new person signs up.
--      A problem with the message never stops the sign-up.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. Founder lock
-- ---------------------------------------------------------------------
-- The founder list must exist (it was made on 8 Nov; kept here so this
-- file also works on a database that missed that step).
CREATE TABLE IF NOT EXISTS public.founders (
  user_id    uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.founders ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.founders FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.is_founder(_user_id uuid DEFAULT auth.uid())
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.founders WHERE user_id = _user_id);
$$;
REVOKE EXECUTE ON FUNCTION public.is_founder(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.is_founder(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.protect_founder_profile()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NOT public.is_founder(OLD.user_id) THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  -- From the app (someone is logged in)
  IF auth.uid() IS NOT NULL THEN
    IF TG_OP = 'DELETE' THEN
      RAISE EXCEPTION 'The founder account can''t be deleted';
    END IF;
    IF auth.uid() <> OLD.user_id THEN
      RAISE EXCEPTION 'The founder account can only be changed by the founder';
    END IF;
  END IF;

  -- A founder is never blocked or closed
  IF TG_OP = 'UPDATE' THEN
    NEW.user_id        := OLD.user_id;
    NEW.is_blocked     := false;
    NEW.blocked_at     := NULL;
    NEW.blocked_reason := NULL;
    NEW.closed_at      := NULL;
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.protect_founder_profile() FROM public, anon, authenticated;

DROP TRIGGER IF EXISTS protect_founder_profile ON public.profiles;
CREATE TRIGGER protect_founder_profile
  BEFORE UPDATE OR DELETE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_founder_profile();

-- The founder's roles: nobody else can change or remove them
CREATE OR REPLACE FUNCTION public.protect_founder_roles()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NOT NULL
     AND auth.uid() <> OLD.user_id
     AND public.is_founder(OLD.user_id) THEN
    RAISE EXCEPTION 'The founder account can only be changed by the founder';
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.protect_founder_roles() FROM public, anon, authenticated;

DROP TRIGGER IF EXISTS protect_founder_roles ON public.user_roles;
CREATE TRIGGER protect_founder_roles
  BEFORE UPDATE OR DELETE ON public.user_roles
  FOR EACH ROW EXECUTE FUNCTION public.protect_founder_roles();

-- Put the founder's own records right, now
INSERT INTO public.profiles (user_id, full_name, email, phone)
SELECT u.id,
       NULLIF(trim(u.raw_user_meta_data->>'full_name'), ''),
       u.email,
       NULLIF(trim(u.raw_user_meta_data->>'phone'), '')
FROM auth.users u JOIN public.founders f ON f.user_id = u.id
WHERE NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.user_id = u.id)
ON CONFLICT (user_id) DO NOTHING;

INSERT INTO public.user_roles (user_id, role)
SELECT f.user_id, 'admin' FROM public.founders f
ON CONFLICT (user_id, role) DO NOTHING;

UPDATE public.profiles p
SET is_blocked = false, blocked_at = NULL, blocked_reason = NULL, closed_at = NULL
FROM public.founders f
WHERE f.user_id = p.user_id
  AND (p.is_blocked IS TRUE OR p.closed_at IS NOT NULL);


-- ---------------------------------------------------------------------
-- 2. Account check at login
-- ---------------------------------------------------------------------
-- Returns {"is_founder": true/false, "repaired": true/false}
CREATE OR REPLACE FUNCTION public.ensure_my_account()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _uid      uuid := auth.uid();
  _founder  boolean;
  _repaired boolean := false;
  _n        integer;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  _founder := EXISTS (SELECT 1 FROM public.founders WHERE user_id = _uid);

  INSERT INTO public.profiles (user_id, full_name, email, phone)
  SELECT u.id,
         NULLIF(trim(u.raw_user_meta_data->>'full_name'), ''),
         u.email,
         NULLIF(trim(u.raw_user_meta_data->>'phone'), '')
  FROM auth.users u
  WHERE u.id = _uid
  ON CONFLICT (user_id) DO NOTHING;
  GET DIAGNOSTICS _n = ROW_COUNT;
  IF _n > 0 THEN _repaired := true; END IF;

  IF NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _uid) THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (_uid, 'driver')
    ON CONFLICT (user_id, role) DO NOTHING;
    _repaired := true;
  END IF;

  IF _founder THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (_uid, 'admin')
    ON CONFLICT (user_id, role) DO NOTHING;
    GET DIAGNOSTICS _n = ROW_COUNT;
    IF _n > 0 THEN _repaired := true; END IF;
  END IF;

  RETURN jsonb_build_object('is_founder', _founder, 'repaired', _repaired);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.ensure_my_account() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.ensure_my_account() TO authenticated;


-- ---------------------------------------------------------------------
-- 3. New sign-up alert for admins
-- ---------------------------------------------------------------------
-- Tell every admin (founders included). Never raises.
CREATE OR REPLACE FUNCTION public.tell_admins(_type text, _title text, _message text, _path text, _data jsonb, _except uuid DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _admin uuid;
BEGIN
  FOR _admin IN
    SELECT user_id FROM public.founders
    UNION
    SELECT user_id FROM public.user_roles WHERE role = 'admin'
  LOOP
    IF _admin IS DISTINCT FROM _except THEN
      BEGIN
        PERFORM public.tell_user(_admin, _type, _title, _message, _path, _data);
      EXCEPTION WHEN others THEN
        RAISE NOTICE 'Admin not told: %', SQLERRM;
      END;
    END IF;
  END LOOP;
EXCEPTION WHEN others THEN
  RAISE NOTICE 'Admins not told: %', SQLERRM;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.tell_admins(text, text, text, text, jsonb, uuid) FROM public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _name  text := NULLIF(trim(NEW.raw_user_meta_data->>'full_name'), '');
  _phone text := NULLIF(trim(NEW.raw_user_meta_data->>'phone'), '');
  _email text := CASE WHEN NEW.email ILIKE '%@phone.theparkingspace.in' THEN NULL ELSE NEW.email END;
BEGIN
  INSERT INTO public.profiles (user_id, full_name, email, phone)
  VALUES (NEW.id, NEW.raw_user_meta_data->>'full_name', NEW.email, _phone)
  ON CONFLICT (user_id) DO NOTHING;

  -- With "confirm email" on, the app can't insert this itself (no session yet)
  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, 'driver')
  ON CONFLICT (user_id, role) DO NOTHING;

  -- Tell the admins. A problem here must never stop the sign-up.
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
    RAISE NOTICE 'Sign-up alert not sent: %', SQLERRM;
  END;

  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM public, anon, authenticated;


-- ---------------------------------------------------------------------
-- Result row
-- ---------------------------------------------------------------------
SELECT
  'Update 21 installed' AS status,
  (SELECT count(*) FROM public.founders) AS founders,
  (SELECT COALESCE(string_agg(COALESCE(u.email, u.id::text), ', '), 'NO FOUNDER FOUND')
     FROM public.founders f JOIN auth.users u ON u.id = f.user_id) AS founder_account,
  (SELECT COALESCE(bool_and(public.has_role(f.user_id, 'admin')
                            AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.user_id = f.user_id)), false)
     FROM public.founders f) AS founder_is_admin_with_profile,
  (SELECT count(*) FROM (SELECT user_id FROM public.founders
                         UNION SELECT user_id FROM public.user_roles WHERE role = 'admin') a) AS admins_who_get_signup_alerts;
