-- Keep the suspension predicate available to RLS without exposing it as a public RPC.
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC;
GRANT USAGE ON SCHEMA private TO anon, authenticated;

CREATE OR REPLACE FUNCTION private.is_user_suspended(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.user_id = _user_id
      AND COALESCE(p.is_blocked, false)
      AND p.closed_at IS NULL
      AND (p.blocked_until IS NULL OR p.blocked_until > now())
  );
$$;

REVOKE ALL ON FUNCTION private.is_user_suspended(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.is_user_suspended(uuid) TO anon, authenticated, service_role;

DROP POLICY IF EXISTS "Anon users can read approved available parking spaces" ON public.parking_spaces;
CREATE POLICY "Anon users can read approved available parking spaces"
ON public.parking_spaces
FOR SELECT
TO anon
USING (
  status = 'approved'::public.parking_space_status
  AND is_available = true
  AND NOT private.is_user_suspended(owner_id)
);

DROP POLICY IF EXISTS "Users can view approved own or booked spaces" ON public.parking_spaces;
CREATE POLICY "Users can view approved own or booked spaces"
ON public.parking_spaces
FOR SELECT
TO authenticated
USING (
  (status = 'approved'::public.parking_space_status AND NOT private.is_user_suspended(owner_id))
  OR owner_id = (SELECT auth.uid())
  OR public.has_admin_permission('view_spaces')
  OR ((status <> 'approved'::public.parking_space_status) AND public.i_booked_space(id))
);

-- The public-schema RPC accepted arbitrary user IDs and exposed suspension status.
REVOKE ALL ON FUNCTION public.is_user_suspended(uuid) FROM PUBLIC, anon, authenticated;
