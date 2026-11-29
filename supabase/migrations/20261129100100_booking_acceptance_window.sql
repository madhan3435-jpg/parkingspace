-- Booking workflow: 15-minute response window and explicit Provider rejection.
-- This file runs after 20261129100000_booking_status_values.sql.
-- It does not alter booking amounts, platform fees, or payment handling.

ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS rejection_reason text;

CREATE OR REPLACE FUNCTION public.reject_booking_request(
  _booking_id uuid,
  _reason text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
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
    UPDATE public.bookings
    SET status = 'expired'
    WHERE id = _booking_id AND status = 'pending';
    RAISE EXCEPTION 'The 15-minute response window has ended';
  END IF;

  UPDATE public.bookings
  SET status = 'rejected',
      rejection_reason = NULLIF(left(trim(COALESCE(_reason, '')), 300), '')
  WHERE id = _booking_id AND status = 'pending';
END;
$$;

REVOKE EXECUTE ON FUNCTION public.reject_booking_request(uuid, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.reject_booking_request(uuid, text) TO authenticated;

-- Run independently of a user session. Requests expire 15 minutes after creation,
-- not relative to their requested start time.
CREATE OR REPLACE FUNCTION public.expire_unanswered_booking_requests()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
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
$$;

REVOKE EXECUTE ON FUNCTION public.expire_unanswered_booking_requests() FROM public, anon, authenticated;

-- Keep the existing booking-status notification trigger, but distinguish
-- confirmed, rejected, expired and cancelled outcomes for the Space Seeker.
CREATE OR REPLACE FUNCTION public.notify_user_on_booking_status_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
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
$$;

REVOKE EXECUTE ON FUNCTION public.notify_user_on_booking_status_change() FROM public, anon, authenticated;

-- Supabase projects normally have pg_cron enabled. Schedule idempotently;
-- if pg_cron is unavailable, the function remains callable by a later scheduler.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    IF NOT EXISTS (
      SELECT 1 FROM cron.job
      WHERE jobname = 'expire-unanswered-booking-requests-every-minute'
    ) THEN
      PERFORM cron.schedule(
        'expire-unanswered-booking-requests-every-minute',
        '* * * * *',
        'SELECT public.expire_unanswered_booking_requests();'
      );
    END IF;
  END IF;
EXCEPTION WHEN undefined_table OR undefined_function OR insufficient_privilege THEN
  RAISE NOTICE 'pg_cron scheduling unavailable; expiry function is installed but needs a scheduler.';
END $$;
