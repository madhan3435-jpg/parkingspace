-- =====================================================================
-- Update 26: parking places listed by Hyderabad Traffic Police, and IKEA
-- Run AFTER 20261123120000_space_details_number_choice.sql.
-- Safe to run more than once.
--
--   Source: "Parking Zones in Greater Hyderabad" on the Hyderabad Traffic
--   Police website (echallan.tspolice.gov.in/htp/parking.html), launched
--   in October 2026. The page gives names only: no fees, no timings, and
--   car / bike only for the Malakpet places.
--
--   1. 42 places from that page are added to Public parking. They are
--      marked "not confirmed" until someone checks them on the spot.
--      No map pins: Directions searches Google Maps by name.
--   2. Three places already in the app get a line saying the police
--      list them too (only if the admin has not written a note there).
--   3. IKEA store, HITEC City is added (car and bike, confirmed).
--
--   Left out on purpose: lorry and school-bus parking, and places with
--   no exact spot (bare road or village names). A place the admin
--   deleted is not added again.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. Places from the traffic police list
-- ---------------------------------------------------------------------
INSERT INTO public.public_places
  (kind, name, city, car, bike, where_text, note, confirmed, latitude, longitude, pin_exact, maps_query)
SELECT v.kind, v.name, 'Hyderabad', v.car, v.bike, v.where_text,
       'Listed as a parking place by Hyderabad Traffic Police (October 2026). Not checked by us yet.'
         || COALESCE(' ' || v.extra, ''),
       false, NULL, NULL, false, v.maps_query
