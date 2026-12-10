-- Remove redundant SELECT policies already covered by broader,
-- owner-scoped policies. These changes do not widen access.

-- The ALL policy already restricts favorites to auth.uid().
DROP POLICY IF EXISTS "Users can view own favorites"
ON public.favorite_spaces;

-- The admin-view policy already includes user_id = auth.uid().
DROP POLICY IF EXISTS "Users can view own warnings"
ON public.user_warnings;

-- The ALL policy already restricts vehicle access to the owner;
-- permitted admins retain their separate customer-view policy.
DROP POLICY IF EXISTS "Users can view own vehicles"
ON public.vehicles;
