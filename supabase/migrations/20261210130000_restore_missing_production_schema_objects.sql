-- Rebuild production schema objects omitted from the repository history.
-- This migration is additive/idempotent and does not touch user data.

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS user_code text;
CREATE UNIQUE INDEX IF NOT EXISTS profiles_user_code_unique
  ON public.profiles (user_code) WHERE user_code IS NOT NULL;

-- Production uses a case-insensitive city + state key, not a name-only constraint.
ALTER TABLE public.cities DROP CONSTRAINT IF EXISTS cities_name_key;
CREATE UNIQUE INDEX IF NOT EXISTS cities_name_state_key
  ON public.cities (lower(name), lower(state));

ALTER TABLE public.event_parking
  ADD COLUMN IF NOT EXISTS maps_link text,
  ADD COLUMN IF NOT EXISTS vehicle_types text[] NOT NULL DEFAULT ARRAY[]::text[],
  ADD COLUMN IF NOT EXISTS parking_sites jsonb NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.event_parking_submissions
  ADD COLUMN IF NOT EXISTS maps_link text,
  ADD COLUMN IF NOT EXISTS vehicle_types text[] NOT NULL DEFAULT ARRAY['car']::text[],
  ADD COLUMN IF NOT EXISTS parking_sites jsonb NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.event_parking_submissions
  ALTER COLUMN authorisation_document_url DROP NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='event_parking_maps_link_check' AND conrelid='public.event_parking'::regclass) THEN
    ALTER TABLE public.event_parking ADD CONSTRAINT event_parking_maps_link_check
      CHECK (maps_link IS NULL OR (length(maps_link) <= 2048 AND maps_link ~* '^https?://'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='event_parking_vehicle_types_check' AND conrelid='public.event_parking'::regclass) THEN
    ALTER TABLE public.event_parking ADD CONSTRAINT event_parking_vehicle_types_check
      CHECK (((cardinality(vehicle_types) >= 0) AND (cardinality(vehicle_types) <= 2)) AND (vehicle_types <@ ARRAY['car'::text, 'bike'::text]));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='event_parking_submissions_maps_link_check' AND conrelid='public.event_parking_submissions'::regclass) THEN
    ALTER TABLE public.event_parking_submissions ADD CONSTRAINT event_parking_submissions_maps_link_check
      CHECK (maps_link IS NULL OR (length(maps_link) <= 2048 AND maps_link ~* '^https?://'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='event_parking_submissions_vehicle_types_check' AND conrelid='public.event_parking_submissions'::regclass) THEN
    ALTER TABLE public.event_parking_submissions ADD CONSTRAINT event_parking_submissions_vehicle_types_check
      CHECK (((cardinality(vehicle_types) >= 1) AND (cardinality(vehicle_types) <= 2)) AND (vehicle_types <@ ARRAY['car'::text, 'bike'::text]));
  END IF;
END;
$$;

ALTER TABLE public.parking_spaces
  ALTER COLUMN status SET DEFAULT 'approved'::public.parking_space_status;

CREATE TABLE IF NOT EXISTS public.chat_blocks (
  blocker_id uuid NOT NULL,
  blocked_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chat_blocks_pkey PRIMARY KEY (blocker_id, blocked_id),
  CONSTRAINT chat_blocks_not_self CHECK (blocker_id <> blocked_id)
);
ALTER TABLE public.chat_blocks ENABLE ROW LEVEL SECURITY;
REVOKE ALL PRIVILEGES ON TABLE public.chat_blocks FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.chat_blocks TO authenticated;
GRANT ALL PRIVILEGES ON TABLE public.chat_blocks TO service_role;
DROP POLICY IF EXISTS "People can see their own blocks" ON public.chat_blocks;
CREATE POLICY "People can see their own blocks"
  ON public.chat_blocks FOR SELECT TO authenticated
  USING (blocker_id = (SELECT auth.uid()));

CREATE TABLE IF NOT EXISTS public.email_verified_notifications (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL,
  sent_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.email_verified_notifications ENABLE ROW LEVEL SECURITY;
REVOKE ALL PRIVILEGES ON TABLE public.email_verified_notifications FROM PUBLIC, anon, authenticated;
GRANT ALL PRIVILEGES ON TABLE public.email_verified_notifications TO service_role;

-- Match production: admins need the explicit booking-view permission.
CREATE OR REPLACE VIEW public.owner_bookings_view
WITH (security_invoker = on) AS
SELECT b.id, b.user_id, b.parking_space_id, b.vehicle_id, b.start_time,
       b.end_time, b.hours, b.amount, b.status, b.qr_code,
       b.created_at, b.updated_at, ps.owner_id
FROM public.bookings b
JOIN public.parking_spaces ps ON ps.id = b.parking_space_id
WHERE ps.owner_id = auth.uid()
   OR public.has_admin_permission('view_bookings');

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname='tps_user_ids_tps_id_check' AND conrelid='private.tps_user_ids'::regclass)
     AND NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='tps_id_format_check' AND conrelid='private.tps_user_ids'::regclass) THEN
    ALTER TABLE private.tps_user_ids
      RENAME CONSTRAINT tps_user_ids_tps_id_check TO tps_id_format_check;
  END IF;
END;
$$;
