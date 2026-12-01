-- Admin email alerts through Zoho Mail.
-- Requires a Vault secret named tps_email_webhook_secret and Edge Function
-- secrets configured as documented in the PR before enabling these triggers.

CREATE OR REPLACE FUNCTION public.tps_send_admin_email(_payload jsonb)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, vault, net
AS $$
DECLARE
  _secret text;
BEGIN
  SELECT decrypted_secret INTO _secret
  FROM vault.decrypted_secrets
  WHERE name = 'tps_email_webhook_secret'
  LIMIT 1;

  IF _secret IS NULL OR length(_secret) < 32 THEN
    RAISE NOTICE 'TPS email webhook secret missing; admin email skipped';
    RETURN;
  END IF;

  PERFORM net.http_post(
    url := 'https://pvawlgszjutauvlukpos.supabase.co/functions/v1/send-admin-email',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-tps-email-secret', _secret
    ),
    body := _payload,
    timeout_milliseconds := 10000
  );
EXCEPTION WHEN others THEN
  -- Never interrupt account creation or ticket submission because email failed.
  RAISE NOTICE 'TPS admin email request could not be queued: %', SQLERRM;
END;
$$;

REVOKE ALL ON FUNCTION public.tps_send_admin_email(jsonb) FROM public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.tps_email_new_signup()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _name text := NULLIF(trim(NEW.raw_user_meta_data->>'full_name'), '');
  _phone text := NULLIF(trim(NEW.raw_user_meta_data->>'phone'), '');
  _email text := CASE
    WHEN NEW.email ILIKE '%@phone.theparkingspace.in' THEN NULL
    ELSE NEW.email
  END;
BEGIN
  PERFORM public.tps_send_admin_email(jsonb_build_object(
    'type', 'new_signup',
    'user_id', NEW.id,
    'name', _name,
    'phone', _phone,
    'email', _email,
    'created_at', NEW.created_at
  ));
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.tps_email_new_signup() FROM public, anon, authenticated;

DROP TRIGGER IF EXISTS tps_email_new_signup ON auth.users;
CREATE TRIGGER tps_email_new_signup
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.tps_email_new_signup();

CREATE OR REPLACE FUNCTION public.tps_email_new_support_ticket()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _name text;
  _email text;
  _phone text;
BEGIN
  SELECT p.full_name,
         CASE WHEN u.email ILIKE '%@phone.theparkingspace.in' THEN NULL ELSE u.email END,
         p.phone
  INTO _name, _email, _phone
  FROM auth.users u
  LEFT JOIN public.profiles p ON p.user_id = u.id
  WHERE u.id = NEW.user_id;

  PERFORM public.tps_send_admin_email(jsonb_build_object(
    'type', 'new_support_ticket',
    'ticket_id', NEW.id,
    'user_id', NEW.user_id,
    'name', _name,
    'email', _email,
    'phone', _phone,
    'subject', NEW.subject,
    'description', NEW.description,
    'created_at', NEW.created_at
  ));
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.tps_email_new_support_ticket() FROM public, anon, authenticated;

DROP TRIGGER IF EXISTS tps_email_new_support_ticket ON public.support_tickets;
CREATE TRIGGER tps_email_new_support_ticket
AFTER INSERT ON public.support_tickets
FOR EACH ROW EXECUTE FUNCTION public.tps_email_new_support_ticket();
