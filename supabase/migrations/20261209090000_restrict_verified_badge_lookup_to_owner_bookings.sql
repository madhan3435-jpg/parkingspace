CREATE OR REPLACE FUNCTION public.get_verified_user_ids(_user_ids uuid[])
RETURNS uuid[]
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT COALESCE(array_agg(p.user_id), '{}'::uuid[])
  FROM public.profiles p
  WHERE auth.uid() IS NOT NULL
    AND p.user_id = ANY(COALESCE(_user_ids, '{}'::uuid[]))
    AND p.is_verified
    AND p.closed_at IS NULL
    AND EXISTS (
      SELECT 1
      FROM public.bookings b
      JOIN public.parking_spaces ps ON ps.id = b.parking_space_id
      WHERE ps.owner_id = auth.uid()
        AND b.user_id = p.user_id
    );
$function$;

REVOKE ALL ON FUNCTION public.get_verified_user_ids(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_verified_user_ids(uuid[]) TO authenticated;
