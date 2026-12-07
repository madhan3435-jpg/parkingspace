-- Restrict chat-report phone number visibility to staff with customer-data access.
CREATE OR REPLACE FUNCTION public.admin_chat_reports()
RETURNS TABLE(
  id uuid, status text, reason text, note text, admin_note text,
  created_at timestamptz, closed_at timestamptz,
  reporter_id uuid, reporter_name text, reporter_phone text,
  reported_id uuid, reported_name text, reported_phone text,
  reported_blocked boolean, space_id uuid, space_name text, reports_against integer
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT public.has_admin_permission('view_support') THEN
    RAISE EXCEPTION 'Admins only';
  END IF;
  RETURN QUERY
  SELECT r.id, r.status, r.reason, r.note, r.admin_note, r.created_at, r.closed_at,
         r.reporter_id, COALESCE(NULLIF(trim(a.full_name), ''), 'No name'),
         CASE WHEN public.has_admin_permission('view_customers') THEN a.phone ELSE NULL END,
         r.reported_id, COALESCE(NULLIF(trim(b.full_name), ''), 'No name'),
         CASE WHEN public.has_admin_permission('view_customers') THEN b.phone ELSE NULL END,
         COALESCE(b.is_blocked, false),
         r.parking_space_id, ps.name,
         (SELECT count(*)::int FROM public.chat_reports x WHERE x.reported_id = r.reported_id)
  FROM public.chat_reports r
  LEFT JOIN public.profiles a ON a.user_id = r.reporter_id
  LEFT JOIN public.profiles b ON b.user_id = r.reported_id
  LEFT JOIN public.parking_spaces ps ON ps.id = r.parking_space_id
  ORDER BY (r.status = 'open') DESC, r.created_at DESC
  LIMIT 200;
END;
$function$;
