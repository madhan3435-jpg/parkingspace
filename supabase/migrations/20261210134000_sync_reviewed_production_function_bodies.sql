-- Restore the reviewed production implementations for all public/private
-- application functions. The following migration reapplies deliberate TPS
-- hardening overrides (JWT-role validation and pre-authorisation for booking codes).

CREATE OR REPLACE FUNCTION private.assign_tps_id(p_user_id uuid, p_created_at timestamp with time zone)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  month_key text;
  next_seq bigint;
  generated_id text;
begin
  month_key := to_char(p_created_at at time zone 'Asia/Kolkata', 'YYMM');

  if exists (select 1 from private.tps_user_ids where user_id = p_user_id) then
    select tps_id into generated_id from private.tps_user_ids where user_id = p_user_id;
    return generated_id;
  end if;

  insert into private.tps_id_counters(registration_month, last_sequence)
  values (month_key, 1)
  on conflict (registration_month)
  do update set last_sequence = private.tps_id_counters.last_sequence + 1
  returning last_sequence into next_seq;

  generated_id := month_key
    || private.tps_alpha_label(((next_seq - 1) / 99) + 1)
    || lpad((((next_seq - 1) % 99) + 1)::text, 2, '0');

  insert into private.tps_user_ids(user_id, tps_id, registration_month, sequence_number)
  values (p_user_id, generated_id, month_key, next_seq);

  return generated_id;
end;
$function$;

CREATE OR REPLACE FUNCTION private.handle_new_auth_user_tps_id()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform private.assign_tps_id(new.id, new.created_at);
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION private.tps_alpha_label(p_index bigint)
 RETURNS text
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
declare
  n bigint := p_index;
  result text := '';
begin
  if n < 1 then
    raise exception 'TPS alphabet index must be positive';
  end if;
  while n > 0 loop
    n := n - 1;
    result := chr(65 + (n % 26)::integer) || result;
    n := n / 26;
  end loop;
  return result;
end;
$function$;

