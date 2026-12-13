-- Ensure the Supabase Auth ban timestamp is assigned as timestamptz.
CREATE OR REPLACE FUNCTION public.admin_set_user_blocked(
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
  IF _user_id IS NULL OR _user_id = auth.uid() THEN RAISE EXCEPTION 'You cannot suspend your own account'; END IF;
  IF _blocked IS NULL THEN RAISE EXCEPTION 'Choose whether to suspend or restore this customer'; END IF;
  IF public.is_founder(_user_id) OR public.has_role(_user_id, 'admin') THEN
    RAISE EXCEPTION 'Admin and Founder accounts cannot be suspended as customers';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE user_id = _user_id AND closed_at IS NULL) THEN
    RAISE EXCEPTION 'Active customer profile not found';
  END IF;

  IF _blocked THEN
    IF _duration_hours NOT IN (24, 168, 720) THEN RAISE EXCEPTION 'Choose 24 hours, 7 days, or 30 days'; END IF;
    _clean_reason := NULLIF(left(trim(COALESCE(_reason, '')), 500), '');
    IF _clean_reason IS NULL THEN RAISE EXCEPTION 'A reason is required for temporary suspension'; END IF;
    _until := now() + make_interval(hours => _duration_hours);
    UPDATE public.profiles SET is_blocked = true, blocked_at = now(), blocked_until = _until,
      blocked_reason = _clean_reason WHERE user_id = _user_id;
    UPDATE auth.users SET banned_until = _until WHERE id = _user_id;
    DELETE FROM auth.sessions WHERE user_id = _user_id;
  ELSE
    UPDATE public.profiles SET is_blocked = false, blocked_at = NULL, blocked_until = NULL,
      blocked_reason = NULL WHERE user_id = _user_id;
    UPDATE auth.users SET banned_until = NULL WHERE id = _user_id;
    DELETE FROM auth.sessions WHERE user_id = _user_id;
  END IF;

  INSERT INTO public.user_activity_log(user_id, action, resource_type, resource_id, metadata)
  VALUES (auth.uid(), CASE WHEN _blocked THEN 'founder_suspend_user' ELSE 'founder_restore_user' END,
    'profile', _user_id, jsonb_build_object('target_user_id', _user_id,
      'reason', CASE WHEN _blocked THEN _clean_reason ELSE NULL END,
      'duration_hours', CASE WHEN _blocked THEN _duration_hours ELSE NULL END,
      'blocked_until', CASE WHEN _blocked THEN _until ELSE NULL END));
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_set_user_blocked(uuid, boolean, text, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_user_blocked(uuid, boolean, text, integer) TO authenticated;
