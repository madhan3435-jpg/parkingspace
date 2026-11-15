-- =====================================================================
-- Update 28: chat between a car partner and a space partner
-- Run AFTER 20261125120000_event_parking.sql.
-- Safe to run more than once.
--
--   Anyone who is logged in can write to the space partner of a space,
--   about that space. The space partner can reply to people who wrote
--   to them. One chat per car partner per space. Text only.
--
--   1. Rules on who can write to whom, checked by the database.
--   2. A message can't be changed after it is sent; the person who got
--      it can only mark it as read.
--   3. The other person is told (bell + push) when a new chat message
--      is waiting. One alert per waiting chat, not one per message.
--   4. A list of my chats, for the new Messages screen.
--   5. Admins no longer read every chat. Reading a reported chat comes
--      with the Report and Block update.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. The table (it exists since January 2026): limits and rules
-- ---------------------------------------------------------------------
ALTER TABLE public.messages DROP CONSTRAINT IF EXISTS messages_content_length_check;
ALTER TABLE public.messages ADD  CONSTRAINT messages_content_length_check
  CHECK (length(trim(content)) BETWEEN 1 AND 500) NOT VALID;

CREATE INDEX IF NOT EXISTS idx_messages_thread ON public.messages (parking_space_id, created_at);

-- Admins: no blanket access to chats (see point 5 above)
DROP POLICY IF EXISTS "Admins can manage all messages" ON public.messages;

-- Who can write to whom
CREATE OR REPLACE FUNCTION public.guard_message_insert()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _me    uuid := auth.uid();
  _space public.parking_spaces;
BEGIN
  -- Only restrict direct calls from the app
  IF current_setting('role', true) NOT IN ('authenticated', 'anon') THEN RETURN NEW; END IF;

  IF _me IS NULL THEN RAISE EXCEPTION 'Please log in to send a message'; END IF;
  NEW.sender_id  := _me;
  NEW.content    := trim(NEW.content);
  NEW.is_read    := false;
  NEW.created_at := now();

  IF NEW.content IS NULL OR NEW.content = '' THEN RAISE EXCEPTION 'Type a message first'; END IF;
  IF length(NEW.content) > 500 THEN RAISE EXCEPTION 'A message can be up to 500 letters'; END IF;
  IF NEW.receiver_id IS NULL OR NEW.receiver_id = _me THEN RAISE EXCEPTION 'You cannot send a message to yourself'; END IF;

  IF EXISTS (SELECT 1 FROM public.profiles p WHERE p.user_id = _me AND (p.is_blocked OR p.closed_at IS NOT NULL)) THEN
    RAISE EXCEPTION 'Your account cannot send messages. Write to support@theparkingspace.in.';
  END IF;

  IF NEW.parking_space_id IS NULL THEN RAISE EXCEPTION 'A chat is always about one parking space'; END IF;
  SELECT * INTO _space FROM public.parking_spaces WHERE id = NEW.parking_space_id;
  IF _space.id IS NULL OR _space.deleted_at IS NOT NULL THEN RAISE EXCEPTION 'This parking space is no longer listed'; END IF;

  IF _space.owner_id = _me THEN
    -- The space partner can only reply to someone who wrote to them about this space
    IF NOT EXISTS (SELECT 1 FROM public.messages m
                   WHERE m.parking_space_id = NEW.parking_space_id
                     AND m.sender_id = NEW.receiver_id AND m.receiver_id = _me) THEN
      RAISE EXCEPTION 'You can reply once the car partner has written to you';
    END IF;
  ELSE
    -- Everyone else writes to the space partner of that space
    IF NEW.receiver_id <> _space.owner_id THEN RAISE EXCEPTION 'Messages about a space go to its space partner'; END IF;
    IF _space.status <> 'approved'
       AND NOT EXISTS (SELECT 1 FROM public.messages m
                       WHERE m.parking_space_id = NEW.parking_space_id
                         AND ((m.sender_id = _me AND m.receiver_id = _space.owner_id)
                           OR (m.sender_id = _space.owner_id AND m.receiver_id = _me))) THEN
      RAISE EXCEPTION 'This parking space is not open for messages';
    END IF;
  END IF;

  IF EXISTS (SELECT 1 FROM public.profiles p WHERE p.user_id = NEW.receiver_id AND p.closed_at IS NOT NULL) THEN
    RAISE EXCEPTION 'This person has closed their account';
  END IF;

  -- A simple brake against flooding
  IF (SELECT count(*) FROM public.messages m
      WHERE m.sender_id = _me AND m.created_at > now() - interval '5 minutes') >= 30 THEN
    RAISE EXCEPTION 'Please wait a few minutes before sending more messages';
  END IF;

  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.guard_message_insert() FROM public, anon, authenticated;

DROP TRIGGER IF EXISTS aa_guard_message_insert ON public.messages;
CREATE TRIGGER aa_guard_message_insert
  BEFORE INSERT ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.guard_message_insert();

-- A sent message can't be changed. The person who got it can mark it read.
CREATE OR REPLACE FUNCTION public.guard_message_update()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  _read boolean := COALESCE(NEW.is_read, false) OR COALESCE(OLD.is_read, false);
BEGIN
  IF current_setting('role', true) NOT IN ('authenticated', 'anon') THEN RETURN NEW; END IF;
  NEW := OLD;
  NEW.is_read := _read;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.guard_message_update() FROM public, anon, authenticated;

