-- Booking contact privacy: Provider sees Seeker phone for a request;
-- Seeker sees Provider phone only after acceptance. Email is never shared.
CREATE OR REPLACE FUNCTION public.get_my_booking_drivers()
RETURNS TABLE (user_id uuid, full_name text, phone text, email text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.user_id,
         p.full_name,
         CASE WHEN bool_or(b.status IN ('pending', 'confirmed', 'active', 'completed'))
              THEN p.phone END,
         NULL::text
  FROM public.bookings b
  JOIN public.parking_spaces ps ON ps.id = b.parking_space_id AND ps.owner_id = auth.uid()
  JOIN public.profiles p ON p.user_id = b.user_id
  GROUP BY p.user_id, p.full_name, p.phone;
$$;

REVOKE EXECUTE ON FUNCTION public.get_my_booking_drivers() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_my_booking_drivers() TO authenticated;

-- phone_visibility remains a listing preference, but does not override
-- booking privacy: a Space Seeker gets the Provider phone only after acceptance.
-- The Provider and TPS admins can always see the Provider contact details.
CREATE OR REPLACE FUNCTION public.get_space_partners(_space_ids uuid[])
RETURNS TABLE (space_id uuid, owner_id uuid, name text, phone text, verified boolean)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT ps.id,
         ps.owner_id,
         NULLIF(trim(p.full_name), ''),
         CASE WHEN ps.owner_id = auth.uid()
                OR public.has_role(auth.uid(), 'admin')
                OR EXISTS (
                  SELECT 1
                  FROM public.bookings b
                  WHERE b.parking_space_id = ps.id
                    AND b.user_id = auth.uid()
                    AND b.status IN ('confirmed', 'active', 'completed')
                )
              THEN ps.owner_phone END,
         COALESCE(p.is_verified, false)
  FROM public.parking_spaces ps
  JOIN public.profiles p ON p.user_id = ps.owner_id AND p.closed_at IS NULL
  WHERE ps.id = ANY(_space_ids)
    AND auth.uid() IS NOT NULL
    AND (
      ps.status = 'approved'
      OR ps.owner_id = auth.uid()
      OR public.has_role(auth.uid(), 'admin')
      OR EXISTS (
        SELECT 1 FROM public.bookings b
        WHERE b.parking_space_id = ps.id AND b.user_id = auth.uid()
      )
    );
$$;

REVOKE EXECUTE ON FUNCTION public.get_space_partners(uuid[]) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_space_partners(uuid[]) TO authenticated;
