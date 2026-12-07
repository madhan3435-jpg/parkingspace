-- Founder/admin messages have explicit warning and information notification types.
CREATE OR REPLACE FUNCTION public.admin_send_user_information(_user_id uuid, _message text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Admins only';
  END IF;
  IF _user_id IS NULL OR _user_id = auth.uid() THEN
    RAISE EXCEPTION 'Choose a valid recipient';
  END IF;
  IF NULLIF(trim(_message), '') IS NULL THEN
    RAISE EXCEPTION 'Message cannot be empty';
  END IF;
  PERFORM public.tell_user(
    _user_id, 'admin_information', 'A message from TheParkingSpace',
    left(trim(_message), 300), '/', '{}'::jsonb
  );
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_send_user_information(uuid, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_send_user_information(uuid, text) TO authenticated;

-- Existing warning records continue to be persisted in user_warnings.
-- Their notification title/type is explicitly identifiable by the client.
CREATE OR REPLACE FUNCTION public.notify_on_warning()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.tell_user(
    NEW.user_id, 'admin_warning', 'Warning from TheParkingSpace',
    left(NEW.warning_message, 300), '/help',
    jsonb_build_object('warning_id', NEW.id, 'severity', NEW.severity)
  );
  RETURN NEW;
EXCEPTION WHEN others THEN
  RAISE NOTICE 'Warning alert not sent: %', SQLERRM;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.notify_on_warning() FROM public, anon, authenticated;
