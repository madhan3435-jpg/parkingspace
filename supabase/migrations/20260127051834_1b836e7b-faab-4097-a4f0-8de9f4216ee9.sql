-- Add separate rate columns for different vehicle types
ALTER TABLE public.parking_spaces
ADD COLUMN IF NOT EXISTS bike_rate numeric DEFAULT 0 CHECK (bike_rate >= 0 AND bike_rate <= 100000),
ADD COLUMN IF NOT EXISTS car_rate numeric DEFAULT 0 CHECK (car_rate >= 0 AND car_rate <= 100000),
ADD COLUMN IF NOT EXISTS heavy_vehicle_rate numeric DEFAULT 0 CHECK (heavy_vehicle_rate >= 0 AND heavy_vehicle_rate <= 100000),
ADD COLUMN IF NOT EXISTS heavy_vehicle_capacity integer DEFAULT 0 CHECK (heavy_vehicle_capacity >= 0 AND heavy_vehicle_capacity <= 10000);

-- Update existing records to use the current hourly_rate as car_rate
UPDATE public.parking_spaces 
SET car_rate = COALESCE(hourly_rate, 0),
    bike_rate = COALESCE(hourly_rate * 0.5, 0)
WHERE car_rate = 0 OR car_rate IS NULL;