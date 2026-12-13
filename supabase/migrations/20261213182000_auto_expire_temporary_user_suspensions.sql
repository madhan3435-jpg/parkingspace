-- Expired suspensions are cleared on the customer's next authenticated app load.
CREATE OR REPLACE FUNCTION public.expire_my_suspension()
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  _changed boolean := false;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501'; END IF;
  UPDATE public.profiles
  SET is_blocked = false, blocked_at = NULL, blocked_until = NULL, blocked_reason = NULL
  WHERE user_id = auth.uid() AND COALESCE(is_blocked, false)
    AND blocked_until IS NOT NULL AND blocked_until <= now() AND closed_at IS NULL;
  _changed := FOUND;
  IF _changed THEN
    UPDATE auth.users SET banned_until = NULL WHERE id = auth.uid();
    INSERT INTO public.user_activity_log(user_id, action, resource_type, resource_id, metadata)
    VALUES (auth.uid(), 'user_suspension_expired', 'profile', auth.uid(),
      jsonb_build_object('expired_at', now()));
  END IF;
  RETURN _changed;
END;
$$;
REVOKE ALL ON FUNCTION public.expire_my_suspension() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.expire_my_suspension() TO authenticated;
