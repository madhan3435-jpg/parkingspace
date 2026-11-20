-- Simplify event parking details and allow verified organisers to maintain their own published details.
ALTER TABLE public.event_parking_submissions
  ADD COLUMN IF NOT EXISTS maps_link text,
  ADD COLUMN IF NOT EXISTS vehicle_types text[] NOT NULL DEFAULT ARRAY['car']::text[];

ALTER TABLE public.event_parking
  ADD COLUMN IF NOT EXISTS maps_link text,
  ADD COLUMN IF NOT EXISTS vehicle_types text[] NOT NULL DEFAULT ARRAY['car']::text[];

ALTER TABLE public.event_parking_submissions
  DROP CONSTRAINT IF EXISTS event_parking_submissions_vehicle_types_check;
ALTER TABLE public.event_parking_submissions
  ADD CONSTRAINT event_parking_submissions_vehicle_types_check
  CHECK (cardinality(vehicle_types) BETWEEN 1 AND 2 AND vehicle_types <@ ARRAY['car','bike']::text[]);

ALTER TABLE public.event_parking
  DROP CONSTRAINT IF EXISTS event_parking_vehicle_types_check;
ALTER TABLE public.event_parking
  ADD CONSTRAINT event_parking_vehicle_types_check
  CHECK (cardinality(vehicle_types) BETWEEN 1 AND 2 AND vehicle_types <@ ARRAY['car','bike']::text[]);

ALTER TABLE public.event_parking_submissions
  DROP CONSTRAINT IF EXISTS event_parking_submissions_maps_link_check;
ALTER TABLE public.event_parking_submissions
  ADD CONSTRAINT event_parking_submissions_maps_link_check
  CHECK (maps_link IS NULL OR (length(maps_link) <= 2048 AND maps_link ~* '^https?://'));

ALTER TABLE public.event_parking
  DROP CONSTRAINT IF EXISTS event_parking_maps_link_check;
ALTER TABLE public.event_parking
  ADD CONSTRAINT event_parking_maps_link_check
  CHECK (maps_link IS NULL OR (length(maps_link) <= 2048 AND maps_link ~* '^https?://'));

