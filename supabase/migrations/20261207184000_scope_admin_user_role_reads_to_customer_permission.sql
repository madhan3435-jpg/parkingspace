-- Admins only need to inspect other users' roles when they have customer-view access.
-- Everyone can still read their own role for login and account setup.
DROP POLICY IF EXISTS "Users can view roles" ON public.user_roles;
CREATE POLICY "Users can view own role and permitted admins can view roles"
ON public.user_roles
FOR SELECT
TO authenticated
USING (
  user_id = (SELECT auth.uid())
  OR public.has_admin_permission('view_customers')
);
