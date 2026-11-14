-- =====================================================================
-- Update 24: ratings shown everywhere, and rating during a monthly pass
-- Run AFTER 20261121120000_admin_spaces_places_photos.sql.
-- Safe to run more than once.
--
--   1. A monthly pass can be rated once it is running and paid, by both
--      sides. Before, both had to wait the full 30 days. A rating can be
--      given once per pass and corrected by giving it again.
--   2. The app can ask for the average rating of many spaces at once, to
--      show stars (or "No ratings yet") on every space.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. Rate a booking (works for both sides)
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

  IF NOT (_b.status = 'completed'
          OR (_b.booking_type = 'monthly' AND _b.status = 'active' AND _b.paid_at IS NOT NULL)) THEN
    IF _b.booking_type = 'monthly' THEN
      RAISE EXCEPTION 'You can rate once the pass is running and paid';
    END IF;
    RAISE EXCEPTION 'You can rate once the parking is finished';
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
$$;
REVOKE EXECUTE ON FUNCTION public.rate_booking(uuid, integer, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.rate_booking(uuid, integer, text) TO authenticated;


-- ---------------------------------------------------------------------
-- 2. Average rating of spaces (logged-in people only)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_space_ratings(_space_ids uuid[])
RETURNS TABLE (parking_space_id uuid, average numeric, total integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT r.parking_space_id, round(avg(r.rating)::numeric, 1), count(*)::int
  FROM public.reviews r
  WHERE r.parking_space_id = ANY(_space_ids)
  GROUP BY r.parking_space_id;
$$;
REVOKE EXECUTE ON FUNCTION public.get_space_ratings(uuid[]) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_space_ratings(uuid[]) TO authenticated;


-- ---------------------------------------------------------------------
-- Result row
-- ---------------------------------------------------------------------
SELECT
  'Update 24 installed' AS status,
  (SELECT count(*) FROM public.reviews) AS space_ratings,
  (SELECT count(*) FROM public.car_partner_ratings) AS car_partner_ratings,
  (SELECT count(*) FROM public.bookings
     WHERE booking_type = 'monthly' AND status = 'active' AND paid_at IS NOT NULL) AS passes_that_can_be_rated_now;
