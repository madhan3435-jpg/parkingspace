-- Disable the legacy event-organiser update RPC if it exists.
-- Some clean database histories never created the legacy overload; the
-- validated v2 function is the supported endpoint in those histories.
DO $$
BEGIN
  IF to_regprocedure(
    'public.update_my_verified_event_parking_submission(uuid,text,text,text,text,text,text,text,text,text,date,date,integer,text,text[])'
  ) IS NOT NULL THEN
    REVOKE ALL ON FUNCTION public.update_my_verified_event_parking_submission(
      uuid, text, text, text, text, text, text, text, text, text,
      date, date, integer, text, text[]
    ) FROM PUBLIC, anon, authenticated;
  END IF;
END;
$$;
