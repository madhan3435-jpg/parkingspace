-- This function is only used by the profiles BEFORE INSERT trigger.
-- Prevent callers from invoking it as an RPC; trigger execution remains intact.
REVOKE EXECUTE ON FUNCTION public.assign_tps_user_code() FROM PUBLIC, anon, authenticated;
