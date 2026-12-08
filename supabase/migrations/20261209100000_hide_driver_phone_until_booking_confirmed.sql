CREATE OR REPLACE FUNCTION public.get_my_booking_drivers()
RETURNS TABLE(user_id uuid, full_name text, phone text, email text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT p.user_id,
         p.full_name,
         CASE WHEN bool_or(b.status IN ('confirmed', 'active', 'completed'))
              THEN p.phone END,
         NULL::text
  FROM public.bookings b
  JOIN public.parking_spaces ps ON ps.id = b.parking_space_id AND ps.owner_id = auth.uid()
  JOIN public.profiles p ON p.user_id = b.user_id
  WHERE auth.uid() IS NOT NULL
  GROUP BY p.user_id, p.full_name, p.phone;
$function$;

REVOKE ALL ON FUNCTION public.get_my_booking_drivers() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_booking_drivers() TO authenticated;
