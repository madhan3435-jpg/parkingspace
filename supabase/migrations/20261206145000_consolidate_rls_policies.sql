-- Consolidate duplicate read policies without changing who may see rows.
DROP POLICY IF EXISTS "Owners can view bookings for their parking spaces" ON public.bookings;
DROP POLICY IF EXISTS "Users can view own bookings" ON public.bookings;
CREATE POLICY "Users and owners can view bookings"
ON public.bookings FOR SELECT TO authenticated
USING (
  user_id = (SELECT auth.uid())
  OR EXISTS (
    SELECT 1 FROM public.parking_spaces ps
    WHERE ps.id = bookings.parking_space_id
      AND ps.owner_id = (SELECT auth.uid())
  )
);

DROP POLICY IF EXISTS "People can view spaces they booked" ON public.parking_spaces;
DROP POLICY IF EXISTS "Users can view approved spaces or own spaces" ON public.parking_spaces;
CREATE POLICY "Users can view approved own or booked spaces"
ON public.parking_spaces FOR SELECT TO authenticated
USING (
  status = 'approved'::public.parking_space_status
  OR owner_id = (SELECT auth.uid())
  OR public.has_admin_permission('view_spaces')
  OR (status <> 'approved'::public.parking_space_status AND public.i_booked_space(id))
);

-- The admin-named policies already include the owner's own ticket condition.
DROP POLICY IF EXISTS "Users can view own tickets" ON public.support_tickets;
DROP POLICY IF EXISTS "Users can update own tickets" ON public.support_tickets;

-- These write policies require a real account; anon cannot create bookings or tickets.
ALTER POLICY "Users can create bookings" ON public.bookings TO authenticated;
ALTER POLICY "Users can create tickets" ON public.support_tickets TO authenticated;

-- The authenticated insert policy already permits owners to create their own
-- spaces and permitted admins to create spaces on behalf of an owner.
DROP POLICY IF EXISTS "Authenticated users can insert parking spaces" ON public.parking_spaces;
