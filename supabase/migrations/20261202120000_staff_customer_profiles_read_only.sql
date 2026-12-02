-- The Founder and Admin may review customer profiles, but must not edit or
-- anonymise another person's profile. Customers retain self-service edits.
-- Profile row-level security already limits UPDATE to auth.uid() = user_id.
-- Remove the Founder-only RPC that rewrote customer personal details.
REVOKE ALL ON FUNCTION public.founder_delete_customer_profile(uuid, text)
  FROM PUBLIC, anon, authenticated;
