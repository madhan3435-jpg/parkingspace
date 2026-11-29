-- Global scheduled booking maintenance and start/end reminders.
-- Hourly auto-completion mirrors the existing owner_check_out billing formula.
ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS start_reminder_sent_at timestamptz,
  ADD COLUMN IF NOT EXISTS end_reminder_sent_at timestamptz;

-- This function is called by pg_cron without an authenticated user session.
-- It therefore performs only deterministic system transitions, not user actions.
CREATE OR REPLACE FUNCTION public.finish_expired_bookings()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _count integer := 0;
  _changed integer := 0;
BEGIN
  UPDATE public.bookings
  SET status = 'expired'
  WHERE status = 'pending'
    AND created_at <= now() - interval '15 minutes';
  GET DIAGNOSTICS _changed = ROW_COUNT;
  _count := _count + _changed;

  -- Confirmed hourly bookings that passed their entire window without check-in
  -- are cancelled; a parked booking is completed at its booked end time.
  UPDATE public.bookings
  SET status = 'cancelled'
  WHERE booking_type = 'hourly'
    AND status = 'confirmed'
    AND checked_in_at IS NULL
    AND end_time < now();
  GET DIAGNOSTICS _changed = ROW_COUNT;
  _count := _count + _changed;

  -- Hourly bookings must use the same 30-minute billing calculation as
  -- owner_check_out(), evaluated at the booked end_time. Never mark an
  -- hourly booking complete while leaving its amount/fee totals stale.
  UPDATE public.bookings b
  SET status = 'completed',
      checked_out_at = b.end_time,
      billed_minutes = GREATEST(
        1,
        ceil(extract(epoch FROM (b.end_time - COALESCE(b.checked_in_at, b.end_time))) / 1800)
      )::int * 30,
      hours = ceil(
        (GREATEST(
          1,
          ceil(extract(epoch FROM (b.end_time - COALESCE(b.checked_in_at, b.end_time))) / 1800)
        )::int * 30) / 60.0
      )::int,
      amount = CASE
        WHEN b.is_free THEN 0
        ELSE round(
          COALESCE(b.hourly_total, b.amount / NULLIF(b.hours, 0), 0)
          * (GREATEST(
              1,
              ceil(extract(epoch FROM (b.end_time - COALESCE(b.checked_in_at, b.end_time))) / 1800)
            )::int * 30) / 60.0,
          2
        )
      END,
      platform_fee = CASE
        WHEN b.is_free THEN 0
        ELSE round(
          COALESCE(b.hourly_total, b.amount / NULLIF(b.hours, 0), 0)
          * (GREATEST(
              1,
              ceil(extract(epoch FROM (b.end_time - COALESCE(b.checked_in_at, b.end_time))) / 1800)
            )::int * 30) / 60.0
          * b.fee_percent / 100,
          2
        )
      END,
      total_amount = CASE
        WHEN b.is_free THEN 0
        ELSE
          round(
            COALESCE(b.hourly_total, b.amount / NULLIF(b.hours, 0), 0)
            * (GREATEST(
                1,
                ceil(extract(epoch FROM (b.end_time - COALESCE(b.checked_in_at, b.end_time))) / 1800)
              )::int * 30) / 60.0,
            2
          )
          + round(
            round(
              COALESCE(b.hourly_total, b.amount / NULLIF(b.hours, 0), 0)
              * (GREATEST(
                  1,
                  ceil(extract(epoch FROM (b.end_time - COALESCE(b.checked_in_at, b.end_time))) / 1800)
                )::int * 30) / 60.0,
              2
            ) * b.fee_percent / 100,
            2
          )
      END,
      paid_at = CASE WHEN b.is_free THEN now() ELSE NULL END
  WHERE b.booking_type = 'hourly'
    AND b.status = 'active'
    AND b.end_time < now();
  GET DIAGNOSTICS _changed = ROW_COUNT;
  _count := _count + _changed;

  -- Monthly passes are prepaid; complete them at their fixed end_time without
  -- changing the amount or platform fee already recorded.
  UPDATE public.bookings
  SET status = 'completed',
      checked_out_at = COALESCE(checked_out_at, end_time)
  WHERE booking_type = 'monthly'
    AND status = 'active'
    AND end_time < now();
  GET DIAGNOSTICS _changed = ROW_COUNT;
  _count := _count + _changed;

  -- Keep the existing monthly no-show policy.
  UPDATE public.bookings
  SET status = 'cancelled'
  WHERE booking_type = 'monthly'
    AND status = 'confirmed'
    AND checked_in_at IS NULL
    AND start_time < now() - interval '2 days';
  GET DIAGNOSTICS _changed = ROW_COUNT;
  _count := _count + _changed;

  UPDATE public.booking_extensions e
  SET status = 'expired',
      decided_at = now()
  FROM public.bookings b
  WHERE b.id = e.booking_id
    AND e.status = 'pending'
    AND b.status IN ('completed', 'cancelled', 'rejected', 'expired');

  RETURN _count;
