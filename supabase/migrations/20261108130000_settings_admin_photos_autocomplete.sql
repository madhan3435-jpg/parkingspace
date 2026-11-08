-- =====================================================================
-- TheParkingSpace — settings, admin stats, photos, auto-complete
-- Run AFTER 20261108120000_profile_phone_listing_rules_booking_guard.sql
-- Safe to run more than once. Run the whole file in Supabase SQL Editor.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. app_settings: readable by everyone, editable by admins only
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.app_settings (
  key        text PRIMARY KEY,
  value      jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL
);

ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can read app settings" ON public.app_settings;
CREATE POLICY "Anyone can read app settings"
  ON public.app_settings FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Admins can insert app settings" ON public.app_settings;
CREATE POLICY "Admins can insert app settings"
  ON public.app_settings FOR INSERT
  TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Admins can update app settings" ON public.app_settings;
CREATE POLICY "Admins can update app settings"
  ON public.app_settings FOR UPDATE
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

GRANT SELECT ON public.app_settings TO anon, authenticated;
GRANT INSERT, UPDATE ON public.app_settings TO authenticated;

-- Defaults (existing values are kept if you run this again)
INSERT INTO public.app_settings (key, value) VALUES
  ('commission',      '{"percent": 0}'),
  ('auto_approve',    '{"listings": true}'),
  ('required_fields', '{
      "profile_phone": true,
      "listing_phone": true,
      "listing_address": true,
      "listing_title": false,
      "listing_description": false,
      "listing_photo": false,
      "listing_hours": false
  }')
ON CONFLICT (key) DO NOTHING;

CREATE OR REPLACE FUNCTION public.touch_app_settings()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  NEW.updated_at := now();
  NEW.updated_by := auth.uid();
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.touch_app_settings() FROM public, anon, authenticated;
DROP TRIGGER IF EXISTS touch_app_settings ON public.app_settings;
CREATE TRIGGER touch_app_settings BEFORE INSERT OR UPDATE ON public.app_settings
  FOR EACH ROW EXECUTE FUNCTION public.touch_app_settings();

-- Small helpers used by the triggers below
CREATE OR REPLACE FUNCTION public.setting_flag(_key text, _field text, _default boolean)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE((SELECT (value->>_field)::boolean FROM public.app_settings WHERE key = _key), _default);
$$;
GRANT EXECUTE ON FUNCTION public.setting_flag(text, text, boolean) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.commission_percent()
RETURNS numeric LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT LEAST(GREATEST(COALESCE((SELECT (value->>'percent')::numeric FROM public.app_settings WHERE key = 'commission'), 0), 0), 50);
$$;
GRANT EXECUTE ON FUNCTION public.commission_percent() TO anon, authenticated;


-- ---------------------------------------------------------------------
-- 2. Auto-approve listings follows the admin setting
--    (replaces the earlier zz_auto_approve_parking_space trigger)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.auto_approve_listing()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF public.has_role(auth.uid(), 'admin') THEN
    RETURN NEW;                       -- admins choose the status themselves
  END IF;
  NEW.status := CASE WHEN public.setting_flag('auto_approve', 'listings', true)
                     THEN 'approved'::parking_space_status
                     ELSE 'pending'::parking_space_status END;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.auto_approve_listing() FROM public, anon, authenticated;

DROP TRIGGER IF EXISTS zz_auto_approve_parking_space ON public.parking_spaces;
CREATE TRIGGER zz_auto_approve_parking_space
  BEFORE INSERT ON public.parking_spaces
  FOR EACH ROW EXECUTE FUNCTION public.auto_approve_listing();


-- ---------------------------------------------------------------------
-- 3. Mandatory listing fields follow the admin setting
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.require_listing_contact()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF public.has_role(auth.uid(), 'admin') THEN
    RETURN NEW;
  END IF;

  -- A phone, if given, must always be valid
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
$$;
REVOKE EXECUTE ON FUNCTION public.require_listing_contact() FROM public, anon, authenticated;


-- Profile phone required follows the admin setting
CREATE OR REPLACE FUNCTION public.guard_profile_update()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF current_user NOT IN ('authenticated', 'anon')
     OR public.has_role(auth.uid(), 'admin') THEN
    RETURN NEW;
  END IF;

  NEW.email := OLD.email;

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

  NEW.is_blocked     := OLD.is_blocked;
  NEW.blocked_at     := OLD.blocked_at;
  NEW.blocked_reason := OLD.blocked_reason;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.guard_profile_update() FROM public, anon, authenticated;


-- ---------------------------------------------------------------------
-- 4. Booking function now applies the platform commission
--    (fee = commission % of the booking amount, added to the driver's total)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_booking(
  _parking_space_id uuid,
  _hours integer,
  _vehicle_type text DEFAULT 'car',
  _vehicle_count integer DEFAULT 1,
  _start_time timestamptz DEFAULT now()
)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  _user_id uuid; _rate numeric; _amount numeric; _platform_fee numeric;
  _total_amount numeric; _end_time timestamptz; _booking_id uuid; _space RECORD;
