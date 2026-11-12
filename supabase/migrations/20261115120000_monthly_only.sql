-- =====================================================================
-- Update 15: monthly passes only
-- Run AFTER 20261114120000_space_partner_contact.sql. Safe to run more than once.
--
--   Hourly booking is switched OFF for everyone (not deleted).
--   Private spaces are booked with a monthly pass only:
--     - nobody can make a new hourly booking
--     - a new listing needs a price for 30 days
--     - an old Free listing becomes a normal (paid) listing when its
--       space partner sets a price for 30 days
--   Hourly bookings that already exist keep working until they finish.
--
--   To bring hourly booking back later: Admin -> Settings -> Hourly booking.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. The switch (kept as it is if you run this again)
-- ---------------------------------------------------------------------
INSERT INTO public.app_settings (key, value) VALUES
  ('booking_modes', '{"hourly": false}')
ON CONFLICT (key) DO NOTHING;

CREATE OR REPLACE FUNCTION public.hourly_enabled()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.setting_flag('booking_modes', 'hourly', false);
$$;
GRANT EXECUTE ON FUNCTION public.hourly_enabled() TO anon, authenticated;


-- ---------------------------------------------------------------------
-- 2. No new hourly bookings while the switch is off
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.block_hourly_bookings()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.booking_type = 'hourly' AND NOT public.hourly_enabled() THEN
    RAISE EXCEPTION 'Hourly booking is switched off. Please ask for a monthly pass.';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.block_hourly_bookings() FROM public, anon, authenticated;

DROP TRIGGER IF EXISTS aa_block_hourly_bookings ON public.bookings;
CREATE TRIGGER aa_block_hourly_bookings
  BEFORE INSERT ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.block_hourly_bookings();


-- ---------------------------------------------------------------------
-- 3. Listings: with hourly off, a new listing needs a price for 30 days.
--    With hourly on, the old rule applies (Free = Rs 0, Paid needs a price).
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.listing_price_rules()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NOT public.hourly_enabled() THEN
    IF TG_OP = 'INSERT' AND NOT public.has_role(auth.uid(), 'admin')
       AND (NOT COALESCE(NEW.monthly_enabled, false) OR COALESCE(NEW.monthly_price, 0) <= 0) THEN
      RAISE EXCEPTION 'Please set the price for 30 days';
    END IF;
    IF COALESCE(NEW.monthly_enabled, false) AND NEW.parking_type = 'free' THEN
      NEW.parking_type := 'paid';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.parking_type = 'free' THEN
    NEW.hourly_rate := 0;
    NEW.car_rate    := 0;
    NEW.bike_rate   := 0;
  ELSIF TG_OP = 'INSERT'
        AND NOT public.has_role(auth.uid(), 'admin')
        AND COALESCE(NEW.car_rate, 0) = 0
        AND COALESCE(NEW.bike_rate, 0) = 0
        AND COALESCE(NEW.hourly_rate, 0) = 0 THEN
    RAISE EXCEPTION 'Please set a price per hour, or choose Free';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.listing_price_rules() FROM public, anon, authenticated;

-- A monthly pass needs a price. With hourly off, a Free listing turns
-- into a normal listing when its monthly price is set.
CREATE OR REPLACE FUNCTION public.listing_monthly_rules()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.monthly_enabled THEN
    IF NEW.parking_type = 'free' THEN
      IF public.hourly_enabled() THEN
        RAISE EXCEPTION 'Monthly passes are for paid spaces';
      END IF;
      NEW.parking_type := 'paid';
    END IF;
    IF COALESCE(NEW.monthly_price, 0) <= 0 THEN
      RAISE EXCEPTION 'Please set the monthly price';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.listing_monthly_rules() FROM public, anon, authenticated;


-- ---------------------------------------------------------------------
-- Result row
-- ---------------------------------------------------------------------
SELECT
  'Update 15 installed' AS status,
  CASE WHEN public.hourly_enabled() THEN 'ON' ELSE 'OFF' END AS hourly_booking,
  (SELECT count(*) FROM public.parking_spaces
     WHERE status = 'approved' AND monthly_enabled AND monthly_price > 0) AS spaces_with_monthly_price,
  (SELECT count(*) FROM public.parking_spaces
     WHERE status = 'approved' AND NOT (monthly_enabled AND COALESCE(monthly_price, 0) > 0)) AS spaces_needing_monthly_price,
  (SELECT count(*) FROM public.bookings
     WHERE booking_type = 'hourly' AND status IN ('pending', 'confirmed', 'active')) AS open_hourly_bookings;
