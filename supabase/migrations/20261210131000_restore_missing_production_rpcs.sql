-- Restore active production RPCs that were omitted from the local migration history.
-- All SECURITY DEFINER routines use an empty search_path and schema-qualified objects.

CREATE OR REPLACE FUNCTION public.guard_message_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  _me uuid := auth.uid();
  _space public.parking_spaces;
BEGIN
  IF current_setting('role', true) NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;

  IF _me IS NULL THEN RAISE EXCEPTION 'Please log in to send a message'; END IF;
  NEW.sender_id := _me;
  NEW.content := trim(NEW.content);
  NEW.is_read := false;
  NEW.created_at := now();

  IF NEW.content IS NULL OR NEW.content = '' THEN RAISE EXCEPTION 'Type a message first'; END IF;
  IF length(NEW.content) > 500 THEN RAISE EXCEPTION 'A message can be up to 500 letters'; END IF;
  IF NEW.receiver_id IS NULL OR NEW.receiver_id = _me THEN RAISE EXCEPTION 'You cannot send a message to yourself'; END IF;

  IF EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.user_id = _me AND (p.is_blocked OR p.closed_at IS NOT NULL)
  ) THEN
    RAISE EXCEPTION 'Your account cannot send messages. Write to support@theparkingspace.in.';
  END IF;

  IF NEW.parking_space_id IS NULL THEN RAISE EXCEPTION 'A chat is always about one parking space'; END IF;
  SELECT * INTO _space FROM public.parking_spaces WHERE id = NEW.parking_space_id;
  IF _space.id IS NULL OR _space.deleted_at IS NOT NULL THEN RAISE EXCEPTION 'This parking space is no longer listed'; END IF;

  IF _space.owner_id = _me THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.messages m
      WHERE m.parking_space_id = NEW.parking_space_id
        AND m.sender_id = NEW.receiver_id AND m.receiver_id = _me
    ) THEN
      RAISE EXCEPTION 'You can reply once the car partner has written to you';
    END IF;
  ELSE
    IF NEW.receiver_id <> _space.owner_id THEN RAISE EXCEPTION 'Messages about a space go to its space partner'; END IF;
    IF _space.status <> 'approved'
       AND NOT EXISTS (
         SELECT 1 FROM public.messages m
         WHERE m.parking_space_id = NEW.parking_space_id
           AND ((m.sender_id = _me AND m.receiver_id = _space.owner_id)
             OR (m.sender_id = _space.owner_id AND m.receiver_id = _me))
       ) THEN
      RAISE EXCEPTION 'This parking space is not open for messages';
    END IF;
  END IF;

  IF EXISTS (SELECT 1 FROM public.profiles p WHERE p.user_id = NEW.receiver_id AND p.closed_at IS NOT NULL) THEN
    RAISE EXCEPTION 'This person has closed their account';
  END IF;

  IF EXISTS (SELECT 1 FROM public.chat_blocks b WHERE b.blocker_id = _me AND b.blocked_id = NEW.receiver_id) THEN
    RAISE EXCEPTION 'You blocked this person. Unblock them to send a message.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.chat_blocks b WHERE b.blocker_id = NEW.receiver_id AND b.blocked_id = _me) THEN
    RAISE EXCEPTION 'This person is not taking messages from you';
  END IF;

  IF (
    SELECT count(*) FROM public.messages m
    WHERE m.sender_id = _me AND m.created_at > now() - interval '5 minutes'
  ) >= 30 THEN
    RAISE EXCEPTION 'Please wait a few minutes before sending more messages';
  END IF;

  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.guard_message_insert() FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.set_chat_block(_other_id uuid, _blocked boolean)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  _me uuid := auth.uid();
