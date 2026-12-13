CREATE TABLE IF NOT EXISTS public.founder_deleted_user_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  full_name text NOT NULL,
  deleted_by uuid NOT NULL,
  deleted_at timestamptz NOT NULL DEFAULT now(),
  deletion_reason text NOT NULL DEFAULT 'Account deleted by Founder'
);
ALTER TABLE public.founder_deleted_user_history ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.founder_deleted_user_history FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.founder_get_deleted_user_history()
RETURNS TABLE(user_id uuid, full_name text, deleted_by uuid, deleted_at timestamptz, deletion_reason text)
LANGUAGE plpgsql
STABLE SECURITY DEFINER SET search_path TO ''
AS $function$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_founder(auth.uid()) THEN
    RAISE EXCEPTION 'Only the Founder can view deleted-user history' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY SELECT h.user_id, h.full_name, h.deleted_by, h.deleted_at, h.deletion_reason
  FROM public.founder_deleted_user_history h ORDER BY h.deleted_at DESC;
END;
$function$;
REVOKE ALL ON FUNCTION public.founder_get_deleted_user_history() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.founder_get_deleted_user_history() TO authenticated;

CREATE OR REPLACE FUNCTION public.founder_delete_user(_user_id uuid)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE v_full_name text;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_founder(auth.uid()) THEN RAISE EXCEPTION 'Only the Founder can delete user accounts' USING ERRCODE = '42501'; END IF;
  IF _user_id IS NULL OR _user_id = auth.uid() THEN RAISE EXCEPTION 'You cannot delete your own Founder account'; END IF;
  IF public.is_founder(_user_id) OR public.has_role(_user_id, 'admin') THEN RAISE EXCEPTION 'Founder and Admin accounts cannot be deleted here'; END IF;
  SELECT p.full_name INTO v_full_name FROM public.profiles p WHERE p.user_id = _user_id AND p.closed_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Active user profile not found'; END IF;
  IF EXISTS (SELECT 1 FROM public.bookings b WHERE b.user_id = _user_id AND b.status = 'active') THEN RAISE EXCEPTION 'This person is parked right now, or has a running monthly pass. Delete the profile after it ends.'; END IF;
  IF EXISTS (SELECT 1 FROM public.bookings b JOIN public.parking_spaces s ON s.id = b.parking_space_id WHERE s.owner_id = _user_id AND b.status = 'active') THEN RAISE EXCEPTION 'A car is parked at this person''s space, or a monthly pass is running there. Delete the profile after it ends.'; END IF;
  INSERT INTO public.founder_deleted_user_history(user_id, full_name, deleted_by, deletion_reason)
  VALUES (_user_id, COALESCE(NULLIF(btrim(v_full_name), ''), 'Name not available'), auth.uid(), 'Account deleted by Founder');
  INSERT INTO public.user_activity_log(user_id, action, resource_type, resource_id, metadata)
  VALUES (auth.uid(), 'founder_deleted_user', 'profile', _user_id, jsonb_build_object('target_user_id', _user_id, 'deleted_at', now()));
  UPDATE public.bookings SET status = 'cancelled' WHERE status IN ('pending', 'confirmed')
    AND (user_id = _user_id OR parking_space_id IN (SELECT s.id FROM public.parking_spaces s WHERE s.owner_id = _user_id));
  UPDATE public.parking_spaces SET deleted_at = COALESCE(deleted_at, now()), is_available = false, owner_phone = NULL
  WHERE owner_id = _user_id AND deleted_at IS NULL;
  UPDATE public.profiles SET email_verified = false, email_verified_at = NULL WHERE user_id = _user_id;
  UPDATE auth.users SET email = 'deleted-' || _user_id::text || '@deleted.invalid', phone = NULL,
    raw_user_meta_data = '{}'::jsonb, banned_until = 'infinity', confirmation_token = '', recovery_token = '',
    email_change = '', email_change_token_new = '', email_change_token_current = '', reauthentication_token = ''
  WHERE id = _user_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Authentication account not found; deletion was not completed'; END IF;
  DELETE FROM auth.identities WHERE user_id = _user_id;
  DELETE FROM auth.sessions WHERE user_id = _user_id;
  UPDATE public.profiles SET full_name = 'Deleted customer', email = NULL, phone = NULL, phone_verified = false,
    avatar_url = NULL, govt_id_number = NULL, govt_id_type = NULL, govt_id_verified = false,
    is_verified = false, verified_at = NULL, is_blocked = true, blocked_at = now(),
    blocked_reason = 'Account deleted by Founder', closed_at = now()
  WHERE user_id = _user_id;
  DELETE FROM public.notifications WHERE user_id = _user_id;
END;
$function$;
REVOKE ALL ON FUNCTION public.founder_delete_user(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.founder_delete_user(uuid) TO authenticated;