FROM (VALUES
  -- Panjagutta
  ('city', 'Open place near IAS Quarters and Excise police station, Panjagutta', 'unknown', 'unknown', 'Near Panjagutta Metro Station, on the Ameerpet side', NULL, 'IAS Quarters Panjagutta Hyderabad'),
  ('city', 'Open place at IAS Quarters, Officers Colony bylane, Panjagutta', 'unknown', 'unknown', 'Officers Colony bylane, near Panjagutta junction', NULL, 'IAS Quarters Officers Colony Panjagutta Hyderabad'),
  ('city', 'Open land at Green Land Guest House, Greenlands junction', 'unknown', 'unknown', 'Near Greenlands junction, opposite Plaza Hotel', NULL, 'Green Land Junction Plaza Hotel Hyderabad'),
  ('city', 'Open place behind Ayyappa Swamy Temple, Panjagutta', 'unknown', 'unknown', 'Back side of the temple, beside Jaya Garden bylane', NULL, 'Ayyappa Swamy Temple Jaya Garden Panjagutta Hyderabad'),
  -- Saifabad
  ('city', 'NTR Ghat parking, Necklace Road', 'unknown', 'unknown', 'At NTR Ghat', 'Also named in police advisories for events at Tank Bund.', 'NTR Ghat Parking Hyderabad'),
  ('city', 'HMDA Ground parking', 'unknown', 'unknown', NULL, 'Also named in police advisories for events at Tank Bund.', 'HMDA Ground Hyderabad'),
  ('city', 'Prasads multiplex (IMAX) parking, Necklace Road', 'unknown', 'unknown', 'In front of the multiplex', 'Also named in police advisories for events at Tank Bund.', 'Prasads IMAX Parking Hyderabad'),
  ('railway', 'Lakdikapul MMTS Station parking', 'unknown', 'unknown', 'Beside Shah Ghouse Hotel', NULL, 'Lakdikapul MMTS Parking Shah Ghouse Hotel Hyderabad'),
  ('railway', 'Khairatabad MMTS Station parking', 'unknown', 'unknown', 'Beside the MMTS station', NULL, 'Khairatabad MMTS Parking Hyderabad'),
  -- Abids
  ('city', 'Mahaboobia Gate parking, Abids', 'unknown', 'unknown', 'At Mahaboobia Gate', NULL, 'Mahaboobia Gate Hyderabad'),
  ('city', 'Roadside from Hyderabad Collector Office to BSNL Bhavan', 'unknown', 'unknown', 'Along the road between the two buildings', NULL, 'Hyderabad Collector Office BSNL Bhavan'),
  -- Sultan Bazar (Koti)
  ('city', 'Koti Women''s College parking', 'unknown', 'unknown', 'At Koti Women''s College', NULL, 'Koti Womens College Hyderabad'),
  ('city', 'DMHS parking, Koti', 'unknown', 'unknown', 'At DMHS, Koti', NULL, 'DMHS Koti Hyderabad'),
  ('city', 'SBI Main Branch parking, Koti', 'unknown', 'unknown', 'At the SBI Main Branch', NULL, 'SBI Main Branch Koti Hyderabad'),
  ('city', 'Victory Playground parking, Koti', 'unknown', 'unknown', 'At Victory Playground', NULL, 'Victory Playground Koti Hyderabad'),
  ('city', 'VV College parking, Koti', 'unknown', 'unknown', 'At VV College', NULL, 'VV College Koti Hyderabad'),
  ('city', 'Hanuman Vyamshala parking, Koti', 'unknown', 'unknown', 'At Hanuman Vyamshala', NULL, 'Hanuman Vyamshala Koti Hyderabad'),
  -- Kachiguda
  ('city', 'R.G. Kedia College parking, Chaderghat', 'unknown', 'unknown', 'At the college', NULL, 'RG Kedia College Chaderghat Hyderabad'),
  ('city', 'Government Junior College parking, Barkatpura', 'unknown', 'unknown', 'Rajendra Nagar Colony, Barkatpura', NULL, 'Government Junior College Rajendra Nagar Colony Barkatpura Hyderabad'),
  ('city', 'GHMC Ground, Nehru Nagar', 'unknown', 'unknown', 'Near Uma Maheshwari Temple', NULL, 'GHMC Ground Uma Maheshwari Temple Nehru Nagar Hyderabad'),
  ('city', 'MCH Ground, Amberpet', 'unknown', 'unknown', NULL, NULL, 'MCH Ground Amberpet Hyderabad'),
  -- Gandhinagar
  ('city', 'NTR Stadium parking', 'unknown', 'unknown', 'At NTR Stadium', 'Also named in police advisories for events at Tank Bund.', 'NTR Stadium Hyderabad'),
  ('city', 'DBR Mills parking, Lower Tank Bund', 'unknown', 'unknown', 'At DBR Mills', NULL, 'DBR Mills Hyderabad'),
  ('city', 'Tourism parking, Lower Tank Bund', 'unknown', 'unknown', 'On Lower Tank Bund', NULL, 'Lower Tank Bund Hyderabad'),
  ('city', 'PET College parking', 'unknown', 'unknown', 'At the college', NULL, 'PET College Hyderabad'),
  -- Chilakalaguda
  ('city', 'Mettuguda junction (bus stop) parking', 'unknown', 'unknown', 'At the bus stop', NULL, 'Mettuguda Junction Hyderabad'),
  ('city', 'St. Anthony Church parking, Mettuguda', 'unknown', 'unknown', 'At the church', NULL, 'St Anthony Church Mettuguda Hyderabad'),
  -- Mahankali (Secunderabad)
  ('city', 'Swapnalok Complex parking, SD Road', 'unknown', 'unknown', 'SD Road, Secunderabad', NULL, 'Swapnalok Complex SD Road Secunderabad Hyderabad'),
  ('city', 'MG Statue parking, MG Road, Secunderabad', 'yes', 'yes', 'At the MG Statue', 'Car and bike are from an older traffic police list.', 'MG Statue MG Road Secunderabad Hyderabad'),
  -- SR Nagar, Banjara Hills, Asif Nagar, Rajendra Nagar, Charminar
  ('city', 'Parking in front of Satyam Theatre', 'unknown', 'unknown', 'In front of the theatre (SR Nagar traffic police area)', NULL, 'Satyam Theater Hyderabad'),
  ('city', 'KBR Park, bylane opposite Road No. 14', 'unknown', 'unknown', 'Bylane opposite Road No. 14', NULL, 'Opposite Road No 14 Bylane KBR Park Hyderabad'),
  ('city', 'Hockey Stadium parking, Masab Tank', 'unknown', 'unknown', 'At the stadium', NULL, 'Hockey Stadium Masab Tank Hyderabad'),
  ('city', 'Vinayaka Parking, Shivarampally', 'unknown', 'unknown', NULL, NULL, 'Vinayaka Parking Shivarampally Hyderabad'),
  ('city', 'Charminar Bus Terminal parking', 'unknown', 'unknown', 'At the bus terminal', 'Also named in the police advisory for Diwali 2026 at Charminar.', 'Charminar Bus Terminal Hyderabad'),
  -- Malakpet (the only places where the police page says which vehicles)
  ('railway', 'Malakpet MMTS Station parking', 'yes', 'yes', 'At the MMTS station', NULL, 'Malakpet MMTS Railway Station Hyderabad'),
  ('city', 'Service road near Musarambagh Metro Station (near PVR Mall)', 'no', 'yes', 'Service road, PVR Mall side', 'The police page lists this for two-wheelers.', 'Musarambagh Metro Station PVR Mall Hyderabad'),
  ('city', 'Service road near Musarambagh Metro Station (near Malakpet police station)', 'no', 'yes', 'Service road, police station side', 'The police page lists this for two-wheelers.', 'Musarambagh Metro Station Malakpet Police Station Hyderabad'),
  -- Shamshabad
  ('city', 'Parking near McDonald''s, Gaganpahad', 'unknown', 'unknown', 'Near McDonald''s', NULL, 'McDonalds Gaganpahad Hyderabad'),
  ('city', 'Parking near RTC Bus Stand, Shamshabad', 'unknown', 'unknown', 'Near the bus stand', NULL, 'RTC Bus Stand Shamshabad Hyderabad'),
  ('city', 'Parking beside Savera Hotel, Shamshabad', 'unknown', 'unknown', 'Beside the hotel', NULL, 'Savera Hotel Shamshabad Hyderabad'),
  ('city', 'Siddulagutta Kaman parking, Shamshabad', 'unknown', 'unknown', 'At the kaman (arch)', NULL, 'Siddulagutta Kaman Shamshabad Hyderabad'),
  ('city', 'Mallika Complex parking, towards Rallaguda', 'unknown', 'unknown', 'On the road towards Rallaguda', NULL, 'Mallika Complex Rallaguda Hyderabad')
) AS v(kind, name, car, bike, where_text, extra, maps_query)
ON CONFLICT (kind, name) DO NOTHING;


