-- These private-schema functions are internal Auth-trigger implementation details.
-- Authenticated clients and anonymous callers must not be able to invoke them directly.
REVOKE ALL ON FUNCTION private.assign_tps_id(uuid,timestamptz) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION private.handle_new_auth_user_tps_id() FROM PUBLIC, anon, authenticated;
