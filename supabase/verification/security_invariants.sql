-- Fail the clean migration replay if critical authorization invariants regress.
DO $$
DECLARE
  _def text;
  _trigger_def text;
  _rel record;
BEGIN
  -- Client-supplied TPS user codes must be ignored inside the SECURITY DEFINER trigger.
  SELECT pg_get_functiondef('public.assign_tps_user_code()'::regprocedure) INTO _def;
  IF position('auth.role()' IN _def) = 0 THEN
    RAISE EXCEPTION 'assign_tps_user_code must inspect the JWT role with auth.role()';
  END IF;

  -- Booking mutation bypasses are Founder-only, and a booking cannot be reset to pending.
  SELECT pg_get_functiondef('public.guard_booking_changes()'::regprocedure) INTO _def;
  IF position('public.is_founder(auth.uid())' IN _def) = 0
     OR position('NEW.status = ''pending''' IN _def) = 0 THEN
    RAISE EXCEPTION 'guard_booking_changes is missing Founder-only bypass or pending-status protection';
  END IF;

  -- A government-ID edit must not retain the previous verification state.
  SELECT pg_get_functiondef('public.guard_profile_update()'::regprocedure) INTO _def;
  IF position('NEW.govt_id_verified := false' IN _def) = 0
     OR position('NEW.govt_id_verified := OLD.govt_id_verified' IN _def) = 0
     OR position('NEW.govt_id_verified := OLD.govt_id_verified' IN _def)
        > position('NEW.is_blocked := OLD.is_blocked' IN _def) THEN
    RAISE EXCEPTION 'guard_profile_update must reset verification on ID changes and only preserve it in the matching ELSE branch';
  END IF;

  -- Booking code lookups must authorize the owner before loading booking state.
  SELECT pg_get_functiondef('public.check_booking_code(uuid,text,text)'::regprocedure) INTO _def;
  IF position('JOIN public.parking_spaces ps' IN _def) = 0
     OR position('ps.owner_id = auth.uid()' IN _def) = 0
     OR position('ps.owner_id = auth.uid()' IN _def) > position('SELECT * INTO _b' IN _def) THEN
    RAISE EXCEPTION 'check_booking_code must authorize the parking owner before reading booking state';
  END IF;

  -- Admin customer data and space-partner contact details are permission-gated.
  SELECT pg_get_functiondef('public.admin_user_details(uuid)'::regprocedure) INTO _def;
  IF position('has_admin_permission(''view_customers''' IN _def) = 0 THEN
    RAISE EXCEPTION 'admin_user_details must require view_customers';
  END IF;

  SELECT pg_get_functiondef('public.get_space_partners(uuid[])'::regprocedure) INTO _def;
  IF position('has_admin_permission(''view_customers''' IN _def) = 0
     OR position('has_admin_permission(''view_spaces''' IN _def) = 0 THEN
    RAISE EXCEPTION 'get_space_partners must enforce granular customer/space permissions';
  END IF;

  SELECT pg_get_functiondef('public.get_car_partner_ratings(uuid[])'::regprocedure) INTO _def;
  IF position('ps.owner_id = auth.uid()' IN _def) = 0 THEN
    RAISE EXCEPTION 'get_car_partner_ratings must be scoped to the space owner';
  END IF;

  SELECT pg_get_functiondef('public.owner_mark_paid(uuid)'::regprocedure) INTO _def;
  IF position('ps.owner_id = auth.uid()' IN _def) = 0 THEN
    RAISE EXCEPTION 'owner_mark_paid must be scoped to the parking-space owner';
  END IF;

  -- Phone-only Auth aliases must not be stored as email addresses, and changing
  -- an Auth email must invalidate the previous email-verification badge.
  SELECT pg_get_functiondef('public.handle_new_user()'::regprocedure) INTO _def;
  IF position('_email, _phone, _email_verified' IN _def) = 0
     OR position('NEW.email_confirmed_at IS NOT NULL' IN _def) = 0 THEN
    RAISE EXCEPTION 'handle_new_user must normalise phone aliases and use Auth email confirmation state';
  END IF;

  SELECT pg_get_functiondef('public.sync_profile_email()'::regprocedure) INTO _def;
  IF position('email_verified = _verified' IN _def) = 0
     OR position('email_verified_at = CASE WHEN _verified' IN _def) = 0 THEN
    RAISE EXCEPTION 'sync_profile_email must reset verification when the Auth email changes';
  END IF;

  -- Every Auth user must have a profile and a private TPS ID.
  IF EXISTS (
    SELECT 1 FROM auth.users u
    LEFT JOIN public.profiles p ON p.user_id=u.id
    WHERE p.user_id IS NULL
  ) THEN
    RAISE EXCEPTION 'Auth users are missing profile rows';
  END IF;
  IF EXISTS (
    SELECT 1 FROM auth.users u
    LEFT JOIN private.tps_user_ids t ON t.user_id=u.id
    WHERE t.user_id IS NULL
  ) THEN
    RAISE EXCEPTION 'Auth users are missing private TPS IDs';
  END IF;

  -- Private notification logs and chat-block writes are never directly client writable.
  IF NOT (SELECT c.relrowsecurity FROM pg_class c WHERE c.oid='public.email_verified_notifications'::regclass) THEN
    RAISE EXCEPTION 'email_verified_notifications must have RLS enabled';
  END IF;
  IF has_table_privilege('anon','public.email_verified_notifications','SELECT')
     OR has_table_privilege('authenticated','public.email_verified_notifications','SELECT') THEN
    RAISE EXCEPTION 'email_verified_notifications must not be directly readable by clients';
  END IF;

  IF NOT (SELECT c.relrowsecurity FROM pg_class c WHERE c.oid='public.chat_blocks'::regclass) THEN
    RAISE EXCEPTION 'chat_blocks must have RLS enabled';
  END IF;
  IF has_table_privilege('authenticated','public.chat_blocks','INSERT')
     OR has_table_privilege('authenticated','public.chat_blocks','UPDATE')
     OR has_table_privilege('authenticated','public.chat_blocks','DELETE') THEN
    RAISE EXCEPTION 'chat_blocks writes must go through the SECURITY DEFINER RPC';
  END IF;

  -- Public parking listing is read-only, approved/available, and column-limited.
  IF has_column_privilege('anon','public.parking_spaces','owner_id','SELECT')
     OR has_column_privilege('anon','public.parking_spaces','owner_phone','SELECT') THEN
    RAISE EXCEPTION 'anonymous users must not read private parking owner columns';
  END IF;
  IF NOT has_column_privilege('anon','public.parking_spaces','id','SELECT') THEN
    RAISE EXCEPTION 'anonymous parking listing columns are missing';
  END IF;
  IF NOT has_column_privilege('authenticated','public.profiles','full_name','UPDATE')
     OR NOT has_column_privilege('authenticated','public.profiles','phone','INSERT') THEN
    RAISE EXCEPTION 'authenticated profile column grants are missing';
  END IF;
  IF has_column_privilege('authenticated','public.profiles','is_verified','UPDATE')
     OR has_column_privilege('authenticated','public.profiles','user_code','UPDATE') THEN
    RAISE EXCEPTION 'authenticated users must not update protected profile system fields';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname='public' AND tablename='parking_spaces'
      AND policyname='Anon users can read approved available parking spaces'
      AND cmd='SELECT'
  ) THEN
    RAISE EXCEPTION 'approved/available anonymous parking policy is missing';
  END IF;

  -- The owner bookings view is not anonymous and admin access is permission-gated.
  IF has_table_privilege('anon','public.owner_bookings_view','SELECT')
     OR NOT has_table_privilege('authenticated','public.owner_bookings_view','SELECT') THEN
    RAISE EXCEPTION 'owner_bookings_view grants are incorrect';
  END IF;
  SELECT pg_get_viewdef('public.owner_bookings_view'::regclass, true) INTO _def;
  IF position('has_admin_permission' IN _def) = 0 THEN
    RAISE EXCEPTION 'owner_bookings_view must require view_bookings permission for admins';
  END IF;
