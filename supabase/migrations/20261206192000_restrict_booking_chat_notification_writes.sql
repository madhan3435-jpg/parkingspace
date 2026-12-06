-- Booking lifecycle, chat delivery and notifications are changed through
-- narrow columns or trusted RPCs, never arbitrary row updates.
REVOKE INSERT, UPDATE, DELETE ON TABLE public.bookings FROM anon, authenticated;

REVOKE UPDATE ON TABLE public.messages FROM anon, authenticated;
GRANT UPDATE (is_read) ON TABLE public.messages TO authenticated;

REVOKE UPDATE ON TABLE public.notifications FROM anon, authenticated;
GRANT UPDATE (is_read) ON TABLE public.notifications TO authenticated;

-- The support UI only changes ticket status; ticket content and ownership
-- remain immutable to direct client updates.
REVOKE UPDATE ON TABLE public.support_tickets FROM anon, authenticated;
GRANT UPDATE (status) ON TABLE public.support_tickets TO authenticated;
