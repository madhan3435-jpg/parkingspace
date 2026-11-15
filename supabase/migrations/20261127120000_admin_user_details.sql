-- =====================================================================
-- Update 29: the admin can open a user and see their details
-- Run AFTER 20261126120000_chat.sql.
-- Safe to run more than once. Adds one function; changes no table.
--
--   Admin > Users > tap a person. One screen with:
--     - who they are: name, phone, email, joined, last login, verified
--     - anything wrong: blocked (and why), closed account, warnings
--     - their vehicles, their spaces, the bookings they made and the
--       bookings made at their spaces
--     - ratings they got and gave
--
--   The FOUNDER also sees, and other admins do not get from here:
--     - the ID number
--     - money: what the person paid, what they earned, the fee, and
--       the amount on each booking
--
--   Chats are NOT part of this for anyone. A chat is still read only
--   when it has been reported.
-- =====================================================================

CREATE OR REPLACE FUNCTION public.admin_user_details(_user_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _founder    boolean;
  _p          public.profiles;
  _last_login timestamptz;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Admins only'; END IF;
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
$$;
REVOKE EXECUTE ON FUNCTION public.admin_user_details(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_user_details(uuid) TO authenticated;


-- ---------------------------------------------------------------------
-- Result row
-- ---------------------------------------------------------------------
SELECT
  'Update 29 installed' AS status,
  (SELECT count(*) FROM public.profiles) AS users,
  (SELECT count(*) FROM public.founders) AS founders;
