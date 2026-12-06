-- Expose only the provider's email-verification boolean to authenticated users
-- who can already see the corresponding approved parking listing.
DROP FUNCTION IF EXISTS public.get_space_partners(uuid[]);

CREATE FUNCTION public.get_space_partners(_space_ids uuid[])
RETURNS TABLE (
  space_id uuid,
  owner_id uuid,
  name text,
  phone text,
  verified boolean,
  email_verified boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT ps.id,
         ps.owner_id,
         NULLIF(trim(p.full_name), ''),
         CASE
           WHEN ps.owner_id = auth.uid() OR public.has_role(auth.uid(), 'admin')
             THEN ps.owner_phone
           WHEN ps.phone_visibility = 'all'
             THEN ps.owner_phone
           WHEN EXISTS (
             SELECT 1 FROM public.bookings b
             WHERE b.parking_space_id = ps.id
               AND b.user_id = auth.uid()
               AND b.status IN ('confirmed', 'active', 'completed')
           ) THEN ps.owner_phone
           ELSE NULL
         END,
         COALESCE(p.is_verified, false),
         COALESCE(p.email_verified, false)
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
$function$;

REVOKE EXECUTE ON FUNCTION public.get_space_partners(uuid[]) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_space_partners(uuid[]) TO authenticated;