END;
$$;

-- Global cleanup is a scheduler-only system routine. Do not expose it to app users.
REVOKE EXECUTE ON FUNCTION public.finish_expired_bookings() FROM public, anon, authenticated;

-- Send one in-app notification to each party 30 minutes before start/end.
-- Sent timestamps make this safe to run every minute without duplicates.
CREATE OR REPLACE FUNCTION public.send_booking_time_reminders()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _b public.bookings%ROWTYPE;
  _space_name text;
  _owner_id uuid;
  _sent integer := 0;
BEGIN
  FOR _b IN
    UPDATE public.bookings
    SET start_reminder_sent_at = now()
    WHERE status = 'confirmed'
      AND start_time > now()
      AND start_time <= now() + interval '30 minutes'
      AND start_reminder_sent_at IS NULL
    RETURNING *
  LOOP
    SELECT ps.name, ps.owner_id INTO _space_name, _owner_id
    FROM public.parking_spaces ps WHERE ps.id = _b.parking_space_id;

    INSERT INTO public.notifications (user_id, type, title, message, data)
    VALUES
      (_b.user_id, 'booking_start_reminder', 'Booking starts soon',
       'Your parking booking at ' || COALESCE(_space_name, 'your selected space') || ' starts within 30 minutes.',
       jsonb_build_object('booking_id', _b.id, 'parking_space_id', _b.parking_space_id)),
      (_owner_id, 'booking_start_reminder_provider', 'Booking starts soon',
       'A booking at ' || COALESCE(_space_name, 'your space') || ' starts within 30 minutes.',
       jsonb_build_object('booking_id', _b.id, 'parking_space_id', _b.parking_space_id));
    _sent := _sent + 2;
  END LOOP;

  FOR _b IN
    UPDATE public.bookings
    SET end_reminder_sent_at = now()
    WHERE status = 'active'
      AND end_time > now()
      AND end_time <= now() + interval '30 minutes'
      AND end_reminder_sent_at IS NULL
    RETURNING *
  LOOP
    SELECT ps.name, ps.owner_id INTO _space_name, _owner_id
    FROM public.parking_spaces ps WHERE ps.id = _b.parking_space_id;

    INSERT INTO public.notifications (user_id, type, title, message, data)
    VALUES
      (_b.user_id, 'booking_end_reminder', 'Parking time ends soon',
       'Your parking booking at ' || COALESCE(_space_name, 'the selected space') || ' ends within 30 minutes.',
       jsonb_build_object('booking_id', _b.id, 'parking_space_id', _b.parking_space_id)),
      (_owner_id, 'booking_end_reminder_provider', 'Parking time ends soon',
       'The booking at ' || COALESCE(_space_name, 'your space') || ' ends within 30 minutes.',
       jsonb_build_object('booking_id', _b.id, 'parking_space_id', _b.parking_space_id));
    _sent := _sent + 2;
  END LOOP;

  RETURN _sent;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.send_booking_time_reminders() FROM public, anon, authenticated;

-- Increase the existing maintenance cadence from 10 minutes to 1 minute.
DO $$
DECLARE
  _job_id bigint;
BEGIN
  -- Remove the earlier dedicated expiry job if this migration is replayed
  -- against a database that already installed the previous version.
  SELECT jobid INTO _job_id
  FROM cron.job
  WHERE jobname IN ('finish-expired-bookings', 'expire-unanswered-booking-requests-every-minute');
  WHILE _job_id IS NOT NULL LOOP
    PERFORM cron.unschedule(_job_id);
    SELECT jobid INTO _job_id
    FROM cron.job
    WHERE jobname IN ('finish-expired-bookings', 'expire-unanswered-booking-requests-every-minute');
  END LOOP;
  PERFORM cron.schedule(
    'finish-expired-bookings',
    '* * * * *',
    'SELECT public.finish_expired_bookings();'
  );

  IF NOT EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'booking-time-reminders') THEN
    PERFORM cron.schedule(
      'booking-time-reminders',
      '* * * * *',
      'SELECT public.send_booking_time_reminders();'
    );
  END IF;
EXCEPTION WHEN undefined_table OR undefined_function OR insufficient_privilege THEN
  RAISE NOTICE 'pg_cron scheduling unavailable; scheduled booking functions need an external scheduler.';
END $$;
