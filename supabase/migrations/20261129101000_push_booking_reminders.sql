-- Deliver expiry and time reminders through the existing OneSignal notification hook.
CREATE OR REPLACE FUNCTION public.push_on_notification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _path text;
BEGIN
  IF auth.uid() IS NOT NULL AND auth.uid() = NEW.user_id THEN
    RETURN NEW;
  END IF;

  _path := CASE NEW.type
    WHEN 'new_booking' THEN '/owner/dashboard'
    WHEN 'booking_confirmed' THEN '/bookings'
    WHEN 'booking_rejected' THEN '/bookings'
    WHEN 'booking_expired' THEN '/bookings'
    WHEN 'booking_start_reminder' THEN '/bookings'
    WHEN 'booking_end_reminder' THEN '/bookings'
    WHEN 'booking_start_reminder_provider' THEN '/owner/dashboard'
    WHEN 'booking_end_reminder_provider' THEN '/owner/dashboard'
    WHEN 'booking_status_update' THEN
      CASE
        WHEN EXISTS (
          SELECT 1
          FROM public.bookings b
          JOIN public.parking_spaces ps ON ps.id = b.parking_space_id
          WHERE b.id::text = NEW.data->>'booking_id'
            AND ps.owner_id = NEW.user_id
        ) THEN '/owner/dashboard'
        ELSE '/bookings'
      END
  END;

  IF _path IS NOT NULL THEN
    PERFORM public.push_send(NEW.user_id, NEW.title, NEW.message, _path);
  END IF;
  RETURN NEW;
EXCEPTION WHEN others THEN
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.push_on_notification() FROM public, anon, authenticated;
