-- =====================================================================
-- TheParkingSpace — ratings (both sides), rate the app, close my account
-- Run AFTER 20261109150000_partner_names.sql. Safe to run more than once.
--
--   Car partner rates the space   → public.reviews (already used by the map)
--   Space partner rates the car partner → public.car_partner_ratings (new)
--   Anyone rates the app          → public.app_feedback (new)
--   Close my account              → close_my_account()
-- Ratings are only possible after a booking is completed.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. Tables
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.car_partner_ratings (
  booking_id     uuid PRIMARY KEY REFERENCES public.bookings(id) ON DELETE CASCADE,
  rater_id       uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,  -- space partner
  car_partner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  stars          integer NOT NULL CHECK (stars BETWEEN 1 AND 5),
  comment        text,
  created_at     timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.car_partner_ratings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.car_partner_ratings FROM anon, authenticated;
-- No policies on purpose: read and write only through the functions below.

CREATE TABLE IF NOT EXISTS public.app_feedback (
  user_id    uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  stars      integer NOT NULL CHECK (stars BETWEEN 1 AND 5),
  comment    text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.app_feedback ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.app_feedback FROM anon, authenticated;

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS closed_at timestamptz;

-- Space reviews: writes now go through rate_booking() only
-- (the old policy let anyone review any booking).
DROP POLICY IF EXISTS "Users can create reviews for own bookings" ON public.reviews;
DROP POLICY IF EXISTS "Users can update own reviews" ON public.reviews;


-- ---------------------------------------------------------------------
-- 2. Rate a finished booking (works for both sides)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rate_booking(_booking_id uuid, _stars integer, _comment text DEFAULT NULL)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _b public.bookings%ROWTYPE;
  _owner uuid;
  _c text := NULLIF(left(trim(COALESCE(_comment, '')), 500), '');
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Please log in'; END IF;
  IF _stars IS NULL OR _stars < 1 OR _stars > 5 THEN RAISE EXCEPTION 'Choose 1 to 5 stars'; END IF;

  SELECT * INTO _b FROM public.bookings WHERE id = _booking_id;
  IF _b.id IS NULL THEN RAISE EXCEPTION 'Booking not found'; END IF;
  IF _b.status <> 'completed' THEN RAISE EXCEPTION 'You can rate once the parking is finished'; END IF;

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
$$;
REVOKE EXECUTE ON FUNCTION public.rate_booking(uuid, integer, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.rate_booking(uuid, integer, text) TO authenticated;

-- Ratings I've already given (to show "You rated ★4" instead of the stars)
CREATE OR REPLACE FUNCTION public.get_my_given_ratings()
RETURNS TABLE (booking_id uuid, stars integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT r.booking_id, r.rating FROM public.reviews r WHERE r.user_id = auth.uid()
  UNION ALL
  SELECT c.booking_id, c.stars FROM public.car_partner_ratings c WHERE c.rater_id = auth.uid();
$$;
REVOKE EXECUTE ON FUNCTION public.get_my_given_ratings() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_my_given_ratings() TO authenticated;

-- Average rating of car partners (space partners see it on requests)
CREATE OR REPLACE FUNCTION public.get_car_partner_ratings(_user_ids uuid[])
RETURNS TABLE (user_id uuid, average numeric, total integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT car_partner_id, round(avg(stars)::numeric, 1), count(*)::int
  FROM public.car_partner_ratings
  WHERE car_partner_id = ANY(_user_ids)
  GROUP BY car_partner_id;
$$;
REVOKE EXECUTE ON FUNCTION public.get_car_partner_ratings(uuid[]) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_car_partner_ratings(uuid[]) TO authenticated;


-- ---------------------------------------------------------------------
-- 3. Rate the app
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rate_app(_stars integer, _comment text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Please log in'; END IF;
  IF _stars IS NULL OR _stars < 1 OR _stars > 5 THEN RAISE EXCEPTION 'Choose 1 to 5 stars'; END IF;
  INSERT INTO public.app_feedback (user_id, stars, comment)
  VALUES (auth.uid(), _stars, NULLIF(left(trim(COALESCE(_comment, '')), 1000), ''))
  ON CONFLICT (user_id) DO UPDATE
    SET stars = EXCLUDED.stars, comment = EXCLUDED.comment, updated_at = now();
END;
$$;
REVOKE EXECUTE ON FUNCTION public.rate_app(integer, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.rate_app(integer, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_my_app_rating()
RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT stars FROM public.app_feedback WHERE user_id = auth.uid();
$$;
REVOKE EXECUTE ON FUNCTION public.get_my_app_rating() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_my_app_rating() TO authenticated;

-- Admin: average app rating and the latest comments
CREATE OR REPLACE FUNCTION public.admin_app_feedback()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Admins only'; END IF;
  RETURN jsonb_build_object(
    'average', (SELECT round(avg(stars)::numeric, 1) FROM public.app_feedback),
    'total',   (SELECT count(*) FROM public.app_feedback),
    'latest',  COALESCE((SELECT jsonb_agg(x) FROM (
                 SELECT f.stars, f.comment, f.updated_at, COALESCE(p.full_name, 'Unknown') AS name
                 FROM public.app_feedback f
                 LEFT JOIN public.profiles p ON p.user_id = f.user_id
                 ORDER BY f.updated_at DESC LIMIT 10) x), '[]'::jsonb)
  );
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_app_feedback() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_app_feedback() TO authenticated;


-- ---------------------------------------------------------------------
-- 4. Close my account
--    Not allowed while parked, while a car is parked at your space, or
--    while a payment is still due. Otherwise: cancels open bookings,
--    hides your spaces, removes personal details, and stops logins.
--    Finished bookings stay (anonymised) so the other person's history
--    and the turnover numbers stay correct.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.close_my_account()
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _uid uuid := auth.uid(); _login_removed boolean := true;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'Please log in'; END IF;
  IF EXISTS (SELECT 1 FROM public.founders WHERE user_id = _uid) THEN
    RAISE EXCEPTION 'The founder account can''t be closed from the app';
  END IF;

  IF EXISTS (SELECT 1 FROM public.bookings WHERE user_id = _uid AND status = 'active') THEN
    RAISE EXCEPTION 'You''re still parked. Finish parking first, then close your account.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.bookings b JOIN public.parking_spaces s ON s.id = b.parking_space_id
             WHERE s.owner_id = _uid AND b.status = 'active') THEN
    RAISE EXCEPTION 'A car is parked at your space. Finish that parking first.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.bookings WHERE user_id = _uid AND status = 'completed'
             AND paid_at IS NULL AND total_amount > 0) THEN
    RAISE EXCEPTION 'You have a parking payment due. Pay the space partner first.';
  END IF;

  -- Cancel open bookings, both as car partner and at your spaces
  UPDATE public.bookings SET status = 'cancelled'
  WHERE status IN ('pending', 'confirmed')
    AND (user_id = _uid OR parking_space_id IN (SELECT id FROM public.parking_spaces WHERE owner_id = _uid));

  -- Hide your spaces
  UPDATE public.parking_spaces SET is_available = false, status = 'suspended', owner_phone = NULL
  WHERE owner_id = _uid;

  -- Remove personal details and block the profile
  UPDATE public.profiles
  SET full_name = 'Closed account', phone = NULL, phone_verified = false, avatar_url = NULL,
      govt_id_number = NULL, govt_id_type = NULL, govt_id_verified = false,
      is_blocked = true, blocked_at = now(), blocked_reason = 'Closed by user', closed_at = now()
  WHERE user_id = _uid;

  DELETE FROM public.notifications WHERE user_id = _uid;
  DELETE FROM public.app_feedback WHERE user_id = _uid;

  -- Stop logins and free the email for a future sign-up
  BEGIN
    UPDATE auth.users
    SET email = 'closed-' || _uid || '@deleted.invalid',
        phone = NULL,
        raw_user_meta_data = '{}'::jsonb,
        banned_until = 'infinity'
    WHERE id = _uid;
    DELETE FROM auth.identities WHERE user_id = _uid;
    DELETE FROM auth.sessions WHERE user_id = _uid;
  EXCEPTION WHEN others THEN
    _login_removed := false;
    RAISE NOTICE 'Login could not be removed automatically: %', SQLERRM;
  END;

  RETURN CASE WHEN _login_removed THEN 'closed' ELSE 'closed_login_kept' END;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.close_my_account() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.close_my_account() TO authenticated;


-- ---------------------------------------------------------------------
-- 5. Check
-- ---------------------------------------------------------------------
SELECT routine_name AS ready
FROM information_schema.routines
WHERE routine_schema = 'public'
  AND routine_name IN ('rate_booking', 'rate_app', 'close_my_account', 'admin_app_feedback')
ORDER BY 1;
