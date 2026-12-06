-- Prevent ordinary signed-in users from probing whether arbitrary user IDs
-- belong to the founder account. Admins/founders retain the lookup needed by
-- protected admin workflows; each user can always check their own status.
CREATE OR REPLACE FUNCTION public.is_founder(_user_id uuid DEFAULT auth.uid())
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT CASE
    WHEN auth.uid() IS NULL OR _user_id IS NULL THEN false
    WHEN _user_id = auth.uid() THEN EXISTS (
      SELECT 1 FROM public.founders f WHERE f.user_id = _user_id
    )
    WHEN public.has_role(auth.uid(), 'admin'::public.app_role)
      OR EXISTS (SELECT 1 FROM public.founders caller WHERE caller.user_id = auth.uid())
      THEN EXISTS (SELECT 1 FROM public.founders target WHERE target.user_id = _user_id)
    ELSE false
  END;
$$;
REVOKE EXECUTE ON FUNCTION public.is_founder(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_founder(uuid) TO authenticated, service_role;
