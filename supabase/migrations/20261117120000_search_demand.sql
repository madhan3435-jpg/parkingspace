-- =====================================================================
-- Update 18: where people are searching, and areas in demand
-- Run AFTER 20261116120000_public_places.sql. Safe to run more than once.
--
--   When a logged-in person searches with some text ("madhapur"), the
--   app notes the city and, if the text names a known area, that area.
--   The website and home screen then show the areas people are looking
--   in, once enough different people have searched there. No counts are
--   shown to the public. Admin sees the real numbers.
--
--   Not saved: location, or anything typed by people who are logged out.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. Known areas (so only real area names are ever shown to the public)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.search_areas (
  id        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  city      text NOT NULL,
  name      text NOT NULL,
  aliases   text[] NOT NULL DEFAULT '{}',       -- other spellings, lower case
  is_active boolean NOT NULL DEFAULT true,
  UNIQUE (city, name)
);
ALTER TABLE public.search_areas ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admins manage search areas" ON public.search_areas;
CREATE POLICY "Admins manage search areas" ON public.search_areas FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
REVOKE ALL ON public.search_areas FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.search_areas TO authenticated;

INSERT INTO public.search_areas (city, name, aliases) VALUES
  ('Hyderabad', 'Madhapur', '{}'::text[]),
  ('Hyderabad', 'Gachibowli', '{}'::text[]),
  ('Hyderabad', 'Kondapur', '{}'::text[]),
  ('Hyderabad', 'HITEC City', ARRAY['hitech city','hi-tech city','hitec']::text[]),
  ('Hyderabad', 'Kukatpally', ARRAY['kukatpalli']::text[]),
  ('Hyderabad', 'KPHB', ARRAY['kphb colony']::text[]),
  ('Hyderabad', 'Miyapur', '{}'::text[]),
  ('Hyderabad', 'Ameerpet', '{}'::text[]),
  ('Hyderabad', 'SR Nagar', ARRAY['s r nagar','s.r. nagar','sanjeeva reddy nagar']::text[]),
  ('Hyderabad', 'Punjagutta', ARRAY['panjagutta']::text[]),
  ('Hyderabad', 'Banjara Hills', '{}'::text[]),
  ('Hyderabad', 'Jubilee Hills', '{}'::text[]),
  ('Hyderabad', 'Begumpet', '{}'::text[]),
  ('Hyderabad', 'Secunderabad', '{}'::text[]),
  ('Hyderabad', 'Uppal', '{}'::text[]),
  ('Hyderabad', 'LB Nagar', ARRAY['l b nagar','l.b. nagar']::text[]),
  ('Hyderabad', 'Dilsukhnagar', ARRAY['dilsukh nagar']::text[]),
  ('Hyderabad', 'Kothapet', '{}'::text[]),
  ('Hyderabad', 'Malakpet', '{}'::text[]),
  ('Hyderabad', 'Koti', '{}'::text[]),
  ('Hyderabad', 'Abids', '{}'::text[]),
  ('Hyderabad', 'Nampally', '{}'::text[]),
  ('Hyderabad', 'Himayatnagar', ARRAY['himayat nagar']::text[]),
  ('Hyderabad', 'Narayanguda', '{}'::text[]),
  ('Hyderabad', 'Mehdipatnam', '{}'::text[]),
  ('Hyderabad', 'Tolichowki', ARRAY['toli chowki']::text[]),
  ('Hyderabad', 'Manikonda', '{}'::text[]),
  ('Hyderabad', 'Nanakramguda', '{}'::text[]),
  ('Hyderabad', 'Financial District', '{}'::text[]),
  ('Hyderabad', 'Kokapet', '{}'::text[]),
  ('Hyderabad', 'Narsingi', '{}'::text[]),
  ('Hyderabad', 'Attapur', '{}'::text[]),
  ('Hyderabad', 'Charminar', '{}'::text[]),
  ('Hyderabad', 'Tarnaka', '{}'::text[]),
  ('Hyderabad', 'Habsiguda', '{}'::text[]),
  ('Hyderabad', 'Nagole', '{}'::text[]),
  ('Hyderabad', 'ECIL', '{}'::text[]),
  ('Hyderabad', 'Malkajgiri', '{}'::text[]),
  ('Hyderabad', 'Alwal', '{}'::text[]),
  ('Hyderabad', 'Kompally', '{}'::text[]),
  ('Hyderabad', 'Bowenpally', '{}'::text[]),
  ('Hyderabad', 'Balanagar', '{}'::text[]),
  ('Hyderabad', 'Moosapet', '{}'::text[]),
  ('Hyderabad', 'Erragadda', '{}'::text[]),
  ('Hyderabad', 'Sanath Nagar', ARRAY['sanathnagar']::text[]),
  ('Hyderabad', 'Somajiguda', '{}'::text[]),
  ('Hyderabad', 'Khairatabad', '{}'::text[]),
  ('Hyderabad', 'Lakdikapul', ARRAY['lakdi ka pul','lakdi-ka-pul']::text[]),
  ('Hyderabad', 'Masab Tank', '{}'::text[]),
  ('Hyderabad', 'Shamshabad', '{}'::text[]),
  ('Hyderabad', 'Chandanagar', ARRAY['chanda nagar']::text[]),
  ('Hyderabad', 'Lingampally', ARRAY['lingampalli']::text[]),
  ('Hyderabad', 'Nizampet', '{}'::text[]),
  ('Hyderabad', 'Bachupally', '{}'::text[]),
  ('Hyderabad', 'Pragathi Nagar', ARRAY['pragati nagar']::text[]),
  ('Hyderabad', 'Yousufguda', ARRAY['yusufguda']::text[]),
  ('Hyderabad', 'Raidurg', ARRAY['raidurgam']::text[]),
  ('Hyderabad', 'Sainikpuri', '{}'::text[]),
  ('Hyderabad', 'AS Rao Nagar', ARRAY['a s rao nagar']::text[]),
  ('Hyderabad', 'Vanasthalipuram', '{}'::text[]),
  ('Hyderabad', 'Hayathnagar', ARRAY['hayath nagar']::text[]),
  ('Hyderabad', 'Amberpet', '{}'::text[]),
  ('Hyderabad', 'Musheerabad', '{}'::text[]),
  ('Hyderabad', 'Chikkadpally', '{}'::text[]),
  ('Hyderabad', 'Kachiguda', ARRAY['kacheguda']::text[]),
  ('Hyderabad', 'Shaikpet', '{}'::text[]),
  ('Hyderabad', 'Film Nagar', ARRAY['filmnagar']::text[]),
  ('Hyderabad', 'Madinaguda', '{}'::text[]),
  ('Hyderabad', 'Hafeezpet', '{}'::text[])
