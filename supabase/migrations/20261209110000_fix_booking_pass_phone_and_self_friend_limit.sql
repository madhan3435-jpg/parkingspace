-- Keep booking-pass contact details consistent with the existing customer-privacy rules.
-- Also allow one self booking and one friend/family booking in either order.
CREATE OR REPLACE FUNCTION public.get_booking_pass(_booking_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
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
    'id', _b.id,
    'booking_type', _b.booking_type,
    'status', _b.status,
    'vehicle_type', COALESCE(_b.vehicle_type, 'car'),
    'vehicle_number', _b.vehicle_number,
    'for_self', _b.for_self,
    'driver_name', _b.driver_name,
    'start_time', _b.start_time,
    'end_time', _b.end_time,
    'checked_in_at', _b.checked_in_at,
    'checked_out_at', _b.checked_out_at,
    'paid_at', _b.paid_at,
    'total_amount', _b.total_amount,
    'hourly_total', _b.hourly_total,
    'fee_percent', _b.fee_percent,
    'is_free', _b.is_free,
    'created_at', _b.created_at,
    'space_name', _s.name,
    'address', _s.address,
    'latitude', _s.latitude,
    'longitude', _s.longitude,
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

CREATE OR REPLACE FUNCTION public.check_new_booking_rules(
  _user_id uuid,
  _booking_type text,
  _vehicle_type text,
  _vehicle_number text,
  _for_self boolean,
  _driver_name text,
  _driver_phone text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  _label text := CASE _vehicle_type WHEN 'bike' THEN 'bike' ELSE 'car' END;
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
    IF COALESCE(_driver_phone, '') !~ '^\\+91[6-9][0-9]{9}$' THEN
      RAISE EXCEPTION 'Enter a valid 10-digit mobile number for the person who will park';
    END IF;
  END IF;

  -- Serialize requests from this account so concurrent attempts cannot bypass limits.
  PERFORM pg_advisory_xact_lock(hashtextextended(_user_id::text, 0));

  -- Allow one open booking for self and one for a friend/family member,
  -- regardless of which one was created first.
  IF EXISTS (
    SELECT 1
    FROM public.bookings
    WHERE user_id = _user_id
      AND status IN ('pending', 'confirmed', 'active')
      AND COALESCE(for_self, true) = COALESCE(_for_self, true)
  ) THEN
    RAISE EXCEPTION 'You already have an open booking of this type. Finish or cancel it before requesting another.';
  END IF;

  -- Keep same-vehicle protection across all accounts and booking types.
  IF EXISTS (
    SELECT 1
    FROM public.bookings
    WHERE vehicle_number = _vehicle_number
      AND status IN ('pending', 'confirmed', 'active')
  ) THEN
    RAISE EXCEPTION 'This vehicle (%) already has an open booking or pass', _vehicle_number;
  END IF;
END;
$function$;
