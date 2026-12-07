-- City-interest rows contain user-linked data. Only the owner or staff
-- explicitly granted analytics access may read them.
DROP POLICY IF EXISTS "People see their own city interest" ON public.city_interest;
CREATE POLICY "People and permitted admins see city interest"
ON public.city_interest
FOR SELECT
TO authenticated
USING (
  user_id = (SELECT auth.uid())
  OR public.has_admin_permission('view_analytics')
);
