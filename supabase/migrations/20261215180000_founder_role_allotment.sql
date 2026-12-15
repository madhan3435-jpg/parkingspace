-- Founder-only role review and assignment.
-- Verification is sourced from trusted records, not editable profile flags.

CREATE OR REPLACE FUNCTION public.founder_list_role_candidates()
RETURNS TABLE (
  user_id uuid,
  full_name text,
  email text,
  phone text,
  created_at timestamptz,
  email_verified boolean,
  phone_verified boolean,
  is_admin boolean
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_founder(auth.uid()) THEN
    RAISE EXCEPTION 'Only the Founder can review role candidates' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    p.user_id,
    p.full_name,
    u.email,
    p.phone,
    p.created_at,
    EXISTS (
      SELECT 1
      FROM public.email_verification_tokens evt
      WHERE evt.user_id = p.user_id
        AND lower(evt.email) = lower(u.email)
        AND evt.used_at IS NOT NULL
    ) AS email_verified,
    EXISTS (
      SELECT 1
      FROM public.phone_verifications pv
      WHERE pv.user_id = p.user_id
        AND pv.phone = p.phone
        AND pv.verified = true
    ) AS phone_verified,
    EXISTS (
      SELECT 1
      FROM public.user_roles ur
      WHERE ur.user_id = p.user_id
        AND ur.role = 'admin'::public.app_role
    ) AS is_admin
  FROM public.profiles p
  JOIN auth.users u ON u.id = p.user_id
  WHERE p.closed_at IS NULL
  ORDER BY p.created_at DESC, p.user_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.founder_list_role_candidates() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.founder_list_role_candidates() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.founder_set_admin_role(_user_id uuid, _enabled boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  _user_email text;
  _email_verified boolean;
  _profile_phone text;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_founder(auth.uid()) THEN
    RAISE EXCEPTION 'Only the Founder can assign Admin roles' USING ERRCODE = '42501';
  END IF;
  IF _user_id IS NULL OR _user_id = auth.uid() THEN
    RAISE EXCEPTION 'You cannot change your own Founder role';
  END IF;
  IF _enabled IS NULL THEN
    RAISE EXCEPTION 'Choose whether to assign or remove Admin access';
  END IF;
  IF public.is_founder(_user_id) THEN
    RAISE EXCEPTION 'Founder access cannot be changed here';
  END IF;

  SELECT p.phone, u.email
    INTO _profile_phone, _user_email
  FROM public.profiles p
  JOIN auth.users u ON u.id = p.user_id
  WHERE p.user_id = _user_id
    AND p.closed_at IS NULL
    AND COALESCE(p.is_blocked, false) = false
  FOR UPDATE OF p;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'An active, unblocked customer profile is required';
  END IF;

  IF _enabled THEN
    SELECT EXISTS (
      SELECT 1
      FROM public.email_verification_tokens evt
      WHERE evt.user_id = _user_id
        AND lower(evt.email) = lower(_user_email)
        AND evt.used_at IS NOT NULL
    ) INTO _email_verified;
    IF NOT COALESCE(_email_verified, false) THEN
      RAISE EXCEPTION 'The user's email must be verified before Admin access can be granted';
    END IF;
    IF _profile_phone IS NULL OR NOT EXISTS (
      SELECT 1
      FROM public.phone_verifications pv
      WHERE pv.user_id = _user_id
        AND pv.phone = _profile_phone
        AND pv.verified = true
    ) THEN
      RAISE EXCEPTION 'The user's current phone number must be verified before Admin access can be granted';
    END IF;

    INSERT INTO public.user_roles(user_id, role)
    VALUES (_user_id, 'admin'::public.app_role)
    ON CONFLICT (user_id, role) DO NOTHING;

    INSERT INTO public.admin_permissions(user_id, permission_key, enabled, updated_at, updated_by)
    VALUES (_user_id, 'view_dashboard', true, now(), auth.uid())
    ON CONFLICT (user_id, permission_key)
    DO UPDATE SET enabled = true, updated_at = now(), updated_by = auth.uid();
  ELSE
    DELETE FROM public.user_roles
    WHERE user_id = _user_id AND role = 'admin'::public.app_role;
    DELETE FROM public.admin_permissions WHERE user_id = _user_id;
  END IF;

  INSERT INTO public.user_activity_log(user_id, action, resource_type, resource_id, metadata)
  VALUES (
    auth.uid(),
    CASE WHEN _enabled THEN 'founder_assign_admin' ELSE 'founder_remove_admin' END,
    'user_role',
    _user_id,
    jsonb_build_object('target_user_id', _user_id, 'admin_enabled', _enabled)
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.founder_set_admin_role(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.founder_set_admin_role(uuid, boolean) TO authenticated, service_role;