DROP TRIGGER IF EXISTS aa_guard_message_update ON public.messages;
CREATE TRIGGER aa_guard_message_update
  BEFORE UPDATE ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.guard_message_update();


-- ---------------------------------------------------------------------
-- 2. Tell the other person (one alert per waiting chat)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.notify_on_message()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _from  text;
  _space text;
BEGIN
  -- Already an unread message waiting in this chat: the first alert is enough
  IF EXISTS (SELECT 1 FROM public.messages m
             WHERE m.id <> NEW.id AND m.parking_space_id = NEW.parking_space_id
               AND m.sender_id = NEW.sender_id AND m.receiver_id = NEW.receiver_id
               AND NOT COALESCE(m.is_read, false)) THEN
    RETURN NEW;
  END IF;

  SELECT COALESCE(NULLIF(split_part(trim(p.full_name), ' ', 1), ''), 'Someone') INTO _from
  FROM public.profiles p WHERE p.user_id = NEW.sender_id;
  SELECT ps.name INTO _space FROM public.parking_spaces ps WHERE ps.id = NEW.parking_space_id;

  PERFORM public.tell_user(
    NEW.receiver_id, 'chat_message',
    'New message from ' || COALESCE(_from, 'Someone'),
    COALESCE(_space, 'Parking space') || ': ' || left(NEW.content, 80) || CASE WHEN length(NEW.content) > 80 THEN '…' ELSE '' END,
    '/messages',
    jsonb_build_object('parking_space_id', NEW.parking_space_id, 'chat_with', NEW.sender_id));
  RETURN NEW;
EXCEPTION WHEN others THEN
  -- A failed alert never stops a message
  RAISE NOTICE 'Chat alert not sent: %', SQLERRM;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.notify_on_message() FROM public, anon, authenticated;

DROP TRIGGER IF EXISTS zz_notify_on_message ON public.messages;
CREATE TRIGGER zz_notify_on_message
  AFTER INSERT ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.notify_on_message();


-- ---------------------------------------------------------------------
-- 3. My chats, newest first
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_my_chats()
RETURNS TABLE (
  space_id uuid, space_name text, space_image text,
  other_id uuid, other_name text, i_am_owner boolean,
  last_text text, last_at timestamptz, last_from_me boolean, unread integer
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH mine AS (
    SELECT m.*,
           CASE WHEN m.sender_id = auth.uid() THEN m.receiver_id ELSE m.sender_id END AS other
    FROM public.messages m
    WHERE auth.uid() IS NOT NULL
      AND m.parking_space_id IS NOT NULL
      AND (m.sender_id = auth.uid() OR m.receiver_id = auth.uid())
  ),
  threads AS (
    SELECT parking_space_id, other,
           max(created_at) AS last_at,
           count(*) FILTER (WHERE receiver_id = auth.uid() AND NOT COALESCE(is_read, false))::int AS unread
    FROM mine GROUP BY parking_space_id, other
  )
  SELECT t.parking_space_id, ps.name, ps.images[1],
         t.other,
         CASE WHEN p.closed_at IS NOT NULL THEN 'Closed account'
              ELSE COALESCE(NULLIF(trim(p.full_name), ''), 'No name') END,
         ps.owner_id = auth.uid(),
         l.content, t.last_at, l.sender_id = auth.uid(), t.unread
  FROM threads t
  JOIN public.parking_spaces ps ON ps.id = t.parking_space_id
  LEFT JOIN public.profiles p ON p.user_id = t.other
  JOIN LATERAL (SELECT m.content, m.sender_id FROM mine m
                WHERE m.parking_space_id = t.parking_space_id AND m.other = t.other
                ORDER BY m.created_at DESC LIMIT 1) l ON true
  ORDER BY t.last_at DESC
  LIMIT 200;
$$;
REVOKE EXECUTE ON FUNCTION public.get_my_chats() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_my_chats() TO authenticated;

-- How many messages are waiting for me (for the dot on the Messages button)
CREATE OR REPLACE FUNCTION public.my_unread_chats()
RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT count(*)::int FROM public.messages m
  WHERE auth.uid() IS NOT NULL AND m.receiver_id = auth.uid()
    AND m.parking_space_id IS NOT NULL AND NOT COALESCE(m.is_read, false);
$$;
REVOKE EXECUTE ON FUNCTION public.my_unread_chats() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.my_unread_chats() TO authenticated;

-- I have opened this chat: mark what the other person sent as read
CREATE OR REPLACE FUNCTION public.mark_chat_read(_space_id uuid, _other_id uuid)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.messages SET is_read = true
  WHERE auth.uid() IS NOT NULL
    AND parking_space_id = _space_id AND sender_id = _other_id AND receiver_id = auth.uid()
    AND NOT COALESCE(is_read, false);
$$;
REVOKE EXECUTE ON FUNCTION public.mark_chat_read(uuid, uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.mark_chat_read(uuid, uuid) TO authenticated;


-- ---------------------------------------------------------------------
-- Result row
-- ---------------------------------------------------------------------
SELECT
  'Update 28 installed' AS status,
  (SELECT count(*) FROM public.messages) AS messages_so_far,
  NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'messages'
              AND policyname = 'Admins can manage all messages') AS admin_blanket_access_removed;