-- ---------------------------------------------------------------------
-- 2. Places already in the app that the police list as well
--    (only where the admin has not written something there already)
-- ---------------------------------------------------------------------
UPDATE public.public_places
SET note = 'Also listed as a parking place by Hyderabad Traffic Police (October 2026).'
WHERE kind = 'tourist' AND name = 'NTR Gardens' AND COALESCE(trim(note), '') = '';

UPDATE public.public_places
SET note = 'Also listed by Hyderabad Traffic Police (October 2026) as the Abids GPO MCH parking complex.'
WHERE kind = 'city' AND name = 'GHMC office building parking, Abids' AND COALESCE(trim(note), '') = '';

UPDATE public.public_places
SET where_text = CASE WHEN COALESCE(trim(where_text), '') = '' THEN 'Back side of the station (RTC Quarters side)' ELSE where_text END,
    note = 'Hyderabad Traffic Police (October 2026) list parking at the back side of the station.'
WHERE kind = 'railway' AND name = 'Kacheguda Railway Station' AND COALESCE(trim(note), '') = '';


-- ---------------------------------------------------------------------
-- 3. IKEA store, HITEC City
-- ---------------------------------------------------------------------
INSERT INTO public.public_places
  (kind, name, city, car, bike, where_text, note, confirmed, latitude, longitude, pin_exact, maps_query)
VALUES
  ('mall', 'IKEA store, HITEC City', 'Hyderabad', 'yes', 'yes', 'Parking at the store',
   'Free parking for people visiting the store. Not meant for leaving a vehicle all day.',
   true, NULL, NULL, false, 'IKEA Hyderabad, HITEC City')
ON CONFLICT (kind, name) DO NOTHING;


-- ---------------------------------------------------------------------
-- Result row
-- ---------------------------------------------------------------------
SELECT
  'Update 26 installed' AS status,
  count(*) FILTER (WHERE city = 'Hyderabad')                                         AS hyderabad_places,
  count(*) FILTER (WHERE city = 'Hyderabad' AND confirmed)                           AS hyderabad_confirmed,
  count(*) FILTER (WHERE note LIKE 'Listed as a parking place by Hyderabad Traffic Police%') AS from_traffic_police,
  count(*) FILTER (WHERE kind = 'mall' AND name = 'IKEA store, HITEC City')          AS ikea
FROM public.public_places;