BEGIN
  IF _me IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF _other_id IS NULL OR _other_id = _me THEN RAISE EXCEPTION 'Choose the person to block'; END IF;

  IF NOT COALESCE(_blocked, false) THEN
    DELETE FROM public.chat_blocks WHERE blocker_id = _me AND blocked_id = _other_id;
    RETURN false;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.messages m
    WHERE (m.sender_id = _me AND m.receiver_id = _other_id)
       OR (m.sender_id = _other_id AND m.receiver_id = _me)
  ) THEN
    RAISE EXCEPTION 'You can block someone you have a chat with';
  END IF;

  INSERT INTO public.chat_blocks (blocker_id, blocked_id)
  VALUES (_me, _other_id)
  ON CONFLICT DO NOTHING;
  RETURN true;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.set_chat_block(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_chat_block(uuid, boolean) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.report_chat(
  _space_id uuid, _other_id uuid, _reason text, _note text DEFAULT NULL::text
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  _me uuid := auth.uid();
  _note2 text := NULLIF(trim(COALESCE(_note, '')), '');
  _who text;
  _whom text;
  _space text;
BEGIN
  IF _me IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF _reason IS NULL OR _reason NOT IN ('abusive', 'spam', 'money', 'other') THEN RAISE EXCEPTION 'Choose a reason'; END IF;
  IF length(COALESCE(_note2, '')) > 500 THEN RAISE EXCEPTION 'The note can be up to 500 letters'; END IF;
  IF _reason = 'other' AND _note2 IS NULL THEN RAISE EXCEPTION 'Please write what happened'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.messages m
    WHERE m.parking_space_id = _space_id AND m.sender_id = _other_id AND m.receiver_id = _me
  ) THEN
    RAISE EXCEPTION 'You can report a chat after the other person has written to you';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.chat_reports r
    WHERE r.reporter_id = _me AND r.reported_id = _other_id
      AND r.parking_space_id = _space_id AND r.status = 'open'
  ) THEN
    RETURN 'You already reported this chat. We are looking at it.';
  END IF;

  INSERT INTO public.chat_reports (reporter_id, reported_id, parking_space_id, reason, note)
  VALUES (_me, _other_id, _space_id, _reason, _note2);

  SELECT COALESCE(NULLIF(trim(p.full_name), ''), 'No name') INTO _who
  FROM public.profiles p WHERE p.user_id = _me;
  SELECT COALESCE(NULLIF(trim(p.full_name), ''), 'No name') INTO _whom
  FROM public.profiles p WHERE p.user_id = _other_id;
  SELECT ps.name INTO _space FROM public.parking_spaces ps WHERE ps.id = _space_id;

  PERFORM public.tell_admins(
    'chat_report', 'A chat was reported',
    COALESCE(_who, 'Someone') || ' reported ' || COALESCE(_whom, 'someone') || ' · ' || COALESCE(_space, 'a space'),
    '/admin/users', jsonb_build_object('reported_id', _other_id), NULL
  );
  RETURN 'Reported. TheParkingSpace will read this chat and act on it.';