BEGIN
  _user_id := auth.uid();
  IF _user_id IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF EXISTS (SELECT 1 FROM public.profiles WHERE user_id = _user_id AND is_blocked) THEN
    RAISE EXCEPTION 'Your account is blocked. Please contact support.';
  END IF;
  IF _hours < 1 OR _hours > 24 THEN RAISE EXCEPTION 'Hours must be between 1 and 24'; END IF;
  IF _vehicle_count < 1 OR _vehicle_count > 5 THEN RAISE EXCEPTION 'Vehicle count must be between 1 and 5'; END IF;
  IF _vehicle_type NOT IN ('car', 'bike') THEN RAISE EXCEPTION 'Invalid vehicle type'; END IF;
  IF _start_time < now() - interval '15 minutes' THEN RAISE EXCEPTION 'Start time is in the past'; END IF;
  IF _start_time > now() + interval '60 days' THEN RAISE EXCEPTION 'You can book up to 60 days ahead'; END IF;

  SELECT * INTO _space FROM public.parking_spaces
  WHERE id = _parking_space_id AND status = 'approved' AND is_available = true
  FOR UPDATE;
  IF _space IS NULL THEN RAISE EXCEPTION 'Parking space not found or unavailable'; END IF;
  IF _space.owner_id = _user_id THEN RAISE EXCEPTION 'You cannot book your own parking space'; END IF;
  IF _space.available_slots < _vehicle_count THEN
    RAISE EXCEPTION 'Not enough free slots left. Only % available.', GREATEST(_space.available_slots, 0);
  END IF;

  CASE _vehicle_type
    WHEN 'car'  THEN _rate := COALESCE(NULLIF(_space.car_rate, 0), _space.hourly_rate);
    WHEN 'bike' THEN _rate := COALESCE(NULLIF(_space.bike_rate, 0), round(_space.hourly_rate * 0.4));
  END CASE;

  _amount       := _vehicle_count * _rate * _hours;
  _platform_fee := round(_amount * public.commission_percent() / 100, 2);
  _total_amount := _amount + _platform_fee;
  _end_time     := _start_time + (_hours * interval '1 hour');

  INSERT INTO public.bookings (user_id, parking_space_id, start_time, end_time, hours, amount, platform_fee, total_amount, status, vehicle_count)
  VALUES (_user_id, _parking_space_id, _start_time, _end_time, _hours, _amount, _platform_fee, _total_amount, 'pending', _vehicle_count)
  RETURNING id INTO _booking_id;

  UPDATE public.parking_spaces SET available_slots = available_slots - _vehicle_count WHERE id = _parking_space_id;
  RETURN _booking_id;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.create_booking(uuid, integer, text, integer, timestamptz) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.create_booking(uuid, integer, text, integer, timestamptz) TO authenticated;


-- ---------------------------------------------------------------------
-- 5. Finish old bookings automatically so slots come back
--    confirmed/active past end time  -> completed
--    pending past start time (owner never answered) -> cancelled
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.finish_expired_bookings()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _n integer := 0; _m integer := 0;
BEGIN
  UPDATE public.bookings SET status = 'completed'
  WHERE status IN ('confirmed', 'active') AND end_time < now();
  GET DIAGNOSTICS _n = ROW_COUNT;

  UPDATE public.bookings SET status = 'cancelled'
  WHERE status = 'pending' AND start_time < now() - interval '30 minutes';
  GET DIAGNOSTICS _m = ROW_COUNT;

  RETURN _n + _m;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.finish_expired_bookings() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.finish_expired_bookings() TO authenticated;
-- (safe for anyone to call: it only finishes bookings whose time has passed)

-- Booking guard: same rules as before, but trusted server functions
-- (like finish_expired_bookings) may update bookings.
CREATE OR REPLACE FUNCTION public.guard_booking_changes()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  _is_admin boolean := public.has_role(auth.uid(), 'admin');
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

  -- UPDATE from a trusted server function (SECURITY DEFINER)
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
    IF NOT _is_owner AND NEW.status <> 'cancelled' THEN
      RAISE EXCEPTION 'Only the parking owner can % a booking',
        CASE NEW.status WHEN 'confirmed' THEN 'confirm' ELSE 'change the status of' END;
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
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.guard_booking_changes() FROM public, anon, authenticated;

-- Run it every 10 minutes with pg_cron (built into Supabase)
DO $$
BEGIN
  CREATE EXTENSION IF NOT EXISTS pg_cron;
  PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'finish-expired-bookings';
  PERFORM cron.schedule('finish-expired-bookings', '*/10 * * * *', 'SELECT public.finish_expired_bookings();');
  RAISE NOTICE 'Scheduled finish-expired-bookings every 10 minutes';
EXCEPTION WHEN others THEN
  RAISE NOTICE 'pg_cron not available (%). The app will still tidy bookings when pages load.', SQLERRM;
END $$;


