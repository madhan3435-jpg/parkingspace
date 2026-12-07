-- Restrict owner phone visibility in the space-review list to staff with customer-data access.
CREATE OR REPLACE FUNCTION public.admin_list_spaces()
RETURNS TABLE(
  id uuid, name text, address text, city text, owner_id uuid,
  partner_name text, partner_phone text, monthly_enabled boolean, monthly_price numeric,
  status text, is_available boolean, closed_from timestamptz, closed_until timestamptz,
  images text[], latitude numeric, longitude numeric, admin_checked boolean,
  deleted_at timestamptz, created_at timestamptz, open_bookings integer
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT public.has_admin_permission('view_spaces') THEN
    RAISE EXCEPTION 'Admins only';
  END IF;
  RETURN QUERY
  SELECT ps.id, ps.name, ps.address, c.name,
         ps.owner_id, p.full_name,
         CASE WHEN public.has_admin_permission('view_customers')
              THEN COALESCE(NULLIF(trim(ps.owner_phone), ''), p.phone)
              ELSE NULL
         END,
         COALESCE(ps.monthly_enabled, false), ps.monthly_price,
         ps.status::text, COALESCE(ps.is_available, false), ps.closed_from, ps.closed_until,
         COALESCE(ps.images, '{}'), ps.latitude, ps.longitude,
         ps.admin_checked, ps.deleted_at, ps.created_at,
         (SELECT count(*)::int FROM public.bookings b
          WHERE b.parking_space_id = ps.id AND b.status IN ('pending', 'confirmed', 'active'))
  FROM public.parking_spaces ps
  LEFT JOIN public.cities c ON c.id = ps.city_id
  LEFT JOIN public.profiles p ON p.user_id = ps.owner_id
  ORDER BY ps.created_at DESC;
END;
$function$;