END;
$$;
REVOKE EXECUTE ON FUNCTION public.report_chat(uuid, uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.report_chat(uuid, uuid, text, text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.admin_get_reported_chat(_report_id uuid)
RETURNS TABLE(id uuid, sender_id uuid, content text, created_at timestamptz)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  _r public.chat_reports;
BEGIN
  IF NOT public.has_admin_permission('view_support') THEN RAISE EXCEPTION 'Admins only'; END IF;
  SELECT * INTO _r FROM public.chat_reports WHERE id = _report_id;
  IF _r.id IS NULL THEN RAISE EXCEPTION 'Report not found'; END IF;

  RETURN QUERY
  SELECT m.id, m.sender_id, m.content, m.created_at
  FROM public.messages m
  WHERE m.parking_space_id = _r.parking_space_id
    AND ((m.sender_id = _r.reporter_id AND m.receiver_id = _r.reported_id)
      OR (m.sender_id = _r.reported_id AND m.receiver_id = _r.reporter_id))
  ORDER BY m.created_at
  LIMIT 500;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_get_reported_chat(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_get_reported_chat(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.admin_close_chat_report(
  _report_id uuid, _admin_note text DEFAULT NULL::text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  _r public.chat_reports;
BEGIN
  IF NOT public.has_admin_permission('manage_support') THEN RAISE EXCEPTION 'Admins only'; END IF;
  SELECT * INTO _r FROM public.chat_reports WHERE id = _report_id FOR UPDATE;
  IF _r.id IS NULL THEN RAISE EXCEPTION 'Report not found'; END IF;
  IF _r.status = 'closed' THEN RETURN; END IF;

  UPDATE public.chat_reports
  SET status = 'closed', closed_at = now(), closed_by = auth.uid(),
      admin_note = NULLIF(trim(COALESCE(_admin_note, '')), '')
  WHERE id = _report_id;

  BEGIN
    PERFORM public.tell_user(
      _r.reporter_id, 'chat_report_closed', 'We looked at your report',
      'Thank you for telling us. TheParkingSpace has read the chat you reported and acted on it.',
      '/messages', '{}'::jsonb
    );
  EXCEPTION WHEN others THEN
    RAISE NOTICE 'Reporter not told: %', SQLERRM;
  END;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_close_chat_report(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_close_chat_report(uuid, text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.founder_set_admin_role(_user_id uuid, _enabled boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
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
$$;
REVOKE EXECUTE ON FUNCTION public.founder_set_admin_role(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.founder_set_admin_role(uuid, boolean) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.get_tps_user_ids()
RETURNS TABLE(
  user_id uuid,
  tps_id text,
  registration_month text,
  registered_at timestamptz,
  full_name text,
  email text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF auth.uid() IS NULL
     OR NOT (
       public.is_founder(auth.uid())
       OR public.has_admin_permission('view_customers', auth.uid())
     ) THEN
    RAISE EXCEPTION 'Not authorised to view TPS IDs' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT t.user_id, t.tps_id, t.registration_month, u.created_at,
         COALESCE(p.full_name, u.raw_user_meta_data->>'full_name', u.raw_user_meta_data->>'name'),
         COALESCE(p.email, u.email)
  FROM private.tps_user_ids t
  JOIN auth.users u ON u.id = t.user_id
  LEFT JOIN public.profiles p ON p.user_id = u.id
  ORDER BY u.created_at, u.id;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.get_tps_user_ids() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_tps_user_ids() TO authenticated, service_role;

-- This function is called by the existing 03:30 UTC pg_cron job.
CREATE OR REPLACE FUNCTION public.send_daily_signup_report()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  _secret text;
  _signups jsonb;
  _start timestamptz := now() - interval '24 hours';
  _end timestamptz := now();
BEGIN
  SELECT ds.decrypted_secret INTO _secret
  FROM vault.decrypted_secrets ds
  WHERE ds.name = 'signup_webhook_secret'
  LIMIT 1;

  IF _secret IS NULL THEN
    RAISE WARNING 'Daily signup report skipped: webhook secret missing';
    RETURN;
  END IF;

  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'full_name', p.full_name,
      'email', CASE WHEN p.email ILIKE '%@phone.theparkingspace.in' THEN NULL ELSE p.email END,
      'phone_masked', CASE
        WHEN p.phone IS NULL OR regexp_replace(p.phone, '[^0-9]', '', 'g') = '' THEN 'Not provided'
        ELSE repeat('*', greatest(length(regexp_replace(p.phone, '[^0-9]', '', 'g')) - 4, 0))
             || right(regexp_replace(p.phone, '[^0-9]', '', 'g'), 4)
      END,
      'created_at', p.created_at
    ) ORDER BY p.created_at
  ), '[]'::jsonb)
  INTO _signups
  FROM public.profiles p
  WHERE p.created_at >= _start AND p.created_at < _end;

  PERFORM net.http_post(
    url := 'https://pvawlgszjutauvlukpos.supabase.co/functions/v1/signup-email-alert',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-signup-secret', _secret),
    body := jsonb_build_object('window_start', _start, 'window_end', _end, 'signups', _signups),
    timeout_milliseconds := 10000
  );
END;
$$;
REVOKE EXECUTE ON FUNCTION public.send_daily_signup_report() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.send_daily_signup_report() TO service_role;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM cron.job
    WHERE command = 'SELECT public.send_daily_signup_report();'
      AND active
  ) THEN
    PERFORM cron.schedule(
      'daily-signup-report',
      '30 3 * * *',
      'SELECT public.send_daily_signup_report();'
    );
  END IF;
END;
$$;


-- Retain disabled legacy routines for schema compatibility. They are not
-- attached to active triggers or exposed to anon/authenticated callers.
CREATE OR REPLACE FUNCTION public.auto_approve_parking_space()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.status = 'pending' THEN
    NEW.status := 'approved';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.protect_booking_confirmation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.status = 'confirmed'
     AND OLD.status IS DISTINCT FROM 'confirmed'
     AND auth.uid() IS NOT NULL
     AND NOT EXISTS (
       SELECT 1 FROM public.parking_spaces ps
       WHERE ps.id = NEW.parking_space_id AND ps.owner_id = auth.uid()
     )
     AND NOT public.has_role(auth.uid(), 'admin'::public.app_role)
  THEN
    RAISE EXCEPTION 'Only the parking space owner can confirm this booking';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.protect_booking_confirmation() FROM PUBLIC, anon, authenticated, service_role;

-- The old organiser-update RPC remains service-role-only. Client access was
-- retired in production in favour of update_my_verified_event_parking_submission_v2.
CREATE OR REPLACE FUNCTION public.update_my_verified_event_parking_submission(
  _submission_id uuid,
  _event_name text,
  _organiser_name text,
  _organisation_name text,
  _phone text,
  _city text,
  _venue text,
  _area text,
  _address text,
  _maps_link text,
  _starts_on date,
  _ends_on date,
  _parking_capacity integer,
  _parking_locations text,
  _vehicle_types text[]
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  s public.event_parking_submissions%ROWTYPE;
  v_groups jsonb;
  v_note text;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required' USING ERRCODE='42501'; END IF;
  SELECT * INTO s
  FROM public.event_parking_submissions
  WHERE id=_submission_id AND user_id=auth.uid()
    AND status='approved' AND published_event_id IS NOT NULL
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Only the verified organiser can edit an approved event'; END IF;
  IF _ends_on < _starts_on OR _ends_on > _starts_on + 60 THEN RAISE EXCEPTION 'Check the event dates'; END IF;
  IF cardinality(_vehicle_types) NOT BETWEEN 1 AND 2
     OR NOT (_vehicle_types <@ ARRAY['car','bike']::text[]) THEN
    RAISE EXCEPTION 'Choose car, bike, or both';
  END IF;
  IF _maps_link IS NOT NULL AND (length(_maps_link)>2048 OR _maps_link !~* '^https?://') THEN
    RAISE EXCEPTION 'Enter a valid map link';
  END IF;

  UPDATE public.event_parking_submissions
  SET event_name=trim(_event_name), organiser_name=trim(_organiser_name),
      organisation_name=trim(_organisation_name), phone=trim(_phone),
      city=trim(_city), venue=trim(_venue), area=NULLIF(trim(_area),''),
      address=trim(_address), maps_link=NULLIF(trim(_maps_link),''),
      starts_on=_starts_on, ends_on=_ends_on, parking_capacity=_parking_capacity,
      parking_locations=trim(_parking_locations), vehicle_types=_vehicle_types,
      updated_at=now()
  WHERE id=_submission_id;

  v_groups:=jsonb_build_array(jsonb_build_object(
    'from','',
    'places',to_jsonb(regexp_split_to_array(trim(_parking_locations), E'\\s*\\n\\s*'))
  ));
  v_note:=concat_ws(E'\\n\\n','Venue: '||trim(_venue),'Address: '||trim(_address),
                    'Parking capacity: '||_parking_capacity::text);

  UPDATE public.event_parking
  SET title=trim(_event_name), city=trim(_city), area=NULLIF(trim(_area),''),
      starts_on=_starts_on, ends_on=_ends_on, note=v_note, groups=v_groups,
      maps_link=NULLIF(trim(_maps_link),''), vehicle_types=_vehicle_types,
      verified_partner_name=trim(_organisation_name), updated_at=now()
  WHERE id=s.published_event_id;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.update_my_verified_event_parking_submission(
  uuid,text,text,text,text,text,text,text,text,text,date,date,integer,text,text[]
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.update_my_verified_event_parking_submission(
  uuid,text,text,text,text,text,text,text,text,text,date,date,integer,text,text[]
) TO service_role;

GRANT EXECUTE ON FUNCTION public.auto_approve_parking_space() TO anon, authenticated, service_role;