-- ---------------------------------------------------------------------
-- 6. Owners can see who booked them (name always; phone/email once confirmed)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_my_booking_drivers()
RETURNS TABLE (user_id uuid, full_name text, phone text, email text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.user_id,
         p.full_name,
         CASE WHEN bool_or(b.status IN ('confirmed','active','completed')) THEN p.phone END,
         CASE WHEN bool_or(b.status IN ('confirmed','active','completed')) THEN p.email END
  FROM public.bookings b
  JOIN public.parking_spaces ps ON ps.id = b.parking_space_id AND ps.owner_id = auth.uid()
  JOIN public.profiles p ON p.user_id = b.user_id
  GROUP BY p.user_id, p.full_name, p.phone, p.email;
$$;
REVOKE EXECUTE ON FUNCTION public.get_my_booking_drivers() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_my_booking_drivers() TO authenticated;

-- Drivers can see the owner phone once confirmed (also after completion)
CREATE OR REPLACE FUNCTION public.get_owner_phone(_parking_space_id uuid)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT ps.owner_phone
  FROM public.parking_spaces ps
  WHERE ps.id = _parking_space_id
    AND (
      ps.owner_id = auth.uid()
      OR public.has_role(auth.uid(), 'admin')
      OR EXISTS (
        SELECT 1 FROM public.bookings b
        WHERE b.parking_space_id = ps.id
          AND b.user_id = auth.uid()
          AND b.status IN ('confirmed', 'active')
      )
    );
$$;
REVOKE EXECUTE ON FUNCTION public.get_owner_phone(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_owner_phone(uuid) TO authenticated;


-- ---------------------------------------------------------------------
-- 7. Admin dashboard numbers for any date range
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_stats(_from timestamptz DEFAULT NULL, _to timestamptz DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _f timestamptz := COALESCE(_from, '-infinity'::timestamptz);
  _t timestamptz := COALESCE(_to,   'infinity'::timestamptz);
  _result jsonb;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Admins only';
  END IF;

  SELECT jsonb_build_object(
    'bookings', (SELECT jsonb_build_object(
        'total',     count(*),
        'pending',   count(*) FILTER (WHERE status = 'pending'),
        'confirmed', count(*) FILTER (WHERE status IN ('confirmed','active')),
        'completed', count(*) FILTER (WHERE status = 'completed'),
        'cancelled', count(*) FILTER (WHERE status = 'cancelled'),
        'revenue',          COALESCE(sum(total_amount) FILTER (WHERE status IN ('confirmed','active','completed')), 0),
        'owner_earnings',   COALESCE(sum(amount)       FILTER (WHERE status IN ('confirmed','active','completed')), 0),
        'platform_earnings',COALESCE(sum(platform_fee) FILTER (WHERE status IN ('confirmed','active','completed')), 0)
      ) FROM public.bookings WHERE created_at >= _f AND created_at < _t),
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
          'revenue', COALESCE(sum(total_amount) FILTER (WHERE status IN ('confirmed','active','completed')), 0),
          'platform', COALESCE(sum(platform_fee) FILTER (WHERE status IN ('confirmed','active','completed')), 0)
        ) AS d
        FROM public.bookings
        WHERE created_at >= GREATEST(_f, now() - interval '400 days') AND created_at < _t
        GROUP BY date_trunc('day', created_at AT TIME ZONE 'Asia/Kolkata')
      ) x), '[]'::jsonb),
    'top_spaces', COALESCE((SELECT jsonb_agg(t) FROM (
        SELECT ps.name, ps.address, count(b.*) AS bookings,
               COALESCE(sum(b.total_amount) FILTER (WHERE b.status IN ('confirmed','active','completed')), 0) AS revenue
        FROM public.bookings b JOIN public.parking_spaces ps ON ps.id = b.parking_space_id
        WHERE b.created_at >= _f AND b.created_at < _t
        GROUP BY ps.id, ps.name, ps.address
        ORDER BY revenue DESC, bookings DESC
        LIMIT 5
      ) t), '[]'::jsonb)
  ) INTO _result;

  RETURN _result;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_stats(timestamptz, timestamptz) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_stats(timestamptz, timestamptz) TO authenticated;


-- ---------------------------------------------------------------------
-- 8. Listing photos: public bucket, owners upload into their own folder
-- ---------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('parking-images', 'parking-images', true, 5242880,
        ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE
  SET public = true,
      file_size_limit = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Parking images are public" ON storage.objects;
CREATE POLICY "Parking images are public"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'parking-images');

DROP POLICY IF EXISTS "Users upload parking images to own folder" ON storage.objects;
CREATE POLICY "Users upload parking images to own folder"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'parking-images' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "Users update own parking images" ON storage.objects;
CREATE POLICY "Users update own parking images"
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'parking-images' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "Users delete own parking images" ON storage.objects;
CREATE POLICY "Users delete own parking images"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'parking-images' AND (storage.foldername(name))[1] = auth.uid()::text);


-- ---------------------------------------------------------------------
-- 9. Check
-- ---------------------------------------------------------------------
SELECT key, value FROM public.app_settings ORDER BY key;
