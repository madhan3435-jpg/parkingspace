-- Capture the user's closure reason and avoid changing provider-managed email.
-- Google/Facebook and verified-email accounts keep their immutable auth email;
-- their sessions and identities are revoked and the account is permanently banned.

DROP FUNCTION IF EXISTS public.close_my_account();

CREATE FUNCTION public.close_my_account(_reason text DEFAULT NULL)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  _uid uuid := auth.uid();
  _clean_reason text := NULLIF(left(trim(COALESCE(_reason, '')), 500), '');
BEGIN
  IF _uid IS NULL THEN
    RAISE EXCEPTION 'Please log in';
  END IF;

  IF _clean_reason IS NULL THEN
    RAISE EXCEPTION 'Please select a reason for closing your account';
  END IF;

  IF EXISTS (SELECT 1 FROM public.founders WHERE user_id = _uid) THEN
    RAISE EXCEPTION 'The founder account can''t be closed from the app';
  END IF;

  IF EXISTS (SELECT 1 FROM public.bookings WHERE user_id = _uid AND status = 'active') THEN
    RAISE EXCEPTION 'You''re still parked. Finish parking first, then close your account.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.bookings b
    JOIN public.parking_spaces s ON s.id = b.parking_space_id
    WHERE s.owner_id = _uid AND b.status = 'active'
  ) THEN
    RAISE EXCEPTION 'A car is parked at your space. Finish that parking first.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.bookings
    WHERE user_id = _uid AND status = 'completed'
      AND paid_at IS NULL AND total_amount > 0
  ) THEN
    RAISE EXCEPTION 'You have a parking payment due. Pay the space partner first.';
  END IF;

  UPDATE public.bookings
  SET status = 'cancelled'
  WHERE status IN ('pending', 'confirmed')
    AND (
      user_id = _uid
      OR parking_space_id IN (
        SELECT id FROM public.parking_spaces WHERE owner_id = _uid
      )
    );

  UPDATE public.parking_spaces
  SET is_available = false, status = 'suspended', owner_phone = NULL
  WHERE owner_id = _uid;

  UPDATE public.profiles
  SET full_name = 'Closed account',
      phone = NULL,
      phone_verified = false,
      avatar_url = NULL,
      govt_id_number = NULL,
      govt_id_type = NULL,
      govt_id_verified = false,
      is_blocked = true,
      blocked_at = now(),
      blocked_reason = 'Closed by user: ' || _clean_reason,
      closed_at = now()
  WHERE user_id = _uid;

  DELETE FROM public.notifications WHERE user_id = _uid;
  DELETE FROM public.app_feedback WHERE user_id = _uid;

  -- Do not update auth.users.email: provider/verified-email guards correctly
  -- prevent changing that identifier. Ban the user and revoke all login paths.
  UPDATE auth.users
  SET phone = NULL,
      raw_user_meta_data = '{}'::jsonb,
      banned_until = 'infinity'
  WHERE id = _uid;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Account closure could not be completed. Please contact support.';
  END IF;

  DELETE FROM auth.identities WHERE user_id = _uid;
  DELETE FROM auth.sessions WHERE user_id = _uid;

  RETURN 'closed';
END;
$function$;

REVOKE ALL ON FUNCTION public.close_my_account(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.close_my_account(text) TO authenticated, service_role;
