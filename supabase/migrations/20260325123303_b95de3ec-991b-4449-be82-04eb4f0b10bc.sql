
-- 1. Fix privilege escalation: restrict user_roles UPDATE to non-admin roles only
DROP POLICY IF EXISTS "Users can update own role" ON public.user_roles;
CREATE POLICY "Users can update own role"
ON public.user_roles FOR UPDATE
USING (auth.uid() = user_id)
WITH CHECK (role IN ('driver', 'owner'));

-- 2. Fix bookings UPDATE policy to prevent amount tampering
DROP POLICY IF EXISTS "Users can update own bookings" ON public.bookings;
CREATE POLICY "Users can update own bookings"
ON public.bookings FOR UPDATE
USING (auth.uid() = user_id OR has_role(auth.uid(), 'admin'))
WITH CHECK (
  has_role(auth.uid(), 'admin') OR (
    auth.uid() = user_id AND status IN ('pending', 'cancelled')
  )
);

-- 3. Create server-side booking creation function
CREATE OR REPLACE FUNCTION public.create_booking(
  _parking_space_id uuid,
  _hours integer,
  _vehicle_type text DEFAULT 'car',
  _vehicle_count integer DEFAULT 1,
  _start_time timestamptz DEFAULT now()
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  _user_id uuid;
  _rate numeric;
  _amount numeric;
  _platform_fee numeric := 0;
  _total_amount numeric;
  _end_time timestamptz;
  _booking_id uuid;
  _space RECORD;
BEGIN
  _user_id := auth.uid();
  IF _user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  -- Validate inputs
  IF _hours < 1 OR _hours > 24 THEN
    RAISE EXCEPTION 'Hours must be between 1 and 24';
  END IF;
  IF _vehicle_count < 1 OR _vehicle_count > 5 THEN
    RAISE EXCEPTION 'Vehicle count must be between 1 and 5';
  END IF;
  IF _vehicle_type NOT IN ('car', 'bike', 'heavy') THEN
    RAISE EXCEPTION 'Invalid vehicle type';
  END IF;

  -- Fetch space and calculate rate server-side
  SELECT * INTO _space FROM public.parking_spaces
  WHERE id = _parking_space_id AND status = 'approved' AND is_available = true;

  IF _space IS NULL THEN
    RAISE EXCEPTION 'Parking space not found or unavailable';
  END IF;

  -- Determine rate based on vehicle type
  CASE _vehicle_type
    WHEN 'car' THEN _rate := COALESCE(_space.car_rate, _space.hourly_rate);
    WHEN 'bike' THEN _rate := COALESCE(_space.bike_rate, round(_space.hourly_rate * 0.4));
    WHEN 'heavy' THEN _rate := COALESCE(_space.heavy_vehicle_rate, round(_space.hourly_rate * 2));
  END CASE;

  _amount := _vehicle_count * _rate * _hours;
  _total_amount := _amount + _platform_fee;
  _end_time := _start_time + (_hours * interval '1 hour');

  INSERT INTO public.bookings (
    user_id, parking_space_id, start_time, end_time,
    hours, amount, platform_fee, total_amount, status
  ) VALUES (
    _user_id, _parking_space_id, _start_time, _end_time,
    _hours, _amount, _platform_fee, _total_amount, 'pending'
  ) RETURNING id INTO _booking_id;

  RETURN _booking_id;
END;
$$;
