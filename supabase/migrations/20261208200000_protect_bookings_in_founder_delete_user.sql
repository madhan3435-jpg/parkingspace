CREATE OR REPLACE FUNCTION public.founder_delete_user(_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_founder(auth.uid()) THEN
    RAISE EXCEPTION 'Only the Founder can delete user accounts' USING ERRCODE = '42501';
  END IF;
  IF _user_id IS NULL OR _user_id = auth.uid() THEN
    RAISE EXCEPTION 'You cannot delete your own Founder account';
  END IF;
  IF public.is_founder(_user_id) OR public.has_role(_user_id, 'admin') THEN
    RAISE EXCEPTION 'Founder and Admin accounts cannot be deleted here';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.user_id = _user_id AND p.closed_at IS NULL) THEN
    RAISE EXCEPTION 'Active user profile not found';
  END IF;
  IF EXISTS (SELECT 1 FROM public.bookings b WHERE b.user_id = _user_id AND b.status = 'active') THEN
    RAISE EXCEPTION 'This person is parked right now, or has a running monthly pass. Delete the profile after it ends.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.bookings b
    JOIN public.parking_spaces s ON s.id = b.parking_space_id
    WHERE s.owner_id = _user_id AND b.status = 'active'
  ) THEN
    RAISE EXCEPTION 'A car is parked at this person''s space, or a monthly pass is running there. Delete the profile after it ends.';
  END IF;

  INSERT INTO public.user_activity_log(user_id, action, resource_type, resource_id, metadata)
  VALUES (auth.uid(), 'founder_deleted_user', 'profile', _user_id,
          jsonb_build_object('target_user_id', _user_id, 'deleted_at', now()));

  UPDATE public.bookings
  SET status = 'cancelled'
  WHERE status IN ('pending', 'confirmed')
    AND (user_id = _user_id OR parking_space_id IN (
      SELECT s.id FROM public.parking_spaces s WHERE s.owner_id = _user_id
    ));

  UPDATE public.profiles
  SET closed_at = now(), is_blocked = true, blocked_at = now(),
      blocked_reason = 'Account deleted by Founder'
  WHERE user_id = _user_id;

  UPDATE public.parking_spaces
  SET deleted_at = COALESCE(deleted_at, now()), is_available = false, owner_phone = NULL
  WHERE owner_id = _user_id AND deleted_at IS NULL;

  DELETE FROM auth.users WHERE id = _user_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.founder_delete_user(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.founder_delete_user(uuid) TO authenticated;