END;
$$;


-- Execute the public parking view as the actual anonymous role.
BEGIN;
SET LOCAL ROLE anon;
SELECT count(*) AS anonymous_public_parking_rows FROM public.parking_spaces_public;
ROLLBACK;

-- Exercise the real Auth triggers without persisting a test account.
BEGIN;
DO $$
DECLARE
  _id uuid := gen_random_uuid();
  _alias text;
  _real_email text;
  _profile public.profiles%ROWTYPE;
BEGIN
  _alias := _id::text || '@phone.theparkingspace.in';
  _real_email := _id::text || '@example.test';

  INSERT INTO auth.users (
    id, instance_id, aud, role, email, encrypted_password,
    raw_user_meta_data, created_at, updated_at
  )
  VALUES (
    _id, '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', _alias, '',
    jsonb_build_object('full_name', 'TPS Security Test'),
    now(), now()
  );

  SELECT * INTO _profile FROM public.profiles WHERE user_id = _id;
  IF NOT FOUND OR _profile.email IS NOT NULL OR _profile.email_verified
     OR _profile.user_code IS NULL THEN
    RAISE EXCEPTION 'Phone-only signup did not create a profile with a null/unverified email and generated user code';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM private.tps_user_ids WHERE user_id = _id)
     OR NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _id AND role='driver'::public.app_role) THEN
    RAISE EXCEPTION 'Auth signup did not create TPS ID and driver role';
  END IF;

  UPDATE auth.users
  SET email = _real_email, email_confirmed_at = NULL
  WHERE id = _id;

  SELECT * INTO _profile FROM public.profiles WHERE user_id = _id;
  IF _profile.email IS DISTINCT FROM _real_email
     OR _profile.email_verified
     OR _profile.email_verified_at IS NOT NULL THEN
    RAISE EXCEPTION 'Auth email change did not clear the old email verification state';
  END IF;
END;
$$;
ROLLBACK;
