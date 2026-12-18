-- Keep private signup details and chat message bodies out of lock-screen push previews.
-- Full details remain available inside the authenticated TPS notification center.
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

  _push_message := CASE
    WHEN _type = 'new_signup'
      THEN 'A new user has signed up. Open TPS to review the account.'
    WHEN _type = 'chat_message'
      THEN 'You have a new message. Open TPS Inbox to read it.'
    ELSE _message
  END;

  BEGIN
    PERFORM public.push_send(_user_id, _title, _push_message, _path);
  EXCEPTION WHEN others THEN
    NULL;
  END;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.tell_user(uuid, text, text, text, text, jsonb)
FROM PUBLIC, anon, authenticated;
