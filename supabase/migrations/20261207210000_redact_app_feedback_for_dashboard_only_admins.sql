-- Dashboard-only staff should see feedback metrics, not customer comments or identities.
CREATE OR REPLACE FUNCTION public.admin_app_feedback()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT public.has_admin_permission('view_dashboard') THEN
    RAISE EXCEPTION 'Admins only';
  END IF;

  RETURN jsonb_build_object(
    'average', (SELECT round(avg(stars)::numeric, 1) FROM public.app_feedback),
    'total', (SELECT count(*) FROM public.app_feedback),
    'latest', COALESCE((
      SELECT jsonb_agg(x)
      FROM (
        SELECT
          f.stars,
          CASE WHEN public.has_admin_permission('view_support') THEN f.comment ELSE NULL END AS comment,
          f.updated_at,
          CASE WHEN public.has_admin_permission('view_customers')
            THEN COALESCE(p.full_name, 'Unknown')
            ELSE 'Customer'
          END AS name
        FROM public.app_feedback f
        LEFT JOIN public.profiles p ON p.user_id = f.user_id
        ORDER BY f.updated_at DESC
        LIMIT 10
      ) x
    ), '[]'::jsonb)
  );
END;
$function$;
