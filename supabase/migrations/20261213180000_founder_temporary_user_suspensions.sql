-- Founder-only temporary customer suspensions.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS blocked_until timestamptz;

CREATE OR REPLACE FUNCTION public.is_user_suspended(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.user_id = _user_id
      AND COALESCE(p.is_blocked, false)
      AND p.closed_at IS NULL
      AND (p.blocked_until IS NULL OR p.blocked_until > now())
  );
$$;
REVOKE ALL ON FUNCTION public.is_user_suspended(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_user_suspended(uuid) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.guard_profile_update()
RETURNS trigger LANGUAGE plpgsql SET search_path = ''
AS $$
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') THEN RETURN NEW; END IF;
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
  IF NEW.phone IS DISTINCT FROM OLD.phone THEN NEW.phone_verified := false;
  ELSE NEW.phone_verified := OLD.phone_verified; END IF;
  IF NEW.govt_id_number IS DISTINCT FROM OLD.govt_id_number
     OR NEW.govt_id_type IS DISTINCT FROM OLD.govt_id_type THEN
    NEW.govt_id_verified := false;
  ELSE NEW.govt_id_verified := OLD.govt_id_verified; END IF;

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

DROP FUNCTION IF EXISTS public.admin_set_user_blocked(uuid, boolean, text);
CREATE FUNCTION public.admin_set_user_blocked(
  _user_id uuid, _blocked boolean, _reason text DEFAULT NULL,
  _duration_hours integer DEFAULT 168
)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  _until timestamptz;
  _clean_reason text;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_founder(auth.uid()) THEN
    RAISE EXCEPTION 'Only the Founder can suspend or restore a customer' USING ERRCODE = '42501';
  END IF;
  IF _user_id IS NULL OR _user_id = auth.uid() THEN
    RAISE EXCEPTION 'You cannot suspend your own account';
  END IF;
  IF _blocked IS NULL THEN RAISE EXCEPTION 'Choose whether to suspend or restore this customer'; END IF;
  IF public.is_founder(_user_id) OR public.has_role(_user_id, 'admin') THEN
    RAISE EXCEPTION 'Admin and Founder accounts cannot be suspended as customers';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE user_id = _user_id AND closed_at IS NULL) THEN
    RAISE EXCEPTION 'Active customer profile not found';
  END IF;

  IF _blocked THEN
    IF _duration_hours NOT IN (24, 168, 720) THEN
      RAISE EXCEPTION 'Choose 24 hours, 7 days, or 30 days';
    END IF;
    _clean_reason := NULLIF(left(trim(COALESCE(_reason, '')), 500), '');
    IF _clean_reason IS NULL THEN RAISE EXCEPTION 'A reason is required for temporary suspension'; END IF;
    _until := now() + make_interval(hours => _duration_hours);
    UPDATE public.profiles
    SET is_blocked = true, blocked_at = now(), blocked_until = _until, blocked_reason = _clean_reason
    WHERE user_id = _user_id;
    UPDATE auth.users SET banned_until = _until::text WHERE id = _user_id;
    DELETE FROM auth.sessions WHERE user_id = _user_id;
  ELSE
    UPDATE public.profiles
    SET is_blocked = false, blocked_at = NULL, blocked_until = NULL, blocked_reason = NULL
    WHERE user_id = _user_id;
    UPDATE auth.users SET banned_until = NULL WHERE id = _user_id;
    DELETE FROM auth.sessions WHERE user_id = _user_id;
  END IF;

  INSERT INTO public.user_activity_log(user_id, action, resource_type, resource_id, metadata)
  VALUES (
    auth.uid(), CASE WHEN _blocked THEN 'founder_suspend_user' ELSE 'founder_restore_user' END,
    'profile', _user_id,
    jsonb_build_object('target_user_id', _user_id,
      'reason', CASE WHEN _blocked THEN _clean_reason ELSE NULL END,
      'duration_hours', CASE WHEN _blocked THEN _duration_hours ELSE NULL END,
      'blocked_until', CASE WHEN _blocked THEN _until ELSE NULL END)
  );
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_set_user_blocked(uuid, boolean, text, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_user_blocked(uuid, boolean, text, integer) TO authenticated;

DROP POLICY IF EXISTS "Anon users can read approved available parking spaces" ON public.parking_spaces;
CREATE POLICY "Anon users can read approved available parking spaces"
ON public.parking_spaces FOR SELECT TO anon
USING (status = 'approved'::public.parking_space_status
  AND is_available = true AND NOT public.is_user_suspended(owner_id));

DROP POLICY IF EXISTS "Users can view approved own or booked spaces" ON public.parking_spaces;
CREATE POLICY "Users can view approved own or booked spaces"
ON public.parking_spaces FOR SELECT TO authenticated
USING (
  (status = 'approved'::public.parking_space_status AND NOT public.is_user_suspended(owner_id))
  OR owner_id = (SELECT auth.uid())
  OR public.has_admin_permission('view_spaces')
  OR ((status <> 'approved'::public.parking_space_status) AND public.i_booked_space(id))
);

DROP POLICY IF EXISTS "Owners and permitted admins can update spaces" ON public.parking_spaces;
CREATE POLICY "Owners and permitted admins can update spaces"
ON public.parking_spaces FOR UPDATE TO authenticated
USING (owner_id = (SELECT auth.uid()) OR public.has_admin_permission('approve_spaces'))
WITH CHECK (
  (owner_id = (SELECT auth.uid()) AND NOT public.is_user_suspended(owner_id))
  OR public.has_admin_permission('approve_spaces')
);

DROP POLICY IF EXISTS "Permitted admins can insert spaces" ON public.parking_spaces;
CREATE POLICY "Permitted admins can insert spaces"
ON public.parking_spaces FOR INSERT TO authenticated
WITH CHECK (
  (owner_id = (SELECT auth.uid()) AND NOT public.is_user_suspended(owner_id))
  OR public.has_admin_permission('approve_spaces')
);
