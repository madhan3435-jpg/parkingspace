-- Founder/Admin customer profile permissions.
-- Customers may update their own editable profile fields. Admins may only
-- review profiles and use the dedicated block/unblock RPC. Only the Founder
-- may run the account anonymisation/deactivation workflow.

DROP POLICY IF EXISTS "Admins can update any profile" ON public.profiles;
DROP POLICY IF EXISTS "Admins can delete profiles" ON public.profiles;

DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
CREATE POLICY "Users can update own profile"
ON public.profiles
FOR UPDATE
TO authenticated
USING ((select auth.uid()) = user_id)
WITH CHECK ((select auth.uid()) = user_id);

CREATE OR REPLACE FUNCTION public.guard_profile_update()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') THEN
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

  NEW.is_blocked       := OLD.is_blocked;
  NEW.blocked_at       := OLD.blocked_at;
  NEW.blocked_reason   := OLD.blocked_reason;
  NEW.is_verified      := OLD.is_verified;
  NEW.verified_at      := OLD.verified_at;
  NEW.govt_id_verified := OLD.govt_id_verified;
  NEW.closed_at        := OLD.closed_at;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_set_user_blocked(
  _user_id uuid,
  _blocked boolean,
  _reason text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Admins only';
  END IF;
  IF _user_id IS NULL OR _user_id = auth.uid() THEN
    RAISE EXCEPTION 'You cannot block your own account';
  END IF;
  IF _blocked IS NULL THEN
    RAISE EXCEPTION 'Choose whether to block or unblock this customer';
  END IF;
  IF public.is_founder(_user_id) OR public.has_role(_user_id, 'admin') THEN
    RAISE EXCEPTION 'Admin and Founder accounts cannot be managed as customers';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE user_id = _user_id) THEN
    RAISE EXCEPTION 'Customer profile not found';
  END IF;
  IF NOT _blocked AND EXISTS (
    SELECT 1 FROM public.profiles WHERE user_id = _user_id AND closed_at IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'A deleted customer profile cannot be unblocked';
  END IF;

  UPDATE public.profiles
  SET is_blocked = _blocked,
      blocked_at = CASE WHEN _blocked THEN now() ELSE NULL END,
      blocked_reason = CASE WHEN _blocked THEN NULLIF(left(trim(COALESCE(_reason, '')), 500), '') ELSE NULL END
  WHERE user_id = _user_id;

  INSERT INTO public.user_activity_log (user_id, action, resource_type, resource_id, metadata)
  VALUES (
    auth.uid(),
    CASE WHEN _blocked THEN 'admin_block_customer' ELSE 'admin_unblock_customer' END,
    'profile',
    _user_id,
    jsonb_build_object('target_user_id', _user_id, 'reason', CASE WHEN _blocked THEN NULLIF(left(trim(COALESCE(_reason, '')), 500), '') ELSE NULL END)
  );
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_set_user_blocked(uuid, boolean, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_user_blocked(uuid, boolean, text) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.admin_close_account(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.admin_set_verified(uuid, boolean) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.founder_delete_customer_profile(
  _user_id uuid,
  _reason text DEFAULT NULL
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  _login_removed boolean := true;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_founder(auth.uid()) THEN
    RAISE EXCEPTION 'Only the Founder can delete a customer profile';
  END IF;
  IF _user_id IS NULL OR _user_id = auth.uid() THEN
    RAISE EXCEPTION 'You cannot delete your own account from here';
  END IF;
  IF public.is_founder(_user_id) OR public.has_role(_user_id, 'admin') THEN
    RAISE EXCEPTION 'Admin and Founder profiles cannot be deleted here';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE user_id = _user_id) THEN
    RAISE EXCEPTION 'Customer profile not found';
  END IF;

  IF EXISTS (SELECT 1 FROM public.bookings WHERE user_id = _user_id AND status = 'active') THEN
    RAISE EXCEPTION 'This person is parked right now, or has a running monthly pass. Delete the profile after it ends.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.bookings b
    JOIN public.parking_spaces s ON s.id = b.parking_space_id
    WHERE s.owner_id = _user_id AND b.status = 'active'
  ) THEN
    RAISE EXCEPTION 'A car is parked at this person''s space, or a monthly pass is running there. Delete the profile after it ends.';
  END IF;

  INSERT INTO public.user_activity_log (user_id, action, resource_type, resource_id, metadata)
  VALUES (
    auth.uid(),
    'founder_delete_customer_profile',
    'profile',
    _user_id,
    jsonb_build_object('target_user_id', _user_id, 'reason', NULLIF(left(trim(COALESCE(_reason, '')), 500), ''))
  );

  UPDATE public.bookings
  SET status = 'cancelled'
  WHERE status IN ('pending', 'confirmed')
    AND (
      user_id = _user_id
      OR parking_space_id IN (SELECT id FROM public.parking_spaces WHERE owner_id = _user_id)
    );

  UPDATE public.parking_spaces
  SET is_available = false, status = 'suspended', owner_phone = NULL
  WHERE owner_id = _user_id;

  BEGIN
    UPDATE auth.users
    SET email = 'deleted-' || _user_id::text || '@deleted.invalid',
        phone = NULL,
        raw_user_meta_data = '{}'::jsonb,
        banned_until = 'infinity'
    WHERE id = _user_id;
    DELETE FROM auth.identities WHERE user_id = _user_id;
    DELETE FROM auth.sessions WHERE user_id = _user_id;
  EXCEPTION WHEN others THEN
    _login_removed := false;
    RAISE NOTICE 'Login could not be disabled automatically: %', SQLERRM;
  END;

  UPDATE public.profiles
  SET full_name = 'Deleted customer',
      email = NULL,
      phone = NULL,
      phone_verified = false,
      avatar_url = NULL,
      govt_id_number = NULL,
      govt_id_type = NULL,
      govt_id_verified = false,
      is_verified = false,
      verified_at = NULL,
      is_blocked = true,
      blocked_at = now(),
      blocked_reason = COALESCE(NULLIF(trim(_reason), ''), 'Profile deleted by Founder'),
      closed_at = now()
  WHERE user_id = _user_id;

  DELETE FROM public.notifications WHERE user_id = _user_id;
  DELETE FROM public.user_roles WHERE user_id = _user_id AND role = 'admin';

  RETURN CASE WHEN _login_removed THEN 'deleted' ELSE 'deleted_login_not_disabled' END;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.founder_delete_customer_profile(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.founder_delete_customer_profile(uuid, text) TO authenticated;
