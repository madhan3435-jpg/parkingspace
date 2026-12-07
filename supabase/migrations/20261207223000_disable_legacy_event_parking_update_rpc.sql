-- Disable the older event-organiser update RPC.
-- The validated v2 function is the supported endpoint.
REVOKE ALL ON FUNCTION public.update_my_verified_event_parking_submission(
  uuid, text, text, text, text, text, text, text, text, text, date, date, integer, text, text[]
) FROM PUBLIC, anon, authenticated;
