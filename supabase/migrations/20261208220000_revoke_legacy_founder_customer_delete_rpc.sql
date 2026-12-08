-- Retire the older customer-deletion RPC. The supported Founder workflow is
-- public.founder_delete_user(uuid); this legacy function had weaker auth-user
-- cleanup and is no longer used by the application.
REVOKE ALL ON FUNCTION public.founder_delete_customer_profile(uuid, text)
  FROM PUBLIC, anon, authenticated;
