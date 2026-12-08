CREATE OR REPLACE FUNCTION public.close_my_account()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  _uid uuid := auth.uid();
BEGIN
  IF _uid IS NULL THEN
    RAISE EXCEPTION 'Please log in';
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
      blocked_reason = 'Closed by user',
      closed_at = now()
  WHERE user_id = _uid;

  DELETE FROM public.notifications WHERE user_id = _uid;
  DELETE FROM public.app_feedback WHERE user_id = _uid;

  -- Keep closure atomic: if Auth cannot disable the login, roll back all closure changes.
  UPDATE auth.users
  SET email = 'closed-' || _uid || '@deleted.invalid',
      phone = NULL,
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
