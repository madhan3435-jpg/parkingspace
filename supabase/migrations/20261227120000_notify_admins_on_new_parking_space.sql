-- Notify every Founder and Admin when a new parking space is inserted.
-- The AFTER INSERT trigger runs after auto_approve_listing(), so the notification
-- records the actual status selected by the existing platform setting.

CREATE OR REPLACE FUNCTION public.tell_user(
  _user_id uuid,
  _type text,
  _title text,
  _message text,
  _path text,
  _data jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  _push_message text;
BEGIN
  INSERT INTO public.notifications (user_id, type, title, message, data)
  VALUES (_user_id, _type, _title, _message, COALESCE(_data, '{}'::jsonb));

  -- Keep detailed listing and signup data inside the authenticated app,
  -- not in lock-screen push previews.
  _push_message := CASE
    WHEN _type = 'new_signup'
      THEN 'A new user has signed up. Open TPS to review the account.'
    WHEN _type = 'chat_message'
      THEN 'You have a new message. Open TPS Inbox to read it.'
    WHEN _type = 'new_space'
      THEN 'A new parking space has been added. Open TPS to review the listing.'
    ELSE _message
  END;

  BEGIN
    PERFORM public.push_send(_user_id, _title, _push_message, _path);
  EXCEPTION WHEN others THEN
    NULL;
  END;
END;
$function$;

CREATE OR REPLACE FUNCTION public.notify_admins_new_parking_space()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  _owner_name text;
  _vehicle_types text;
  _message text;
BEGIN
  SELECT NULLIF(trim(p.full_name), '')
    INTO _owner_name
  FROM public.profiles p
  WHERE p.user_id = NEW.owner_id;

  _vehicle_types := concat_ws(
    ', ',
    CASE WHEN COALESCE(NEW.car_capacity, 0) > 0 THEN 'Car' END,
    CASE WHEN COALESCE(NEW.bike_capacity, 0) > 0 THEN 'Bike' END,
    CASE
      WHEN COALESCE(NEW.heavy_vehicle_capacity, 0) > 0
        OR COALESCE(NEW.heavy_vehicle_available, false)
      THEN 'Heavy vehicle'
    END
  );

  _message := concat_ws(
    ' · ',
    COALESCE(NULLIF(trim(NEW.name), ''), 'Parking Space'),
    COALESCE(NULLIF(_vehicle_types, ''), 'Vehicle type not specified'),
    NULLIF(trim(NEW.address), ''),
    COALESCE(_owner_name, 'Owner name unavailable')
  );

  PERFORM public.tell_admins(
    'new_space',
    'New parking space added',
    _message,
    '/admin/spaces',
    jsonb_build_object(
      'parking_space_id', NEW.id,
      'owner_id', NEW.owner_id,
      'status', NEW.status
    ),
    NULL
  );

  RETURN NEW;
EXCEPTION WHEN others THEN
  -- A notification failure must never roll back a successfully submitted listing.
  RAISE NOTICE 'New parking space admin notification failed: %', SQLERRM;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.notify_admins_new_parking_space() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS notify_admins_new_parking_space ON public.parking_spaces;
CREATE TRIGGER notify_admins_new_parking_space
  AFTER INSERT ON public.parking_spaces
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_admins_new_parking_space();
