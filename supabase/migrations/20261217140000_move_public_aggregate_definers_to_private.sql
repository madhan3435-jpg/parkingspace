-- Keep intentional anonymous aggregate endpoints public, but put elevated reads
-- behind private-schema helpers so the exposed public RPCs are SECURITY INVOKER.

CREATE OR REPLACE FUNCTION private.area_parking_count(_text text)
RETURNS TABLE(private_spaces integer, public_places integer)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  _q text := trim(regexp_replace(COALESCE(_text, ''), '[%_\\\\]', '', 'g'));
BEGIN
  IF length(_q) < 3 OR length(_q) > 60 THEN
    RETURN QUERY SELECT 0, 0;
    RETURN;
  END IF;
  RETURN QUERY
  SELECT
    (SELECT count(*)::int
       FROM public.parking_spaces ps
      WHERE public.space_is_listed(ps)
        AND (ps.address ILIKE '%' || _q || '%' OR ps.name ILIKE '%' || _q || '%')),
    (SELECT count(*)::int
       FROM public.public_places pp
      WHERE pp.confirmed AND NOT pp.is_hidden
        AND (pp.name ILIKE '%' || _q || '%' OR pp.where_text ILIKE '%' || _q || '%' OR pp.city ILIKE _q));
END;
$$;

CREATE OR REPLACE FUNCTION private.event_parking_teaser()
RETURNS TABLE(title text, city text, starts_on date, ends_on date)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT e.title, e.city, e.starts_on, e.ends_on
  FROM public.event_parking e
  WHERE NOT e.is_hidden
    AND e.starts_on - 2 <= public.india_today()
    AND e.ends_on >= public.india_today()
  ORDER BY e.starts_on
  LIMIT 5;
$$;

CREATE OR REPLACE FUNCTION private.parking_counts()
RETURNS TABLE(city text, private_spaces integer, public_places integer)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT c.name,
         (SELECT count(*)::int FROM public.parking_spaces ps
           WHERE ps.city_id = c.id AND public.space_is_listed(ps)),
         (SELECT count(*)::int FROM public.public_places pp
           WHERE lower(pp.city) = lower(c.name) AND pp.confirmed AND NOT pp.is_hidden)
  FROM public.cities c
  WHERE c.is_active
  ORDER BY 2 DESC, 3 DESC, c.name;
$$;

CREATE OR REPLACE FUNCTION private.top_search_areas(_limit integer DEFAULT 6)
RETURNS TABLE(city text, area text, needs_spaces boolean)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT e.city, e.area,
         NOT EXISTS (
           SELECT 1 FROM public.parking_spaces ps
           WHERE ps.status = 'approved' AND ps.is_available
             AND ps.monthly_enabled AND ps.monthly_price > 0
             AND ps.address ILIKE '%' || e.area || '%'
         ) AS needs_spaces
  FROM public.search_events e
  WHERE e.area IS NOT NULL AND e.user_id IS NOT NULL
    AND e.created_at > now() - interval '30 days'
  GROUP BY e.city, e.area
  HAVING count(DISTINCT e.user_id) >= public.demand_min_people()
  ORDER BY count(DISTINCT e.user_id) DESC, count(*) DESC, e.area
  LIMIT LEAST(GREATEST(COALESCE(_limit, 6), 1), 20);
$$;

REVOKE ALL ON FUNCTION private.area_parking_count(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION private.event_parking_teaser() FROM PUBLIC;
REVOKE ALL ON FUNCTION private.parking_counts() FROM PUBLIC;
REVOKE ALL ON FUNCTION private.top_search_areas(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.area_parking_count(text), private.event_parking_teaser(), private.parking_counts(), private.top_search_areas(integer) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.area_parking_count(_text text)
RETURNS TABLE(private_spaces integer, public_places integer)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = ''
AS $$ SELECT * FROM private.area_parking_count(_text); $$;

CREATE OR REPLACE FUNCTION public.event_parking_teaser()
RETURNS TABLE(title text, city text, starts_on date, ends_on date)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = ''
AS $$ SELECT * FROM private.event_parking_teaser(); $$;

CREATE OR REPLACE FUNCTION public.parking_counts()
RETURNS TABLE(city text, private_spaces integer, public_places integer)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = ''
AS $$ SELECT * FROM private.parking_counts(); $$;

CREATE OR REPLACE FUNCTION public.top_search_areas(_limit integer DEFAULT 6)
RETURNS TABLE(city text, area text, needs_spaces boolean)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = ''
AS $$ SELECT * FROM private.top_search_areas(_limit); $$;

REVOKE ALL ON FUNCTION public.area_parking_count(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.event_parking_teaser() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.parking_counts() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.top_search_areas(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.area_parking_count(text), public.event_parking_teaser(), public.parking_counts(), public.top_search_areas(integer) TO anon, authenticated, service_role;
