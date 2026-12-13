
-- Founder is the only actor allowed to grant or revoke the separate TPS Verified badge.
CREATE OR REPLACE FUNCTION public.founder_set_user_verified(_user_id uuid, _verified boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_founder(auth.uid()) THEN
    RAISE EXCEPTION 'Only the Founder can change TPS verification' USING ERRCODE = '42501';
  END IF;
  IF _user_id IS NULL OR _user_id = auth.uid() THEN
    RAISE EXCEPTION 'Invalid target account';
  END IF;
  IF _verified IS NULL THEN
    RAISE EXCEPTION 'Verification value is required';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.user_id = _user_id AND p.closed_at IS NULL
  ) THEN
    RAISE EXCEPTION 'Active user profile not found';
  END IF;

  UPDATE public.profiles
  SET is_verified = _verified,
      verified_at = CASE WHEN _verified THEN now() ELSE NULL END
  WHERE user_id = _user_id;

  INSERT INTO public.user_activity_log(user_id, action, resource_type, resource_id, metadata)
  VALUES (
    auth.uid(),
    CASE WHEN _verified THEN 'founder_granted_verified_badge' ELSE 'founder_revoked_verified_badge' END,
    'profile',
    _user_id,
    jsonb_build_object('target_user_id', _user_id, 'is_verified', _verified, 'changed_at', now())
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.founder_set_user_verified(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.founder_set_user_verified(uuid, boolean) TO authenticated;

-- Account deletion is a controlled Founder-only anonymisation operation.
-- Clear the TPS email-verification marker in the same transaction immediately
-- before changing auth.users.email; the email-lock trigger still blocks every
-- ordinary Auth email update. The transaction rolls back atomically on failure.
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

  UPDATE public.parking_spaces
  SET deleted_at = COALESCE(deleted_at, now()), is_available = false, owner_phone = NULL
  WHERE owner_id = _user_id AND deleted_at IS NULL;

  -- Allow this one trusted deletion flow to anonymise a verified Auth email.
  -- No caller can execute the profile update directly because column grants and
  -- profile guards continue to protect email_verified from users and admins.
  UPDATE public.profiles
  SET email_verified = false, email_verified_at = NULL
  WHERE user_id = _user_id;

  UPDATE auth.users
  SET email = 'deleted-' || _user_id::text || '@deleted.invalid',
      phone = NULL,
      raw_user_meta_data = '{}'::jsonb,
      banned_until = 'infinity',
      confirmation_token = '',
      recovery_token = '',
      email_change = '',
      email_change_token_new = '',
      email_change_token_current = '',
      reauthentication_token = ''
  WHERE id = _user_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Authentication account not found; deletion was not completed';
  END IF;

  DELETE FROM auth.identities WHERE user_id = _user_id;
  DELETE FROM auth.sessions WHERE user_id = _user_id;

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
      blocked_reason = 'Account deleted by Founder',
      closed_at = now()
  WHERE user_id = _user_id;

  DELETE FROM public.notifications WHERE user_id = _user_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.founder_delete_user(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.founder_delete_user(uuid) TO authenticated;