CREATE OR REPLACE FUNCTION public.founder_review_event_parking_submission(
  _submission_id uuid,
  _decision text,
  _review_note text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  s public.event_parking_submissions%ROWTYPE;
  v_event_id uuid;
  v_groups jsonb;
  v_note text;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_founder(auth.uid()) THEN
    RAISE EXCEPTION 'Only the Founder can review event parking applications' USING ERRCODE='42501';
  END IF;
  IF _decision NOT IN ('approved', 'rejected', 'revoked') THEN
    RAISE EXCEPTION 'Invalid review decision';
  END IF;

  SELECT * INTO s
  FROM public.event_parking_submissions
  WHERE id = _submission_id
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Application not found'; END IF;
  IF _decision IN ('approved','rejected') AND s.status <> 'pending' THEN
    RAISE EXCEPTION 'Only pending applications can be approved or rejected';
  END IF;
  IF _decision = 'revoked' AND s.status <> 'approved' THEN
    RAISE EXCEPTION 'Only approved applications can be revoked';
  END IF;

  IF _decision = 'approved' THEN
    v_groups := jsonb_build_array(jsonb_build_object(
      'from', '',
      'places', to_jsonb(regexp_split_to_array(trim(s.parking_locations), E'\\s*\\n\\s*'))
    ));
    v_note := concat_ws(E'\\n\\n',
      'Venue: ' || s.venue,
      'Address: ' || s.address,
      NULLIF(trim(s.event_description), ''),
      'Parking capacity submitted: ' || s.parking_capacity::text,
      CASE WHEN s.expected_attendance IS NOT NULL THEN 'Expected attendance submitted: ' || s.expected_attendance::text END
    );

    IF s.published_event_id IS NULL THEN
      INSERT INTO public.event_parking (
        title, city, area, starts_on, ends_on, source, note, groups,
        is_hidden, verified_partner_name, verified_by_founder, maps_link, vehicle_types
      ) VALUES (
        s.event_name, s.city, NULLIF(trim(s.area), ''), s.starts_on, s.ends_on,
        'Verified event parking partner: ' || s.organisation_name,
        v_note, v_groups, false, s.organisation_name, true, s.maps_link, s.vehicle_types
      ) RETURNING id INTO v_event_id;
    ELSE
      v_event_id := s.published_event_id;
      UPDATE public.event_parking SET
        title = s.event_name, city = s.city, area = NULLIF(trim(s.area), ''),
        starts_on = s.starts_on, ends_on = s.ends_on,
        source = 'Verified event parking partner: ' || s.organisation_name,
        note = v_note, groups = v_groups, is_hidden = false,
        verified_partner_name = s.organisation_name, verified_by_founder = true,
        maps_link = s.maps_link, vehicle_types = s.vehicle_types, updated_at = now()
      WHERE id = v_event_id;
    END IF;
  ELSE
    v_event_id := s.published_event_id;
    IF _decision = 'revoked' AND v_event_id IS NOT NULL THEN
      UPDATE public.event_parking SET is_hidden = true, updated_at = now()
      WHERE id = v_event_id;
    END IF;
  END IF;

  UPDATE public.event_parking_submissions SET
    status = _decision, founder_reviewed_by = auth.uid(), reviewed_at = now(),
    review_note = NULLIF(trim(_review_note), ''),
    published_event_id = CASE WHEN _decision = 'approved' THEN v_event_id ELSE published_event_id END,
    updated_at = now()
  WHERE id = _submission_id;
  RETURN v_event_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.founder_review_event_parking_submission(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.founder_review_event_parking_submission(uuid, text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.update_my_verified_event_parking_submission(
  _submission_id uuid,
  _event_name text,
  _organiser_name text,
  _organisation_name text,
  _phone text,
  _city text,
  _venue text,
  _area text,
  _address text,
  _maps_link text,
  _starts_on date,
  _ends_on date,
  _parking_capacity integer,
  _parking_locations text,
  _vehicle_types text[]
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  s public.event_parking_submissions%ROWTYPE;
  v_groups jsonb;
  v_note text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in required' USING ERRCODE='42501';
  END IF;

  SELECT * INTO s
  FROM public.event_parking_submissions
  WHERE id = _submission_id
    AND user_id = auth.uid()
    AND status = 'approved'
    AND published_event_id IS NOT NULL
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Only the verified organiser can edit an approved event';
  END IF;

  IF _ends_on < _starts_on OR _ends_on > _starts_on + 60 THEN
    RAISE EXCEPTION 'Check the event dates';
  END IF;
  IF cardinality(_vehicle_types) NOT BETWEEN 1 AND 2 OR NOT (_vehicle_types <@ ARRAY['car','bike']::text[]) THEN
    RAISE EXCEPTION 'Choose car, bike, or both';
  END IF;
  IF _maps_link IS NOT NULL AND (length(_maps_link) > 2048 OR _maps_link !~* '^https?://') THEN
    RAISE EXCEPTION 'Enter a valid map link';
  END IF;

  UPDATE public.event_parking_submissions SET
    event_name = trim(_event_name),
    organiser_name = trim(_organiser_name),
    organisation_name = trim(_organisation_name),
    phone = trim(_phone),
    city = trim(_city),
    venue = trim(_venue),
    area = NULLIF(trim(_area), ''),
    address = trim(_address),
    maps_link = NULLIF(trim(_maps_link), ''),
    starts_on = _starts_on,
    ends_on = _ends_on,
    parking_capacity = _parking_capacity,
    parking_locations = trim(_parking_locations),
    vehicle_types = _vehicle_types,
    updated_at = now()
  WHERE id = _submission_id;

  v_groups := jsonb_build_array(jsonb_build_object(
    'from', '',
    'places', to_jsonb(regexp_split_to_array(trim(_parking_locations), E'\\s*\\n\\s*'))
  ));
  v_note := concat_ws(E'\\n\\n',
    'Venue: ' || trim(_venue),
    'Address: ' || trim(_address),
    'Parking capacity: ' || _parking_capacity::text
  );

  UPDATE public.event_parking SET
    title = trim(_event_name),
    city = trim(_city),
    area = NULLIF(trim(_area), ''),
    starts_on = _starts_on,
    ends_on = _ends_on,
    note = v_note,
    groups = v_groups,
    maps_link = NULLIF(trim(_maps_link), ''),
    vehicle_types = _vehicle_types,
    verified_partner_name = trim(_organisation_name),
    updated_at = now()
  WHERE id = s.published_event_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.update_my_verified_event_parking_submission(uuid,text,text,text,text,text,text,text,text,text,date,date,integer,text,text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_my_verified_event_parking_submission(uuid,text,text,text,text,text,text,text,text,text,date,date,integer,text,text[]) TO authenticated;
