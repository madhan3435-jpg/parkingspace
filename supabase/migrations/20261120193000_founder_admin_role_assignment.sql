CREATE OR REPLACE FUNCTION public.founder_set_admin_role(_user_id uuid, _enabled boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_founder(auth.uid()) THEN
    RAISE EXCEPTION 'Only the Founder can assign Admin roles' USING ERRCODE='42501';
  END IF;
  IF _user_id IS NULL OR _user_id = auth.uid() THEN
    RAISE EXCEPTION 'You cannot change your own Founder role';
  END IF;
  IF _enabled IS NULL THEN RAISE EXCEPTION 'Choose whether to assign or remove Admin access'; END IF;
  IF public.is_founder(_user_id) THEN RAISE EXCEPTION 'Founder access cannot be changed here'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE user_id=_user_id AND closed_at IS NULL) THEN
    RAISE EXCEPTION 'An active customer profile is required';
  END IF;

  IF _enabled THEN
    INSERT INTO public.user_roles(user_id, role)
    VALUES (_user_id, 'admin'::public.app_role)
    ON CONFLICT (user_id, role) DO NOTHING;

    INSERT INTO public.admin_permissions(user_id, permission_key, enabled, updated_at, updated_by)
    VALUES (_user_id, 'view_dashboard', true, now(), auth.uid())
    ON CONFLICT (user_id, permission_key)
    DO UPDATE SET enabled=true, updated_at=now(), updated_by=auth.uid();
  ELSE
    DELETE FROM public.user_roles WHERE user_id=_user_id AND role='admin'::public.app_role;
    DELETE FROM public.admin_permissions WHERE user_id=_user_id;
  END IF;

  INSERT INTO public.user_activity_log(user_id, action, resource_type, resource_id, metadata)
  VALUES (auth.uid(), CASE WHEN _enabled THEN 'founder_assign_admin' ELSE 'founder_remove_admin' END,
    'user_role', _user_id, jsonb_build_object('target_user_id',_user_id,'admin_enabled',_enabled));
END;
$function$;
REVOKE ALL ON FUNCTION public.founder_set_admin_role(uuid,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.founder_set_admin_role(uuid,boolean) TO authenticated;