CREATE OR REPLACE FUNCTION public.accept_booking_request(_booking_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _booking public.bookings%ROWTYPE;
  _owner_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT b.*
  INTO _booking
  FROM public.bookings b
  WHERE b.id = _booking_id
  FOR UPDATE OF b;

  IF _booking.id IS NULL THEN
    RAISE EXCEPTION 'Booking not found or you are not the Space Provider';
  END IF;

  SELECT ps.owner_id
  INTO _owner_id
  FROM public.parking_spaces ps
  WHERE ps.id = _booking.parking_space_id;

  IF _owner_id IS NULL OR _owner_id <> auth.uid() THEN
    RAISE EXCEPTION 'Booking not found or you are not the Space Provider';
  END IF;

  IF _booking.status <> 'pending' THEN
    RAISE EXCEPTION 'This request is no longer pending';
  END IF;

  IF _booking.created_at <= now() - interval '15 minutes' THEN
    RAISE EXCEPTION 'The 15-minute response window has ended';
  END IF;

  -- Serialize accepts for this parking space to prevent concurrent overlap races.
  PERFORM pg_advisory_xact_lock(hashtextextended(_booking.parking_space_id::text, 1));

  IF EXISTS (
    SELECT 1
    FROM public.bookings other_booking
    WHERE other_booking.parking_space_id = _booking.parking_space_id
      AND other_booking.id <> _booking.id
      AND other_booking.status IN ('confirmed', 'active')
      AND other_booking.start_time < _booking.end_time
      AND other_booking.end_time > _booking.start_time
  ) THEN
    RAISE EXCEPTION 'This space already has a confirmed booking during that time';
  END IF;

  UPDATE public.bookings SET status = 'confirmed'
  WHERE id = _booking_id AND status = 'pending';
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_app_feedback()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT public.has_admin_permission('view_dashboard') THEN
    RAISE EXCEPTION 'Admins only';
  END IF;

  RETURN jsonb_build_object(
    'average', (SELECT round(avg(stars)::numeric, 1) FROM public.app_feedback),
    'total', (SELECT count(*) FROM public.app_feedback),
    'latest', COALESCE((
      SELECT jsonb_agg(x)
      FROM (
        SELECT
          f.stars,
          CASE WHEN public.has_admin_permission('view_support') THEN f.comment ELSE NULL END AS comment,
          f.updated_at,
          CASE WHEN public.has_admin_permission('view_customers')
            THEN COALESCE(p.full_name, 'Unknown')
            ELSE 'Customer'
          END AS name
        FROM public.app_feedback f
        LEFT JOIN public.profiles p ON p.user_id = f.user_id
        ORDER BY f.updated_at DESC
        LIMIT 10
      ) x
    ), '[]'::jsonb)
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_chat_reports()
 RETURNS TABLE(id uuid, status text, reason text, note text, admin_note text, created_at timestamp with time zone, closed_at timestamp with time zone, reporter_id uuid, reporter_name text, reporter_phone text, reported_id uuid, reported_name text, reported_phone text, reported_blocked boolean, space_id uuid, space_name text, reports_against integer)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT public.has_admin_permission('view_support') THEN
    RAISE EXCEPTION 'Admins only';
  END IF;
  RETURN QUERY
  SELECT r.id, r.status, r.reason, r.note, r.admin_note, r.created_at, r.closed_at,
         r.reporter_id, COALESCE(NULLIF(trim(a.full_name), ''), 'No name'),
         CASE WHEN public.has_admin_permission('view_customers') THEN a.phone ELSE NULL END,
         r.reported_id, COALESCE(NULLIF(trim(b.full_name), ''), 'No name'),
         CASE WHEN public.has_admin_permission('view_customers') THEN b.phone ELSE NULL END,
         COALESCE(b.is_blocked, false),
         r.parking_space_id, ps.name,
         (SELECT count(*)::int FROM public.chat_reports x WHERE x.reported_id = r.reported_id)
  FROM public.chat_reports r
  LEFT JOIN public.profiles a ON a.user_id = r.reporter_id
  LEFT JOIN public.profiles b ON b.user_id = r.reported_id
  LEFT JOIN public.parking_spaces ps ON ps.id = r.parking_space_id
  ORDER BY (r.status = 'open') DESC, r.created_at DESC
  LIMIT 200;
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_city_interest()
 RETURNS TABLE(city text, people integer)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT public.has_admin_permission('view_analytics') THEN RAISE EXCEPTION 'Admins only'; END IF;
  RETURN QUERY SELECT ci.city, count(*)::int FROM public.city_interest ci GROUP BY ci.city ORDER BY 2 DESC, 1;
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_close_account(_user_id uuid, _reason text DEFAULT NULL::text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE _login_removed boolean := true;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Admins only'; END IF;
  IF _user_id IS NULL OR _user_id = auth.uid() THEN
    RAISE EXCEPTION 'You can''t close your own account from here';
  END IF;
  IF EXISTS (SELECT 1 FROM public.founders WHERE user_id = _user_id) THEN
    RAISE EXCEPTION 'The founder account can''t be closed';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE user_id = _user_id) THEN
    RAISE EXCEPTION 'Account not found';
  END IF;

  IF EXISTS (SELECT 1 FROM public.bookings WHERE user_id = _user_id AND status = 'active') THEN
    RAISE EXCEPTION 'This person is parked right now, or has a running monthly pass. Close the account after it ends.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.bookings b JOIN public.parking_spaces s ON s.id = b.parking_space_id
             WHERE s.owner_id = _user_id AND b.status = 'active') THEN
    RAISE EXCEPTION 'A car is parked at this person''s space, or a monthly pass is running there. Close the account after it ends.';
  END IF;

  -- Cancel open requests, as car partner and at their spaces (the other side is told by the usual alert)
  UPDATE public.bookings SET status = 'cancelled'
  WHERE status IN ('pending', 'confirmed')
    AND (user_id = _user_id OR parking_space_id IN (SELECT id FROM public.parking_spaces WHERE owner_id = _user_id));

  -- Hide their spaces. Finished bookings, ratings and chats are kept.
  UPDATE public.parking_spaces SET is_available = false, status = 'suspended', owner_phone = NULL
  WHERE owner_id = _user_id;

  UPDATE public.profiles
  SET full_name = 'Closed account', phone = NULL, phone_verified = false, avatar_url = NULL,
      govt_id_number = NULL, govt_id_type = NULL, govt_id_verified = false,
      is_verified = false, verified_at = NULL,
      is_blocked = true, blocked_at = now(),
      blocked_reason = COALESCE(NULLIF(trim(_reason), ''), 'Closed by admin'),
      closed_at = now()
  WHERE user_id = _user_id;

  DELETE FROM public.notifications WHERE user_id = _user_id;
  DELETE FROM public.user_roles WHERE user_id = _user_id AND role = 'admin';

  -- Stop logins and free the email / mobile number for a future sign-up
  BEGIN
    UPDATE auth.users
    SET email = 'closed-' || _user_id || '@deleted.invalid',
        phone = NULL,
        raw_user_meta_data = '{}'::jsonb,
        banned_until = 'infinity'
    WHERE id = _user_id;
    DELETE FROM auth.identities WHERE user_id = _user_id;
    DELETE FROM auth.sessions WHERE user_id = _user_id;
  EXCEPTION WHEN others THEN
    _login_removed := false;
    RAISE NOTICE 'Login could not be removed automatically: %', SQLERRM;
  END;

  RETURN CASE WHEN _login_removed THEN 'closed' ELSE 'closed_login_kept' END;
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_close_chat_report(_report_id uuid, _admin_note text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
    PERFORM public.tell_user(_r.reporter_id, 'chat_report_closed', 'We looked at your report',
      'Thank you for telling us. TheParkingSpace has read the chat you reported and acted on it.',
      '/messages', '{}'::jsonb);
  EXCEPTION WHEN others THEN
    RAISE NOTICE 'Reporter not told: %', SQLERRM;
  END;
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_delete_public_place(_place_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE _p public.public_places;
BEGIN
  IF NOT public.has_admin_permission('manage_public_places') THEN RAISE EXCEPTION 'Admins only'; END IF;
  SELECT * INTO _p FROM public.public_places WHERE id = _place_id;
  IF NOT FOUND THEN RETURN; END IF;
  INSERT INTO public.public_places_removed (kind, name) VALUES (_p.kind, _p.name)
  ON CONFLICT (kind, name) DO UPDATE SET removed_at = now();
  DELETE FROM public.public_places WHERE id = _place_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_delete_space(_space_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE _s public.parking_spaces; _open integer;
BEGIN
  IF NOT public.has_admin_permission('approve_spaces') THEN RAISE EXCEPTION 'Admins only'; END IF;
  SELECT * INTO _s FROM public.parking_spaces WHERE id = _space_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Space not found'; END IF;
  IF _s.deleted_at IS NOT NULL THEN RETURN; END IF;

  SELECT count(*) INTO _open FROM public.bookings
  WHERE parking_space_id = _space_id AND status IN ('pending', 'confirmed', 'active');
  IF _open > 0 THEN
    RAISE EXCEPTION 'This space has % open booking(s). It can be removed after they finish or are cancelled.', _open;
  END IF;

  UPDATE public.parking_spaces
  SET deleted_at = now(), status = 'rejected', is_available = false,
      admin_checked = false, admin_checked_at = NULL
  WHERE id = _space_id;

  PERFORM public.tell_space_partner(_s.owner_id, 'space_removed', 'Your space was removed',
    'TheParkingSpace removed "' || _s.name || '" from the app. Finished bookings are kept. Write to support@theparkingspace.in if this is wrong.', _space_id);
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_get_reported_chat(_report_id uuid)
 RETURNS TABLE(id uuid, sender_id uuid, content text, created_at timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _r public.chat_reports;
BEGIN
  IF NOT public.has_admin_permission('view_support') THEN RAISE EXCEPTION 'Admins only'; END IF;
  SELECT * INTO _r FROM public.chat_reports WHERE chat_reports.id = _report_id;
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
$function$;

CREATE OR REPLACE FUNCTION public.admin_list_spaces()
 RETURNS TABLE(id uuid, name text, address text, city text, owner_id uuid, partner_name text, partner_phone text, monthly_enabled boolean, monthly_price numeric, status text, is_available boolean, closed_from timestamp with time zone, closed_until timestamp with time zone, images text[], latitude numeric, longitude numeric, admin_checked boolean, deleted_at timestamp with time zone, created_at timestamp with time zone, open_bookings integer)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT public.has_admin_permission('view_spaces') THEN
    RAISE EXCEPTION 'Admins only';
  END IF;
  RETURN QUERY
  SELECT ps.id, ps.name, ps.address, c.name,
         ps.owner_id, p.full_name,
         CASE WHEN public.has_admin_permission('view_customers')
              THEN COALESCE(NULLIF(trim(ps.owner_phone), ''), p.phone)
              ELSE NULL
         END,
         COALESCE(ps.monthly_enabled, false), ps.monthly_price,
         ps.status::text, COALESCE(ps.is_available, false), ps.closed_from, ps.closed_until,
         COALESCE(ps.images, '{}'), ps.latitude, ps.longitude,
         ps.admin_checked, ps.deleted_at, ps.created_at,
         (SELECT count(*)::int FROM public.bookings b
          WHERE b.parking_space_id = ps.id AND b.status IN ('pending', 'confirmed', 'active'))
  FROM public.parking_spaces ps
  LEFT JOIN public.cities c ON c.id = ps.city_id
  LEFT JOIN public.profiles p ON p.user_id = ps.owner_id
  ORDER BY ps.created_at DESC;
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_remove_space_photo(_space_id uuid, _url text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE _s public.parking_spaces; _left text[];
BEGIN
  IF NOT public.has_admin_permission('approve_spaces') THEN RAISE EXCEPTION 'Admins only'; END IF;
  SELECT * INTO _s FROM public.parking_spaces WHERE id = _space_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Space not found'; END IF;
  IF NOT (_url = ANY (COALESCE(_s.images, '{}'))) THEN RAISE EXCEPTION 'That photo is not on this space'; END IF;

  _left := array_remove(_s.images, _url);
  UPDATE public.parking_spaces SET images = _left WHERE id = _space_id;

  PERFORM public.tell_space_partner(_s.owner_id, 'space_photo_removed', 'A photo was removed',
    'TheParkingSpace removed a photo from "' || _s.name || '".'
    || CASE WHEN cardinality(_left) = 0
            THEN ' No photos remain. Photos are optional, and your space can still appear in search.'
            ELSE ' Please check that the other photos show the parking spot clearly.' END, _space_id);
  RETURN cardinality(_left);
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_restore_space(_space_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE _s public.parking_spaces;
BEGIN
  IF NOT public.has_admin_permission('approve_spaces') THEN RAISE EXCEPTION 'Admins only'; END IF;
  SELECT * INTO _s FROM public.parking_spaces WHERE id = _space_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Space not found'; END IF;
  IF _s.deleted_at IS NULL THEN RETURN; END IF;

  UPDATE public.parking_spaces
  SET deleted_at = NULL, status = 'approved', is_available = false
  WHERE id = _space_id;

  PERFORM public.tell_space_partner(_s.owner_id, 'space_restored', 'Your space is back',
    'TheParkingSpace put "' || _s.name || '" back. Turn on "Taking bookings" in My Spaces when you are ready.', _space_id);
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_search_stats(_days integer DEFAULT 30)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE _since timestamptz := now() - make_interval(days => LEAST(GREATEST(COALESCE(_days, 30), 1), 365));
BEGIN
  IF NOT public.has_admin_permission('view_analytics') THEN RAISE EXCEPTION 'Admins only'; END IF;
  RETURN jsonb_build_object(
    'min_people', public.demand_min_people(),
    'total', (SELECT count(*) FROM public.search_events WHERE created_at > _since),
    'areas', COALESCE((SELECT jsonb_agg(x) FROM (
        SELECT e.city, e.area, count(*) AS searches, count(DISTINCT e.user_id) AS people,
               (SELECT count(*) FROM public.parking_spaces ps
                 WHERE ps.status = 'approved' AND ps.is_available AND ps.monthly_enabled AND ps.monthly_price > 0
                   AND ps.address ILIKE '%' || e.area || '%') AS spaces
        FROM public.search_events e
        WHERE e.area IS NOT NULL AND e.created_at > _since
        GROUP BY e.city, e.area
        ORDER BY count(DISTINCT e.user_id) DESC, count(*) DESC
        LIMIT 50) x), '[]'::jsonb),
    'unmatched', COALESCE((SELECT jsonb_agg(y) FROM (
        SELECT e.query, e.city, count(*) AS searches, count(DISTINCT e.user_id) AS people
        FROM public.search_events e
        WHERE e.area IS NULL AND e.created_at > _since
        GROUP BY e.query, e.city
        ORDER BY count(DISTINCT e.user_id) DESC, count(*) DESC
        LIMIT 30) y), '[]'::jsonb)
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_send_user_information(_user_id uuid, _message text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_admin_permission('manage_customers') THEN
    RAISE EXCEPTION 'Admins only';
  END IF;
  IF _user_id IS NULL OR _user_id = auth.uid() THEN
    RAISE EXCEPTION 'Choose a valid recipient';
  END IF;
  IF NULLIF(trim(_message), '') IS NULL THEN
    RAISE EXCEPTION 'Message cannot be empty';
  END IF;
  PERFORM public.tell_user(
    _user_id, 'admin_information', 'A message from TheParkingSpace',
    left(trim(_message), 300), '/', '{}'::jsonb
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_set_space_checked(_space_id uuid, _checked boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE _s public.parking_spaces;
BEGIN
  IF NOT public.has_admin_permission('approve_spaces') THEN RAISE EXCEPTION 'Admins only'; END IF;
  SELECT * INTO _s FROM public.parking_spaces WHERE id = _space_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Space not found'; END IF;
  IF _s.deleted_at IS NOT NULL THEN RAISE EXCEPTION 'This space was removed. Put it back first.'; END IF;
  IF _s.admin_checked = COALESCE(_checked, false) THEN RETURN; END IF;

  UPDATE public.parking_spaces
  SET admin_checked = COALESCE(_checked, false),
      admin_checked_at = CASE WHEN _checked THEN now() ELSE NULL END
  WHERE id = _space_id;

  IF _checked THEN
    PERFORM public.tell_space_partner(_s.owner_id, 'space_checked', 'Your space is checked',
      'TheParkingSpace has checked "' || _s.name || '". Car partners now see "Checked by TheParkingSpace" on it.', _space_id);
  END IF;
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_set_space_details(_space_id uuid, _kind text DEFAULT NULL::text, _covered boolean DEFAULT NULL::boolean, _max_car_size text DEFAULT NULL::text, _note text DEFAULT NULL::text, _phone_visibility text DEFAULT NULL::text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _s       public.parking_spaces;
  _changes text[] := '{}';
  _note2   text := CASE WHEN _note IS NULL THEN NULL ELSE trim(_note) END;
  _summary text;
BEGIN
  IF NOT public.has_admin_permission('approve_spaces') THEN RAISE EXCEPTION 'Admins only'; END IF;
  SELECT * INTO _s FROM public.parking_spaces WHERE id = _space_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Space not found'; END IF;
  IF _s.deleted_at IS NOT NULL THEN RAISE EXCEPTION 'This space was removed. Put it back first.'; END IF;

  IF _kind IS NOT NULL AND _kind IS DISTINCT FROM _s.space_kind THEN
    IF _kind NOT IN ('residential', 'commercial', 'open_land', 'other') THEN RAISE EXCEPTION 'Choose the kind of space'; END IF;
    _changes := array_append(_changes, 'kind of space'::text);
  ELSE _kind := _s.space_kind; END IF;

  IF _covered IS NOT NULL AND _covered IS DISTINCT FROM COALESCE(_s.is_covered, false) THEN
    _changes := array_append(_changes, (CASE WHEN _covered THEN 'covered' ELSE 'open to sky' END)::text);
  ELSE _covered := COALESCE(_s.is_covered, false); END IF;

  IF _max_car_size IS NOT NULL AND _max_car_size IS DISTINCT FROM _s.max_car_size THEN
    IF _max_car_size NOT IN ('small', 'sedan', 'big') THEN RAISE EXCEPTION 'Choose the biggest car that fits'; END IF;
    _changes := array_append(_changes, 'biggest car that fits'::text);
  ELSE _max_car_size := _s.max_car_size; END IF;

  IF _note2 IS NOT NULL AND _note2 IS DISTINCT FROM COALESCE(trim(_s.description), '') THEN
    IF length(_note2) > 200 THEN RAISE EXCEPTION 'The note can be up to 200 letters'; END IF;
    _changes := array_append(_changes, (CASE WHEN _note2 = '' THEN 'note removed' ELSE 'note' END)::text);
  ELSE _note2 := _s.description; END IF;

  IF _phone_visibility IS NOT NULL AND _phone_visibility IS DISTINCT FROM _s.phone_visibility THEN
    IF _phone_visibility NOT IN ('all', 'after_accept') THEN RAISE EXCEPTION 'Choose who sees the number'; END IF;
    _changes := array_append(_changes, (CASE WHEN _phone_visibility = 'all'
                                             THEN 'your number now shows to everyone who is logged in'
                                             ELSE 'your number now shows only after you accept a request' END)::text);
  ELSE _phone_visibility := _s.phone_visibility; END IF;

  IF cardinality(_changes) = 0 THEN RETURN 'Nothing changed'; END IF;

  UPDATE public.parking_spaces
  SET space_kind = _kind, is_covered = _covered, max_car_size = _max_car_size,
      description = _note2, phone_visibility = _phone_visibility
  WHERE id = _space_id;

  _summary := array_to_string(_changes, ', ');
  PERFORM public.tell_space_partner(_s.owner_id, 'space_changed_by_admin', 'Your space was updated',
    'TheParkingSpace changed "' || _s.name || '": ' || _summary || '. Write to support@theparkingspace.in if this is wrong.', _space_id);
  RETURN 'Changed: ' || _summary;
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_set_user_blocked(_user_id uuid, _blocked boolean, _reason text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if auth.uid() is null or not public.has_admin_permission('manage_customers') then
    raise exception 'You do not have permission to manage customers' using errcode = '42501';
  end if;
  if _user_id is null or _user_id = auth.uid() then raise exception 'You cannot block your own account'; end if;
  if _blocked is null then raise exception 'Choose whether to block or unblock this customer'; end if;
  if public.is_founder(_user_id) or public.has_role(_user_id, 'admin') then
    raise exception 'Admin and Founder accounts cannot be managed as customers';
  end if;
  if not exists (select 1 from public.profiles where user_id = _user_id) then raise exception 'Customer profile not found'; end if;
  if not _blocked and exists (select 1 from public.profiles where user_id = _user_id and closed_at is not null) then
    raise exception 'A deleted customer profile cannot be unblocked';
  end if;
  update public.profiles
  set is_blocked = _blocked,
      blocked_at = case when _blocked then now() else null end,
      blocked_reason = case when _blocked then nullif(left(trim(coalesce(_reason, '')), 500), '') else null end
  where user_id = _user_id;
  insert into public.user_activity_log(user_id, action, resource_type, resource_id, metadata)
  values(auth.uid(), case when _blocked then 'admin_block_customer' else 'admin_unblock_customer' end,
    'profile', _user_id,
    jsonb_build_object('target_user_id', _user_id, 'reason', case when _blocked then nullif(left(trim(coalesce(_reason, '')), 500), '') else null end));
end;
$function$;

CREATE OR REPLACE FUNCTION public.admin_set_verified(_user_id uuid, _verified boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Only the admin can do this';
  END IF;

  UPDATE public.profiles
  SET is_verified = _verified,
      verified_at = CASE WHEN _verified THEN now() ELSE NULL END
  WHERE user_id = _user_id;

  IF _verified THEN
    INSERT INTO public.notifications (user_id, type, title, message, data)
    VALUES (_user_id, 'account_verified', 'You are verified',
            'TheParkingSpace has verified your account. People now see a blue tick next to your name.',
            '{}'::jsonb);
    BEGIN
      PERFORM public.push_send(_user_id, 'You are verified',
        'People now see a blue tick next to your name.', '/profile');
    EXCEPTION WHEN others THEN NULL;
    END;
  END IF;
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_stats(_from timestamp with time zone DEFAULT NULL::timestamp with time zone, _to timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _f timestamptz := COALESCE(_from, '-infinity'::timestamptz);
  _t timestamptz := COALESCE(_to,   'infinity'::timestamptz);
  _result jsonb;
BEGIN
  IF NOT public.has_admin_permission('view_analytics') THEN
    RAISE EXCEPTION 'Admins only';
  END IF;

  SELECT jsonb_build_object(
    'bookings', (SELECT jsonb_build_object(
        'total',     count(*),
        'pending',   count(*) FILTER (WHERE status = 'pending'),
        'confirmed', count(*) FILTER (WHERE status IN ('confirmed','active')),
        'in_progress', count(*) FILTER (WHERE status IN ('confirmed','active')),
        'unpaid',    count(*) FILTER (WHERE paid_at IS NULL AND total_amount > 0
                                        AND (status = 'completed' OR (status = 'active' AND booking_type = 'monthly'))),
        'completed', count(*) FILTER (WHERE status = 'completed'),
        'cancelled', count(*) FILTER (WHERE status = 'cancelled'),
        'monthly',   count(*) FILTER (WHERE booking_type = 'monthly' AND status IN ('active','completed')),
        'revenue',          COALESCE(sum(total_amount) FILTER (WHERE public.booking_is_earned(b)), 0),
        'owner_earnings',   COALESCE(sum(amount)       FILTER (WHERE public.booking_is_earned(b)), 0),
        'platform_earnings',COALESCE(sum(platform_fee) FILTER (WHERE public.booking_is_earned(b)), 0)
      ) FROM public.bookings b WHERE created_at >= _f AND created_at < _t),
    'users', (SELECT jsonb_build_object(
        'new',   count(*) FILTER (WHERE created_at >= _f AND created_at < _t),
        'total', count(*)
      ) FROM public.profiles),
    'owners', (SELECT jsonb_build_object(
        'with_listings_new', count(DISTINCT owner_id) FILTER (WHERE created_at >= _f AND created_at < _t),
        'with_listings_total', count(DISTINCT owner_id)
      ) FROM public.parking_spaces),
    'listings', (SELECT jsonb_build_object(
        'new',       count(*) FILTER (WHERE created_at >= _f AND created_at < _t),
        'total',     count(*),
        'approved',  count(*) FILTER (WHERE status = 'approved'),
        'pending',   count(*) FILTER (WHERE status = 'pending'),
        'rejected',  count(*) FILTER (WHERE status = 'rejected'),
        'suspended', count(*) FILTER (WHERE status = 'suspended')
      ) FROM public.parking_spaces),
    'daily', COALESCE((SELECT jsonb_agg(d ORDER BY d->>'day') FROM (
        SELECT jsonb_build_object(
          'day', to_char(date_trunc('day', created_at AT TIME ZONE 'Asia/Kolkata'), 'YYYY-MM-DD'),
          'bookings', count(*),
          'revenue', COALESCE(sum(total_amount) FILTER (WHERE public.booking_is_earned(b)), 0),
          'platform', COALESCE(sum(platform_fee) FILTER (WHERE public.booking_is_earned(b)), 0)
        ) AS d
        FROM public.bookings b
        WHERE created_at >= GREATEST(_f, now() - interval '400 days') AND created_at < _t
        GROUP BY date_trunc('day', created_at AT TIME ZONE 'Asia/Kolkata')
      ) x), '[]'::jsonb),
    'top_spaces', COALESCE((SELECT jsonb_agg(t) FROM (
        SELECT ps.name, ps.address, count(b.*) AS bookings,
               COALESCE(sum(b.total_amount) FILTER (WHERE public.booking_is_earned(b)), 0) AS revenue
        FROM public.bookings b JOIN public.parking_spaces ps ON ps.id = b.parking_space_id
        WHERE b.created_at >= _f AND b.created_at < _t
        GROUP BY ps.id, ps.name, ps.address
        ORDER BY revenue DESC, bookings DESC
        LIMIT 5
      ) t), '[]'::jsonb)
  ) INTO _result;

  RETURN _result;
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_update_space(_space_id uuid, _name text DEFAULT NULL::text, _address text DEFAULT NULL::text, _monthly_price numeric DEFAULT NULL::numeric, _latitude numeric DEFAULT NULL::numeric, _longitude numeric DEFAULT NULL::numeric)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _s       public.parking_spaces;
  _name2   text := NULLIF(trim(_name), '');
  _addr2   text := NULLIF(trim(_address), '');
  _changes text[] := '{}';
  _summary text;
BEGIN
  IF NOT public.has_admin_permission('approve_spaces') THEN RAISE EXCEPTION 'Admins only'; END IF;
  SELECT * INTO _s FROM public.parking_spaces WHERE id = _space_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Space not found'; END IF;
  IF _s.deleted_at IS NOT NULL THEN RAISE EXCEPTION 'This space was removed. Put it back first.'; END IF;

  IF _name2 IS NOT NULL AND _name2 IS DISTINCT FROM _s.name THEN
    IF length(_name2) < 2 OR length(_name2) > 120 THEN RAISE EXCEPTION 'The name must be 2 to 120 letters'; END IF;
    _changes := array_append(_changes, 'name'::text);
  ELSE _name2 := _s.name; END IF;

  IF _addr2 IS NOT NULL AND _addr2 IS DISTINCT FROM _s.address THEN
    IF length(_addr2) < 15 THEN RAISE EXCEPTION 'Please enter the full address'; END IF;
    _changes := array_append(_changes, 'address'::text);
  ELSE _addr2 := _s.address; END IF;

  IF _monthly_price IS NOT NULL AND _monthly_price IS DISTINCT FROM _s.monthly_price THEN
    IF _monthly_price <= 0 OR _monthly_price > 100000 THEN RAISE EXCEPTION 'The price for 30 days must be between 1 and 1,00,000'; END IF;
    _changes := array_append(_changes, ('price for 30 days (now ₹' || trim(to_char(_monthly_price, '999G999G999')) || ')')::text);
  ELSE _monthly_price := _s.monthly_price; END IF;

  IF (_latitude IS NULL) <> (_longitude IS NULL) THEN RAISE EXCEPTION 'Give both numbers of the map pin'; END IF;
  IF _latitude IS NOT NULL AND (_latitude IS DISTINCT FROM _s.latitude OR _longitude IS DISTINCT FROM _s.longitude) THEN
    IF abs(_latitude) > 90 OR abs(_longitude) > 180 THEN RAISE EXCEPTION 'Check the map pin'; END IF;
    _changes := array_append(_changes, 'map pin'::text);
  ELSE _latitude := _s.latitude; _longitude := _s.longitude; END IF;

  IF cardinality(_changes) = 0 THEN RETURN 'Nothing changed'; END IF;

  UPDATE public.parking_spaces
  SET name = _name2, address = _addr2, latitude = _latitude, longitude = _longitude,
      monthly_price = _monthly_price,
      monthly_enabled = CASE WHEN COALESCE(_monthly_price, 0) > 0 THEN true ELSE monthly_enabled END
  WHERE id = _space_id;

  _summary := array_to_string(_changes, ', ');
  PERFORM public.tell_space_partner(_s.owner_id, 'space_changed_by_admin', 'Your space was updated',
    'TheParkingSpace changed "' || _name2 || '": ' || _summary || '. Write to support@theparkingspace.in if this is wrong.', _space_id);
  RETURN 'Changed: ' || _summary;
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_user_details(_user_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _founder    boolean;
  _p          public.profiles;
  _last_login timestamptz;
BEGIN
  IF NOT public.has_admin_permission('view_customers') THEN RAISE EXCEPTION 'You do not have permission to view customer details'; END IF;
  _founder := COALESCE(public.is_founder(auth.uid()), false);

  SELECT * INTO _p FROM public.profiles WHERE user_id = _user_id;
  IF _p.user_id IS NULL THEN RAISE EXCEPTION 'This person was not found'; END IF;

  -- Last login is a nice-to-have: never let it stop the screen
  BEGIN
    SELECT u.last_sign_in_at INTO _last_login FROM auth.users u WHERE u.id = _user_id;
  EXCEPTION WHEN others THEN
    _last_login := NULL;
  END;

  RETURN jsonb_build_object(
    'viewer_is_founder', _founder,

    'profile', jsonb_build_object(
        'user_id', _p.user_id,
        'user_code', _p.user_code,
        'full_name', NULLIF(trim(_p.full_name), ''),
        'phone', _p.phone,
        'email', _p.email,
        'avatar_url', _p.avatar_url,
        'joined_at', _p.created_at,
        'last_login_at', _last_login,
        'preferred_role', _p.preferred_role,
        'phone_verified', COALESCE(_p.phone_verified, false),
        'is_verified', COALESCE(_p.is_verified, false),
        'verified_at', _p.verified_at,
        'govt_id_verified', COALESCE(_p.govt_id_verified, false),
        'govt_id_type', _p.govt_id_type,
        'has_govt_id', NULLIF(trim(_p.govt_id_number), '') IS NOT NULL,
        'is_blocked', COALESCE(_p.is_blocked, false),
        'blocked_at', _p.blocked_at,
        'blocked_reason', _p.blocked_reason,
        'closed_at', _p.closed_at
      )
      -- The ID number itself: founder only
      || CASE WHEN _founder THEN jsonb_build_object('govt_id_number', NULLIF(trim(_p.govt_id_number), '')) ELSE '{}'::jsonb END,

    'is_founder', public.is_founder(_user_id),
    'roles', COALESCE((SELECT jsonb_agg(DISTINCT r.role::text) FROM public.user_roles r WHERE r.user_id = _user_id), '[]'::jsonb),

    'vehicles', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('number', v.vehicle_number, 'type', v.vehicle_type, 'name', v.vehicle_name)
                       ORDER BY v.is_default DESC NULLS LAST, v.created_at)
      FROM public.vehicles v WHERE v.user_id = _user_id), '[]'::jsonb),

    'warnings', COALESCE((
      SELECT jsonb_agg(w ORDER BY w->>'created_at' DESC) FROM (
        SELECT jsonb_build_object('message', uw.warning_message, 'severity', uw.severity, 'created_at', uw.created_at) AS w
        FROM public.user_warnings uw WHERE uw.user_id = _user_id
        ORDER BY uw.created_at DESC LIMIT 20) x), '[]'::jsonb),

    'spaces', COALESCE((
      SELECT jsonb_agg(s) FROM (
        SELECT jsonb_build_object(
                 'id', ps.id, 'name', ps.name, 'address', ps.address, 'status', ps.status::text,
                 'monthly_price', ps.monthly_price, 'deleted', ps.deleted_at IS NOT NULL, 'created_at', ps.created_at) AS s
        FROM public.parking_spaces ps WHERE ps.owner_id = _user_id
        ORDER BY (ps.deleted_at IS NULL) DESC, ps.created_at DESC LIMIT 50) x), '[]'::jsonb),

    -- Bookings this person made, as a car partner
    'bookings_made_count', (SELECT count(*) FROM public.bookings b WHERE b.user_id = _user_id),
    'bookings_made', COALESCE((
      SELECT jsonb_agg(j) FROM (
        SELECT jsonb_build_object(
                 'id', b.id, 'space_name', ps.name, 'booking_type', b.booking_type, 'status', b.status::text,
                 'start_time', b.start_time, 'end_time', b.end_time,
                 'vehicle_type', b.vehicle_type, 'vehicle_number', b.vehicle_number,
                 'paid', b.paid_at IS NOT NULL, 'created_at', b.created_at)
               || CASE WHEN _founder THEN jsonb_build_object('total_amount', b.total_amount) ELSE '{}'::jsonb END AS j
        FROM public.bookings b LEFT JOIN public.parking_spaces ps ON ps.id = b.parking_space_id
        WHERE b.user_id = _user_id
        ORDER BY b.created_at DESC LIMIT 20) x), '[]'::jsonb),

    -- Bookings other people made at this person's spaces
    'bookings_received_count', (SELECT count(*) FROM public.bookings b JOIN public.parking_spaces ps ON ps.id = b.parking_space_id
                                WHERE ps.owner_id = _user_id),
    'bookings_received', COALESCE((
      SELECT jsonb_agg(j) FROM (
        SELECT jsonb_build_object(
                 'id', b.id, 'space_name', ps.name, 'booking_type', b.booking_type, 'status', b.status::text,
                 'start_time', b.start_time, 'end_time', b.end_time,
                 'car_partner_name', COALESCE(NULLIF(trim(cp.full_name), ''), 'No name'),
                 'paid', b.paid_at IS NOT NULL, 'created_at', b.created_at)
               || CASE WHEN _founder THEN jsonb_build_object('amount', b.amount) ELSE '{}'::jsonb END AS j
        FROM public.bookings b
        JOIN public.parking_spaces ps ON ps.id = b.parking_space_id
        LEFT JOIN public.profiles cp ON cp.user_id = b.user_id
        WHERE ps.owner_id = _user_id
        ORDER BY b.created_at DESC LIMIT 20) x), '[]'::jsonb),

    'ratings', jsonb_build_object(
      -- stars this person got as a car partner
      'as_car_partner', (SELECT jsonb_build_object('count', count(*), 'average', round(avg(r.stars)::numeric, 1))
                         FROM public.car_partner_ratings r WHERE r.car_partner_id = _user_id),
      -- stars this person's spaces got
      'for_spaces', (SELECT jsonb_build_object('count', count(*), 'average', round(avg(rv.rating)::numeric, 1))
                     FROM public.reviews rv JOIN public.parking_spaces ps ON ps.id = rv.parking_space_id
                     WHERE ps.owner_id = _user_id),
      -- ratings this person gave
      'given', (SELECT count(*) FROM public.reviews rv WHERE rv.user_id = _user_id)
             + (SELECT count(*) FROM public.car_partner_ratings r WHERE r.rater_id = _user_id)
    ),

    -- Money: founder only. Same "earned" rule as the Overview numbers.
    'money', CASE WHEN _founder THEN (
      SELECT jsonb_build_object(
        'paid',   COALESCE(sum(b.total_amount) FILTER (WHERE b.user_id = _user_id AND public.booking_is_earned(b)), 0),
        'earned', COALESCE(sum(b.amount)       FILTER (WHERE ps.owner_id = _user_id AND public.booking_is_earned(b)), 0),
        'fee',    COALESCE(sum(b.platform_fee) FILTER (WHERE public.booking_is_earned(b)), 0),
        'unpaid_bookings', count(*) FILTER (WHERE b.user_id = _user_id AND b.paid_at IS NULL AND b.total_amount > 0
                                              AND (b.status = 'completed' OR (b.status = 'active' AND b.booking_type = 'monthly')))
      )
      FROM public.bookings b JOIN public.parking_spaces ps ON ps.id = b.parking_space_id
      WHERE b.user_id = _user_id OR ps.owner_id = _user_id
    ) ELSE NULL END
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.allow_tps_signup(_ip_hash text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  current_row public.signup_rate_limits%ROWTYPE;
BEGIN
  INSERT INTO public.signup_rate_limits(ip_hash, window_started_at, attempts)
  VALUES (_ip_hash, now(), 1)
  ON CONFLICT (ip_hash) DO UPDATE
    SET window_started_at = CASE
          WHEN public.signup_rate_limits.window_started_at < now() - interval '1 hour' THEN now()
          ELSE public.signup_rate_limits.window_started_at
        END,
        attempts = CASE
          WHEN public.signup_rate_limits.window_started_at < now() - interval '1 hour' THEN 1
          ELSE public.signup_rate_limits.attempts + 1
        END
  RETURNING * INTO current_row;
  RETURN current_row.attempts <= 5;
END;
$function$;

CREATE OR REPLACE FUNCTION public.answer_extension(_extension_id uuid, _approve boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _e public.booking_extensions%ROWTYPE;
  _b public.bookings%ROWTYPE;
  _space_name text;
  _owner_id uuid;
  _new_end timestamptz;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;

  SELECT * INTO _e FROM public.booking_extensions WHERE id = _extension_id FOR UPDATE;
  IF _e.id IS NULL THEN RAISE EXCEPTION 'Request not found'; END IF;
  SELECT * INTO _b FROM public.bookings WHERE id = _e.booking_id FOR UPDATE;

  SELECT ps.name, ps.owner_id INTO _space_name, _owner_id
  FROM public.parking_spaces ps
  WHERE ps.id = _b.parking_space_id
    AND (ps.owner_id = auth.uid());
  IF NOT FOUND THEN RAISE EXCEPTION 'Only the Space Provider can answer this request'; END IF;
  IF _e.status <> 'pending' THEN RAISE EXCEPTION 'This request was already answered'; END IF;

  IF NOT _approve THEN
    UPDATE public.booking_extensions SET status = 'declined', decided_at = now() WHERE id = _extension_id;
    PERFORM public.tell_user(_b.user_id, 'extension_answer', 'Extension declined',
      'The Space Provider at ' || COALESCE(_space_name, 'the space') || ' could not give you more time.',
      '/bookings', jsonb_build_object('booking_id', _b.id, 'extension_id', _extension_id));
    RETURN jsonb_build_object('ok', true, 'status', 'declined');
  END IF;

  IF _b.status NOT IN ('confirmed', 'active') THEN
    UPDATE public.booking_extensions SET status = 'expired', decided_at = now() WHERE id = _extension_id;
    RETURN jsonb_build_object('ok', false, 'message', 'This booking has already ended.');
  END IF;

  _new_end := CASE WHEN _b.booking_type = 'monthly' THEN _b.end_time
                   ELSE GREATEST(_b.end_time, now()) END
              + (_e.extra_minutes * interval '1 minute');

  PERFORM pg_advisory_xact_lock(hashtextextended(_b.parking_space_id::text, 1));
  IF EXISTS (
    SELECT 1 FROM public.bookings other_booking
    WHERE other_booking.parking_space_id = _b.parking_space_id
      AND other_booking.id <> _b.id
      AND other_booking.status IN ('confirmed', 'active')
      AND other_booking.start_time < _new_end
      AND other_booking.end_time > _b.end_time
  ) THEN
    RAISE EXCEPTION 'This extension would overlap another confirmed booking for the space';
  END IF;

  UPDATE public.bookings SET end_time = _new_end WHERE id = _b.id;
  UPDATE public.booking_extensions
  SET status = 'approved', decided_at = now(), new_end_time = _new_end
  WHERE id = _extension_id;

  PERFORM public.tell_user(_b.user_id, 'extension_answer', 'Extension approved',
    CASE WHEN _b.booking_type = 'monthly'
      THEN 'Your monthly pass at ' || COALESCE(_space_name, 'the space') || ' now runs till '
           || to_char(_new_end AT TIME ZONE 'Asia/Kolkata', 'FMDD Mon') || '. Pay ₹'
           || trim(to_char(_e.amount + _e.platform_fee, 'FM999999990')) || ' to the Space Provider.'
      ELSE 'You can park at ' || COALESCE(_space_name, 'the space') || ' till '
           || to_char(_new_end AT TIME ZONE 'Asia/Kolkata', 'FMHH12:MI am') || '.' END,
    '/bookings', jsonb_build_object('booking_id', _b.id, 'extension_id', _extension_id));

  RETURN jsonb_build_object('ok', true, 'status', 'approved', 'new_end_time', _new_end);
END;
$function$;

CREATE OR REPLACE FUNCTION public.area_parking_count(_text text)
 RETURNS TABLE(private_spaces integer, public_places integer)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE _q text := trim(regexp_replace(COALESCE(_text, ''), '[%_\\]', '', 'g'));
BEGIN
  IF length(_q) < 3 OR length(_q) > 60 THEN
    RETURN QUERY SELECT 0, 0;
    RETURN;
  END IF;
  RETURN QUERY SELECT
    (SELECT count(*)::int FROM public.parking_spaces ps
      WHERE public.space_is_listed(ps)
        AND (ps.address ILIKE '%' || _q || '%' OR ps.name ILIKE '%' || _q || '%')),
    (SELECT count(*)::int FROM public.public_places pp
      WHERE pp.confirmed AND NOT pp.is_hidden
        AND (pp.name ILIKE '%' || _q || '%' OR pp.where_text ILIKE '%' || _q || '%' OR pp.city ILIKE _q));
END;
$function$;

CREATE OR REPLACE FUNCTION public.assign_tps_user_code()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  _month_key text;
  _next integer;
BEGIN
  IF current_user IN ('authenticated', 'anon') THEN
    NEW.user_code := NULL;
  END IF;

  IF NEW.user_code IS NOT NULL THEN
    RETURN NEW;
  END IF;

  _month_key := to_char(COALESCE(NEW.created_at, now()) AT TIME ZONE 'Asia/Kolkata', 'YYMM');

  INSERT INTO private.tps_user_code_counters (month_key, last_number)
  VALUES (_month_key, 1)
  ON CONFLICT (month_key) DO UPDATE
    SET last_number = private.tps_user_code_counters.last_number + 1
  RETURNING last_number INTO _next;

  NEW.user_code := public.tps_user_code_for_number(_month_key, _next);
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.auto_approve_listing()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF public.is_founder(auth.uid())
     OR public.has_admin_permission('approve_spaces') THEN
    RETURN NEW;
  END IF;
  NEW.status := CASE
    WHEN public.setting_flag('auto_approve', 'listings', true)
      THEN 'approved'::public.parking_space_status
    ELSE 'pending'::public.parking_space_status
  END;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.auto_approve_parking_space()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if new.status = 'pending' then
    new.status := 'approved';
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.block_hourly_bookings()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.booking_type = 'hourly' AND NOT public.hourly_enabled() THEN
    RAISE EXCEPTION 'Hourly booking is switched off. Please ask for a monthly pass.';
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.block_listing_when_blocked()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF public.is_founder(auth.uid()) THEN
    RETURN NEW;
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.user_id = NEW.owner_id
      AND (p.is_blocked OR p.closed_at IS NOT NULL)
  ) THEN
    RAISE EXCEPTION 'Your account is blocked. Please write to support@theparkingspace.in.';
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.book_monthly_pass(_parking_space_id uuid, _start_date date, _vehicle_type text, _vehicle_number text, _for_self boolean DEFAULT true, _driver_name text DEFAULT NULL::text, _driver_phone text DEFAULT NULL::text, _offer_price numeric DEFAULT NULL::numeric)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _user_id uuid := auth.uid();
  _today date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
  _number text := public.normalize_vehicle_number(_vehicle_number);
  _space RECORD; _start timestamptz; _amount numeric; _fee numeric; _free int; _id uuid;
  _listed numeric := NULL; _base_price numeric;
BEGIN
  IF _user_id IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF EXISTS (SELECT 1 FROM public.profiles WHERE user_id = _user_id AND is_blocked) THEN
    RAISE EXCEPTION 'Your account is blocked. Please contact support.';
  END IF;
  IF _start_date IS NULL OR _start_date < _today THEN RAISE EXCEPTION 'Pick a start date from today onwards'; END IF;
  IF _start_date > _today + 30 THEN RAISE EXCEPTION 'You can start a monthly pass up to 30 days ahead'; END IF;

  SELECT * INTO _space FROM public.parking_spaces
  WHERE id = _parking_space_id AND status = 'approved' AND is_available = true
  FOR UPDATE;
  IF _space IS NULL THEN RAISE EXCEPTION 'Parking space not found or unavailable'; END IF;
  IF _space.owner_id = _user_id THEN RAISE EXCEPTION 'You cannot book your own parking space'; END IF;

  _base_price := CASE WHEN _vehicle_type = 'bike' THEN _space.monthly_bike_price ELSE _space.monthly_car_price END;
  IF NOT _space.monthly_enabled OR COALESCE(_base_price,0) <= 0 THEN
    RAISE EXCEPTION 'This space does not offer a monthly pass for a %', _vehicle_type;
  END IF;

  _start := CASE WHEN _start_date = _today THEN now()
                 ELSE (_start_date::timestamp AT TIME ZONE 'Asia/Kolkata') END;
  IF public.space_closed_between(_space.closed_from, _space.closed_until, _space.closed_for_vehicle,
                                 _start, _start + interval '30 days', _number) THEN
    RAISE EXCEPTION '%', public.space_closed_message(_space.closed_until, _space.closed_for_vehicle);
  END IF;

  PERFORM public.check_new_booking_rules(_user_id, 'monthly', _vehicle_type, _number,
                                         _for_self, _driver_name, _driver_phone);
  _free := CASE WHEN _vehicle_type = 'bike' THEN COALESCE(_space.bike_available, _space.available_slots)
                ELSE COALESCE(_space.car_available, _space.available_slots) END;
  IF _free < 1 THEN RAISE EXCEPTION 'No free % slot for a monthly pass', _vehicle_type; END IF;

  _amount := _base_price;
  IF _offer_price IS NOT NULL AND round(_offer_price) <> round(_base_price) THEN
    IF round(_offer_price) < 1 THEN RAISE EXCEPTION 'Enter the price you want to offer'; END IF;
    IF round(_offer_price) > _base_price THEN
      RAISE EXCEPTION 'Your offer is more than the price (₹%)', trim(to_char(_base_price, 'FM999999990'));
    END IF;
    _listed := _base_price;
    _amount := round(_offer_price);
  END IF;
  _fee := round(_amount * public.commission_percent() / 100, 2);

  INSERT INTO public.bookings (user_id, parking_space_id, start_time, end_time, hours, amount, platform_fee,
                               total_amount, status, vehicle_count, booking_type, vehicle_type, vehicle_number,
                               for_self, driver_name, driver_phone, listed_amount)
  VALUES (_user_id, _parking_space_id, _start, _start + interval '30 days', 720,
          _amount, _fee, _amount + _fee, 'pending', 1, 'monthly', _vehicle_type, _number,
          COALESCE(_for_self, true),
          CASE WHEN COALESCE(_for_self, true) THEN NULL ELSE trim(_driver_name) END,
          CASE WHEN COALESCE(_for_self, true) THEN NULL ELSE _driver_phone END, _listed)
  RETURNING id INTO _id;
  RETURN _id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.book_parking(_parking_space_id uuid, _hours integer, _vehicle_type text, _vehicle_number text, _for_self boolean DEFAULT true, _driver_name text DEFAULT NULL::text, _driver_phone text DEFAULT NULL::text, _start_time timestamp with time zone DEFAULT now())
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _user_id uuid := auth.uid();
  _space RECORD;
  _number text := public.normalize_vehicle_number(_vehicle_number);
  _rate numeric; _amount numeric; _fee numeric; _free int; _id uuid;
BEGIN
  IF _user_id IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF EXISTS (SELECT 1 FROM public.profiles WHERE user_id = _user_id AND is_blocked) THEN
    RAISE EXCEPTION 'Your account is blocked. Please contact support.';
  END IF;
  IF _hours < 1 OR _hours > 24 THEN RAISE EXCEPTION 'Hours must be between 1 and 24'; END IF;
  IF _start_time < now() - interval '15 minutes' THEN RAISE EXCEPTION 'Start time is in the past'; END IF;
  IF _start_time > now() + interval '60 days' THEN RAISE EXCEPTION 'You can book up to 60 days ahead'; END IF;

  SELECT * INTO _space FROM public.parking_spaces
  WHERE id = _parking_space_id AND status = 'approved' AND is_available = true
  FOR UPDATE;
  IF _space IS NULL THEN RAISE EXCEPTION 'Parking space not found or unavailable'; END IF;
  IF _space.owner_id = _user_id THEN RAISE EXCEPTION 'You cannot book your own parking space'; END IF;

  IF public.space_closed_between(_space.closed_from, _space.closed_until, _space.closed_for_vehicle,
                                 _start_time, _start_time + (_hours * interval '1 hour'), _number) THEN
    RAISE EXCEPTION '%', public.space_closed_message(_space.closed_until, _space.closed_for_vehicle);
  END IF;

  PERFORM public.check_new_booking_rules(_user_id, 'hourly', _vehicle_type, _number,
                                         _for_self, _driver_name, _driver_phone);

  _free := CASE WHEN _vehicle_type = 'bike' THEN COALESCE(_space.bike_available, _space.available_slots)
                ELSE COALESCE(_space.car_available, _space.available_slots) END;
  IF _free < 1 THEN
    RAISE EXCEPTION 'No free % slot right now', CASE WHEN _vehicle_type = 'bike' THEN 'bike' ELSE 'car' END;
  END IF;

  _rate := CASE WHEN _vehicle_type = 'bike'
                THEN COALESCE(NULLIF(_space.bike_rate, 0), round(_space.hourly_rate * 0.4))
                ELSE COALESCE(NULLIF(_space.car_rate, 0), _space.hourly_rate) END;
  _amount := _rate * _hours;
  _fee    := round(_amount * public.commission_percent() / 100, 2);

  INSERT INTO public.bookings (user_id, parking_space_id, start_time, end_time, hours, amount, platform_fee,
                               total_amount, status, vehicle_count, booking_type, vehicle_type, vehicle_number,
                               for_self, driver_name, driver_phone)
  VALUES (_user_id, _parking_space_id, _start_time, _start_time + (_hours * interval '1 hour'), _hours,
          _amount, _fee, _amount + _fee, 'pending', 1, 'hourly', _vehicle_type, _number,
          COALESCE(_for_self, true),
          CASE WHEN COALESCE(_for_self, true) THEN NULL ELSE trim(_driver_name) END,
          CASE WHEN COALESCE(_for_self, true) THEN NULL ELSE _driver_phone END)
  RETURNING id INTO _id;

  RETURN _id;   -- free slots are recounted by the trigger
END;
$function$;

CREATE OR REPLACE FUNCTION public.booking_is_earned(b bookings)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  SELECT (b.booking_type = 'hourly' AND b.status = 'completed')
      OR (b.booking_type = 'monthly' AND b.paid_at IS NOT NULL AND b.status IN ('active', 'completed'));
$function$;

CREATE OR REPLACE FUNCTION public.cancel_my_booking(_booking_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _b public.bookings%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;

  SELECT * INTO _b
  FROM public.bookings
  WHERE id = _booking_id AND user_id = auth.uid()
  FOR UPDATE;

  IF _b.id IS NULL THEN RAISE EXCEPTION 'Booking not found'; END IF;
  IF _b.status = 'pending' THEN
    UPDATE public.bookings SET status = 'cancelled' WHERE id = _booking_id;
    RETURN;
  END IF;
  IF _b.status = 'confirmed' AND now() < _b.start_time THEN
    UPDATE public.bookings SET status = 'cancelled' WHERE id = _booking_id;
    RETURN;
  END IF;

  RAISE EXCEPTION 'A confirmed booking can be cancelled only before its start time';
END;
$function$;

CREATE OR REPLACE FUNCTION public.check_booking_code(_booking_id uuid, _code text, _stage text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  _b public.bookings%ROWTYPE;
  _c public.booking_codes%ROWTYPE;
  _expected text;
  _left int;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;

  SELECT * INTO _b FROM public.bookings WHERE id = _booking_id FOR UPDATE;
  IF _b.id IS NULL THEN RAISE EXCEPTION 'Booking not found'; END IF;

  IF NOT EXISTS (SELECT 1 FROM public.parking_spaces
                 WHERE id = _b.parking_space_id AND owner_id = auth.uid())
      THEN
    RAISE EXCEPTION 'Only the parking owner can enter this code';
  END IF;

  IF _stage = 'check_out' AND _b.booking_type = 'monthly' THEN
    RETURN jsonb_build_object('ok', false, 'message',
      'A monthly pass has no leaving code. It ends by itself after 30 days.');
  END IF;

  IF _stage = 'check_in' AND _b.status <> 'confirmed' THEN
    RETURN jsonb_build_object('ok', false, 'message',
      CASE WHEN _b.status = 'active' THEN 'This driver is already checked in.'
           ELSE 'This booking is ' || _b.status || '.' END);
  END IF;
  IF _stage = 'check_out' AND _b.status <> 'active' THEN
    RETURN jsonb_build_object('ok', false, 'message',
      CASE WHEN _b.status = 'completed' THEN 'This booking is already finished.'
           ELSE 'The driver hasn''t checked in yet.' END);
  END IF;

  SELECT * INTO _c FROM public.booking_codes WHERE booking_id = _booking_id FOR UPDATE;
  IF _c.booking_id IS NULL THEN
    RAISE EXCEPTION 'No code for this booking. Please contact support.';
  END IF;

  IF _c.locked_until IS NOT NULL AND _c.locked_until > now() THEN
    RETURN jsonb_build_object('ok', false, 'message',
      'Too many wrong codes. Try again in ' ||
      GREATEST(1, ceil(extract(epoch FROM (_c.locked_until - now())) / 60))::int || ' min.');
  END IF;

  _expected := CASE WHEN _stage = 'check_in' THEN _c.check_in_code ELSE _c.check_out_code END;

  IF trim(COALESCE(_code, '')) <> _expected THEN
    _left := 5 - (_c.failed_attempts + 1);
    IF _left <= 0 THEN
      UPDATE public.booking_codes
      SET failed_attempts = 0, locked_until = now() + interval '15 minutes'
      WHERE booking_id = _booking_id;
      RETURN jsonb_build_object('ok', false, 'message',
        'Wrong code. Too many tries, so entry is paused for 15 min.');
    END IF;
    UPDATE public.booking_codes
    SET failed_attempts = failed_attempts + 1
    WHERE booking_id = _booking_id;
    RETURN jsonb_build_object('ok', false, 'message',
      'Wrong code. Ask the driver to check My Bookings. ' || _left ||
      CASE WHEN _left = 1 THEN ' try left.' ELSE ' tries left.' END);
  END IF;

  UPDATE public.booking_codes
  SET failed_attempts = 0, locked_until = NULL
  WHERE booking_id = _booking_id;

  RETURN jsonb_build_object('ok', true);
END;
$function$;

CREATE OR REPLACE FUNCTION public.check_new_booking_rules(_user_id uuid, _booking_type text, _vehicle_type text, _vehicle_number text, _for_self boolean, _driver_name text, _driver_phone text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF _vehicle_type NOT IN ('car', 'bike') THEN
    RAISE EXCEPTION 'Choose car or bike';
  END IF;
  IF NOT public.valid_vehicle_number(_vehicle_number) THEN
    RAISE EXCEPTION 'Enter a valid vehicle number, like TS 09 AB 1234';
  END IF;
  IF NOT COALESCE(_for_self, true) THEN
    IF length(trim(COALESCE(_driver_name, ''))) < 2 THEN
      RAISE EXCEPTION 'Enter the name of the person who will park';
    END IF;
    IF COALESCE(_driver_phone, '') !~ '^[+]91[6-9][0-9]{9}$' THEN
      RAISE EXCEPTION 'Enter a valid 10-digit mobile number for the person who will park';
    END IF;
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(_user_id::text, 0));
  IF EXISTS (
    SELECT 1 FROM public.bookings
    WHERE user_id = _user_id
      AND status IN ('pending', 'confirmed', 'active')
      AND COALESCE(for_self, true) = COALESCE(_for_self, true)
  ) THEN
    RAISE EXCEPTION 'You already have an open booking of this type. Finish or cancel it before requesting another.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.bookings
    WHERE vehicle_number = _vehicle_number
      AND status IN ('pending', 'confirmed', 'active')
  ) THEN
    RAISE EXCEPTION 'This vehicle (%) already has an open booking or pass', _vehicle_number;
  END IF;
END;
$function$;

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

CREATE OR REPLACE FUNCTION public.close_space(_space_id uuid, _from date DEFAULT NULL::date, _amount integer DEFAULT NULL::integer, _unit text DEFAULT 'days'::text, _vehicle_number text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _today date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
  _start date := COALESCE(_from, _today);
  _number text := NULLIF(public.normalize_vehicle_number(_vehicle_number), '');
  _closed_from timestamptz; _closed_until timestamptz; _open int;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.parking_spaces WHERE id = _space_id AND owner_id = auth.uid())
      THEN
    RAISE EXCEPTION 'Only the space partner can close this space';
  END IF;

  IF _start < _today THEN RAISE EXCEPTION 'Pick a date from today onwards'; END IF;
  IF _start > _today + 365 THEN RAISE EXCEPTION 'Pick a date within one year'; END IF;

  IF _unit = 'days' THEN
    IF _amount IS NULL OR _amount < 1 OR _amount > 365 THEN RAISE EXCEPTION 'Enter 1 to 365 days'; END IF;
    _closed_until := ((_start + _amount)::timestamp AT TIME ZONE 'Asia/Kolkata');
  ELSIF _unit = 'months' THEN
    IF _amount IS NULL OR _amount < 1 OR _amount > 24 THEN RAISE EXCEPTION 'Enter 1 to 24 months'; END IF;
    _closed_until := (((_start + make_interval(months => _amount))::date)::timestamp AT TIME ZONE 'Asia/Kolkata');
  ELSIF _unit = 'open' THEN
    _closed_until := NULL;
  ELSE
    RAISE EXCEPTION 'Choose days or months';
  END IF;

  IF _number IS NOT NULL AND NOT public.valid_vehicle_number(_number) THEN
    RAISE EXCEPTION 'Enter a valid vehicle number, like TS 09 AB 1234';
  END IF;

  _closed_from := CASE WHEN _start = _today THEN now()
                       ELSE (_start::timestamp AT TIME ZONE 'Asia/Kolkata') END;

  UPDATE public.parking_spaces
  SET closed_from = _closed_from, closed_until = _closed_until, closed_for_vehicle = _number
  WHERE id = _space_id;

  -- Bookings already accepted or waiting stay as they are
  SELECT count(*) INTO _open FROM public.bookings
  WHERE parking_space_id = _space_id AND status IN ('pending', 'confirmed', 'active');

  RETURN jsonb_build_object('closed_from', _closed_from, 'closed_until', _closed_until,
                            'closed_for_vehicle', _number, 'open_bookings', _open);
END;
$function$;

CREATE OR REPLACE FUNCTION public.commission_percent()
 RETURNS numeric
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT LEAST(GREATEST(COALESCE((SELECT (value->>'percent')::numeric FROM public.app_settings WHERE key = 'commission'), 0), 0), 50);
$function$;

CREATE OR REPLACE FUNCTION public.confirm_booking_self_check(_booking_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _b public.bookings%ROWTYPE;
  _owner uuid;
  _in text;
  _out text;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  SELECT * INTO _b FROM public.bookings WHERE id = _booking_id FOR UPDATE;
  IF _b.id IS NULL THEN RAISE EXCEPTION 'Booking not found'; END IF;
  IF _b.status <> 'confirmed' THEN RAISE EXCEPTION 'Only confirmed bookings can be checked'; END IF;

  SELECT owner_id INTO _owner FROM public.parking_spaces WHERE id = _b.parking_space_id;
  IF auth.uid() = _b.user_id THEN
    UPDATE public.bookings SET seeker_self_checked = true WHERE id = _booking_id;
  ELSIF auth.uid() = _owner THEN
    UPDATE public.bookings SET provider_self_checked = true WHERE id = _booking_id;
  ELSE
    RAISE EXCEPTION 'You are not part of this booking';
  END IF;

  UPDATE public.bookings
  SET self_check_confirmed_at = COALESCE(self_check_confirmed_at, now())
  WHERE id = _booking_id AND seeker_self_checked AND provider_self_checked;

  IF EXISTS (
    SELECT 1 FROM public.bookings
    WHERE id = _booking_id AND seeker_self_checked AND provider_self_checked
  ) AND NOT EXISTS (SELECT 1 FROM public.booking_codes WHERE booking_id = _booking_id) THEN
    _in := public.random_4_digit_code();
    LOOP
      _out := public.random_4_digit_code();
      EXIT WHEN _out <> _in;
    END LOOP;
    INSERT INTO public.booking_codes (booking_id, check_in_code, check_out_code)
    VALUES (_booking_id, _in, _out)
    ON CONFLICT (booking_id) DO NOTHING;
  END IF;

  RETURN (
    SELECT jsonb_build_object(
      'seeker_self_checked', seeker_self_checked,
      'provider_self_checked', provider_self_checked,
      'both_confirmed', seeker_self_checked AND provider_self_checked
    )
    FROM public.bookings WHERE id = _booking_id
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.create_booking(_parking_space_id uuid, _hours integer, _vehicle_type text DEFAULT 'car'::text, _vehicle_count integer DEFAULT 1, _start_time timestamp with time zone DEFAULT now())
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  RAISE EXCEPTION 'The app was updated. Please refresh the page and book again.';
END;
$function$;

CREATE OR REPLACE FUNCTION public.create_monthly_booking(_parking_space_id uuid, _start_date date)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  RAISE EXCEPTION 'The app was updated. Please refresh the page and book again.';
END;
$function$;

CREATE OR REPLACE FUNCTION public.create_phone_verification(_user_id uuid, _phone text, _otp_code text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  hashed_otp TEXT;
  expires TIMESTAMPTZ;
BEGIN
  -- Validate user is calling for themselves
  IF auth.uid() IS NULL OR auth.uid() != _user_id THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;
  
  -- Validate phone format (basic check)
  IF length(_phone) < 10 THEN
    RAISE EXCEPTION 'Invalid phone number';
  END IF;
  
  -- Hash the OTP
  hashed_otp := public.hash_otp(_otp_code);
  
  -- Set expiry to 10 minutes from now
  expires := now() + interval '10 minutes';
  
  -- Delete any existing unverified OTPs for this user/phone
  DELETE FROM public.phone_verifications 
  WHERE user_id = _user_id AND phone = _phone AND verified = false;
  
  -- Insert new verification with hashed OTP
  INSERT INTO public.phone_verifications (user_id, phone, otp_code, expires_at)
  VALUES (_user_id, _phone, hashed_otp, expires);
  
  RETURN true;
END;
$function$;

CREATE OR REPLACE FUNCTION public.demand_min_people()
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT GREATEST(1, COALESCE((SELECT (value->>'min_people')::int FROM public.app_settings WHERE key = 'demand'), 3));
$function$;

CREATE OR REPLACE FUNCTION public.ensure_my_account()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _uid      uuid := auth.uid();
  _founder  boolean;
  _repaired boolean := false;
  _n        integer;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  _founder := EXISTS (SELECT 1 FROM public.founders WHERE user_id = _uid);

  INSERT INTO public.profiles (user_id, full_name, email, phone)
  SELECT u.id,
         NULLIF(trim(u.raw_user_meta_data->>'full_name'), ''),
         u.email,
         NULLIF(trim(u.raw_user_meta_data->>'phone'), '')
  FROM auth.users u
  WHERE u.id = _uid
  ON CONFLICT (user_id) DO NOTHING;
  GET DIAGNOSTICS _n = ROW_COUNT;
  IF _n > 0 THEN _repaired := true; END IF;

  IF NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _uid) THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (_uid, 'driver')
    ON CONFLICT (user_id, role) DO NOTHING;
    _repaired := true;
  END IF;

  IF _founder THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (_uid, 'admin')
    ON CONFLICT (user_id, role) DO NOTHING;
    GET DIAGNOSTICS _n = ROW_COUNT;
    IF _n > 0 THEN _repaired := true; END IF;
  END IF;

  RETURN jsonb_build_object('is_founder', _founder, 'repaired', _repaired);
END;
$function$;

CREATE OR REPLACE FUNCTION public.event_parking_teaser()
 RETURNS TABLE(title text, city text, starts_on date, ends_on date)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT e.title, e.city, e.starts_on, e.ends_on
  FROM public.event_parking e
  WHERE NOT e.is_hidden
    AND e.starts_on - 2 <= public.india_today()
    AND e.ends_on >= public.india_today()
  ORDER BY e.starts_on
  LIMIT 5;
$function$;

CREATE OR REPLACE FUNCTION public.expire_unanswered_booking_requests()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _expired integer := 0;
BEGIN
  UPDATE public.bookings
  SET status = 'expired'
  WHERE status = 'pending'
    AND created_at <= now() - interval '15 minutes';

  GET DIAGNOSTICS _expired = ROW_COUNT;
  RETURN _expired;
END;
$function$;

CREATE OR REPLACE FUNCTION public.extension_label(_minutes integer)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  SELECT CASE
    WHEN _minutes >= 1440 THEN (_minutes / 1440) || ' days'
    WHEN _minutes % 60 = 0 THEN (_minutes / 60) || CASE WHEN _minutes = 60 THEN ' hour' ELSE ' hours' END
    WHEN _minutes < 60 THEN _minutes || ' min'
    ELSE (_minutes / 60) || ' h ' || (_minutes % 60) || ' min' END;
$function$;

CREATE OR REPLACE FUNCTION public.extension_mark_paid(_extension_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE _e public.booking_extensions%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;

  SELECT e.* INTO _e
  FROM public.booking_extensions e
  JOIN public.bookings b ON b.id = e.booking_id
  JOIN public.parking_spaces ps ON ps.id = b.parking_space_id
  WHERE e.id = _extension_id
    AND e.status = 'approved' AND e.paid_at IS NULL
    AND e.amount + e.platform_fee > 0
    AND (ps.owner_id = auth.uid() )
  FOR UPDATE OF e;
  IF _e.id IS NULL THEN RAISE EXCEPTION 'Couldn''t mark this extension as paid'; END IF;

  UPDATE public.booking_extensions SET paid_at = now() WHERE id = _extension_id;
  UPDATE public.bookings
  SET amount       = amount + _e.amount,
      platform_fee = COALESCE(platform_fee, 0) + _e.platform_fee,
      total_amount = total_amount + _e.amount + _e.platform_fee
  WHERE id = _e.booking_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.finish_expired_bookings()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _count integer := 0;
  _changed integer := 0;
BEGIN
  UPDATE public.bookings
  SET status = 'expired'
  WHERE status = 'pending'
    AND created_at <= now() - interval '15 minutes';
  GET DIAGNOSTICS _changed = ROW_COUNT;
  _count := _count + _changed;

  -- Confirmed hourly bookings that passed their entire window without check-in
  -- are cancelled; a parked booking is completed at its booked end time.
  UPDATE public.bookings
  SET status = 'cancelled'
  WHERE booking_type = 'hourly'
    AND status = 'confirmed'
    AND checked_in_at IS NULL
    AND end_time < now();
  GET DIAGNOSTICS _changed = ROW_COUNT;
  _count := _count + _changed;

  -- Hourly bookings must use the same 30-minute billing calculation as
  -- owner_check_out(), evaluated at the booked end_time. Never mark an
  -- hourly booking complete while leaving its amount/fee totals stale.
  UPDATE public.bookings b
  SET status = 'completed',
      checked_out_at = b.end_time,
      billed_minutes = GREATEST(
        1,
        ceil(extract(epoch FROM (b.end_time - COALESCE(b.checked_in_at, b.end_time))) / 1800)
      )::int * 30,
      hours = ceil(
        (GREATEST(
          1,
          ceil(extract(epoch FROM (b.end_time - COALESCE(b.checked_in_at, b.end_time))) / 1800)
        )::int * 30) / 60.0
      )::int,
      amount = CASE
        WHEN b.is_free THEN 0
        ELSE round(
          COALESCE(b.hourly_total, b.amount / NULLIF(b.hours, 0), 0)
          * (GREATEST(
              1,
              ceil(extract(epoch FROM (b.end_time - COALESCE(b.checked_in_at, b.end_time))) / 1800)
            )::int * 30) / 60.0,
          2
        )
      END,
      platform_fee = CASE
        WHEN b.is_free THEN 0
        ELSE round(
          COALESCE(b.hourly_total, b.amount / NULLIF(b.hours, 0), 0)
          * (GREATEST(
              1,
              ceil(extract(epoch FROM (b.end_time - COALESCE(b.checked_in_at, b.end_time))) / 1800)
            )::int * 30) / 60.0
          * b.fee_percent / 100,
          2
        )
      END,
      total_amount = CASE
        WHEN b.is_free THEN 0
        ELSE
          round(
            COALESCE(b.hourly_total, b.amount / NULLIF(b.hours, 0), 0)
            * (GREATEST(
                1,
                ceil(extract(epoch FROM (b.end_time - COALESCE(b.checked_in_at, b.end_time))) / 1800)
              )::int * 30) / 60.0,
            2
          )
          + round(
            round(
              COALESCE(b.hourly_total, b.amount / NULLIF(b.hours, 0), 0)
              * (GREATEST(
                  1,
                  ceil(extract(epoch FROM (b.end_time - COALESCE(b.checked_in_at, b.end_time))) / 1800)
                )::int * 30) / 60.0,
              2
            ) * b.fee_percent / 100,
            2
          )
      END,
      paid_at = CASE WHEN b.is_free THEN now() ELSE NULL END
  WHERE b.booking_type = 'hourly'
    AND b.status = 'active'
    AND b.end_time < now();
  GET DIAGNOSTICS _changed = ROW_COUNT;
  _count := _count + _changed;

  -- Monthly passes are prepaid; complete them at their fixed end_time without
  -- changing the amount or platform fee already recorded.
  UPDATE public.bookings
  SET status = 'completed',
      checked_out_at = COALESCE(checked_out_at, end_time)
  WHERE booking_type = 'monthly'
    AND status = 'active'
    AND end_time < now();
  GET DIAGNOSTICS _changed = ROW_COUNT;
  _count := _count + _changed;

  -- Keep the existing monthly no-show policy.
  UPDATE public.bookings
  SET status = 'cancelled'
  WHERE booking_type = 'monthly'
    AND status = 'confirmed'
    AND checked_in_at IS NULL
    AND start_time < now() - interval '2 days';
  GET DIAGNOSTICS _changed = ROW_COUNT;
  _count := _count + _changed;

  UPDATE public.booking_extensions e
  SET status = 'expired',
      decided_at = now()
  FROM public.bookings b
  WHERE b.id = e.booking_id
    AND e.status = 'pending'
    AND b.status IN ('completed', 'cancelled', 'rejected', 'expired');

  RETURN _count;
END;
$function$;

CREATE OR REPLACE FUNCTION public.founder_delete_customer_profile(_user_id uuid, _reason text DEFAULT NULL::text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  _login_removed boolean := true;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_founder(auth.uid()) THEN
    RAISE EXCEPTION 'Only the Founder can delete a customer profile';
  END IF;
  IF _user_id IS NULL OR _user_id = auth.uid() THEN
    RAISE EXCEPTION 'You cannot delete your own account from here';
  END IF;
  IF public.is_founder(_user_id) OR public.has_role(_user_id, 'admin') THEN
    RAISE EXCEPTION 'Admin and Founder profiles cannot be deleted here';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE user_id = _user_id) THEN
    RAISE EXCEPTION 'Customer profile not found';
  END IF;

  IF EXISTS (SELECT 1 FROM public.bookings WHERE user_id = _user_id AND status = 'active') THEN
    RAISE EXCEPTION 'This person is parked right now, or has a running monthly pass. Delete the profile after it ends.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.bookings b
    JOIN public.parking_spaces s ON s.id = b.parking_space_id
    WHERE s.owner_id = _user_id AND b.status = 'active'
  ) THEN
    RAISE EXCEPTION 'A car is parked at this person''s space, or a monthly pass is running there. Delete the profile after it ends.';
  END IF;

  INSERT INTO public.user_activity_log (user_id, action, resource_type, resource_id, metadata)
  VALUES (
    auth.uid(),
    'founder_delete_customer_profile',
    'profile',
    _user_id,
    jsonb_build_object('target_user_id', _user_id, 'reason', NULLIF(left(trim(COALESCE(_reason, '')), 500), ''))
  );

  -- Cancel open requests and hide the customer's spaces. Historical bookings,
  -- ratings and other users' chat records remain for platform/accounting records.
  UPDATE public.bookings
  SET status = 'cancelled'
  WHERE status IN ('pending', 'confirmed')
    AND (
      user_id = _user_id
      OR parking_space_id IN (SELECT id FROM public.parking_spaces WHERE owner_id = _user_id)
    );

  UPDATE public.parking_spaces
  SET is_available = false, status = 'suspended', owner_phone = NULL
  WHERE owner_id = _user_id;

  -- Disable authentication and remove login identities/sessions.
  BEGIN
    UPDATE auth.users
    SET email = 'deleted-' || _user_id::text || '@deleted.invalid',
        phone = NULL,
        raw_user_meta_data = '{}'::jsonb,
        banned_until = 'infinity'
    WHERE id = _user_id;
    DELETE FROM auth.identities WHERE user_id = _user_id;
    DELETE FROM auth.sessions WHERE user_id = _user_id;
  EXCEPTION WHEN others THEN
    _login_removed := false;
    RAISE NOTICE 'Login could not be disabled automatically: %', SQLERRM;
  END;

  -- Keep a minimal anonymised profile row so historical references remain valid.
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
      blocked_reason = COALESCE(NULLIF(trim(_reason), ''), 'Profile deleted by Founder'),
      closed_at = now()
  WHERE user_id = _user_id;

  DELETE FROM public.notifications WHERE user_id = _user_id;
  DELETE FROM public.user_roles WHERE user_id = _user_id AND role = 'admin';

  RETURN CASE WHEN _login_removed THEN 'deleted' ELSE 'deleted_login_not_disabled' END;
END;
$function$;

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
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.user_id = _user_id AND p.closed_at IS NULL
  ) THEN
    RAISE EXCEPTION 'Active user profile not found';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.bookings b
    WHERE b.user_id = _user_id AND b.status = 'active'
  ) THEN
    RAISE EXCEPTION 'This person is parked right now, or has a running monthly pass. Delete the profile after it ends.';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM public.bookings b
    JOIN public.parking_spaces s ON s.id = b.parking_space_id
    WHERE s.owner_id = _user_id AND b.status = 'active'
  ) THEN
    RAISE EXCEPTION 'A car is parked at this person''s space, or a monthly pass is running there. Delete the profile after it ends.';
  END IF;

  INSERT INTO public.user_activity_log(user_id, action, resource_type, resource_id, metadata)
  VALUES (
    auth.uid(), 'founder_deleted_user', 'profile', _user_id,
    jsonb_build_object('target_user_id', _user_id, 'deleted_at', now())
  );

  UPDATE public.bookings
  SET status = 'cancelled'
  WHERE status IN ('pending', 'confirmed')
    AND (
      user_id = _user_id
      OR parking_space_id IN (
        SELECT s.id FROM public.parking_spaces s WHERE s.owner_id = _user_id
      )
    );

  UPDATE public.parking_spaces
  SET deleted_at = COALESCE(deleted_at, now()),
      is_available = false,
      owner_phone = NULL
  WHERE owner_id = _user_id AND deleted_at IS NULL;

  -- Keep the Auth row so foreign-key-linked booking and audit history is retained.
  -- Disable sign-in by anonymising credentials, banning the account and removing sessions.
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

CREATE OR REPLACE FUNCTION public.founder_review_event_parking_submission(_submission_id uuid, _decision text, _review_note text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare s public.event_parking_submissions%rowtype; v_event_id uuid; v_groups jsonb; v_note text; v_sites jsonb;
begin
 if auth.uid() is null or not public.is_founder(auth.uid()) then raise exception 'Only the Founder can review event parking applications' using errcode='42501'; end if;
 if _decision not in ('approved','rejected','revoked') then raise exception 'Invalid review decision'; end if;
 select * into s from public.event_parking_submissions where id=_submission_id for update;
 if not found then raise exception 'Application not found'; end if;
 if _decision in ('approved','rejected') and s.status<>'pending' then raise exception 'Only pending applications can be approved or rejected'; end if;
 if _decision='revoked' and s.status<>'approved' then raise exception 'Only approved applications can be revoked'; end if;
 if _decision='approved' then
   v_sites:=case when jsonb_typeof(s.parking_sites)='array' and jsonb_array_length(s.parking_sites)>0 then s.parking_sites else
    jsonb_build_array(jsonb_build_object('name',s.venue,'area',coalesce(s.area,''),'address',s.address,'maps_link',coalesce(s.maps_link,''),'capacity',s.parking_capacity,'vehicle_types',to_jsonb(s.vehicle_types),'instructions',s.parking_locations)) end;
   v_groups:=jsonb_build_array(jsonb_build_object('from','','places',(select jsonb_agg(x->>'name') from jsonb_array_elements(v_sites) x)));
   v_note:=concat_ws(E'\n\n','Verified event parking partner: '||s.organisation_name,'Parking location details are shown individually below.');
   if s.published_event_id is null then
    insert into public.event_parking(title,city,area,starts_on,ends_on,source,note,groups,is_hidden,verified_partner_name,verified_by_founder,maps_link,vehicle_types,parking_sites)
    values(s.event_name,s.city,nullif(trim(s.area),''),s.starts_on,s.ends_on,'Verified event parking partner: '||s.organisation_name,v_note,v_groups,false,s.organisation_name,true,s.maps_link,s.vehicle_types,v_sites)
    returning id into v_event_id;
   else
    v_event_id:=s.published_event_id;
    update public.event_parking set title=s.event_name,city=s.city,area=nullif(trim(s.area),''),starts_on=s.starts_on,ends_on=s.ends_on,
    source='Verified event parking partner: '||s.organisation_name,note=v_note,groups=v_groups,is_hidden=false,
    verified_partner_name=s.organisation_name,verified_by_founder=true,maps_link=s.maps_link,vehicle_types=s.vehicle_types,
    parking_sites=v_sites,updated_at=now() where id=v_event_id;
   end if;
 else
   v_event_id:=s.published_event_id;
   if _decision='revoked' and v_event_id is not null then update public.event_parking set is_hidden=true,updated_at=now() where id=v_event_id; end if;
 end if;
 update public.event_parking_submissions set status=_decision,founder_reviewed_by=auth.uid(),reviewed_at=now(),
 review_note=nullif(trim(_review_note),''),published_event_id=case when _decision='approved' then v_event_id else published_event_id end,updated_at=now()
 where id=_submission_id;
 return v_event_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.founder_set_admin_permission(_admin_id uuid, _permission text, _enabled boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if auth.uid() is null or not public.is_founder(auth.uid()) then raise exception 'Only the Founder can manage Admin permissions' using errcode='42501'; end if;
 if not public.has_role(_admin_id,'admin'::public.app_role) or public.is_founder(_admin_id) then raise exception 'Target must be a non-Founder Admin'; end if;
 if _permission not in ('view_dashboard','view_analytics','view_customers','manage_customers','view_spaces','approve_spaces','view_bookings','view_support','manage_support','view_event_applications','manage_public_places','manage_cities') then raise exception 'Invalid or Founder-only permission'; end if;
 insert into public.admin_permissions(user_id,permission_key,enabled,updated_at,updated_by)
 values(_admin_id,_permission,_enabled,now(),auth.uid())
 on conflict(user_id,permission_key) do update set enabled=excluded.enabled,updated_at=now(),updated_by=auth.uid();
 if _permission='manage_customers' and _enabled then
   insert into public.admin_permissions(user_id,permission_key,enabled,updated_at,updated_by) values(_admin_id,'view_customers',true,now(),auth.uid())
   on conflict(user_id,permission_key) do update set enabled=true,updated_at=now(),updated_by=auth.uid();
 elsif _permission='view_customers' and not _enabled then
   update public.admin_permissions set enabled=false,updated_at=now(),updated_by=auth.uid() where user_id=_admin_id and permission_key='manage_customers';
 end if;
 if _permission='approve_spaces' and _enabled then
   insert into public.admin_permissions(user_id,permission_key,enabled,updated_at,updated_by) values(_admin_id,'view_spaces',true,now(),auth.uid())
   on conflict(user_id,permission_key) do update set enabled=true,updated_at=now(),updated_by=auth.uid();
 elsif _permission='view_spaces' and not _enabled then
   update public.admin_permissions set enabled=false,updated_at=now(),updated_by=auth.uid() where user_id=_admin_id and permission_key='approve_spaces';
 end if;
 if _permission='manage_support' and _enabled then
   insert into public.admin_permissions(user_id,permission_key,enabled,updated_at,updated_by) values(_admin_id,'view_support',true,now(),auth.uid())
   on conflict(user_id,permission_key) do update set enabled=true,updated_at=now(),updated_by=auth.uid();
 elsif _permission='view_support' and not _enabled then
   update public.admin_permissions set enabled=false,updated_at=now(),updated_by=auth.uid() where user_id=_admin_id and permission_key='manage_support';
 end if;
end;
$function$;

CREATE OR REPLACE FUNCTION public.founder_set_admin_role(_user_id uuid, _enabled boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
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

CREATE OR REPLACE FUNCTION public.get_booking_pass(_booking_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _b public.bookings%ROWTYPE;
  _s public.parking_spaces%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  SELECT * INTO _b FROM public.bookings WHERE id = _booking_id;
  IF _b.id IS NULL THEN RAISE EXCEPTION 'Booking not found'; END IF;
  SELECT * INTO _s FROM public.parking_spaces WHERE id = _b.parking_space_id;
  IF _b.user_id <> auth.uid()
     AND COALESCE(_s.owner_id <> auth.uid(), true)
     AND NOT public.has_admin_permission('view_bookings') THEN
    RAISE EXCEPTION 'Booking not found';
  END IF;
  IF _b.status NOT IN ('confirmed', 'active', 'completed') THEN
    RAISE EXCEPTION 'The pass is ready once the booking is accepted';
  END IF;
  RETURN jsonb_build_object(
    'id', _b.id, 'booking_type', _b.booking_type, 'status', _b.status,
    'vehicle_type', COALESCE(_b.vehicle_type, 'car'), 'vehicle_number', _b.vehicle_number,
    'for_self', _b.for_self, 'driver_name', _b.driver_name,
    'start_time', _b.start_time, 'end_time', _b.end_time,
    'checked_in_at', _b.checked_in_at, 'checked_out_at', _b.checked_out_at,
    'paid_at', _b.paid_at, 'total_amount', _b.total_amount,
    'hourly_total', _b.hourly_total, 'fee_percent', _b.fee_percent,
    'is_free', _b.is_free, 'created_at', _b.created_at,
    'space_name', _s.name, 'address', _s.address,
    'latitude', _s.latitude, 'longitude', _s.longitude,
    'car_partner_name', (SELECT NULLIF(trim(p.full_name), '') FROM public.profiles p WHERE p.user_id = _b.user_id),
    'space_partner_name', (SELECT NULLIF(trim(p.full_name), '') FROM public.profiles p
                           WHERE p.user_id = _s.owner_id AND p.closed_at IS NULL),
    'space_partner_phone', CASE
      WHEN (_b.user_id = auth.uid()
            OR _s.owner_id = auth.uid()
            OR public.has_admin_permission('view_customers'))
           AND EXISTS (SELECT 1 FROM public.profiles p
                       WHERE p.user_id = _s.owner_id AND p.closed_at IS NULL)
      THEN _s.owner_phone
      ELSE NULL
    END,
    'extended', EXISTS (SELECT 1 FROM public.booking_extensions e
                        WHERE e.booking_id = _b.id AND e.status = 'approved')
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_car_partner_ratings(_user_ids uuid[])
 RETURNS TABLE(user_id uuid, average numeric, total integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT r.car_partner_id,
         round(avg(r.stars)::numeric, 1),
         count(*)::int
  FROM public.car_partner_ratings r
  WHERE r.car_partner_id = ANY(_user_ids)
    AND auth.uid() IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.bookings b
      JOIN public.parking_spaces ps ON ps.id = b.parking_space_id
      WHERE b.user_id = r.car_partner_id
        AND ps.owner_id = auth.uid()
    )
  GROUP BY r.car_partner_id;
$function$;

CREATE OR REPLACE FUNCTION public.get_my_app_rating()
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT stars FROM public.app_feedback WHERE user_id = auth.uid();
$function$;

CREATE OR REPLACE FUNCTION public.get_my_booking_codes()
 RETURNS TABLE(booking_id uuid, stage text, code text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT b.id,
         CASE WHEN b.status = 'confirmed' THEN 'check_in' ELSE 'check_out' END,
         CASE WHEN b.status = 'confirmed' THEN c.check_in_code ELSE c.check_out_code END
  FROM public.bookings b
  JOIN public.booking_codes c ON c.booking_id = b.id
  WHERE b.user_id = auth.uid()
    AND (
      (b.status = 'active' AND b.booking_type = 'hourly')
      OR (b.status = 'confirmed' AND b.seeker_self_checked AND b.provider_self_checked)
    );
$function$;

CREATE OR REPLACE FUNCTION public.get_my_booking_drivers()
 RETURNS TABLE(user_id uuid, full_name text, phone text, email text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT p.user_id,
         p.full_name,
         CASE WHEN bool_or(b.status IN ('confirmed', 'active', 'completed'))
              THEN p.phone END,
         NULL::text
  FROM public.bookings b
  JOIN public.parking_spaces ps ON ps.id = b.parking_space_id AND ps.owner_id = auth.uid()
  JOIN public.profiles p ON p.user_id = b.user_id
  WHERE auth.uid() IS NOT NULL
  GROUP BY p.user_id, p.full_name, p.phone;
$function$;

CREATE OR REPLACE FUNCTION public.get_my_chats()
 RETURNS TABLE(space_id uuid, space_name text, space_image text, other_id uuid, other_name text, i_am_owner boolean, last_text text, last_at timestamp with time zone, last_from_me boolean, unread integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  WITH mine AS (
    SELECT m.*,
           CASE WHEN m.sender_id = auth.uid() THEN m.receiver_id ELSE m.sender_id END AS other
    FROM public.messages m
    WHERE auth.uid() IS NOT NULL
      AND m.parking_space_id IS NOT NULL
      AND (m.sender_id = auth.uid() OR m.receiver_id = auth.uid())
  ),
  threads AS (
    SELECT parking_space_id, other,
           max(created_at) AS last_at,
           count(*) FILTER (WHERE receiver_id = auth.uid() AND NOT COALESCE(is_read, false))::int AS unread
    FROM mine GROUP BY parking_space_id, other
  )
  SELECT t.parking_space_id, ps.name, ps.images[1],
         t.other,
         CASE WHEN p.closed_at IS NOT NULL THEN 'Closed account'
              ELSE COALESCE(NULLIF(trim(p.full_name), ''), 'No name') END,
         ps.owner_id = auth.uid(),
         l.content, t.last_at, l.sender_id = auth.uid(), t.unread
  FROM threads t
  JOIN public.parking_spaces ps ON ps.id = t.parking_space_id
  LEFT JOIN public.profiles p ON p.user_id = t.other
  JOIN LATERAL (SELECT m.content, m.sender_id FROM mine m
                WHERE m.parking_space_id = t.parking_space_id AND m.other = t.other
                ORDER BY m.created_at DESC LIMIT 1) l ON true
  ORDER BY t.last_at DESC
  LIMIT 200;
$function$;

CREATE OR REPLACE FUNCTION public.get_my_extensions()
 RETURNS TABLE(id uuid, booking_id uuid, extra_minutes integer, total numeric, status text, new_end_time timestamp with time zone, requested_at timestamp with time zone, decided_at timestamp with time zone, paid_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT DISTINCT ON (e.booking_id)
         e.id, e.booking_id, e.extra_minutes, e.amount + e.platform_fee, e.status,
         e.new_end_time, e.requested_at, e.decided_at, e.paid_at
  FROM public.booking_extensions e
  JOIN public.bookings b ON b.id = e.booking_id
  JOIN public.parking_spaces ps ON ps.id = b.parking_space_id
  WHERE (b.user_id = auth.uid() OR ps.owner_id = auth.uid())
    AND e.requested_at > now() - interval '180 days'
  ORDER BY e.booking_id, e.requested_at DESC;
$function$;

CREATE OR REPLACE FUNCTION public.get_my_given_ratings()
 RETURNS TABLE(booking_id uuid, stars integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT r.booking_id, r.rating FROM public.reviews r WHERE r.user_id = auth.uid()
  UNION ALL
  SELECT c.booking_id, c.stars FROM public.car_partner_ratings c WHERE c.rater_id = auth.uid();
$function$;

CREATE OR REPLACE FUNCTION public.get_owner_phone(_parking_space_id uuid)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT phone FROM public.get_space_partners(ARRAY[_parking_space_id]) LIMIT 1;
$function$;

CREATE OR REPLACE FUNCTION public.get_parking_space_details(_parking_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  result jsonb;
  is_authenticated boolean;
  is_owner boolean;
  is_admin boolean;
BEGIN
  is_authenticated := auth.uid() IS NOT NULL;
  
  SELECT 
    is_authenticated AND ps.owner_id = auth.uid(),
    is_authenticated AND public.has_role(auth.uid(), 'admin')
  INTO is_owner, is_admin
  FROM public.parking_spaces ps
  WHERE ps.id = _parking_id;
  
  SELECT jsonb_build_object(
    'id', ps.id,
    'name', ps.name,
    'address', ps.address,
    'description', ps.description,
    'latitude', CASE WHEN is_authenticated THEN ps.latitude ELSE round(ps.latitude, 2) END,
    'longitude', CASE WHEN is_authenticated THEN ps.longitude ELSE round(ps.longitude, 2) END,
    'hourly_rate', CASE WHEN is_authenticated THEN ps.hourly_rate ELSE NULL END,
    'min_hourly_rate', CASE WHEN is_authenticated THEN ps.min_hourly_rate ELSE NULL END,
    'max_hourly_rate', CASE WHEN is_authenticated THEN ps.max_hourly_rate ELSE NULL END,
    'available_slots', CASE WHEN is_authenticated THEN ps.available_slots ELSE NULL END,
    'total_slots', CASE WHEN is_authenticated THEN ps.total_slots ELSE NULL END,
    'car_capacity', ps.car_capacity,
    'bike_capacity', ps.bike_capacity,
    'is_covered', ps.is_covered,
    'has_cctv', ps.has_cctv,
    'has_ev_charging', ps.has_ev_charging,
    'images', ps.images,
    'parking_type', ps.parking_type,
    'parking_category', ps.parking_category,
    'operating_hours_start', CASE WHEN is_authenticated THEN ps.operating_hours_start::text ELSE NULL END,
    'operating_hours_end', CASE WHEN is_authenticated THEN ps.operating_hours_end::text ELSE NULL END,
    'owner_phone', CASE WHEN is_authenticated THEN ps.owner_phone ELSE NULL END,
    'owner_id', CASE WHEN is_authenticated THEN ps.owner_id::text ELSE NULL END,
    'city', jsonb_build_object(
      'id', c.id,
      'name', c.name,
      'state', c.state
    )
  ) INTO result
  FROM public.parking_spaces ps
  LEFT JOIN public.cities c ON ps.city_id = c.id
  WHERE ps.id = _parking_id
    AND ps.status = 'approved';
    
  RETURN result;
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_public_parking_spaces(_city_id uuid DEFAULT NULL::uuid, _search_query text DEFAULT NULL::text, _limit integer DEFAULT 50)
 RETURNS TABLE(id uuid, name text, address text, description text, latitude numeric, longitude numeric, parking_type parking_type, parking_category text, city_id uuid, is_covered boolean, has_cctv boolean, has_ev_charging boolean, amenities text[], images text[], car_capacity integer, bike_capacity integer, city_name text, city_state text, hourly_rate numeric, available_slots integer, total_slots integer, owner_phone text, owner_id uuid, operating_hours_start time without time zone, operating_hours_end time without time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  is_authenticated boolean;
BEGIN
  is_authenticated := auth.uid() IS NOT NULL;
  
  RETURN QUERY
  SELECT 
    ps.id,
    ps.name,
    ps.address,
    ps.description,
    CASE WHEN is_authenticated THEN ps.latitude ELSE round(ps.latitude, 2) END as latitude,
    CASE WHEN is_authenticated THEN ps.longitude ELSE round(ps.longitude, 2) END as longitude,
    ps.parking_type,
    ps.parking_category,
    ps.city_id,
    ps.is_covered,
    ps.has_cctv,
    ps.has_ev_charging,
    ps.amenities,
    ps.images,
    ps.car_capacity,
    ps.bike_capacity,
    c.name as city_name,
    c.state as city_state,
    -- Private data (null for anonymous)
    CASE WHEN is_authenticated THEN ps.hourly_rate ELSE NULL END as hourly_rate,
    CASE WHEN is_authenticated THEN ps.available_slots ELSE NULL END as available_slots,
    CASE WHEN is_authenticated THEN ps.total_slots ELSE NULL END as total_slots,
    CASE WHEN is_authenticated THEN ps.owner_phone ELSE NULL END as owner_phone,
    CASE WHEN is_authenticated THEN ps.owner_id ELSE NULL END as owner_id,
    CASE WHEN is_authenticated THEN ps.operating_hours_start ELSE NULL END as operating_hours_start,
    CASE WHEN is_authenticated THEN ps.operating_hours_end ELSE NULL END as operating_hours_end
  FROM public.parking_spaces ps
  LEFT JOIN public.cities c ON ps.city_id = c.id
  WHERE ps.status = 'approved' 
    AND ps.is_available = true
    AND (_city_id IS NULL OR ps.city_id = _city_id)
    AND (_search_query IS NULL OR ps.name ILIKE '%' || _search_query || '%' OR ps.address ILIKE '%' || _search_query || '%')
  ORDER BY ps.created_at DESC
  LIMIT _limit;
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_public_parking_spaces(_city_id uuid DEFAULT NULL::uuid, _search_query text DEFAULT NULL::text)
 RETURNS TABLE(id uuid, name text, address text, description text, latitude numeric, longitude numeric, parking_type parking_type, parking_category text, city_id uuid, is_covered boolean, has_cctv boolean, has_ev_charging boolean, amenities text[], images text[], car_capacity integer, bike_capacity integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT 
    ps.id,
    ps.name,
    ps.address,
    ps.description,
    ps.latitude,
    ps.longitude,
    ps.parking_type,
    ps.parking_category,
    ps.city_id,
    ps.is_covered,
    ps.has_cctv,
    ps.has_ev_charging,
    ps.amenities,
    ps.images,
    ps.car_capacity,
    ps.bike_capacity
  FROM public.parking_spaces ps
  WHERE ps.status = 'approved' 
    AND ps.is_available = true
    AND (_city_id IS NULL OR ps.city_id = _city_id)
    AND (_search_query IS NULL OR ps.name ILIKE '%' || _search_query || '%' OR ps.address ILIKE '%' || _search_query || '%')
  ORDER BY ps.created_at DESC;
$function$;

CREATE OR REPLACE FUNCTION public.get_space_partners(_space_ids uuid[])
 RETURNS TABLE(space_id uuid, owner_id uuid, name text, phone text, verified boolean, email_verified boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT ps.id,
         ps.owner_id,
         NULLIF(trim(p.full_name), ''),
         CASE
           WHEN ps.owner_id = auth.uid() OR public.has_admin_permission('view_customers')
             THEN ps.owner_phone
           WHEN ps.phone_visibility = 'all'
             THEN ps.owner_phone
           WHEN EXISTS (
             SELECT 1 FROM public.bookings b
             WHERE b.parking_space_id = ps.id
               AND b.user_id = auth.uid()
               AND b.status IN ('confirmed', 'active', 'completed')
           ) THEN ps.owner_phone
           ELSE NULL
         END,
         COALESCE(p.is_verified, false),
         COALESCE(p.email_verified, false)
  FROM public.parking_spaces ps
  JOIN public.profiles p ON p.user_id = ps.owner_id AND p.closed_at IS NULL
  WHERE ps.id = ANY(_space_ids)
    AND auth.uid() IS NOT NULL
    AND (
      ps.status = 'approved'
      OR ps.owner_id = auth.uid()
      OR public.has_admin_permission('view_spaces')
      OR EXISTS (
        SELECT 1 FROM public.bookings b
        WHERE b.parking_space_id = ps.id AND b.user_id = auth.uid()
      )
    );
$function$;

CREATE OR REPLACE FUNCTION public.get_space_ratings(_space_ids uuid[])
 RETURNS TABLE(parking_space_id uuid, average numeric, total integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT r.parking_space_id, round(avg(r.rating)::numeric, 1), count(*)::int
  FROM public.reviews r
  WHERE r.parking_space_id = ANY(_space_ids)
  GROUP BY r.parking_space_id;
$function$;

CREATE OR REPLACE FUNCTION public.get_tps_user_ids()
 RETURNS TABLE(user_id uuid, tps_id text, registration_month text, registered_at timestamp with time zone, full_name text, email text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if auth.uid() is null
     or not (
       public.is_founder(auth.uid())
       or public.has_admin_permission('view_customers', auth.uid())
     ) then
    raise exception 'Not authorised to view TPS IDs' using errcode = '42501';
  end if;

  return query
    select
      t.user_id,
      t.tps_id,
      t.registration_month,
      u.created_at,
      coalesce(p.full_name, u.raw_user_meta_data->>'full_name', u.raw_user_meta_data->>'name'),
      coalesce(p.email, u.email)
    from private.tps_user_ids t
    join auth.users u on u.id = t.user_id
    left join public.profiles p on p.user_id = u.id
    order by u.created_at, u.id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.get_user_role(_user_id uuid)
 RETURNS app_role
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT role
  FROM public.user_roles
  WHERE user_id = _user_id
  LIMIT 1
$function$;

CREATE OR REPLACE FUNCTION public.get_verified_user_ids(_user_ids uuid[])
 RETURNS uuid[]
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT COALESCE(array_agg(p.user_id), '{}'::uuid[])
  FROM public.profiles p
  WHERE auth.uid() IS NOT NULL
    AND p.user_id = ANY(COALESCE(_user_ids, '{}'::uuid[]))
    AND p.is_verified
    AND p.closed_at IS NULL
    AND EXISTS (
      SELECT 1
      FROM public.bookings b
      JOIN public.parking_spaces ps ON ps.id = b.parking_space_id
      WHERE ps.owner_id = auth.uid()
        AND b.user_id = p.user_id
    );
$function$;

CREATE OR REPLACE FUNCTION public.grant_space_columns()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _cols text;
BEGIN
  SELECT string_agg(quote_ident(attname), ', ' ORDER BY attnum) INTO _cols
  FROM pg_attribute
  WHERE attrelid = 'public.parking_spaces'::regclass
    AND attnum > 0 AND NOT attisdropped
    AND attname <> 'owner_phone';

  REVOKE SELECT ON public.parking_spaces FROM anon, authenticated;
  EXECUTE format('GRANT SELECT (%s) ON public.parking_spaces TO anon, authenticated', _cols);
END;
$function$;

CREATE OR REPLACE FUNCTION public.guard_booking_changes()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  _is_admin boolean := public.is_founder(auth.uid());
  _is_owner boolean;
BEGIN
  IF auth.uid() IS NULL OR _is_admin THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF current_user IN ('authenticated', 'anon') THEN
      RAISE EXCEPTION 'Please book through the app';
    END IF;
    NEW.status := 'pending';
    RETURN NEW;
  END IF;

  IF current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.parking_spaces ps
    WHERE ps.id = OLD.parking_space_id AND ps.owner_id = auth.uid()
  ) INTO _is_owner;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF OLD.status IN ('cancelled', 'completed') THEN
      RAISE EXCEPTION 'This booking is already %', OLD.status;
    END IF;
    IF OLD.status = 'active' THEN
      IF OLD.booking_type = 'monthly' THEN
        RAISE EXCEPTION 'This monthly pass has started. It ends by itself when its days are over.';
      END IF;
      RAISE EXCEPTION 'The driver is parked. Enter the leaving code to finish.';
    END IF;
    IF NEW.status = 'pending' THEN
      RAISE EXCEPTION 'This booking is already %', OLD.status;   -- new in update 30
    ELSIF NEW.status = 'confirmed' THEN
      IF NOT _is_owner THEN RAISE EXCEPTION 'Only the parking owner can confirm a booking'; END IF;
      IF OLD.status <> 'pending' THEN RAISE EXCEPTION 'This booking is already %', OLD.status; END IF;
    ELSIF NEW.status IN ('active', 'completed') THEN
      RAISE EXCEPTION 'Enter the driver''s code to %',
        CASE NEW.status WHEN 'active' THEN 'start parking' ELSE 'finish parking' END;
    END IF;
  END IF;

  NEW.user_id          := OLD.user_id;
  NEW.parking_space_id := OLD.parking_space_id;
  NEW.start_time       := OLD.start_time;
  NEW.end_time         := OLD.end_time;
  NEW.hours            := OLD.hours;
  NEW.amount           := OLD.amount;
  NEW.platform_fee     := OLD.platform_fee;
  NEW.total_amount     := OLD.total_amount;
  NEW.vehicle_count    := OLD.vehicle_count;
  NEW.checked_in_at    := OLD.checked_in_at;
  NEW.checked_out_at   := OLD.checked_out_at;
  NEW.paid_at          := OLD.paid_at;
  NEW.hourly_total     := OLD.hourly_total;
  NEW.fee_percent      := OLD.fee_percent;
  NEW.is_free          := OLD.is_free;
  NEW.billed_minutes   := OLD.billed_minutes;
  NEW.booking_type     := OLD.booking_type;
  NEW.vehicle_type     := OLD.vehicle_type;
  NEW.vehicle_number   := OLD.vehicle_number;
  NEW.for_self         := OLD.for_self;
  NEW.driver_name      := OLD.driver_name;
  NEW.driver_phone     := OLD.driver_phone;
  NEW.listed_amount    := OLD.listed_amount;
  NEW.car_size         := OLD.car_size;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.guard_message_insert()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _me    uuid := auth.uid();
  _space public.parking_spaces;
BEGIN
  -- Only restrict direct calls from the app
  IF current_setting('role', true) NOT IN ('authenticated', 'anon') THEN RETURN NEW; END IF;

  IF _me IS NULL THEN RAISE EXCEPTION 'Please log in to send a message'; END IF;
  NEW.sender_id  := _me;
  NEW.content    := trim(NEW.content);
  NEW.is_read    := false;
  NEW.created_at := now();

  IF NEW.content IS NULL OR NEW.content = '' THEN RAISE EXCEPTION 'Type a message first'; END IF;
  IF length(NEW.content) > 500 THEN RAISE EXCEPTION 'A message can be up to 500 letters'; END IF;
  IF NEW.receiver_id IS NULL OR NEW.receiver_id = _me THEN RAISE EXCEPTION 'You cannot send a message to yourself'; END IF;

  IF EXISTS (SELECT 1 FROM public.profiles p WHERE p.user_id = _me AND (p.is_blocked OR p.closed_at IS NOT NULL)) THEN
    RAISE EXCEPTION 'Your account cannot send messages. Write to support@theparkingspace.in.';
  END IF;

  IF NEW.parking_space_id IS NULL THEN RAISE EXCEPTION 'A chat is always about one parking space'; END IF;
  SELECT * INTO _space FROM public.parking_spaces WHERE id = NEW.parking_space_id;
  IF _space.id IS NULL OR _space.deleted_at IS NOT NULL THEN RAISE EXCEPTION 'This parking space is no longer listed'; END IF;

  IF _space.owner_id = _me THEN
    -- The space partner can only reply to someone who wrote to them about this space
    IF NOT EXISTS (SELECT 1 FROM public.messages m
                   WHERE m.parking_space_id = NEW.parking_space_id
                     AND m.sender_id = NEW.receiver_id AND m.receiver_id = _me) THEN
      RAISE EXCEPTION 'You can reply once the car partner has written to you';
    END IF;
  ELSE
    -- Everyone else writes to the space partner of that space
    IF NEW.receiver_id <> _space.owner_id THEN RAISE EXCEPTION 'Messages about a space go to its space partner'; END IF;
    IF _space.status <> 'approved'
       AND NOT EXISTS (SELECT 1 FROM public.messages m
                       WHERE m.parking_space_id = NEW.parking_space_id
                         AND ((m.sender_id = _me AND m.receiver_id = _space.owner_id)
                           OR (m.sender_id = _space.owner_id AND m.receiver_id = _me))) THEN
      RAISE EXCEPTION 'This parking space is not open for messages';
    END IF;
  END IF;

  IF EXISTS (SELECT 1 FROM public.profiles p WHERE p.user_id = NEW.receiver_id AND p.closed_at IS NOT NULL) THEN
    RAISE EXCEPTION 'This person has closed their account';
  END IF;

  -- Blocks (update 29): either side can stop the chat
  IF EXISTS (SELECT 1 FROM public.chat_blocks b WHERE b.blocker_id = _me AND b.blocked_id = NEW.receiver_id) THEN
    RAISE EXCEPTION 'You blocked this person. Unblock them to send a message.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.chat_blocks b WHERE b.blocker_id = NEW.receiver_id AND b.blocked_id = _me) THEN
    RAISE EXCEPTION 'This person is not taking messages from you';
  END IF;

  -- A simple brake against flooding
  IF (SELECT count(*) FROM public.messages m
      WHERE m.sender_id = _me AND m.created_at > now() - interval '5 minutes') >= 30 THEN
    RAISE EXCEPTION 'Please wait a few minutes before sending more messages';
  END IF;

  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.guard_message_update()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  _read boolean := COALESCE(NEW.is_read, false) OR COALESCE(OLD.is_read, false);
BEGIN
  IF current_setting('role', true) NOT IN ('authenticated', 'anon') THEN RETURN NEW; END IF;
  NEW := OLD;
  NEW.is_read := _read;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.guard_profile_insert()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
BEGIN
  IF current_user IN ('authenticated', 'anon') AND NOT public.has_role(auth.uid(), 'admin') THEN
    -- Verification and moderation state must only be set by trusted server/admin flows.
    NEW.phone_verified := false;
    NEW.govt_id_verified := false;
    NEW.is_verified := false;
    NEW.verified_at := NULL;
    NEW.is_blocked := false;
    NEW.blocked_at := NULL;
    NEW.blocked_reason := NULL;
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.guard_profile_update()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;

  NEW.id := OLD.id;
  NEW.user_id := OLD.user_id;
  NEW.created_at := OLD.created_at;
  NEW.updated_at := now();
  NEW.email := OLD.email;
  NEW.user_code := OLD.user_code;
  NEW.email_verified := OLD.email_verified;
  NEW.email_verified_at := OLD.email_verified_at;

  IF public.setting_flag('required_fields', 'profile_phone', true)
     AND (NEW.phone IS NULL OR trim(NEW.phone) = '')
     AND OLD.phone IS NOT NULL AND trim(OLD.phone) <> '' THEN
    RAISE EXCEPTION 'Phone number is required';
  END IF;

  IF NEW.phone IS DISTINCT FROM OLD.phone THEN
    NEW.phone_verified := false;
  ELSE
    NEW.phone_verified := OLD.phone_verified;
  END IF;

  IF NEW.govt_id_number IS DISTINCT FROM OLD.govt_id_number
     OR NEW.govt_id_type IS DISTINCT FROM OLD.govt_id_type THEN
    NEW.govt_id_verified := false;
  ELSE
    NEW.govt_id_verified := OLD.govt_id_verified;
  END IF;

  NEW.is_blocked := OLD.is_blocked;
  NEW.blocked_at := OLD.blocked_at;
  NEW.blocked_reason := OLD.blocked_reason;
  NEW.is_verified := OLD.is_verified;
  NEW.verified_at := OLD.verified_at;
  NEW.closed_at := OLD.closed_at;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.guard_space_admin_fields()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF current_user NOT IN ('authenticated', 'anon')
     OR public.is_founder(auth.uid())
     OR public.has_admin_permission('approve_spaces') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.admin_checked := false;
    NEW.admin_checked_at := NULL;
    NEW.deleted_at := NULL;
    RETURN NEW;
  END IF;

  IF OLD.deleted_at IS NOT NULL THEN
    RAISE EXCEPTION 'This space was removed by TheParkingSpace. Write to support@theparkingspace.in.';
  END IF;

  NEW.deleted_at := NULL;
  NEW.status := OLD.status;
  NEW.owner_id := OLD.owner_id;
  NEW.available_slots := OLD.available_slots;
  NEW.car_available := OLD.car_available;
  NEW.bike_available := OLD.bike_available;

  IF NEW.address IS DISTINCT FROM OLD.address
     OR NEW.latitude IS DISTINCT FROM OLD.latitude
     OR NEW.longitude IS DISTINCT FROM OLD.longitude THEN
    NEW.admin_checked := false;
    NEW.admin_checked_at := NULL;
  ELSE
    NEW.admin_checked := OLD.admin_checked;
    NEW.admin_checked_at := OLD.admin_checked_at;
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _name text := NULLIF(trim(NEW.raw_user_meta_data->>'full_name'), '');
  _phone text := NULLIF(trim(NEW.raw_user_meta_data->>'phone'), '');
  _email text := CASE WHEN NEW.email ILIKE '%@phone.theparkingspace.in' THEN NULL ELSE NEW.email END;
BEGIN
  INSERT INTO public.profiles (user_id, full_name, email, phone)
  VALUES (NEW.id, NEW.raw_user_meta_data->>'full_name', NEW.email, _phone)
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, 'driver')
  ON CONFLICT (user_id, role) DO NOTHING;

  BEGIN
    PERFORM public.tell_admins(
      'new_signup',
      'New sign-up',
      concat_ws(' · ', COALESCE(_name, 'No name given'), COALESCE(_phone, 'No mobile number'), _email),
      '/admin/users',
      jsonb_build_object('user_id', NEW.id),
      NEW.id
    );
  EXCEPTION WHEN others THEN
    RAISE NOTICE 'Sign-up admin alert not sent: %', SQLERRM;
  END;

  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.has_admin_permission(_permission text, _user_id uuid DEFAULT auth.uid())
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select case
    when _user_id is null or auth.uid() is null or _user_id <> auth.uid() then false
    when public.is_founder(_user_id) then true
    when not public.has_role(_user_id, 'admin'::public.app_role) then false
    else coalesce((
      select ap.enabled from public.admin_permissions ap
      where ap.user_id = _user_id and ap.permission_key = _permission
    ), false)
  end;
$function$;

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role app_role)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT CASE
    WHEN auth.uid() IS NULL OR _user_id IS NULL THEN false
    WHEN _user_id = auth.uid() THEN
      EXISTS (
        SELECT 1 FROM public.user_roles ur
        WHERE ur.user_id = _user_id AND ur.role = _role
      )
      OR (_role = 'admin'::public.app_role AND EXISTS (
        SELECT 1 FROM public.founders f WHERE f.user_id = _user_id
      ))
    WHEN EXISTS (
      SELECT 1 FROM public.user_roles caller_role
      WHERE caller_role.user_id = auth.uid()
        AND caller_role.role = 'admin'::public.app_role
    ) OR EXISTS (
      SELECT 1 FROM public.founders caller_founder
      WHERE caller_founder.user_id = auth.uid()
    ) THEN
      EXISTS (
        SELECT 1 FROM public.user_roles target_role
        WHERE target_role.user_id = _user_id AND target_role.role = _role
      )
      OR (_role = 'admin'::public.app_role AND EXISTS (
        SELECT 1 FROM public.founders target_founder
        WHERE target_founder.user_id = _user_id
      ))
    ELSE false
  END;
$function$;

CREATE OR REPLACE FUNCTION public.hash_otp(otp_code text)
 RETURNS text
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
BEGIN
  RETURN encode(digest(otp_code, 'sha256'), 'hex');
END;
$function$;

CREATE OR REPLACE FUNCTION public.hide_phone_login_email()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.email ILIKE '%@phone.theparkingspace.in' THEN
    NEW.email := NULL;
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.hourly_enabled()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT public.setting_flag('booking_modes', 'hourly', false);
$function$;

CREATE OR REPLACE FUNCTION public.i_booked_space(_space_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT EXISTS (SELECT 1 FROM public.bookings b
                 WHERE b.parking_space_id = _space_id AND b.user_id = auth.uid());
$function$;

CREATE OR REPLACE FUNCTION public.india_today()
 RETURNS date
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  SELECT (now() AT TIME ZONE 'Asia/Kolkata')::date;
$function$;

CREATE OR REPLACE FUNCTION public.insert_payment_transaction(_user_id uuid, _booking_id uuid, _amount numeric, _type text, _razorpay_payment_id text DEFAULT NULL::text, _razorpay_order_id text DEFAULT NULL::text, _status text DEFAULT 'completed'::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  transaction_id UUID;
BEGIN
  -- Validate booking exists and belongs to user
  IF NOT EXISTS (
    SELECT 1 FROM public.bookings 
    WHERE id = _booking_id AND user_id = _user_id
  ) THEN
    RAISE EXCEPTION 'Invalid booking or user mismatch';
  END IF;
  
  -- Validate amount is positive
  IF _amount <= 0 THEN
    RAISE EXCEPTION 'Amount must be positive';
  END IF;
  
  -- Validate type
  IF _type NOT IN ('payment', 'refund', 'payout') THEN
    RAISE EXCEPTION 'Invalid transaction type';
  END IF;
  
  INSERT INTO public.transactions (
    user_id, booking_id, amount, type,
    razorpay_payment_id, razorpay_order_id, status
  ) VALUES (
    _user_id, _booking_id, _amount, _type,
    _razorpay_payment_id, _razorpay_order_id, _status
  ) RETURNING id INTO transaction_id;
  
  RETURN transaction_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.is_founder(_user_id uuid DEFAULT auth.uid())
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT CASE
    WHEN auth.uid() IS NULL OR _user_id IS NULL THEN false
    WHEN _user_id = auth.uid() THEN EXISTS (
      SELECT 1 FROM public.founders f WHERE f.user_id = _user_id
    )
    WHEN public.has_role(auth.uid(), 'admin'::public.app_role)
      OR EXISTS (SELECT 1 FROM public.founders caller WHERE caller.user_id = auth.uid())
      THEN EXISTS (SELECT 1 FROM public.founders target WHERE target.user_id = _user_id)
    ELSE false
  END;
$function$;

CREATE OR REPLACE FUNCTION public.listing_monthly_rules()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE _has_price boolean;
BEGIN
  IF NEW.space_kind = 'commercial' THEN
    NEW.monthly_enabled := false; NEW.monthly_price := NULL;
    NEW.monthly_car_price := NULL; NEW.monthly_bike_price := NULL;
    RETURN NEW;
  END IF;
  IF NEW.monthly_enabled THEN
    IF NEW.parking_type = 'free' THEN
      IF public.hourly_enabled() THEN RAISE EXCEPTION 'Monthly passes are for paid spaces'; END IF;
      NEW.parking_type := 'paid';
    END IF;
    _has_price :=
      (COALESCE(NEW.car_capacity,0) <= 0 OR COALESCE(NEW.monthly_car_price,0) > 0)
      AND (COALESCE(NEW.bike_capacity,0) <= 0 OR COALESCE(NEW.monthly_bike_price,0) > 0)
      AND (COALESCE(NEW.car_capacity,0) > 0 OR COALESCE(NEW.bike_capacity,0) > 0 OR COALESCE(NEW.monthly_car_price,0) > 0);
    IF NOT _has_price THEN RAISE EXCEPTION 'Please set a separate monthly price for every vehicle you accept'; END IF;
    NEW.monthly_price := COALESCE(NULLIF(NEW.monthly_car_price,0), NULLIF(NEW.monthly_bike_price,0), NEW.monthly_price);
  ELSE
    NEW.monthly_price := NULL; NEW.monthly_car_price := NULL; NEW.monthly_bike_price := NULL;
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.listing_price_rules()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  _has_monthly_price boolean;
BEGIN
  IF NEW.space_kind = 'commercial' THEN
    NEW.monthly_enabled := false;
    NEW.monthly_price := NULL;
    NEW.monthly_car_price := NULL;
    NEW.monthly_bike_price := NULL;
    NEW.hourly_rate := 0;
    NEW.car_rate := 0;
    NEW.bike_rate := 0;
    NEW.parking_type := 'paid';
    RETURN NEW;
  END IF;

  _has_monthly_price :=
    (COALESCE(NEW.car_capacity,0) <= 0 OR COALESCE(NEW.monthly_car_price,0) > 0)
    AND (COALESCE(NEW.bike_capacity,0) <= 0 OR COALESCE(NEW.monthly_bike_price,0) > 0)
    AND (COALESCE(NEW.car_capacity,0) > 0 OR COALESCE(NEW.bike_capacity,0) > 0 OR COALESCE(NEW.monthly_car_price,0) > 0);

  IF NOT public.hourly_enabled() THEN
    IF TG_OP = 'INSERT'
       AND NOT (public.is_founder(auth.uid()) OR public.has_admin_permission('approve_spaces'))
       AND COALESCE(NEW.monthly_enabled, false)
       AND NOT _has_monthly_price THEN
      RAISE EXCEPTION 'Please set a monthly price for each vehicle you accept';
    END IF;
    IF COALESCE(NEW.monthly_enabled, false) AND NEW.parking_type = 'free' THEN
      NEW.parking_type := 'paid';
    END IF;
    NEW.monthly_price := CASE WHEN COALESCE(NEW.monthly_enabled, false)
      THEN COALESCE(NULLIF(NEW.monthly_car_price,0), NULLIF(NEW.monthly_bike_price,0), NEW.monthly_price)
      ELSE NULL END;
    RETURN NEW;
  END IF;

  IF NEW.parking_type = 'free' THEN
    NEW.hourly_rate := 0;
    NEW.car_rate := 0;
    NEW.bike_rate := 0;
  ELSIF TG_OP = 'INSERT'
        AND NOT (public.is_founder(auth.uid()) OR public.has_admin_permission('approve_spaces'))
        AND COALESCE(NEW.car_rate,0) = 0
        AND COALESCE(NEW.bike_rate,0) = 0
        AND COALESCE(NEW.hourly_rate,0) = 0 THEN
    RAISE EXCEPTION 'Please set a price per hour, or choose Free';
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.make_booking_codes()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE _in text; _out text;
BEGIN
  IF NEW.status = 'confirmed'
     AND OLD.status IS DISTINCT FROM 'confirmed'
     AND NEW.seeker_self_checked
     AND NEW.provider_self_checked THEN
    _in := public.random_4_digit_code();
    LOOP
      _out := public.random_4_digit_code();
      EXIT WHEN _out <> _in;
    END LOOP;
    INSERT INTO public.booking_codes (booking_id, check_in_code, check_out_code)
    VALUES (NEW.id, _in, _out)
    ON CONFLICT (booking_id) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.mark_chat_read(_space_id uuid, _other_id uuid)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  UPDATE public.messages SET is_read = true
  WHERE auth.uid() IS NOT NULL
    AND parking_space_id = _space_id AND sender_id = _other_id AND receiver_id = auth.uid()
    AND NOT COALESCE(is_read, false);
$function$;

CREATE OR REPLACE FUNCTION public.my_unread_chats()
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT count(*)::int FROM public.messages m
  WHERE auth.uid() IS NOT NULL AND m.receiver_id = auth.uid()
    AND m.parking_space_id IS NOT NULL AND NOT COALESCE(m.is_read, false);
$function$;

CREATE OR REPLACE FUNCTION public.normalize_vehicle_number(_n text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  SELECT upper(regexp_replace(COALESCE(_n, ''), '[^A-Za-z0-9]', '', 'g'));
$function$;

CREATE OR REPLACE FUNCTION public.notify_on_message()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _from  text;
  _space text;
BEGIN
  -- Already an unread message waiting in this chat: the first alert is enough
  IF EXISTS (SELECT 1 FROM public.messages m
             WHERE m.id <> NEW.id AND m.parking_space_id = NEW.parking_space_id
               AND m.sender_id = NEW.sender_id AND m.receiver_id = NEW.receiver_id
               AND NOT COALESCE(m.is_read, false)) THEN
    RETURN NEW;
  END IF;

  SELECT COALESCE(NULLIF(split_part(trim(p.full_name), ' ', 1), ''), 'Someone') INTO _from
  FROM public.profiles p WHERE p.user_id = NEW.sender_id;
  SELECT ps.name INTO _space FROM public.parking_spaces ps WHERE ps.id = NEW.parking_space_id;

  PERFORM public.tell_user(
    NEW.receiver_id, 'chat_message',
    'New message from ' || COALESCE(_from, 'Someone'),
    COALESCE(_space, 'Parking space') || ': ' || left(NEW.content, 80) || CASE WHEN length(NEW.content) > 80 THEN '…' ELSE '' END,
    '/messages',
    jsonb_build_object('parking_space_id', NEW.parking_space_id, 'chat_with', NEW.sender_id));
  RETURN NEW;
EXCEPTION WHEN others THEN
  -- A failed alert never stops a message
  RAISE NOTICE 'Chat alert not sent: %', SQLERRM;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.notify_on_warning()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  PERFORM public.tell_user(
    NEW.user_id, 'admin_warning', 'Warning from TheParkingSpace',
    left(NEW.warning_message, 300), '/help',
    jsonb_build_object('warning_id', NEW.id, 'severity', NEW.severity)
  );
  RETURN NEW;
EXCEPTION WHEN others THEN
  RAISE NOTICE 'Warning alert not sent: %', SQLERRM;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.notify_owner_on_booking()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE _owner uuid; _name text;
BEGIN
  SELECT ps.owner_id, ps.name INTO _owner, _name
  FROM public.parking_spaces ps WHERE ps.id = NEW.parking_space_id;

  INSERT INTO public.notifications (user_id, type, title, message, data)
  VALUES (
    _owner,
    'new_booking',
    CASE WHEN NEW.booking_type = 'monthly' THEN 'New Monthly Pass Request' ELSE 'New Booking Request' END,
    CASE WHEN NEW.booking_type = 'monthly' AND NEW.listed_amount IS NOT NULL
      THEN 'Someone offers ₹' || trim(to_char(NEW.amount, 'FM999999990')) || ' for a monthly pass at '
           || COALESCE(_name, 'your space') || ' (your price is ₹' || trim(to_char(NEW.listed_amount, 'FM999999990')) || ')'
      WHEN NEW.booking_type = 'monthly'
      THEN 'Someone wants a monthly pass (₹' || trim(to_char(NEW.amount, 'FM999999990')) || ') at ' || COALESCE(_name, 'your space')
      ELSE 'You have a new booking request for ' || COALESCE(_name, 'your space') END,
    jsonb_build_object('booking_id', NEW.id, 'parking_space_id', NEW.parking_space_id,
                       'start_time', NEW.start_time, 'end_time', NEW.end_time, 'amount', NEW.amount)
  );
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.notify_user_on_booking_status_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _space_name text;
  _status_title text;
  _seeker_message text;
  _seeker_type text;
BEGIN
  IF OLD.status IS NOT DISTINCT FROM NEW.status THEN
    RETURN NEW;
  END IF;

  IF NEW.status NOT IN ('confirmed', 'rejected', 'expired', 'cancelled') THEN
    RETURN NEW;
  END IF;

  SELECT ps.name INTO _space_name
  FROM public.parking_spaces ps
  WHERE ps.id = NEW.parking_space_id;

  _status_title := CASE NEW.status
    WHEN 'confirmed' THEN 'Booking confirmed'
    WHEN 'rejected' THEN 'Booking request declined'
    WHEN 'expired' THEN 'Booking request expired'
    ELSE 'Booking cancelled'
  END;

  _seeker_type := CASE NEW.status
    WHEN 'confirmed' THEN 'booking_confirmed'
    WHEN 'rejected' THEN 'booking_rejected'
    WHEN 'expired' THEN 'booking_expired'
    ELSE 'booking_status_update'
  END;

  _seeker_message := CASE NEW.status
    WHEN 'confirmed' THEN 'Your booking at ' || COALESCE(_space_name, 'a parking space') || ' is confirmed. Open My Bookings for the next step.'
    WHEN 'rejected' THEN 'Your booking request at ' || COALESCE(_space_name, 'a parking space') || ' was declined.'
    WHEN 'expired' THEN 'Your booking request at ' || COALESCE(_space_name, 'a parking space') || ' expired because it was not answered within 15 minutes.'
    ELSE 'Your booking at ' || COALESCE(_space_name, 'a parking space') || ' was cancelled.'
  END;

  INSERT INTO public.notifications (user_id, type, title, message, data)
  VALUES (
    NEW.user_id,
    _seeker_type,
    _status_title,
    _seeker_message,
    jsonb_build_object('booking_id', NEW.id, 'parking_space_id', NEW.parking_space_id, 'amount', NEW.amount)
  );

  INSERT INTO public.notifications (user_id, type, title, message, data)
  SELECT ps.owner_id,
    'booking_status_update',
    _status_title,
    'Booking at ' || COALESCE(_space_name, 'your space') || ' was ' || NEW.status || '.',
    jsonb_build_object('booking_id', NEW.id, 'parking_space_id', NEW.parking_space_id, 'amount', NEW.amount)
  FROM public.parking_spaces ps
  WHERE ps.id = NEW.parking_space_id
    AND ps.owner_id <> NEW.user_id;

  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.open_space(_space_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  UPDATE public.parking_spaces
  SET closed_from = NULL, closed_until = NULL, closed_for_vehicle = NULL
  WHERE id = _space_id
    AND (owner_id = auth.uid());
  IF NOT FOUND THEN RAISE EXCEPTION 'Only the space partner can open this space'; END IF;
END;
$function$;

CREATE OR REPLACE FUNCTION public.owner_check_in(_booking_id uuid, _code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  _r jsonb;
  _b public.bookings%ROWTYPE;
BEGIN
  -- Authorize before reading booking state so other signed-in users
  -- cannot probe whether a booking exists or whether both parties checked it.
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING errcode = '42501';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.bookings b
    JOIN public.parking_spaces ps ON ps.id = b.parking_space_id
    WHERE b.id = _booking_id
      AND (ps.owner_id = auth.uid() )
  ) THEN
    RAISE EXCEPTION 'Only the parking owner can enter this code' USING errcode = '42501';
  END IF;

  SELECT * INTO _b FROM public.bookings WHERE id = _booking_id;
  IF _b.id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'message', 'Booking not found');
  END IF;

  IF NOT (_b.seeker_self_checked AND _b.provider_self_checked) THEN
    RETURN jsonb_build_object('ok', false, 'message', 'Both parties must confirm their checks before parking starts.');
  END IF;

  _r := public.check_booking_code(_booking_id, _code, 'check_in');
  IF NOT COALESCE((_r->>'ok')::boolean, false) THEN
    RETURN _r;
  END IF;

  SELECT * INTO _b FROM public.bookings WHERE id = _booking_id FOR UPDATE;
  IF now() > _b.end_time THEN
    RETURN jsonb_build_object('ok', false, 'message', 'The booked parking time has ended. The booking cannot be started now.');
  END IF;

  UPDATE public.bookings
  SET status = 'active', checked_in_at = now()
  WHERE id = _booking_id;

  RETURN jsonb_build_object('ok', true, 'checked_in_at', now());
END;
$function$;

CREATE OR REPLACE FUNCTION public.owner_check_out(_booking_id uuid, _code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  _r jsonb;
  _b public.bookings%ROWTYPE;
  _hours int;
  _minutes int;
  _amount numeric;
  _fee numeric;
  _total numeric;
BEGIN
  _r := public.check_booking_code(_booking_id, _code, 'check_out');
  IF NOT (_r->>'ok')::boolean THEN RETURN _r; END IF;

  SELECT * INTO _b FROM public.bookings WHERE id = _booking_id;

  -- Billed in 30-minute blocks, rounded up, minimum 30 minutes:
  -- 10 min → 30 min, 31 min → 1 hour, 1h 10m → 1h 30m
  _minutes := GREATEST(1, ceil(extract(epoch FROM (now() - COALESCE(_b.checked_in_at, now()))) / 1800))::int * 30;
  _hours   := ceil(_minutes / 60.0)::int;   -- whole hours, kept for old screens
  IF _b.is_free THEN
    _amount := 0;
  ELSE
    _amount := round(COALESCE(_b.hourly_total, _b.amount / NULLIF(_b.hours, 0), 0) * _minutes / 60.0, 2);
  END IF;
  _fee    := round(_amount * _b.fee_percent / 100, 2);
  _total  := _amount + _fee;

  UPDATE public.bookings
  SET status         = 'completed',
      checked_out_at = now(),
      hours          = _hours,
      billed_minutes = _minutes,
      amount         = _amount,
      platform_fee   = _fee,
      total_amount   = _total,
      paid_at        = CASE WHEN _total = 0 THEN now() ELSE NULL END
  WHERE id = _booking_id;

  RETURN jsonb_build_object('ok', true, 'minutes', _minutes, 'hours', _hours, 'total_amount', _total, 'is_free', _total = 0);
END;
$function$;

CREATE OR REPLACE FUNCTION public.owner_mark_paid(_booking_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  UPDATE public.bookings b
  SET paid_at = now()
  WHERE b.id = _booking_id
    AND (b.status = 'completed' OR (b.status = 'active' AND b.booking_type = 'monthly'))
    AND b.paid_at IS NULL
    AND (EXISTS (SELECT 1 FROM public.parking_spaces ps
                 WHERE ps.id = b.parking_space_id AND ps.owner_id = auth.uid())
         );
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Couldn''t mark this booking as paid';
  END IF;
END;
$function$;

CREATE OR REPLACE FUNCTION public.owner_remove_space(_space_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE _s public.parking_spaces; _open integer;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;

  SELECT * INTO _s FROM public.parking_spaces WHERE id = _space_id FOR UPDATE;
  IF NOT FOUND OR _s.owner_id <> auth.uid() THEN RAISE EXCEPTION 'Space not found'; END IF;
  IF _s.deleted_at IS NOT NULL THEN RETURN; END IF;

  SELECT count(*) INTO _open FROM public.bookings
  WHERE parking_space_id = _space_id AND status IN ('pending', 'confirmed', 'active');
  IF _open > 0 THEN
    RAISE EXCEPTION 'This space has % open booking(s). Decline or finish them first, then remove the space.', _open;
  END IF;

  UPDATE public.parking_spaces
  SET deleted_at = now(), status = 'rejected', is_available = false,
      admin_checked = false, admin_checked_at = NULL
  WHERE id = _space_id;

  PERFORM public.tell_admins(
    'owner_removed_space', 'A space partner removed a space',
    '"' || _s.name || '" · ' || left(_s.address, 120),
    '/admin/spaces', jsonb_build_object('parking_space_id', _space_id), auth.uid());
END;
$function$;

CREATE OR REPLACE FUNCTION public.owner_update_space(_space_id uuid, _name text, _address text, _owner_phone text, _total_slots integer, _car_capacity integer, _bike_capacity integer, _latitude numeric DEFAULT NULL::numeric, _longitude numeric DEFAULT NULL::numeric)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _s      public.parking_spaces;
  _name2  text := NULLIF(trim(regexp_replace(COALESCE(_name, ''), '\s+', ' ', 'g')), '');
  _addr2  text := NULLIF(trim(COALESCE(_address, '')), '');
  _phone2 text := NULLIF(trim(COALESCE(_owner_phone, '')), '');
  _open int; _open_car int; _open_bike int;
  _moved boolean;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;

  SELECT * INTO _s FROM public.parking_spaces WHERE id = _space_id FOR UPDATE;
  IF NOT FOUND OR _s.owner_id <> auth.uid() THEN RAISE EXCEPTION 'Space not found'; END IF;
  IF _s.deleted_at IS NOT NULL THEN
    RAISE EXCEPTION 'This space was removed. Write to support@theparkingspace.in.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.profiles p
             WHERE p.user_id = auth.uid() AND (p.is_blocked OR p.closed_at IS NOT NULL)) THEN
    RAISE EXCEPTION 'Your account is blocked. Please write to support@theparkingspace.in.';
  END IF;

  -- Name (optional, as when listing)
  _name2 := COALESCE(_name2, 'Parking Space');
  IF length(_name2) > 120 THEN RAISE EXCEPTION 'The name can be up to 120 letters'; END IF;

  -- Address
  IF _addr2 IS NULL OR length(_addr2) < 15 THEN
    RAISE EXCEPTION 'Please enter the full address, with building, street, area and PIN code';
  END IF;
  IF length(_addr2) > 500 THEN RAISE EXCEPTION 'The address is too long'; END IF;

  -- Mobile number
  IF _phone2 IS NOT NULL AND _phone2 !~ '^\+91[6-9][0-9]{9}$' THEN
    RAISE EXCEPTION 'A valid 10-digit Indian mobile number is required';
  END IF;
  IF _phone2 IS NULL AND public.setting_flag('required_fields', 'listing_phone', true) THEN
    RAISE EXCEPTION 'A valid 10-digit Indian mobile number is required';
  END IF;

  -- Slots
  IF _total_slots IS NULL OR _total_slots < 1 OR _total_slots > 1000 THEN
    RAISE EXCEPTION 'Slots must be between 1 and 1000';
  END IF;
  _car_capacity  := COALESCE(_car_capacity, 0);
  _bike_capacity := COALESCE(_bike_capacity, 0);
  IF _car_capacity < 0 OR _bike_capacity < 0
     OR _car_capacity > _total_slots OR _bike_capacity > _total_slots THEN
    RAISE EXCEPTION 'Cars and bikes can each be 0 to % (the total slots)', _total_slots;
  END IF;
  IF _car_capacity = 0 AND _bike_capacity = 0 THEN
    RAISE EXCEPTION 'Allow at least one car or one bike';
  END IF;
  IF _car_capacity + _bike_capacity < _total_slots THEN
    RAISE EXCEPTION 'Cars and bikes together should cover all % slots', _total_slots;
  END IF;

  -- Bookings that are waiting, accepted or running keep their slot
  SELECT COALESCE(sum(COALESCE(vehicle_count, 1)), 0),
         COALESCE(sum(COALESCE(vehicle_count, 1)) FILTER (WHERE COALESCE(vehicle_type, 'car') = 'car'), 0),
         COALESCE(sum(COALESCE(vehicle_count, 1)) FILTER (WHERE vehicle_type = 'bike'), 0)
  INTO _open, _open_car, _open_bike
  FROM public.bookings
  WHERE parking_space_id = _space_id AND status IN ('pending', 'confirmed', 'active');

  IF _total_slots < _open THEN
    RAISE EXCEPTION 'You have % open booking(s) here, so the space needs at least % slot(s). Decline or finish them first.', _open, _open;
  END IF;
  IF _car_capacity < _open_car THEN
    RAISE EXCEPTION 'A car is booked here (% open). Keep at least % car slot(s) until it finishes.', _open_car, _open_car;
  END IF;
  IF _bike_capacity < _open_bike THEN
    RAISE EXCEPTION 'A bike is booked here (% open). Keep at least % bike slot(s) until it finishes.', _open_bike, _open_bike;
  END IF;

  -- Map pin (optional: left as it is when not given)
  IF (_latitude IS NULL) <> (_longitude IS NULL) THEN RAISE EXCEPTION 'Check the map pin'; END IF;
  IF _latitude IS NULL THEN
    _latitude := _s.latitude; _longitude := _s.longitude;
  ELSIF abs(_latitude) > 90 OR abs(_longitude) > 180 OR (_latitude = 0 AND _longitude = 0) THEN
    RAISE EXCEPTION 'Check the map pin';
  END IF;

  -- A new address or pin has to be checked by TheParkingSpace again
  _moved := _addr2 IS DISTINCT FROM _s.address
         OR _latitude IS DISTINCT FROM _s.latitude
         OR _longitude IS DISTINCT FROM _s.longitude;

  BEGIN
    UPDATE public.parking_spaces
    SET name = _name2,
        address = _addr2,
        owner_phone = _phone2,
        latitude = _latitude,
        longitude = _longitude,
        total_slots = _total_slots,
        car_capacity = _car_capacity,
        bike_capacity = _bike_capacity,
        -- a space that no longer takes cars has no "biggest car that fits"
        max_car_size = CASE WHEN _car_capacity = 0 THEN NULL ELSE max_car_size END,
        admin_checked = CASE WHEN _moved THEN false ELSE admin_checked END,
        admin_checked_at = CASE WHEN _moved THEN NULL ELSE admin_checked_at END
    WHERE id = _space_id;       -- free slots are recounted by the trigger
  EXCEPTION WHEN unique_violation THEN
    RAISE EXCEPTION 'You already have a parking space at this place on the map.';
  END;

  RETURN CASE WHEN _moved AND _s.admin_checked
    THEN 'Saved. The "Checked" badge is removed until we check the new address.'
    ELSE 'Saved' END;
END;
$function$;

CREATE OR REPLACE FUNCTION public.parking_counts()
 RETURNS TABLE(city text, private_spaces integer, public_places integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT c.name,
         (SELECT count(*)::int FROM public.parking_spaces ps
           WHERE ps.city_id = c.id AND public.space_is_listed(ps)),
         (SELECT count(*)::int FROM public.public_places pp
           WHERE lower(pp.city) = lower(c.name) AND pp.confirmed AND NOT pp.is_hidden)
  FROM public.cities c
  WHERE c.is_active
  ORDER BY 2 DESC, 3 DESC, c.name;
$function$;

CREATE OR REPLACE FUNCTION public.protect_booking_confirmation()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if new.status = 'confirmed'
     and old.status is distinct from 'confirmed'
     and auth.uid() is not null
     and not exists (
       select 1 from parking_spaces ps
       where ps.id = new.parking_space_id
         and ps.owner_id = auth.uid()
     )
     and not has_role(auth.uid(), 'admin'::app_role)
  then
    raise exception 'Only the parking space owner can confirm this booking';
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.protect_founder_profile()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT public.is_founder(OLD.user_id) THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  -- From the app (someone is logged in)
  IF auth.uid() IS NOT NULL THEN
    IF TG_OP = 'DELETE' THEN
      RAISE EXCEPTION 'The founder account can''t be deleted';
    END IF;
    IF auth.uid() <> OLD.user_id THEN
      RAISE EXCEPTION 'The founder account can only be changed by the founder';
    END IF;
  END IF;

  -- A founder is never blocked or closed
  IF TG_OP = 'UPDATE' THEN
    NEW.user_id        := OLD.user_id;
    NEW.is_blocked     := false;
    NEW.blocked_at     := NULL;
    NEW.blocked_reason := NULL;
    NEW.closed_at      := NULL;
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$function$;

CREATE OR REPLACE FUNCTION public.protect_founder_roles()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.uid() IS NOT NULL
     AND auth.uid() <> OLD.user_id
     AND public.is_founder(OLD.user_id) THEN
    RAISE EXCEPTION 'The founder account can only be changed by the founder';
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$function$;

CREATE OR REPLACE FUNCTION public.push_on_notification()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _path text;
BEGIN
  IF auth.uid() IS NOT NULL AND auth.uid() = NEW.user_id THEN
    RETURN NEW;
  END IF;

  _path := CASE NEW.type
    WHEN 'new_booking' THEN '/owner/dashboard'
    WHEN 'booking_confirmed' THEN '/bookings'
    WHEN 'booking_rejected' THEN '/bookings'
    WHEN 'booking_expired' THEN '/bookings'
    WHEN 'booking_start_reminder' THEN '/bookings'
    WHEN 'booking_end_reminder' THEN '/bookings'
    WHEN 'booking_start_reminder_provider' THEN '/owner/dashboard'
    WHEN 'booking_end_reminder_provider' THEN '/owner/dashboard'
    WHEN 'booking_status_update' THEN
      CASE
        WHEN EXISTS (
          SELECT 1
          FROM public.bookings b
          JOIN public.parking_spaces ps ON ps.id = b.parking_space_id
          WHERE b.id::text = NEW.data->>'booking_id'
            AND ps.owner_id = NEW.user_id
        ) THEN '/owner/dashboard'
        ELSE '/bookings'
      END
  END;

  IF _path IS NOT NULL THEN
    PERFORM public.push_send(NEW.user_id, NEW.title, NEW.message, _path);
  END IF;
  RETURN NEW;
EXCEPTION WHEN others THEN
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.push_send(_user_id uuid, _title text, _message text, _path text DEFAULT '/'::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE _key text;
BEGIN
  SELECT decrypted_secret INTO _key
  FROM vault.decrypted_secrets
  WHERE name = 'onesignal_rest_api_key'
  LIMIT 1;

  IF _key IS NULL OR _key = '' THEN
    RETURN;  -- key not saved yet: skip quietly
  END IF;

  PERFORM net.http_post(
    url     := 'https://api.onesignal.com/notifications?c=push',
    body    := jsonb_build_object(
                 'app_id', 'b9ef9351-1682-4f02-9dff-7cb655007d73',
                 'target_channel', 'push',
                 'include_aliases', jsonb_build_object('external_id', jsonb_build_array(_user_id::text)),
                 'headings', jsonb_build_object('en', left(_title, 100)),
                 'contents', jsonb_build_object('en', left(_message, 300)),
                 'url', 'https://www.theparkingspace.in' || COALESCE(_path, '/')
               ),
    headers := jsonb_build_object(
                 'Content-Type', 'application/json',
                 'Authorization', 'Key ' || _key
               )
  );
EXCEPTION WHEN others THEN
  RAISE NOTICE 'Push not sent: %', SQLERRM;
END;
$function$;

CREATE OR REPLACE FUNCTION public.random_4_digit_code()
 RETURNS text
 LANGUAGE sql
 SET search_path TO ''
AS $function$
  SELECT lpad((floor(random() * 10000))::int::text, 4, '0');
$function$;

CREATE OR REPLACE FUNCTION public.rate_app(_stars integer, _comment text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Please log in'; END IF;
  IF _stars IS NULL OR _stars < 1 OR _stars > 5 THEN RAISE EXCEPTION 'Choose 1 to 5 stars'; END IF;
  INSERT INTO public.app_feedback (user_id, stars, comment)
  VALUES (auth.uid(), _stars, NULLIF(left(trim(COALESCE(_comment, '')), 1000), ''))
  ON CONFLICT (user_id) DO UPDATE
    SET stars = EXCLUDED.stars, comment = EXCLUDED.comment, updated_at = now();
END;
$function$;

CREATE OR REPLACE FUNCTION public.rate_booking(_booking_id uuid, _stars integer, _comment text DEFAULT NULL::text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _b public.bookings%ROWTYPE;
  _owner uuid;
  _c text := NULLIF(left(trim(COALESCE(_comment, '')), 500), '');
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Please log in'; END IF;
  IF _stars IS NULL OR _stars < 1 OR _stars > 5 THEN RAISE EXCEPTION 'Choose 1 to 5 stars'; END IF;

  SELECT * INTO _b FROM public.bookings WHERE id = _booking_id;
  IF _b.id IS NULL THEN RAISE EXCEPTION 'Booking not found'; END IF;
  IF _b.status <> 'completed' THEN
    RAISE EXCEPTION 'You can rate only after the booking is completed';
  END IF;

  SELECT owner_id INTO _owner FROM public.parking_spaces WHERE id = _b.parking_space_id;

  IF auth.uid() = _b.user_id THEN
    INSERT INTO public.reviews (user_id, parking_space_id, booking_id, rating, comment)
    VALUES (_b.user_id, _b.parking_space_id, _b.id, _stars, _c)
    ON CONFLICT (booking_id) DO UPDATE SET rating = EXCLUDED.rating, comment = EXCLUDED.comment;
    RETURN 'space';
  ELSIF auth.uid() = _owner THEN
    INSERT INTO public.car_partner_ratings (booking_id, rater_id, car_partner_id, stars, comment)
    VALUES (_b.id, _owner, _b.user_id, _stars, _c)
    ON CONFLICT (booking_id) DO UPDATE SET stars = EXCLUDED.stars, comment = EXCLUDED.comment;
    RETURN 'car_partner';
  END IF;

  RAISE EXCEPTION 'You can only rate your own bookings';
END;
$function$;

CREATE OR REPLACE FUNCTION public.record_search(_city text, _query text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _uid  uuid := auth.uid();
  _q    text := lower(trim(regexp_replace(COALESCE(_query, ''), '\s+', ' ', 'g')));
  _c    text := NULLIF(trim(COALESCE(_city, '')), '');
  _area text;
BEGIN
  IF _uid IS NULL OR length(_q) < 3 THEN RETURN; END IF;
  _q := left(_q, 80);

  -- The same search again within 10 minutes is not counted twice,
  -- and one person can add at most 100 searches a day
  IF EXISTS (SELECT 1 FROM public.search_events
             WHERE user_id = _uid AND query = _q AND created_at > now() - interval '10 minutes')
     OR (SELECT count(*) FROM public.search_events
         WHERE user_id = _uid AND created_at > now() - interval '1 day') >= 100 THEN
    RETURN;
  END IF;

  SELECT a.name INTO _area
  FROM public.search_areas a
  WHERE a.is_active
    AND (_c IS NULL OR lower(a.city) = lower(_c))
    AND (position(lower(a.name) IN _q) > 0
         OR EXISTS (SELECT 1 FROM unnest(a.aliases) al WHERE position(al IN _q) > 0))
  ORDER BY length(a.name) DESC
  LIMIT 1;

  IF _area IS NOT NULL AND _c IS NULL THEN
    SELECT a.city INTO _c FROM public.search_areas a WHERE a.name = _area LIMIT 1;
  END IF;

  INSERT INTO public.search_events (user_id, city, area, query) VALUES (_uid, _c, _area, _q);
END;
$function$;

CREATE OR REPLACE FUNCTION public.recount_on_booking_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF TG_OP IN ('INSERT', 'UPDATE') THEN
    PERFORM public.recount_space_slots(NEW.parking_space_id);
  END IF;
  IF TG_OP = 'DELETE' OR (TG_OP = 'UPDATE' AND OLD.parking_space_id IS DISTINCT FROM NEW.parking_space_id) THEN
    PERFORM public.recount_space_slots(OLD.parking_space_id);
  END IF;
  RETURN NULL;
END;
$function$;

CREATE OR REPLACE FUNCTION public.recount_on_space_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  PERFORM public.recount_space_slots(NEW.id);
  RETURN NULL;
END;
$function$;

CREATE OR REPLACE FUNCTION public.recount_space_slots(_space_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _s public.parking_spaces%ROWTYPE;
  _open int; _car int; _bike int; _ccap int; _bcap int; _free int;
BEGIN
  SELECT * INTO _s FROM public.parking_spaces WHERE id = _space_id;
  IF _s.id IS NULL THEN RETURN; END IF;

  SELECT COALESCE(sum(COALESCE(vehicle_count, 1)), 0),
         COALESCE(sum(COALESCE(vehicle_count, 1)) FILTER (WHERE COALESCE(vehicle_type, 'car') = 'car'), 0),
         COALESCE(sum(COALESCE(vehicle_count, 1)) FILTER (WHERE vehicle_type = 'bike'), 0)
  INTO _open, _car, _bike
  FROM public.bookings
  WHERE parking_space_id = _space_id AND status IN ('pending', 'confirmed', 'active');

  _ccap := COALESCE(_s.car_capacity, 0);
  _bcap := COALESCE(_s.bike_capacity, 0);
  IF _ccap = 0 AND _bcap = 0 THEN _ccap := COALESCE(_s.total_slots, 0); END IF;
  _free := GREATEST(COALESCE(_s.total_slots, 0) - _open, 0);

  UPDATE public.parking_spaces
  SET available_slots = _free,
      car_available   = GREATEST(LEAST(_free, _ccap - _car), 0),
      bike_available  = GREATEST(LEAST(_free, _bcap - _bike), 0)
  WHERE id = _space_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.reject_booking_request(_booking_id uuid, _reason text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _booking public.bookings%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT b.* INTO _booking
  FROM public.bookings b
  JOIN public.parking_spaces s ON s.id = b.parking_space_id
  WHERE b.id = _booking_id
    AND s.owner_id = auth.uid()
  FOR UPDATE OF b;

  IF _booking.id IS NULL THEN
    RAISE EXCEPTION 'Booking not found or you are not the Space Provider';
  END IF;

  IF _booking.status <> 'pending' THEN
    RAISE EXCEPTION 'Only a pending request can be rejected';
  END IF;

  IF _booking.created_at <= now() - interval '15 minutes' THEN
    RAISE EXCEPTION 'The 15-minute response window has ended';
  END IF;

  UPDATE public.bookings
  SET status = 'rejected',
      rejection_reason = NULLIF(left(trim(COALESCE(_reason, '')), 300), '')
  WHERE id = _booking_id AND status = 'pending';
END;
$function$;

CREATE OR REPLACE FUNCTION public.report_chat(_space_id uuid, _other_id uuid, _reason text, _note text DEFAULT NULL::text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _me    uuid := auth.uid();
  _note2 text := NULLIF(trim(COALESCE(_note, '')), '');
  _who   text;
  _whom  text;
  _space text;
BEGIN
  IF _me IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF _reason IS NULL OR _reason NOT IN ('abusive', 'spam', 'money', 'other') THEN RAISE EXCEPTION 'Choose a reason'; END IF;
  IF length(COALESCE(_note2, '')) > 500 THEN RAISE EXCEPTION 'The note can be up to 500 letters'; END IF;
  IF _reason = 'other' AND _note2 IS NULL THEN RAISE EXCEPTION 'Please write what happened'; END IF;

  -- Only a chat where the other person has written something can be reported
  IF NOT EXISTS (SELECT 1 FROM public.messages m
                 WHERE m.parking_space_id = _space_id AND m.sender_id = _other_id AND m.receiver_id = _me) THEN
    RAISE EXCEPTION 'You can report a chat after the other person has written to you';
  END IF;

  IF EXISTS (SELECT 1 FROM public.chat_reports r
             WHERE r.reporter_id = _me AND r.reported_id = _other_id
               AND r.parking_space_id = _space_id AND r.status = 'open') THEN
    RETURN 'You already reported this chat. We are looking at it.';
  END IF;

  INSERT INTO public.chat_reports (reporter_id, reported_id, parking_space_id, reason, note)
  VALUES (_me, _other_id, _space_id, _reason, _note2);

  SELECT COALESCE(NULLIF(trim(full_name), ''), 'No name') INTO _who  FROM public.profiles WHERE user_id = _me;
  SELECT COALESCE(NULLIF(trim(full_name), ''), 'No name') INTO _whom FROM public.profiles WHERE user_id = _other_id;
  SELECT name INTO _space FROM public.parking_spaces WHERE id = _space_id;
  PERFORM public.tell_admins(
    'chat_report', 'A chat was reported',
    COALESCE(_who, 'Someone') || ' reported ' || COALESCE(_whom, 'someone') || ' · ' || COALESCE(_space, 'a space'),
    '/admin/users', jsonb_build_object('reported_id', _other_id), NULL);

  RETURN 'Reported. TheParkingSpace will read this chat and act on it.';
END;
$function$;

CREATE OR REPLACE FUNCTION public.request_extension(_booking_id uuid, _minutes integer DEFAULT NULL::integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _b public.bookings%ROWTYPE;
  _owner uuid; _space_name text;
  _mins int; _amount numeric := 0; _fee numeric := 0; _id uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;

  SELECT * INTO _b FROM public.bookings WHERE id = _booking_id FOR UPDATE;
  IF _b.id IS NULL OR _b.user_id <> auth.uid() THEN RAISE EXCEPTION 'Booking not found'; END IF;

  IF EXISTS (SELECT 1 FROM public.booking_extensions WHERE booking_id = _booking_id AND status = 'pending') THEN
    RAISE EXCEPTION 'You have already asked. Please wait for the space partner to answer.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.booking_extensions
             WHERE booking_id = _booking_id AND status = 'approved' AND amount + platform_fee > 0 AND paid_at IS NULL) THEN
    RAISE EXCEPTION 'Please pay for the last extension first.';
  END IF;

  IF _b.booking_type = 'monthly' THEN
    IF _b.status <> 'active' THEN RAISE EXCEPTION 'You can extend a monthly pass once it has started'; END IF;
    IF _b.paid_at IS NULL THEN RAISE EXCEPTION 'Please pay for this month first'; END IF;
    _mins := 30 * 24 * 60;
    -- Same price as the pass: the first extension uses the pass price, later ones reuse it
    SELECT e.amount, e.platform_fee INTO _amount, _fee
    FROM public.booking_extensions e
    WHERE e.booking_id = _booking_id AND e.status = 'approved'
    ORDER BY e.requested_at LIMIT 1;
    IF NOT FOUND THEN
      _amount := _b.amount;
      _fee    := COALESCE(_b.platform_fee, 0);
    END IF;
  ELSE
    IF _b.status NOT IN ('confirmed', 'active') THEN
      RAISE EXCEPTION 'You can ask for more time once the booking is accepted';
    END IF;
    IF _minutes IS NULL OR _minutes < 30 OR _minutes > 720 OR _minutes % 30 <> 0 THEN
      RAISE EXCEPTION 'Choose how much more time you need';
    END IF;
    _mins := _minutes;
  END IF;

  INSERT INTO public.booking_extensions (booking_id, extra_minutes, amount, platform_fee)
  VALUES (_booking_id, _mins, _amount, _fee)
  RETURNING id INTO _id;

  SELECT ps.owner_id, ps.name INTO _owner, _space_name
  FROM public.parking_spaces ps WHERE ps.id = _b.parking_space_id;

  PERFORM public.tell_user(
    _owner, 'extension_request', 'Extension request',
    CASE WHEN _b.booking_type = 'monthly'
      THEN 'A car partner asks for 30 more days on the monthly pass at ' || COALESCE(_space_name, 'your space')
      ELSE 'A car partner asks for ' || public.extension_label(_mins) || ' more at ' || COALESCE(_space_name, 'your space') END,
    '/owner/dashboard',
    jsonb_build_object('booking_id', _booking_id, 'extension_id', _id));

  RETURN jsonb_build_object('ok', true, 'id', _id);
END;
$function$;

CREATE OR REPLACE FUNCTION public.require_listing_contact()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF public.is_founder(auth.uid())
     OR public.has_admin_permission('approve_spaces') THEN
    RETURN NEW;
  END IF;

  IF NEW.owner_phone IS NOT NULL AND NEW.owner_phone <> ''
     AND NEW.owner_phone !~ '^\+91[6-9][0-9]{9}$' THEN
    RAISE EXCEPTION 'A valid 10-digit Indian mobile number is required';
  END IF;
  IF public.setting_flag('required_fields', 'listing_phone', true)
     AND (NEW.owner_phone IS NULL OR NEW.owner_phone = '') THEN
    RAISE EXCEPTION 'A valid 10-digit Indian mobile number is required';
  END IF;
  IF public.setting_flag('required_fields', 'listing_address', true)
     AND (NEW.address IS NULL OR length(trim(NEW.address)) < 15) THEN
    RAISE EXCEPTION 'Please enter the full address';
  END IF;
  IF public.setting_flag('required_fields', 'listing_title', false)
     AND (NEW.name IS NULL OR trim(NEW.name) = '' OR NEW.name = 'Parking Space') THEN
    RAISE EXCEPTION 'Please add a title for your parking space';
  END IF;
  IF public.setting_flag('required_fields', 'listing_description', false)
     AND (NEW.description IS NULL OR length(trim(NEW.description)) < 20) THEN
    RAISE EXCEPTION 'Please add a description (at least 20 characters)';
  END IF;
  IF public.setting_flag('required_fields', 'listing_photo', false)
     AND COALESCE(array_length(NEW.images, 1), 0) = 0 THEN
    RAISE EXCEPTION 'Please add at least one photo';
  END IF;
  IF public.setting_flag('required_fields', 'listing_hours', false)
     AND (NEW.operating_hours_start IS NULL OR NEW.operating_hours_end IS NULL) THEN
    RAISE EXCEPTION 'Please set opening hours';
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.restore_slots_on_booking_end()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF OLD.status IN ('pending','confirmed','active') AND NEW.status IN ('cancelled','completed') THEN
      UPDATE public.parking_spaces
      SET available_slots = LEAST(total_slots, available_slots + COALESCE(NEW.vehicle_count, 1))
      WHERE id = NEW.parking_space_id;
    END IF;
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    IF OLD.status IN ('pending','confirmed','active') THEN
      UPDATE public.parking_spaces
      SET available_slots = LEAST(total_slots, available_slots + COALESCE(OLD.vehicle_count, 1))
      WHERE id = OLD.parking_space_id;
    END IF;
    RETURN OLD;
  END IF;
  RETURN NULL;
END;
$function$;

CREATE OR REPLACE FUNCTION public.send_booking_time_reminders()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _b public.bookings%ROWTYPE;
  _space_name text;
  _owner_id uuid;
  _sent integer := 0;
BEGIN
  FOR _b IN
    UPDATE public.bookings
    SET start_reminder_sent_at = now()
    WHERE status = 'confirmed'
      AND start_time > now()
      AND start_time <= now() + interval '30 minutes'
      AND start_reminder_sent_at IS NULL
    RETURNING *
  LOOP
    SELECT ps.name, ps.owner_id INTO _space_name, _owner_id
    FROM public.parking_spaces ps WHERE ps.id = _b.parking_space_id;

    INSERT INTO public.notifications (user_id, type, title, message, data)
    VALUES
      (_b.user_id, 'booking_start_reminder', 'Booking starts soon',
       'Your parking booking at ' || COALESCE(_space_name, 'your selected space') || ' starts within 30 minutes.',
       jsonb_build_object('booking_id', _b.id, 'parking_space_id', _b.parking_space_id)),
      (_owner_id, 'booking_start_reminder_provider', 'Booking starts soon',
       'A booking at ' || COALESCE(_space_name, 'your space') || ' starts within 30 minutes.',
       jsonb_build_object('booking_id', _b.id, 'parking_space_id', _b.parking_space_id));
    _sent := _sent + 2;
  END LOOP;

  FOR _b IN
    UPDATE public.bookings
    SET end_reminder_sent_at = now()
    WHERE status = 'active'
      AND end_time > now()
      AND end_time <= now() + interval '30 minutes'
      AND end_reminder_sent_at IS NULL
    RETURNING *
  LOOP
    SELECT ps.name, ps.owner_id INTO _space_name, _owner_id
    FROM public.parking_spaces ps WHERE ps.id = _b.parking_space_id;

    INSERT INTO public.notifications (user_id, type, title, message, data)
    VALUES
      (_b.user_id, 'booking_end_reminder', 'Parking time ends soon',
       'Your parking booking at ' || COALESCE(_space_name, 'the selected space') || ' ends within 30 minutes.',
       jsonb_build_object('booking_id', _b.id, 'parking_space_id', _b.parking_space_id)),
      (_owner_id, 'booking_end_reminder_provider', 'Parking time ends soon',
       'The booking at ' || COALESCE(_space_name, 'your space') || ' ends within 30 minutes.',
       jsonb_build_object('booking_id', _b.id, 'parking_space_id', _b.parking_space_id));
    _sent := _sent + 2;
  END LOOP;

  RETURN _sent;
END;
$function$;

CREATE OR REPLACE FUNCTION public.send_daily_signup_report()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth', 'vault', 'net'
AS $function$
DECLARE
  _secret text;
  _signups jsonb;
  _start timestamptz := now() - interval '24 hours';
  _end timestamptz := now();
BEGIN
  SELECT decrypted_secret INTO _secret
  FROM vault.decrypted_secrets
  WHERE name = 'signup_webhook_secret'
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
$function$;

CREATE OR REPLACE FUNCTION public.set_booking_car_size(_booking_id uuid, _car_size text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _b public.bookings%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF _car_size IS NULL OR _car_size NOT IN ('small', 'sedan', 'big') THEN
    RAISE EXCEPTION 'Choose the size of the car';
  END IF;
  SELECT * INTO _b FROM public.bookings WHERE id = _booking_id;
  IF _b.id IS NULL OR _b.user_id <> auth.uid() THEN RAISE EXCEPTION 'Booking not found'; END IF;
  IF _b.status <> 'pending' THEN RAISE EXCEPTION 'The car size can be set only while the request is waiting'; END IF;
  IF COALESCE(_b.vehicle_type, 'car') <> 'car' THEN RETURN; END IF;
  UPDATE public.bookings SET car_size = _car_size WHERE id = _booking_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.set_booking_rate()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  NEW.hourly_total := round(NEW.amount / NULLIF(NEW.hours, 0), 2);
  NEW.fee_percent  := CASE WHEN NEW.amount > 0
                           THEN round(COALESCE(NEW.platform_fee, 0) * 100 / NEW.amount, 2)
                           ELSE 0 END;
  NEW.is_free      := NEW.total_amount = 0
                      OR EXISTS (SELECT 1 FROM public.parking_spaces
                                 WHERE id = NEW.parking_space_id AND parking_type = 'free');
  NEW.checked_in_at  := NULL;
  NEW.checked_out_at := NULL;
  NEW.paid_at        := NULL;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.set_chat_block(_other_id uuid, _blocked boolean)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _me uuid := auth.uid();
BEGIN
  IF _me IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF _other_id IS NULL OR _other_id = _me THEN RAISE EXCEPTION 'Choose the person to block'; END IF;

  IF NOT COALESCE(_blocked, false) THEN
    DELETE FROM public.chat_blocks WHERE blocker_id = _me AND blocked_id = _other_id;
    RETURN false;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.messages m
                 WHERE (m.sender_id = _me AND m.receiver_id = _other_id)
                    OR (m.sender_id = _other_id AND m.receiver_id = _me)) THEN
    RAISE EXCEPTION 'You can block someone you have a chat with';
  END IF;
  INSERT INTO public.chat_blocks (blocker_id, blocked_id) VALUES (_me, _other_id)
  ON CONFLICT DO NOTHING;
  RETURN true;
END;
$function$;

CREATE OR REPLACE FUNCTION public.setting_flag(_key text, _field text, _default boolean)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT COALESCE((SELECT (value->>_field)::boolean FROM public.app_settings WHERE key = _key), _default);
$function$;

CREATE OR REPLACE FUNCTION public.skip_removed_public_place()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF EXISTS (SELECT 1 FROM public.public_places_removed r WHERE r.kind = NEW.kind AND r.name = NEW.name) THEN
    IF auth.uid() IS NULL THEN
      RETURN NULL;  -- skip this row quietly
    END IF;
    DELETE FROM public.public_places_removed r WHERE r.kind = NEW.kind AND r.name = NEW.name;
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.space_closed_between(_closed_from timestamp with time zone, _closed_until timestamp with time zone, _closed_for text, _from timestamp with time zone, _to timestamp with time zone, _vehicle text)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  SELECT _closed_from IS NOT NULL
     AND _to > _closed_from
     AND (_closed_until IS NULL OR _from < _closed_until)
     AND (_closed_for IS NULL OR _closed_for IS DISTINCT FROM _vehicle);
$function$;

CREATE OR REPLACE FUNCTION public.space_closed_message(_closed_until timestamp with time zone, _closed_for text)
 RETURNS text
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  SELECT 'This space is closed'
      || CASE WHEN _closed_until IS NULL THEN ' for now'
              ELSE ' until ' || to_char(_closed_until AT TIME ZONE 'Asia/Kolkata', 'FMDD Mon') END
      || CASE WHEN _closed_for IS NULL THEN '.' ELSE '. It is kept for one vehicle.' END;
$function$;

CREATE OR REPLACE FUNCTION public.space_is_listed(ps parking_spaces)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  SELECT ps.status = 'approved' AND ps.is_available AND ps.deleted_at IS NULL
     AND (ps.space_kind = 'commercial' OR NOT COALESCE(ps.monthly_enabled, false)
          OR ((COALESCE(ps.car_capacity,0) <= 0 OR COALESCE(ps.monthly_car_price,0) > 0)
              AND (COALESCE(ps.bike_capacity,0) <= 0 OR COALESCE(ps.monthly_bike_price,0) > 0)))
     AND (ps.closed_from IS NULL OR ps.closed_from > now() OR ps.closed_until <= now());
$function$;

CREATE OR REPLACE FUNCTION public.sync_profile_email()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  UPDATE public.profiles SET email = NEW.email WHERE user_id = NEW.id;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.tell_admins(_type text, _title text, _message text, _path text, _data jsonb, _except uuid DEFAULT NULL::uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE _admin uuid;
BEGIN
  FOR _admin IN
    SELECT user_id FROM public.founders
    UNION
    SELECT user_id FROM public.user_roles WHERE role = 'admin'
  LOOP
    IF _admin IS DISTINCT FROM _except THEN
      BEGIN
        PERFORM public.tell_user(_admin, _type, _title, _message, _path, _data);
      EXCEPTION WHEN others THEN
        RAISE NOTICE 'Admin not told: %', SQLERRM;
      END;
    END IF;
  END LOOP;
EXCEPTION WHEN others THEN
  RAISE NOTICE 'Admins not told: %', SQLERRM;
END;
$function$;

CREATE OR REPLACE FUNCTION public.tell_me_city(_city text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE _name text;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  SELECT c.name INTO _name FROM public.cities c WHERE lower(c.name) = lower(trim(_city)) AND c.is_active;
  IF _name IS NULL THEN RAISE EXCEPTION 'City not found'; END IF;
  INSERT INTO public.city_interest (user_id, city) VALUES (auth.uid(), _name)
  ON CONFLICT (user_id, city) DO NOTHING;
END;
$function$;

CREATE OR REPLACE FUNCTION public.tell_space_partner(_owner uuid, _type text, _title text, _message text, _space uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF _owner IS NULL OR _owner = auth.uid() THEN RETURN; END IF;
  PERFORM public.tell_user(_owner, _type, _title, _message, '/owner/dashboard',
                           jsonb_build_object('parking_space_id', _space));
EXCEPTION WHEN others THEN
  RAISE NOTICE 'Space partner not told: %', SQLERRM;
END;
$function$;

CREATE OR REPLACE FUNCTION public.tell_user(_user_id uuid, _type text, _title text, _message text, _path text, _data jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  INSERT INTO public.notifications (user_id, type, title, message, data)
  VALUES (_user_id, _type, _title, _message, COALESCE(_data, '{}'::jsonb));
  BEGIN
    PERFORM public.push_send(_user_id, _title, _message, _path);
  EXCEPTION WHEN others THEN NULL;
  END;
END;
$function$;

CREATE OR REPLACE FUNCTION public.top_search_areas(_limit integer DEFAULT 6)
 RETURNS TABLE(city text, area text, needs_spaces boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT e.city, e.area,
         NOT EXISTS (SELECT 1 FROM public.parking_spaces ps
                     WHERE ps.status = 'approved' AND ps.is_available
                       AND ps.monthly_enabled AND ps.monthly_price > 0
                       AND ps.address ILIKE '%' || e.area || '%') AS needs_spaces
  FROM public.search_events e
  WHERE e.area IS NOT NULL AND e.user_id IS NOT NULL
    AND e.created_at > now() - interval '30 days'
  GROUP BY e.city, e.area
  HAVING count(DISTINCT e.user_id) >= public.demand_min_people()
  ORDER BY count(DISTINCT e.user_id) DESC, count(*) DESC, e.area
  LIMIT LEAST(GREATEST(COALESCE(_limit, 6), 1), 20);
$function$;

CREATE OR REPLACE FUNCTION public.touch_app_settings()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  NEW.updated_at := now();
  NEW.updated_by := auth.uid();
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.tps_user_code_for_number(_month_key text, _n integer)
 RETURNS text
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
DECLARE
  _series integer;
  _suffix integer;
  _letters text := '';
  _value integer;
BEGIN
  IF _n < 1 THEN RAISE EXCEPTION 'User code sequence must be positive'; END IF;
  _series := (_n - 1) / 99;
  _suffix := ((_n - 1) % 99) + 1;
  _value := _series + 1;
  WHILE _value > 0 LOOP
    _value := _value - 1;
    _letters := chr(65 + (_value % 26)) || _letters;
    _value := _value / 26;
  END LOOP;
  RETURN _month_key || _letters || lpad(_suffix::text, 2, '0');
END;
$function$;

CREATE OR REPLACE FUNCTION public.update_my_verified_event_parking_submission(_submission_id uuid, _event_name text, _organiser_name text, _organisation_name text, _phone text, _city text, _venue text, _area text, _address text, _maps_link text, _starts_on date, _ends_on date, _parking_capacity integer, _parking_locations text, _vehicle_types text[])
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE s public.event_parking_submissions%ROWTYPE; v_groups jsonb; v_note text;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required' USING ERRCODE='42501'; END IF;
 SELECT * INTO s FROM public.event_parking_submissions WHERE id=_submission_id AND user_id=auth.uid() AND status='approved' AND published_event_id IS NOT NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Only the verified organiser can edit an approved event'; END IF;
 IF _ends_on<_starts_on OR _ends_on>_starts_on+60 THEN RAISE EXCEPTION 'Check the event dates'; END IF;
 IF cardinality(_vehicle_types) NOT BETWEEN 1 AND 2 OR NOT (_vehicle_types <@ ARRAY['car','bike']::text[]) THEN RAISE EXCEPTION 'Choose car, bike, or both'; END IF;
 IF _maps_link IS NOT NULL AND (length(_maps_link)>2048 OR _maps_link !~* '^https?://') THEN RAISE EXCEPTION 'Enter a valid map link'; END IF;
 UPDATE public.event_parking_submissions SET event_name=trim(_event_name),organiser_name=trim(_organiser_name),organisation_name=trim(_organisation_name),phone=trim(_phone),city=trim(_city),venue=trim(_venue),area=NULLIF(trim(_area),''),address=trim(_address),maps_link=NULLIF(trim(_maps_link),''),starts_on=_starts_on,ends_on=_ends_on,parking_capacity=_parking_capacity,parking_locations=trim(_parking_locations),vehicle_types=_vehicle_types,updated_at=now() WHERE id=_submission_id;
 v_groups:=jsonb_build_array(jsonb_build_object('from','','places',to_jsonb(regexp_split_to_array(trim(_parking_locations), E'\\s*\\n\\s*'))));
 v_note:=concat_ws(E'\\n\\n','Venue: '||trim(_venue),'Address: '||trim(_address),'Parking capacity: '||_parking_capacity::text);
 UPDATE public.event_parking SET title=trim(_event_name),city=trim(_city),area=NULLIF(trim(_area),''),starts_on=_starts_on,ends_on=_ends_on,note=v_note,groups=v_groups,maps_link=NULLIF(trim(_maps_link),''),vehicle_types=_vehicle_types,verified_partner_name=trim(_organisation_name),updated_at=now() WHERE id=s.published_event_id;
END; $function$;

CREATE OR REPLACE FUNCTION public.update_my_verified_event_parking_submission_v2(_submission_id uuid, _event_name text, _organiser_name text, _organisation_name text, _phone text, _city text, _venue text, _area text, _address text, _maps_link text, _starts_on date, _ends_on date, _parking_capacity integer, _parking_locations text, _vehicle_types text[], _parking_sites jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  s public.event_parking_submissions%ROWTYPE;
  v_groups jsonb;
  v_note text;
  v_site jsonb;
  v_site_capacity integer;
  v_capacity_total bigint := 0;
  v_site_vehicle_types text[];
  v_updated integer;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in required' USING ERRCODE='42501';
  END IF;

  SELECT * INTO s
  FROM public.event_parking_submissions
  WHERE id=_submission_id AND user_id=auth.uid()
    AND status='approved' AND published_event_id IS NOT NULL
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Only the verified organiser can edit an approved event';
  END IF;

  IF COALESCE(length(trim(_event_name)),0) NOT BETWEEN 2 AND 120
     OR COALESCE(length(trim(_organiser_name)),0) NOT BETWEEN 2 AND 120
     OR COALESCE(length(trim(_organisation_name)),0) NOT BETWEEN 2 AND 160
     OR COALESCE(length(trim(_phone)),0) NOT BETWEEN 7 AND 25
     OR COALESCE(length(trim(_city)),0) NOT BETWEEN 2 AND 100
     OR COALESCE(length(trim(_venue)),0) NOT BETWEEN 2 AND 180
     OR COALESCE(length(trim(_address)),0) NOT BETWEEN 5 AND 500
     OR COALESCE(length(trim(_parking_locations)),0) NOT BETWEEN 3 AND 5000
     OR COALESCE(length(trim(_area)),0) > 120 THEN
    RAISE EXCEPTION 'Check the event, organiser and address details';
  END IF;

  IF _starts_on IS NULL OR _ends_on IS NULL
     OR _ends_on < _starts_on OR _ends_on > _starts_on + 60 THEN
    RAISE EXCEPTION 'Check the event dates';
  END IF;
  IF _parking_capacity IS NULL OR _parking_capacity NOT BETWEEN 1 AND 1000000 THEN
    RAISE EXCEPTION 'Parking capacity must be between 1 and 10,00,000';
  END IF;
  IF _vehicle_types IS NULL OR cardinality(_vehicle_types) NOT BETWEEN 1 AND 2
     OR NOT (_vehicle_types <@ ARRAY['car','bike']::text[])
     OR cardinality(ARRAY(SELECT DISTINCT unnest(_vehicle_types))) <> cardinality(_vehicle_types) THEN
    RAISE EXCEPTION 'Choose car, bike, or both';
  END IF;
  IF _maps_link IS NOT NULL
     AND (length(_maps_link)>2048 OR _maps_link !~* '^https?://') THEN
    RAISE EXCEPTION 'Enter a valid map link';
  END IF;

  IF jsonb_typeof(_parking_sites) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Parking locations must be a list';
  END IF;
  IF jsonb_array_length(_parking_sites) NOT BETWEEN 1 AND 20 THEN
    RAISE EXCEPTION 'Add between 1 and 20 parking locations';
  END IF;

  FOR v_site IN SELECT value FROM jsonb_array_elements(_parking_sites)
  LOOP
    IF jsonb_typeof(v_site) IS DISTINCT FROM 'object' THEN
      RAISE EXCEPTION 'Each parking location must be an object with location details';
    END IF;
    IF COALESCE(length(trim(v_site->>'name')),0) NOT BETWEEN 2 AND 120
       OR COALESCE(length(trim(v_site->>'address')),0) NOT BETWEEN 5 AND 500
       OR jsonb_typeof(v_site->'capacity') IS DISTINCT FROM 'number'
       OR COALESCE(v_site->>'capacity','') !~ '^[0-9]{1,7}$'
       OR COALESCE(length(v_site->>'area'),0) > 120
       OR COALESCE(length(v_site->>'instructions'),0) > 1000 THEN
      RAISE EXCEPTION 'Each parking location needs a valid name, address and capacity';
    END IF;
    IF jsonb_typeof(v_site->'vehicle_types') IS DISTINCT FROM 'array' THEN
      RAISE EXCEPTION 'Each parking location needs vehicle types';
    END IF;
    IF jsonb_array_length(v_site->'vehicle_types') NOT BETWEEN 1 AND 2 THEN
      RAISE EXCEPTION 'Each parking location must select car, bike, or both';
    END IF;

    v_site_capacity := (v_site->>'capacity')::integer;
    IF v_site_capacity NOT BETWEEN 1 AND 1000000 THEN
      RAISE EXCEPTION 'Each parking location capacity must be between 1 and 10,00,000';
    END IF;
    v_site_vehicle_types := ARRAY(
      SELECT jsonb_array_elements_text(v_site->'vehicle_types')
    );
    IF cardinality(v_site_vehicle_types) NOT BETWEEN 1 AND 2
       OR NOT (v_site_vehicle_types <@ ARRAY['car','bike']::text[])
       OR cardinality(ARRAY(SELECT DISTINCT unnest(v_site_vehicle_types))) <> cardinality(v_site_vehicle_types) THEN
      RAISE EXCEPTION 'Each parking location must select car, bike, or both';
    END IF;
    IF COALESCE(v_site->>'maps_link','') <> ''
       AND (length(v_site->>'maps_link') > 2048 OR v_site->>'maps_link' !~* '^https?://') THEN
      RAISE EXCEPTION 'Enter valid map links for each parking location';
    END IF;
    v_capacity_total := v_capacity_total + v_site_capacity;
  END LOOP;

  IF v_capacity_total <> _parking_capacity THEN
    RAISE EXCEPTION 'Total parking capacity must equal the sum of the individual parking locations';
  END IF;

  v_groups := jsonb_build_array(jsonb_build_object(
    'from','',
    'places',(SELECT jsonb_agg(x->>'name') FROM jsonb_array_elements(_parking_sites) x)
  ));
  v_note := concat_ws(E'\n\n',
    'Multiple verified parking locations are listed separately.',
    'Event organiser: ' || trim(_organisation_name)
  );

  UPDATE public.event_parking_submissions
  SET event_name=trim(_event_name), organiser_name=trim(_organiser_name),
      organisation_name=trim(_organisation_name), phone=trim(_phone),
      city=trim(_city), venue=trim(_venue), area=nullif(trim(_area),''),
      address=trim(_address), maps_link=nullif(trim(_maps_link),''),
      starts_on=_starts_on, ends_on=_ends_on, parking_capacity=_parking_capacity,
      parking_locations=trim(_parking_locations), vehicle_types=_vehicle_types,
      parking_sites=_parking_sites, updated_at=now()
  WHERE id=_submission_id;

  UPDATE public.event_parking
  SET title=trim(_event_name), city=trim(_city), area=nullif(trim(_area),''),
      starts_on=_starts_on, ends_on=_ends_on, note=v_note, groups=v_groups,
      maps_link=nullif(trim(_maps_link),''), vehicle_types=_vehicle_types,
      parking_sites=_parking_sites, verified_partner_name=trim(_organisation_name),
      updated_at=now()
  WHERE id=s.published_event_id;
  GET DIAGNOSTICS v_updated = ROW_COUNT;
  IF v_updated <> 1 THEN
    RAISE EXCEPTION 'The published event could not be found. Contact support before editing this event';
  END IF;
END;
$function$;

CREATE OR REPLACE FUNCTION public.update_updated_at_column()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.valid_vehicle_number(_n text)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  SELECT _n ~ '^[A-Z]{2}[0-9]{1,2}[A-Z]{0,3}[0-9]{4}$'
      OR _n ~ '^[0-9]{2}BH[0-9]{4}[A-Z]{1,2}$';
$function$;

CREATE OR REPLACE FUNCTION public.verify_phone_otp(_user_id uuid, _phone text, _otp_code text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  verification_record RECORD;
  hashed_input TEXT;
BEGIN
  -- Validate user is calling for themselves
  IF auth.uid() IS NULL OR auth.uid() != _user_id THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;
  
  -- Hash the input OTP for comparison
  hashed_input := public.hash_otp(_otp_code);
  
  -- Find matching verification record
  SELECT * INTO verification_record
  FROM public.phone_verifications
  WHERE user_id = _user_id 
    AND phone = _phone 
    AND otp_code = hashed_input
    AND verified = false
    AND expires_at > now()
  ORDER BY created_at DESC
  LIMIT 1;
  
  IF verification_record IS NULL THEN
    RETURN false;
  END IF;
  
  -- Mark as verified
  UPDATE public.phone_verifications 
  SET verified = true 
  WHERE id = verification_record.id;
  
  -- Update user profile
  UPDATE public.profiles 
  SET phone = _phone, phone_verified = true 
  WHERE user_id = _user_id;
  
  RETURN true;
END;
$function$;
