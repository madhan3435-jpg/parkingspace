-- =====================================================================
-- TheParkingSpace — Founder account
-- Founders have every admin right, and other admins can't block,
-- delete or demote them. Safe to run more than once.
-- (No passwords are stored in this file.)
-- =====================================================================

CREATE TABLE IF NOT EXISTS public.founders (
  user_id    uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.founders ENABLE ROW LEVEL SECURITY;
-- No policies on purpose: the app can't read or change this table directly.
-- It's managed only from the SQL Editor.

CREATE OR REPLACE FUNCTION public.is_founder(_user_id uuid DEFAULT auth.uid())
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.founders WHERE user_id = _user_id);
$$;
REVOKE EXECUTE ON FUNCTION public.is_founder(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.is_founder(uuid) TO authenticated;

-- Founders count as admins everywhere the database checks for admin
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role
  )
  OR (_role = 'admin' AND EXISTS (SELECT 1 FROM public.founders WHERE user_id = _user_id));
$$;


-- Other admins can't remove a founder's admin role ...
CREATE OR REPLACE FUNCTION public.protect_founder_roles()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NOT NULL
     AND OLD.role = 'admin'
     AND public.is_founder(OLD.user_id)
     AND NOT public.is_founder(auth.uid()) THEN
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

-- ... or block / delete the founder's profile
CREATE OR REPLACE FUNCTION public.protect_founder_profile()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NOT NULL
     AND auth.uid() <> OLD.user_id
     AND public.is_founder(OLD.user_id)
     AND NOT public.is_founder(auth.uid()) THEN
    IF TG_OP = 'DELETE' OR NEW.is_blocked IS DISTINCT FROM OLD.is_blocked THEN
      RAISE EXCEPTION 'The founder account can only be changed by the founder';
    END IF;
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.protect_founder_profile() FROM public, anon, authenticated;
DROP TRIGGER IF EXISTS protect_founder_profile ON public.profiles;
CREATE TRIGGER protect_founder_profile
  BEFORE UPDATE OR DELETE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_founder_profile();


-- Make madhan3435@gmail.com the founder (and admin) if that account exists
INSERT INTO public.founders (user_id)
SELECT id FROM auth.users WHERE lower(email) = 'madhan3435@gmail.com'
ON CONFLICT (user_id) DO NOTHING;

INSERT INTO public.user_roles (user_id, role)
SELECT id, 'admin' FROM auth.users WHERE lower(email) = 'madhan3435@gmail.com'
ON CONFLICT (user_id, role) DO NOTHING;

-- Check: should show one row with your email
SELECT u.email, f.created_at AS founder_since,
       public.has_role(u.id, 'admin') AS has_admin_rights
FROM public.founders f JOIN auth.users u ON u.id = f.user_id;
