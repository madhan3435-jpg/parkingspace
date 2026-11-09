-- =====================================================================
-- TheParkingSpace — web push notifications via OneSignal
-- Run AFTER 20261109160000_ratings_feedback_close_account.sql.
-- Safe to run more than once.
--
-- The OneSignal REST API key is NOT in this file. Store it once in the
-- Supabase Vault (see the separate "save key" step), so it never ends up
-- in GitHub.
--
-- Sends a push when the app creates these notifications:
--   new_booking            → space partner  "New booking request"   → /owner/dashboard
--   booking_confirmed      → car partner    "Booking confirmed"     → /bookings
--   booking_rejected       → car partner    "Booking cancelled"     → /bookings
--   booking_status_update  → space partner, only for cancellations  → /owner/dashboard
-- Nobody gets a push for something they did themselves.
-- =====================================================================

CREATE EXTENSION IF NOT EXISTS pg_net;

-- Send one push to one person (by their account id). Never raises:
-- a failed push must not stop a booking from being saved.
CREATE OR REPLACE FUNCTION public.push_send(_user_id uuid, _title text, _message text, _path text DEFAULT '/')
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _key text;
BEGIN
  SELECT decrypted_secret INTO _key
  FROM vault.decrypted_secrets
  WHERE name = 'onesignal_rest_api_key'
  LIMIT 1;

  IF _key IS NULL OR _key = '' THEN
    RETURN;  -- key not saved yet: skip quietly
  END IF;

  PERFORM net.http_post(
    url     := 'https://api.onesignal.com/notifications?c=push',
    body    := jsonb_build_object(
                 'app_id', 'b9ef9351-1682-4f02-9dff-7cb655007d73',
                 'target_channel', 'push',
                 'include_aliases', jsonb_build_object('external_id', jsonb_build_array(_user_id::text)),
                 'headings', jsonb_build_object('en', left(_title, 100)),
                 'contents', jsonb_build_object('en', left(_message, 300)),
                 'url', 'https://www.theparkingspace.in' || COALESCE(_path, '/')
               ),
    headers := jsonb_build_object(
                 'Content-Type', 'application/json',
                 'Authorization', 'Key ' || _key
               )
  );
EXCEPTION WHEN others THEN
  RAISE NOTICE 'Push not sent: %', SQLERRM;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.push_send(uuid, text, text, text) FROM public, anon, authenticated;

-- When the app writes a notification, also send it as a push
CREATE OR REPLACE FUNCTION public.push_on_notification()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _path text;
BEGIN
  -- Don't notify people about their own actions
  IF auth.uid() IS NOT NULL AND auth.uid() = NEW.user_id THEN
    RETURN NEW;
  END IF;

  _path := CASE NEW.type
    WHEN 'new_booking'       THEN '/owner/dashboard'
    WHEN 'booking_confirmed' THEN '/bookings'
    WHEN 'booking_rejected'  THEN '/bookings'
    WHEN 'booking_status_update' THEN
      CASE WHEN NEW.title ILIKE '%cancel%' THEN '/owner/dashboard' END
  END;

  IF _path IS NOT NULL THEN
    PERFORM public.push_send(NEW.user_id, NEW.title, NEW.message, _path);
  END IF;
  RETURN NEW;
EXCEPTION WHEN others THEN
  RETURN NEW;  -- never block the notification itself
END;
$$;
REVOKE EXECUTE ON FUNCTION public.push_on_notification() FROM public, anon, authenticated;

DROP TRIGGER IF EXISTS push_on_notification ON public.notifications;
CREATE TRIGGER push_on_notification
  AFTER INSERT ON public.notifications
  FOR EACH ROW EXECUTE FUNCTION public.push_on_notification();

-- Check: "Key saved" means pushes will be sent
SELECT CASE WHEN EXISTS (SELECT 1 FROM vault.decrypted_secrets WHERE name = 'onesignal_rest_api_key')
            THEN 'Push ready: key saved'
            ELSE 'Push installed, but the OneSignal key is not saved yet' END AS result;
