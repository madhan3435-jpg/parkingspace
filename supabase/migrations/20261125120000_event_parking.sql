-- =====================================================================
-- Update 27: event parking
-- Run AFTER 20261124120000_traffic_police_places.sql.
-- Safe to run more than once.
--
--   Parking that the traffic police arrange for a festival or an event,
--   for a few days only. The admin types it in from the police advisory.
--
--   Who sees what:
--     Logged-in people see an event from 2 days before it starts until
--     30 days after it ends. After the last day the app says it is over.
--     Visitors see only the title and the dates (no places).
--     Admins see everything, and are the only ones who can add or change.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. The table
-- ---------------------------------------------------------------------
-- groups: [{"from": "Mirchowk", "places": ["School ground", "Bus terminal parking"]}, ...]
--         "from" may be empty when the advisory does not split by direction.
CREATE TABLE IF NOT EXISTS public.event_parking (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title      text NOT NULL CHECK (length(trim(title)) BETWEEN 2 AND 120),
  city       text NOT NULL DEFAULT 'Hyderabad',
  area       text,
  starts_on  date NOT NULL,
  ends_on    date NOT NULL,
  source     text,
  note       text,
  groups     jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(groups) = 'array'),
  is_hidden  boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT event_parking_dates_check CHECK (ends_on >= starts_on)
);

ALTER TABLE public.event_parking ENABLE ROW LEVEL SECURITY;

-- Today in India (the dates on an advisory are Indian dates)
CREATE OR REPLACE FUNCTION public.india_today()
RETURNS date LANGUAGE sql STABLE AS $$
  SELECT (now() AT TIME ZONE 'Asia/Kolkata')::date;
$$;

DROP POLICY IF EXISTS "Logged-in users can view event parking" ON public.event_parking;
CREATE POLICY "Logged-in users can view event parking"
  ON public.event_parking FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(), 'admin')
    OR (NOT is_hidden
        AND starts_on - 2 <= public.india_today()
        AND ends_on + 30 >= public.india_today())
  );

DROP POLICY IF EXISTS "Admins can add event parking" ON public.event_parking;
CREATE POLICY "Admins can add event parking"
  ON public.event_parking FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Admins can change event parking" ON public.event_parking;
CREATE POLICY "Admins can change event parking"
  ON public.event_parking FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Admins can delete event parking" ON public.event_parking;
CREATE POLICY "Admins can delete event parking"
  ON public.event_parking FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

REVOKE ALL ON public.event_parking FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.event_parking TO authenticated;

DROP TRIGGER IF EXISTS update_event_parking_updated_at ON public.event_parking;
CREATE TRIGGER update_event_parking_updated_at
  BEFORE UPDATE ON public.event_parking
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


-- ---------------------------------------------------------------------
-- 2. For visitors: which events have parking right now (no places)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.event_parking_teaser()
RETURNS TABLE (title text, city text, starts_on date, ends_on date)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT e.title, e.city, e.starts_on, e.ends_on
  FROM public.event_parking e
  WHERE NOT e.is_hidden
    AND e.starts_on - 2 <= public.india_today()
    AND e.ends_on >= public.india_today()
  ORDER BY e.starts_on
  LIMIT 5;
$$;
GRANT EXECUTE ON FUNCTION public.event_parking_teaser() TO anon, authenticated;


-- ---------------------------------------------------------------------
-- 3. The first one: Diwali 2026 at Charminar (already over, so it shows
--    as "was available up to 11 Nov"). Added only while the table is
--    empty, so it does not come back if the admin deletes it later and
--    other events exist.
-- ---------------------------------------------------------------------
INSERT INTO public.event_parking (title, city, area, starts_on, ends_on, source, note, groups)
SELECT
  'Diwali at Bhagyalaxmi Temple, Charminar', 'Hyderabad', 'Charminar',
  DATE '2026-11-06', DATE '2026-11-11',
  'Hyderabad Traffic Police traffic advisory',
  'Roads the police expected to be crowded: Madina to Charminar, Murgi Chowk to Charminar, Shah Ali Banda to Charminar.',
  '[
    {"from": "Mirchowk", "places": ["Mufeed Ul Anam School Ground (Boys)", "Sardar Mahal Road (back side of the school playground)"]},
    {"from": "Shah Ali Banda", "places": ["Charminar Bus Terminal Parking", "Unani Hospital premises"]},
    {"from": "Madina, Nayapool", "places": ["SYJ Complex", "Govt. Girls High School, Kali Kaman (only Sunday)"]},
    {"from": "Puranapool, Begum Bazar", "places": ["MJ Bridge", "Govt. City College", "QQ Stadium"]},
    {"from": "Hussainialam", "places": ["New Murgi Chowk", "Khilwath Road", "Jhulu Kana, Laad Bazar", "Kilwath Road and Kilwath Ground"]}
  ]'::jsonb
WHERE NOT EXISTS (SELECT 1 FROM public.event_parking);


-- ---------------------------------------------------------------------
-- Result row
-- ---------------------------------------------------------------------
SELECT
  'Update 27 installed' AS status,
  count(*)                                                        AS events,
  count(*) FILTER (WHERE ends_on >= public.india_today())         AS live_or_coming,
  count(*) FILTER (WHERE ends_on <  public.india_today())         AS past
FROM public.event_parking;
