-- Add full CRUD access for admins on bookings
CREATE POLICY "Admins can insert bookings"
ON public.bookings
FOR INSERT
WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can delete bookings"
ON public.bookings
FOR DELETE
USING (public.has_role(auth.uid(), 'admin'));

-- Add full CRUD access for admins on parking_spaces (INSERT is missing)
CREATE POLICY "Admins can insert parking spaces"
ON public.parking_spaces
FOR INSERT
WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- Add full CRUD access for admins on user_roles
CREATE POLICY "Admins can manage all roles"
ON public.user_roles
FOR ALL
USING (public.has_role(auth.uid(), 'admin'));

-- Add full CRUD access for admins on vehicles
CREATE POLICY "Admins can manage all vehicles"
ON public.vehicles
FOR ALL
USING (public.has_role(auth.uid(), 'admin'));

-- Add full CRUD access for admins on favorite_spaces
CREATE POLICY "Admins can manage all favorites"
ON public.favorite_spaces
FOR ALL
USING (public.has_role(auth.uid(), 'admin'));

-- Add full CRUD access for admins on messages
CREATE POLICY "Admins can manage all messages"
ON public.messages
FOR ALL
USING (public.has_role(auth.uid(), 'admin'));

-- Add full CRUD access for admins on notifications
CREATE POLICY "Admins can manage all notifications"
ON public.notifications
FOR ALL
USING (public.has_role(auth.uid(), 'admin'));

-- Add full CRUD access for admins on reviews
CREATE POLICY "Admins can manage all reviews"
ON public.reviews
FOR ALL
USING (public.has_role(auth.uid(), 'admin'));

-- Add full CRUD access for admins on transactions
CREATE POLICY "Admins can manage all transactions"
ON public.transactions
FOR ALL
USING (public.has_role(auth.uid(), 'admin'));

-- Add full CRUD access for admins on support_tickets
CREATE POLICY "Admins can manage all tickets"
ON public.support_tickets
FOR ALL
USING (public.has_role(auth.uid(), 'admin'));

-- Add DELETE/INSERT for page_visits for admins
CREATE POLICY "Admins can manage page visits"
ON public.page_visits
FOR ALL
USING (public.has_role(auth.uid(), 'admin'));

-- Add CRUD for user_activity_log for admins
CREATE POLICY "Admins can manage all activity logs"
ON public.user_activity_log
FOR ALL
USING (public.has_role(auth.uid(), 'admin'));