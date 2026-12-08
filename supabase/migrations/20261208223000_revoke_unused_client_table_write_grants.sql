-- Remove client write privileges where the application uses trusted RPCs or
-- where no matching RLS write policy exists. Keep intended user actions intact:
-- message INSERT, notification DELETE (own rows), page-visit INSERT,
-- event-submission INSERT/UPDATE (Founder policy / verified-organiser RPC),
-- and activity-log INSERT.
REVOKE INSERT ON TABLE public.notifications FROM anon, authenticated;
REVOKE UPDATE, DELETE ON TABLE public.page_visits FROM anon, authenticated;
REVOKE DELETE ON TABLE public.profiles FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON TABLE public.reviews FROM anon, authenticated;
REVOKE UPDATE, DELETE ON TABLE public.transactions FROM anon, authenticated;
REVOKE UPDATE, DELETE ON TABLE public.user_activity_log FROM anon, authenticated;
REVOKE DELETE ON TABLE public.messages FROM anon, authenticated;
REVOKE DELETE ON TABLE public.event_parking_submissions FROM anon, authenticated;