ON CONFLICT (city, name) DO NOTHING;


-- ---------------------------------------------------------------------
-- 2. Searches (the app can't read or write this table directly)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.search_events (
  id         bigserial PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now(),
  user_id    uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  city       text,
  area       text,          -- a name from search_areas, or NULL when the text named no known area
  query      text           -- what was typed, at most 80 characters (admin only)
);
CREATE INDEX IF NOT EXISTS search_events_recent ON public.search_events (created_at DESC);
ALTER TABLE public.search_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.search_events FROM anon, authenticated;

-- How many different people must search an area before it is shown
INSERT INTO public.app_settings (key, value) VALUES ('demand', '{"min_people": 3}')
ON CONFLICT (key) DO NOTHING;

CREATE OR REPLACE FUNCTION public.demand_min_people()
RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT GREATEST(1, COALESCE((SELECT (value->>'min_people')::int FROM public.app_settings WHERE key = 'demand'), 3));
$$;


-- ---------------------------------------------------------------------
-- 3. The app calls this when a logged-in person searches with text
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.record_search(_city text, _query text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _uid  uuid := auth.uid();
  _q    text := lower(trim(regexp_replace(COALESCE(_query, ''), '\s+', ' ', 'g')));
  _c    text := NULLIF(trim(COALESCE(_city, '')), '');
  _area text;
BEGIN
  IF _uid IS NULL OR length(_q) < 3 THEN RETURN; END IF;
  _q := left(_q, 80);

  -- The same search again within 10 minutes is not counted twice,
  -- and one person can add at most 100 searches a day
  IF EXISTS (SELECT 1 FROM public.search_events
             WHERE user_id = _uid AND query = _q AND created_at > now() - interval '10 minutes')
     OR (SELECT count(*) FROM public.search_events
         WHERE user_id = _uid AND created_at > now() - interval '1 day') >= 100 THEN
    RETURN;
  END IF;

  SELECT a.name INTO _area
  FROM public.search_areas a
  WHERE a.is_active
    AND (_c IS NULL OR lower(a.city) = lower(_c))
    AND (position(lower(a.name) IN _q) > 0
         OR EXISTS (SELECT 1 FROM unnest(a.aliases) al WHERE position(al IN _q) > 0))
  ORDER BY length(a.name) DESC
  LIMIT 1;

  IF _area IS NOT NULL AND _c IS NULL THEN
    SELECT a.city INTO _c FROM public.search_areas a WHERE a.name = _area LIMIT 1;
  END IF;

  INSERT INTO public.search_events (user_id, city, area, query) VALUES (_uid, _c, _area, _q);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.record_search(text, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.record_search(text, text) TO authenticated;


-- ---------------------------------------------------------------------
-- 4. What everyone sees: area names only, most-searched first, and
--    whether a private space is already listed there. No counts.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.top_search_areas(_limit integer DEFAULT 6)
RETURNS TABLE (city text, area text, needs_spaces boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT e.city, e.area,
         NOT EXISTS (SELECT 1 FROM public.parking_spaces ps
                     WHERE ps.status = 'approved' AND ps.is_available
                       AND ps.monthly_enabled AND ps.monthly_price > 0
                       AND ps.address ILIKE '%' || e.area || '%') AS needs_spaces
  FROM public.search_events e
  WHERE e.area IS NOT NULL AND e.user_id IS NOT NULL
    AND e.created_at > now() - interval '30 days'
  GROUP BY e.city, e.area
  HAVING count(DISTINCT e.user_id) >= public.demand_min_people()
  ORDER BY count(DISTINCT e.user_id) DESC, count(*) DESC, e.area
  LIMIT LEAST(GREATEST(COALESCE(_limit, 6), 1), 20);
$$;
GRANT EXECUTE ON FUNCTION public.top_search_areas(integer) TO anon, authenticated;


-- ---------------------------------------------------------------------
-- 5. What the admin sees: the real numbers, and text that matched no area
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_search_stats(_days integer DEFAULT 30)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE _since timestamptz := now() - make_interval(days => LEAST(GREATEST(COALESCE(_days, 30), 1), 365));
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Admins only'; END IF;
  RETURN jsonb_build_object(
    'min_people', public.demand_min_people(),
    'total', (SELECT count(*) FROM public.search_events WHERE created_at > _since),
    'areas', COALESCE((SELECT jsonb_agg(x) FROM (
        SELECT e.city, e.area, count(*) AS searches, count(DISTINCT e.user_id) AS people,
               (SELECT count(*) FROM public.parking_spaces ps
                 WHERE ps.status = 'approved' AND ps.is_available AND ps.monthly_enabled AND ps.monthly_price > 0
                   AND ps.address ILIKE '%' || e.area || '%') AS spaces
        FROM public.search_events e
        WHERE e.area IS NOT NULL AND e.created_at > _since
        GROUP BY e.city, e.area
        ORDER BY count(DISTINCT e.user_id) DESC, count(*) DESC
        LIMIT 50) x), '[]'::jsonb),
    'unmatched', COALESCE((SELECT jsonb_agg(y) FROM (
        SELECT e.query, e.city, count(*) AS searches, count(DISTINCT e.user_id) AS people
        FROM public.search_events e
        WHERE e.area IS NULL AND e.created_at > _since
        GROUP BY e.query, e.city
        ORDER BY count(DISTINCT e.user_id) DESC, count(*) DESC
        LIMIT 30) y), '[]'::jsonb)
  );
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_search_stats(integer) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_search_stats(integer) TO authenticated;


-- ---------------------------------------------------------------------
-- Result row
-- ---------------------------------------------------------------------
SELECT
  'Update 18 installed' AS status,
  (SELECT count(*) FROM public.search_areas)  AS known_areas,
  (SELECT count(*) FROM public.search_events) AS searches_saved,
  public.demand_min_people()                  AS people_needed_before_an_area_shows;
