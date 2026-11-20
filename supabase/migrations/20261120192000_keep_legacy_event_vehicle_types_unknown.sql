-- Do not label older traffic-advisory events as car-only when the source did not specify vehicle types.
ALTER TABLE public.event_parking DROP CONSTRAINT IF EXISTS event_parking_vehicle_types_check;
ALTER TABLE public.event_parking ALTER COLUMN vehicle_types SET DEFAULT ARRAY[]::text[];
UPDATE public.event_parking
SET vehicle_types = ARRAY[]::text[]
WHERE verified_by_founder IS DISTINCT FROM true;
ALTER TABLE public.event_parking ADD CONSTRAINT event_parking_vehicle_types_check
  CHECK (cardinality(vehicle_types) BETWEEN 0 AND 2 AND vehicle_types <@ ARRAY['car','bike']::text[]);