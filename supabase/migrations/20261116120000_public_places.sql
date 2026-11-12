-- =====================================================================
-- Update 16: public parking places (shown for information only)
-- Run AFTER 20261115120000_monthly_only.sql. Safe to run more than once.
--
--   Metro stations, bus stations, railway stations, the airport, city
--   parking, malls and tourist places in Hyderabad. People who are logged
--   in see them with Car / Bike and a Directions button. Nothing is booked
--   or paid through the app for these places.
--
--   Admin -> Settings -> Public parking places: confirm, edit, add, hide.
--   Running this again never overwrites what the admin has changed.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. Table
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.public_places (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind       text NOT NULL CHECK (kind IN ('metro', 'railway', 'bus', 'airport', 'city', 'mall', 'tourist')),
  name       text NOT NULL CHECK (length(trim(name)) BETWEEN 2 AND 120),
  city       text NOT NULL DEFAULT 'Hyderabad',
  car        text NOT NULL DEFAULT 'unknown' CHECK (car  IN ('yes', 'no', 'unknown')),
  bike       text NOT NULL DEFAULT 'unknown' CHECK (bike IN ('yes', 'no', 'unknown')),
  where_text text,                               -- "Gate side C", "Platform 10 side"
  note       text,                               -- one extra line for this place
  confirmed  boolean NOT NULL DEFAULT false,     -- false = "Parking not confirmed yet"
  latitude   double precision CHECK (latitude  BETWEEN -90 AND 90),
  longitude  double precision CHECK (longitude BETWEEN -180 AND 180),
  pin_exact  boolean NOT NULL DEFAULT false,     -- false = the pin is roughly placed
  maps_query text,                               -- what Directions searches for in Google Maps
  is_hidden  boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (kind, name)
);

ALTER TABLE public.public_places ENABLE ROW LEVEL SECURITY;

