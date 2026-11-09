-- =====================================================================
-- TheParkingSpace — turnover counts only finished parking
-- Run AFTER 20261109130000_half_hour_billing.sql. Safe to run more than once.
--
-- Before: pending-approved (confirmed) and parked (active) bookings were
-- counted as turnover, using the estimated price.
-- Now:   turnover = completed bookings only (driver checked out, real amount).
-- =====================================================================

CREATE OR REPLACE FUNCTION public.admin_stats(_from timestamptz DEFAULT NULL, _to timestamptz DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _f timestamptz := COALESCE(_from, '-infinity'::timestamptz);
  _t timestamptz := COALESCE(_to,   'infinity'::timestamptz);
  _result jsonb;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Admins only';
  END IF;

  SELECT jsonb_build_object(
    'bookings', (SELECT jsonb_build_object(
        'total',     count(*),
        'pending',   count(*) FILTER (WHERE status = 'pending'),
        'confirmed', count(*) FILTER (WHERE status IN ('confirmed','active')),
        'in_progress', count(*) FILTER (WHERE status IN ('confirmed','active')),
        'unpaid',    count(*) FILTER (WHERE status = 'completed' AND paid_at IS NULL AND total_amount > 0),
        'completed', count(*) FILTER (WHERE status = 'completed'),
        'cancelled', count(*) FILTER (WHERE status = 'cancelled'),
        'revenue',          COALESCE(sum(total_amount) FILTER (WHERE status = 'completed'), 0),
        'owner_earnings',   COALESCE(sum(amount)       FILTER (WHERE status = 'completed'), 0),
        'platform_earnings',COALESCE(sum(platform_fee) FILTER (WHERE status = 'completed'), 0)
      ) FROM public.bookings WHERE created_at >= _f AND created_at < _t),
    'users', (SELECT jsonb_build_object(
        'new',   count(*) FILTER (WHERE created_at >= _f AND created_at < _t),
        'total', count(*)
      ) FROM public.profiles),
    'owners', (SELECT jsonb_build_object(
        'with_listings_new', count(DISTINCT owner_id) FILTER (WHERE created_at >= _f AND created_at < _t),
        'with_listings_total', count(DISTINCT owner_id)
      ) FROM public.parking_spaces),
    'listings', (SELECT jsonb_build_object(
        'new',       count(*) FILTER (WHERE created_at >= _f AND created_at < _t),
        'total',     count(*),
        'approved',  count(*) FILTER (WHERE status = 'approved'),
        'pending',   count(*) FILTER (WHERE status = 'pending'),
        'rejected',  count(*) FILTER (WHERE status = 'rejected'),
        'suspended', count(*) FILTER (WHERE status = 'suspended')
      ) FROM public.parking_spaces),
    'daily', COALESCE((SELECT jsonb_agg(d ORDER BY d->>'day') FROM (
        SELECT jsonb_build_object(
          'day', to_char(date_trunc('day', created_at AT TIME ZONE 'Asia/Kolkata'), 'YYYY-MM-DD'),
          'bookings', count(*),
          'revenue', COALESCE(sum(total_amount) FILTER (WHERE status = 'completed'), 0),
          'platform', COALESCE(sum(platform_fee) FILTER (WHERE status = 'completed'), 0)
        ) AS d
        FROM public.bookings
        WHERE created_at >= GREATEST(_f, now() - interval '400 days') AND created_at < _t
        GROUP BY date_trunc('day', created_at AT TIME ZONE 'Asia/Kolkata')
      ) x), '[]'::jsonb),
    'top_spaces', COALESCE((SELECT jsonb_agg(t) FROM (
        SELECT ps.name, ps.address, count(b.*) AS bookings,
               COALESCE(sum(b.total_amount) FILTER (WHERE b.status = 'completed'), 0) AS revenue
        FROM public.bookings b JOIN public.parking_spaces ps ON ps.id = b.parking_space_id
        WHERE b.created_at >= _f AND b.created_at < _t
        GROUP BY ps.id, ps.name, ps.address
        ORDER BY revenue DESC, bookings DESC
        LIMIT 5
      ) t), '[]'::jsonb)
  ) INTO _result;

  RETURN _result;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_stats(timestamptz, timestamptz) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_stats(timestamptz, timestamptz) TO authenticated;



-- Check: today's, this month's and all-time turnover (completed only)
SELECT count(*) FILTER (WHERE status = 'completed')                         AS completed_bookings,
       COALESCE(sum(total_amount) FILTER (WHERE status = 'completed'), 0)  AS turnover,
       count(*) FILTER (WHERE status IN ('confirmed','active'))            AS in_progress
FROM public.bookings;
