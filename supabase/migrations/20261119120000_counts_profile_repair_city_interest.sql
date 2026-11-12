-- =====================================================================
-- Update 20: profile repair, counts for visitors, city interest,
--            places of worship
-- Run AFTER 20261118120000_chennai_bengaluru.sql. Safe to run more than once.
--
--   1. Old accounts that have no profile record get one, so their name
--      and mobile number can be saved (and are not asked for again).
--   2. Visitors who are not logged in can see HOW MANY parking places
--      there are in each city, and near an area they type. Never names,
--      addresses or locations. Those stay behind login.
--   3. "Tell me when it opens": a logged-in person can say they want
--      monthly passes in a city. Admin sees how many asked.
--   4. Only Hyderabad, Chennai and Bengaluru stay in the city list.
--   5. A new kind of public place: place of worship.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. Profile repair
-- ---------------------------------------------------------------------
INSERT INTO public.profiles (user_id, full_name, email, phone)
SELECT u.id,
       NULLIF(trim(u.raw_user_meta_data->>'full_name'), ''),
       u.email,
       NULLIF(trim(u.raw_user_meta_data->>'phone'), '')
FROM auth.users u
WHERE NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.user_id = u.id)
ON CONFLICT (user_id) DO NOTHING;

-- Profiles that exist but lost the name or number given at sign-up
UPDATE public.profiles p
SET full_name = COALESCE(NULLIF(trim(p.full_name), ''), NULLIF(trim(u.raw_user_meta_data->>'full_name'), '')),
    phone     = COALESCE(NULLIF(trim(p.phone), ''),     NULLIF(trim(u.raw_user_meta_data->>'phone'), ''))
FROM auth.users u
WHERE u.id = p.user_id
  AND ((COALESCE(trim(p.full_name), '') = '' AND COALESCE(trim(u.raw_user_meta_data->>'full_name'), '') <> '')
    OR (COALESCE(trim(p.phone), '') = ''     AND COALESCE(trim(u.raw_user_meta_data->>'phone'), '') <> ''));

-- Everyone has at least the basic role
INSERT INTO public.user_roles (user_id, role)
SELECT u.id, 'driver' FROM auth.users u
WHERE NOT EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = u.id)
ON CONFLICT (user_id, role) DO NOTHING;


-- ---------------------------------------------------------------------
-- 2. Counts for everyone (numbers only)
-- ---------------------------------------------------------------------
-- A private space that can be booked right now
CREATE OR REPLACE FUNCTION public.space_is_listed(ps public.parking_spaces)
RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT ps.status = 'approved' AND ps.is_available
     AND ps.monthly_enabled AND COALESCE(ps.monthly_price, 0) > 0
     AND (ps.closed_from IS NULL OR ps.closed_from > now() OR ps.closed_until <= now());
$$;

-- One row per active city: private spaces and CONFIRMED public places
CREATE OR REPLACE FUNCTION public.parking_counts()
RETURNS TABLE (city text, private_spaces integer, public_places integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT c.name,
         (SELECT count(*)::int FROM public.parking_spaces ps
           WHERE ps.city_id = c.id AND public.space_is_listed(ps)),
         (SELECT count(*)::int FROM public.public_places pp
           WHERE lower(pp.city) = lower(c.name) AND pp.confirmed AND NOT pp.is_hidden)
  FROM public.cities c
  WHERE c.is_active
  ORDER BY 2 DESC, 3 DESC, c.name;
$$;
GRANT EXECUTE ON FUNCTION public.parking_counts() TO anon, authenticated;

-- "Check your area": how many places mention this text. Numbers only.
CREATE OR REPLACE FUNCTION public.area_parking_count(_text text)
RETURNS TABLE (private_spaces integer, public_places integer)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE _q text := trim(regexp_replace(COALESCE(_text, ''), '[%_\\]', '', 'g'));
BEGIN
  IF length(_q) < 3 OR length(_q) > 60 THEN
    RETURN QUERY SELECT 0, 0;
    RETURN;
  END IF;
  RETURN QUERY SELECT
    (SELECT count(*)::int FROM public.parking_spaces ps
      WHERE public.space_is_listed(ps)
        AND (ps.address ILIKE '%' || _q || '%' OR ps.name ILIKE '%' || _q || '%')),
    (SELECT count(*)::int FROM public.public_places pp
      WHERE pp.confirmed AND NOT pp.is_hidden
        AND (pp.name ILIKE '%' || _q || '%' OR pp.where_text ILIKE '%' || _q || '%' OR pp.city ILIKE _q));
END;
$$;
GRANT EXECUTE ON FUNCTION public.area_parking_count(text) TO anon, authenticated;


-- ---------------------------------------------------------------------
-- 3. "Tell me when it opens"
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.city_interest (
  user_id    uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  city       text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, city)
);
ALTER TABLE public.city_interest ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "People see their own city interest" ON public.city_interest;
CREATE POLICY "People see their own city interest" ON public.city_interest FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));
REVOKE ALL ON public.city_interest FROM anon, authenticated;
GRANT SELECT ON public.city_interest TO authenticated;

CREATE OR REPLACE FUNCTION public.tell_me_city(_city text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _name text;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  SELECT c.name INTO _name FROM public.cities c WHERE lower(c.name) = lower(trim(_city)) AND c.is_active;
  IF _name IS NULL THEN RAISE EXCEPTION 'City not found'; END IF;
  INSERT INTO public.city_interest (user_id, city) VALUES (auth.uid(), _name)
  ON CONFLICT (user_id, city) DO NOTHING;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.tell_me_city(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.tell_me_city(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_city_interest()
RETURNS TABLE (city text, people integer)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Admins only'; END IF;
  RETURN QUERY SELECT ci.city, count(*)::int FROM public.city_interest ci GROUP BY ci.city ORDER BY 2 DESC, 1;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_city_interest() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_city_interest() TO authenticated;


-- ---------------------------------------------------------------------
-- 4. Only the three cities we work in
-- ---------------------------------------------------------------------
UPDATE public.cities SET is_active = (name IN ('Hyderabad', 'Chennai', 'Bengaluru'));


-- ---------------------------------------------------------------------
-- 5. Place of worship as a kind of public place
-- ---------------------------------------------------------------------
ALTER TABLE public.public_places DROP CONSTRAINT IF EXISTS public_places_kind_check;
ALTER TABLE public.public_places ADD CONSTRAINT public_places_kind_check
  CHECK (kind IN ('metro', 'railway', 'bus', 'airport', 'city', 'mall', 'tourist', 'worship'));


-- ---------------------------------------------------------------------
-- Result row
-- ---------------------------------------------------------------------
SELECT
  'Update 20 installed' AS status,
  (SELECT count(*) FROM auth.users u WHERE NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.user_id = u.id)) AS accounts_without_a_profile,
  (SELECT count(*) FROM public.profiles WHERE COALESCE(trim(phone), '') = '') AS profiles_without_a_mobile_number,
  (SELECT string_agg(city || ': ' || private_spaces || ' private, ' || public_places || ' public', ' | ') FROM public.parking_counts()) AS counts;
