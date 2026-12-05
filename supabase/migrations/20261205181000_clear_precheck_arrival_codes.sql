-- Remove any arrival codes that were created when a booking was accepted
-- before the mutual-check flow was enabled. Active bookings keep their exit codes.
DELETE FROM public.booking_codes bc
USING public.bookings b
WHERE bc.booking_id = b.id
  AND b.status = 'confirmed'
  AND NOT (b.seeker_self_checked AND b.provider_self_checked);