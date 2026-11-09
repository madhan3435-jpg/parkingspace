-- =====================================================================
-- TheParkingSpace — bill parking in 30-minute blocks (minimum 30 min)
-- Run AFTER 20261109120000_otp_checkin_checkout.sql
-- Safe to run more than once. Run the whole file in Supabase SQL Editor.
--
--   Parked 10 min   → charged 30 min  (half the hourly price)
--   Parked 31 min   → charged 1 hour
--   Parked 1h 10m   → charged 1h 30m
--   Parked 2h 00m   → charged 2 hours
-- =====================================================================

ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS billed_minutes integer;

-- Check-out: clock stops, charge = 30-minute blocks × half the hourly price + platform fee
CREATE OR REPLACE FUNCTION public.owner_check_out(_booking_id uuid, _code text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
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
$$;
REVOKE EXECUTE ON FUNCTION public.owner_check_out(uuid, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.owner_check_out(uuid, text) TO authenticated;


-- Booking guard: billed_minutes can't be changed from the app either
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
    IF OLD.status = 'active' THEN
      RAISE EXCEPTION 'The driver is parked. Enter the leaving code to finish.';
    END IF;
    IF NEW.status = 'confirmed' THEN
      IF NOT _is_owner THEN RAISE EXCEPTION 'Only the parking owner can confirm a booking'; END IF;
      IF OLD.status <> 'pending' THEN RAISE EXCEPTION 'This booking is already %', OLD.status; END IF;
    ELSIF NEW.status IN ('active', 'completed') THEN
      RAISE EXCEPTION 'Enter the driver''s code to %',
        CASE NEW.status WHEN 'active' THEN 'start parking' ELSE 'finish parking' END;
    END IF;
    -- NEW.status = 'cancelled' from pending/confirmed: allowed for owner and driver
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
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.guard_booking_changes() FROM public, anon, authenticated;



-- Check: should show billed_minutes
SELECT column_name, data_type FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'bookings' AND column_name = 'billed_minutes';
