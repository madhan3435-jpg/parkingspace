-- Add database constraints for parking space validation (PostgreSQL syntax)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'valid_latitude') THEN
    ALTER TABLE public.parking_spaces ADD CONSTRAINT valid_latitude CHECK (latitude BETWEEN -90 AND 90);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'valid_longitude') THEN
    ALTER TABLE public.parking_spaces ADD CONSTRAINT valid_longitude CHECK (longitude BETWEEN -180 AND 180);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'valid_hourly_rate') THEN
    ALTER TABLE public.parking_spaces ADD CONSTRAINT valid_hourly_rate CHECK (hourly_rate >= 0 AND hourly_rate <= 100000);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'valid_total_slots') THEN
    ALTER TABLE public.parking_spaces ADD CONSTRAINT valid_total_slots CHECK (total_slots > 0 AND total_slots <= 10000);
  END IF;
END $$;