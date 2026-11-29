-- Ratings are available only after a booking is completed.
CREATE OR REPLACE FUNCTION public.rate_booking(
  _booking_id uuid,
  _stars integer,
  _comment text DEFAULT NULL
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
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
$$;

REVOKE EXECUTE ON FUNCTION public.rate_booking(uuid, integer, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.rate_booking(uuid, integer, text) TO authenticated;
