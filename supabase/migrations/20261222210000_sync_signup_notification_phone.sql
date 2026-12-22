-- Keep founder/admin sign-up notifications in sync when a user later adds or changes a phone number.
CREATE OR REPLACE FUNCTION public.sync_signup_notification_profile()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  _message text;
BEGIN
  IF NEW.phone IS NOT DISTINCT FROM OLD.phone
     AND NEW.full_name IS NOT DISTINCT FROM OLD.full_name
     AND NEW.email IS NOT DISTINCT FROM OLD.email
     AND NEW.city IS NOT DISTINCT FROM OLD.city
     AND NEW.state IS NOT DISTINCT FROM OLD.state THEN
    RETURN NEW;
  END IF;

  _message := concat_ws(
    ' · ',
    coalesce(nullif(trim(NEW.full_name), ''), 'No name given'),
    coalesce(nullif(trim(NEW.phone), ''), 'No mobile number'),
    nullif(trim(NEW.email), ''),
    nullif(concat_ws(', ', nullif(trim(NEW.city), ''), nullif(trim(NEW.state), '')), '')
  );

  UPDATE public.notifications n
  SET message = _message
  WHERE n.type = 'new_signup'
    AND n.data->>'user_id' = NEW.user_id::text
    AND n.user_id IN (
      SELECT f.user_id FROM public.founders f
      UNION
      SELECT ur.user_id FROM public.user_roles ur WHERE ur.role = 'admin'
    );

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.sync_signup_notification_profile() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS sync_signup_notification_profile ON public.profiles;
CREATE TRIGGER sync_signup_notification_profile
AFTER UPDATE OF phone, full_name, email, city, state ON public.profiles
FOR EACH ROW
EXECUTE FUNCTION public.sync_signup_notification_profile();

-- Repair already-created founder/admin notifications using the current profile values.
UPDATE public.notifications n
SET message = concat_ws(
  ' · ',
  coalesce(nullif(trim(p.full_name), ''), 'No name given'),
  coalesce(nullif(trim(p.phone), ''), 'No mobile number'),
  nullif(trim(p.email), ''),
  nullif(concat_ws(', ', nullif(trim(p.city), ''), nullif(trim(p.state), '')), '')
)
FROM public.profiles p
WHERE n.type = 'new_signup'
  AND n.data->>'user_id' = p.user_id::text
  AND n.user_id IN (
    SELECT f.user_id FROM public.founders f
    UNION
    SELECT ur.user_id FROM public.user_roles ur WHERE ur.role = 'admin'
  );