-- People who are logged in can see places that are not hidden; admins see all
DROP POLICY IF EXISTS "Logged-in users can view public places" ON public.public_places;
CREATE POLICY "Logged-in users can view public places"
  ON public.public_places FOR SELECT TO authenticated
  USING (NOT is_hidden OR public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Admins can add public places" ON public.public_places;
CREATE POLICY "Admins can add public places"
  ON public.public_places FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Admins can change public places" ON public.public_places;
CREATE POLICY "Admins can change public places"
  ON public.public_places FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Admins can delete public places" ON public.public_places;
CREATE POLICY "Admins can delete public places"
  ON public.public_places FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

REVOKE ALL ON public.public_places FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.public_places TO authenticated;

DROP TRIGGER IF EXISTS update_public_places_updated_at ON public.public_places;
CREATE TRIGGER update_public_places_updated_at
  BEFORE UPDATE ON public.public_places
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


-- ---------------------------------------------------------------------
-- 2. The first list (researched 12 Nov 2026). Places already in the
--    table are left exactly as they are.
--    Metro pins come from the metro's own open timetable data.
-- ---------------------------------------------------------------------
INSERT INTO public.public_places
  (kind, name, car, bike, where_text, note, confirmed, latitude, longitude, pin_exact, maps_query)
VALUES
  ('metro', 'Miyapur Metro Station', 'yes', 'yes', 'Gate side C', NULL, true, 17.4965452, 78.3730262, true, 'Miyapur Metro Station, Hyderabad'),
  ('metro', 'JNTU College Metro Station', 'no', 'yes', 'Gate side A', NULL, true, 17.4987037, 78.3888668, true, 'JNTU College Metro Station, Hyderabad'),
  ('metro', 'KPHB Colony Metro Station', 'no', 'yes', 'Gate side A', NULL, true, 17.4937602, 78.4018258, true, 'KPHB Colony Metro Station, Hyderabad'),
  ('metro', 'Kukatpally Metro Station', 'yes', 'yes', 'Gate side C', NULL, true, 17.4849033, 78.4117896, true, 'Kukatpally Metro Station, Hyderabad'),
  ('metro', 'Balanagar Metro Station', 'unknown', 'unknown', NULL, NULL, false, 17.4767464, 78.4221082, true, 'Balanagar Metro Station, Hyderabad'),
  ('metro', 'Moosapet Metro Station', 'no', 'yes', 'Between gate sides A and B', NULL, true, 17.4718855, 78.4261182, true, 'Moosapet Metro Station, Hyderabad'),
  ('metro', 'Bharat Nagar Metro Station', 'yes', 'yes', 'Gate side A (railway''s parking)', NULL, true, 17.4629092, 78.4305364, true, 'Bharat Nagar Metro Station, Hyderabad'),
  ('metro', 'Erragadda Metro Station', 'no', 'yes', 'Gate side C', NULL, true, 17.4570487, 78.4335811, true, 'Erragadda Metro Station, Hyderabad'),
  ('metro', 'SR Nagar Metro Station', 'no', 'yes', 'Gate side A', NULL, true, 17.4431205, 78.4407241, true, 'SR Nagar Metro Station, Hyderabad'),
  ('metro', 'Ameerpet Metro Station', 'no', 'yes', 'Gate side B', NULL, true, 17.4357214, 78.4447933, true, 'Ameerpet Metro Station, Hyderabad'),
  ('metro', 'Punjagutta Metro Station', 'yes', 'yes', 'Gate side B', NULL, true, 17.4289362, 78.450955, true, 'Punjagutta Metro Station, Hyderabad'),
  ('metro', 'Irrum Manzil Metro Station', 'yes', 'yes', 'Gate side B', NULL, true, 17.4202292, 78.4563489, true, 'Irrum Manzil Metro Station, Hyderabad'),
  ('metro', 'Khairatabad Metro Station', 'unknown', 'unknown', NULL, NULL, false, 17.4116323, 78.4608678, true, 'Khairatabad Metro Station, Hyderabad'),
  ('metro', 'Assembly Metro Station', 'unknown', 'unknown', NULL, NULL, false, 17.3979907, 78.4708797, true, 'Assembly Metro Station, Hyderabad'),
  ('metro', 'Nampally: metro and railway station', 'yes', 'yes', 'Gate sides A and B, next to the railway station', 'The automated parking complex is also here.', true, 17.392222, 78.4701612, true, 'Nampally Metro Station, Hyderabad'),
  ('metro', 'Malakpet Metro Station', 'no', 'yes', 'Gate side C', NULL, true, 17.3771888, 78.4939356, true, 'Malakpet Metro Station, Hyderabad'),
  ('metro', 'Dilsukhnagar Metro Station', 'no', 'yes', 'Between gate sides A and B', NULL, true, 17.3685493, 78.5253873, true, 'Dilsukhnagar Metro Station, Hyderabad'),
  ('metro', 'Chaitanyapuri Metro Station', 'no', 'yes', 'Between gate sides A and B', NULL, true, 17.3681501, 78.5381335, true, 'Chaitanyapuri Metro Station, Hyderabad'),
  ('metro', 'Victoria Memorial Metro Station', 'no', 'yes', 'Between gate sides A and C', NULL, true, 17.3618565, 78.5439622, true, 'Victoria Memorial Metro Station, Hyderabad'),
  ('metro', 'LB Nagar Metro Station', 'no', 'yes', 'Between gate sides B and C', NULL, true, 17.349846, 78.5479412, true, 'LB Nagar Metro Station, Hyderabad'),
  ('metro', 'Nagole Metro Station', 'yes', 'yes', 'Gate sides A and C', NULL, true, 17.3907683, 78.5588222, true, 'Nagole Metro Station, Hyderabad'),
  ('metro', 'Uppal Metro Station', 'unknown', 'unknown', NULL, NULL, false, 17.4000665, 78.5601868, true, 'Uppal Metro Station, Hyderabad'),
  ('metro', 'Stadium Metro Station', 'yes', 'yes', 'Gate sides A and B', NULL, true, 17.4074002, 78.5542531, true, 'Stadium Metro Station, Hyderabad'),
  ('metro', 'NGRI Metro Station', 'no', 'yes', 'Gate sides A and B', NULL, true, 17.4148264, 78.5463345, true, 'NGRI Metro Station, Hyderabad'),
  ('metro', 'Habsiguda Metro Station', 'yes', 'yes', 'Between gate sides A and B', NULL, true, 17.42018, 78.540548, true, 'Habsiguda Metro Station, Hyderabad'),
  ('metro', 'Tarnaka Metro Station', 'yes', 'yes', 'Cars at gate side D (railway''s parking), bikes at B and C', NULL, true, 17.4274418, 78.5300079, true, 'Tarnaka Metro Station, Hyderabad'),
  ('metro', 'Mettuguda Metro Station', 'no', 'yes', 'Gate sides A and C', NULL, true, 17.4355207, 78.5195754, true, 'Mettuguda Metro Station, Hyderabad'),
  ('metro', 'Secunderabad East Metro Station', 'unknown', 'yes', 'Bikes at gate side D', 'Car parking on this side belongs to the railway and is restricted while the station is rebuilt. For cars, use the railway station''s Platform 10 side.', true, 17.4357184, 78.5054623, true, 'Secunderabad East Metro Station, Hyderabad'),
  ('metro', 'Parade Ground Metro Station (JBS)', 'yes', 'yes', 'Gate sides B, C and D', NULL, true, 17.4431943, 78.4974687, true, 'Parade Ground Metro Station, Secunderabad'),
  ('metro', 'Paradise Metro Station', 'no', 'yes', 'Gate side B', NULL, true, 17.4434668, 78.4862436, true, 'Paradise Metro Station, Hyderabad'),
  ('metro', 'Begumpet Metro Station', 'no', 'yes', 'Gate side B', NULL, true, 17.4375661, 78.4569341, true, 'Begumpet Metro Station, Hyderabad'),
  ('metro', 'Yusufguda Metro Station', 'yes', 'yes', 'Gate side C', NULL, true, 17.4351132, 78.4273216, true, 'Yusufguda Metro Station, Hyderabad'),
  ('metro', 'HITEC City Metro Station', 'yes', 'yes', 'Gate side B', NULL, true, 17.4490055, 78.3831376, true, 'HITEC City Metro Station, Hyderabad'),
  ('metro', 'Raidurg Metro Station', 'no', 'yes', 'Gate side A', NULL, true, 17.4422, 78.3772, true, 'Raidurg Metro Station, Hyderabad'),
  ('metro', 'Secunderabad West Metro Station', 'no', 'yes', 'Gate sides A and D', NULL, true, 17.4338034, 78.4995181, true, 'Secunderabad West Metro Station, Hyderabad'),
  ('metro', 'Musheerabad Metro Station', 'unknown', 'unknown', NULL, NULL, false, 17.4178744, 78.4995051, true, 'Musheerabad Metro Station, Hyderabad'),
  ('bus', 'MGBS: bus station and metro', 'yes', 'yes', 'Near the bus station''s main entrance', NULL, true, 17.3797886, 78.4861571, true, 'Mahatma Gandhi Bus Station MGBS, Hyderabad'),
  ('bus', 'Jubilee Bus Station (JBS)', 'yes', 'yes', 'Near the main entrance', NULL, true, 17.4487527, 78.496483, true, 'Jubilee Bus Station JBS, Secunderabad'),
  ('railway', 'Secunderabad Railway Station', 'yes', 'yes', 'Basement parking, Platform 10 side', 'The station is being rebuilt. Parking on the Platform 1 side is restricted.', true, 17.4338034, 78.4995181, true, 'Secunderabad Railway Station Platform 10 entrance'),
  ('railway', 'Cherlapalli Railway Terminal', 'yes', 'yes', 'At the new station building', NULL, true, NULL, NULL, false, 'Cherlapalli Railway Station, Hyderabad'),
  ('railway', 'Kacheguda Railway Station', 'unknown', 'unknown', NULL, NULL, false, 17.3895, 78.501, false, 'Kacheguda Railway Station, Hyderabad'),
  ('railway', 'Lingampalli Railway Station', 'unknown', 'unknown', 'Near Platform 1', NULL, false, 17.4832, 78.3168, false, 'Lingampalli Railway Station, Hyderabad'),
  ('railway', 'Begumpet Railway Station', 'unknown', 'unknown', NULL, NULL, false, NULL, NULL, false, 'Begumpet Railway Station, Hyderabad'),
  ('airport', 'Rajiv Gandhi International Airport', 'yes', 'yes', 'Car park in front of the terminal', 'Dropping someone? The ramp is free for 8 minutes only. Bikes are not allowed on the ramp.', true, 17.2403, 78.4294, false, 'Rajiv Gandhi International Airport car parking, Shamshabad'),
  ('city', 'KBR Park smart parking (Gate 1)', 'yes', 'yes', 'At KBR Park Gate 1', 'Open 5 AM to 11 PM.', true, NULL, NULL, false, 'KBR Park multi level parking Gate 1, Hyderabad'),
  ('city', 'GHMC office building parking, Abids', 'unknown', 'unknown', NULL, NULL, false, NULL, NULL, false, 'GHMC Office Abids parking, Hyderabad'),
  ('mall', 'Sarath City Capital Mall', 'yes', 'yes', 'Multi-level parking', NULL, true, 17.4577, 78.3636, false, 'Sarath City Capital Mall, Kondapur, Hyderabad'),
  ('mall', 'Inorbit Mall', 'yes', 'yes', 'Parking inside the mall', NULL, true, 17.4344, 78.3866, false, 'Inorbit Mall Cyberabad, Madhapur, Hyderabad'),
  ('mall', 'GVK One', 'yes', 'yes', 'Multi-level parking', NULL, true, 17.4189, 78.4486, false, 'GVK One Mall, Banjara Hills, Hyderabad'),
  ('mall', 'Lulu Mall', 'yes', 'yes', 'Four levels of parking', NULL, true, NULL, NULL, false, 'Lulu Mall, Kukatpally, Hyderabad'),
  ('mall', 'Nexus Hyderabad Mall', 'yes', 'yes', 'Parking inside the mall', NULL, true, 17.4849, 78.3895, false, 'Nexus Hyderabad Mall, Kukatpally'),
  ('mall', 'City Center Mall', 'unknown', 'unknown', 'Basement', NULL, false, NULL, NULL, false, 'City Center Mall, Banjara Hills, Hyderabad'),
  ('mall', 'Hyderabad Central', 'unknown', 'unknown', NULL, NULL, false, NULL, NULL, false, 'Hyderabad Central Mall, Punjagutta'),
  ('tourist', 'Salar Jung Museum', 'yes', 'yes', 'Pay-and-park at the museum', 'Also the nearest parking for Charminar.', true, 17.3713, 78.4804, false, 'Salar Jung Museum parking, Hyderabad'),
  ('tourist', 'Golconda Fort', 'yes', 'yes', 'At the fort entrance', NULL, true, 17.3833, 78.4011, false, 'Golconda Fort parking, Hyderabad'),
  ('tourist', 'Nehru Zoological Park', 'yes', 'yes', 'Near the entrance gate', NULL, true, 17.3509, 78.4513, false, 'Nehru Zoological Park parking, Hyderabad'),
  ('tourist', 'Lumbini Park', 'yes', 'yes', 'At the park', NULL, true, 17.41, 78.4733, false, 'Lumbini Park parking, Hyderabad'),
  ('tourist', 'NTR Gardens', 'unknown', 'unknown', NULL, NULL, false, 17.4127, 78.469, false, 'NTR Gardens, Hyderabad'),
  ('tourist', 'Birla Mandir', 'unknown', 'unknown', NULL, NULL, false, 17.4062, 78.4691, false, 'Birla Mandir, Hyderabad'),
  ('tourist', 'Shilparamam', 'unknown', 'unknown', NULL, NULL, false, 17.4526, 78.3802, false, 'Shilparamam, Madhapur, Hyderabad'),
  ('tourist', 'Qutb Shahi Tombs', 'unknown', 'unknown', NULL, NULL, false, 17.3949, 78.3968, false, 'Qutb Shahi Tombs, Hyderabad'),
  ('tourist', 'Chowmahalla Palace', 'unknown', 'unknown', NULL, NULL, false, 17.3578, 78.4717, false, 'Chowmahalla Palace, Hyderabad'),
  ('tourist', 'Ramoji Film City', 'unknown', 'unknown', NULL, NULL, false, 17.2543, 78.6808, false, 'Ramoji Film City, Hyderabad')
ON CONFLICT (kind, name) DO NOTHING;


-- ---------------------------------------------------------------------
-- Result row
-- ---------------------------------------------------------------------
SELECT
  'Update 16 installed' AS status,
  count(*)                                   AS places,
  count(*) FILTER (WHERE confirmed)          AS confirmed,
  count(*) FILTER (WHERE NOT confirmed)      AS not_confirmed_yet,
  count(*) FILTER (WHERE latitude IS NULL)   AS without_a_pin
FROM public.public_places;
