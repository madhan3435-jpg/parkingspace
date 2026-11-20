-- Verified event parking partners: applications stay private until Founder approval.
ALTER TABLE public.event_parking
  ADD COLUMN IF NOT EXISTS verified_partner_name text,
  ADD COLUMN IF NOT EXISTS verified_by_founder boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS public.event_parking_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  organiser_name text NOT NULL CHECK (length(trim(organiser_name)) BETWEEN 2 AND 120),
  organisation_name text NOT NULL CHECK (length(trim(organisation_name)) BETWEEN 2 AND 160),
  email text NOT NULL CHECK (length(trim(email)) <= 254),
  phone text NOT NULL CHECK (length(trim(phone)) BETWEEN 7 AND 25),
  event_name text NOT NULL CHECK (length(trim(event_name)) BETWEEN 2 AND 120),
  city text NOT NULL CHECK (length(trim(city)) BETWEEN 2 AND 100),
  venue text NOT NULL CHECK (length(trim(venue)) BETWEEN 2 AND 180),
  area text,
  address text NOT NULL CHECK (length(trim(address)) BETWEEN 5 AND 500),
  starts_on date NOT NULL,
  ends_on date NOT NULL,
  expected_attendance integer CHECK (expected_attendance IS NULL OR expected_attendance BETWEEN 1 AND 10000000),
  parking_capacity integer NOT NULL CHECK (parking_capacity BETWEEN 1 AND 1000000),
  parking_locations text NOT NULL CHECK (length(trim(parking_locations)) BETWEEN 3 AND 5000),
  event_description text,
  authorisation_document_url text NOT NULL CHECK (length(trim(authorisation_document_url)) BETWEEN 8 AND 2048),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','revoked')),
  founder_reviewed_by uuid REFERENCES auth.users(id),
  reviewed_at timestamptz,
  review_note text,
  published_event_id uuid REFERENCES public.event_parking(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_on >= starts_on),
  CHECK (ends_on <= starts_on + 60)
);

CREATE INDEX IF NOT EXISTS event_parking_submissions_user_created_idx
  ON public.event_parking_submissions(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS event_parking_submissions_status_created_idx
  ON public.event_parking_submissions(status, created_at DESC);

ALTER TABLE public.event_parking_submissions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Organisers can submit event parking applications" ON public.event_parking_submissions;
CREATE POLICY "Organisers can submit event parking applications"
  ON public.event_parking_submissions FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() AND status = 'pending' AND founder_reviewed_by IS NULL AND reviewed_at IS NULL AND published_event_id IS NULL);

DROP POLICY IF EXISTS "Organisers can view their own event parking applications" ON public.event_parking_submissions;
CREATE POLICY "Organisers can view their own event parking applications"
  ON public.event_parking_submissions FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_founder(auth.uid()));

DROP POLICY IF EXISTS "Only Founder can review event parking applications" ON public.event_parking_submissions;
CREATE POLICY "Only Founder can review event parking applications"
  ON public.event_parking_submissions FOR UPDATE TO authenticated
  USING (public.is_founder(auth.uid()))
  WITH CHECK (public.is_founder(auth.uid()));

GRANT SELECT, INSERT, UPDATE ON public.event_parking_submissions TO authenticated;

-- Only the Founder can publish, edit, hide, or delete event parking.
DROP POLICY IF EXISTS "Admins can add event parking" ON public.event_parking;
DROP POLICY IF EXISTS "Admins can change event parking" ON public.event_parking;
DROP POLICY IF EXISTS "Admins can delete event parking" ON public.event_parking;

CREATE POLICY "Founder can add event parking"
  ON public.event_parking FOR INSERT TO authenticated
  WITH CHECK (public.is_founder(auth.uid()));
CREATE POLICY "Founder can change event parking"
  ON public.event_parking FOR UPDATE TO authenticated
  USING (public.is_founder(auth.uid()))
  WITH CHECK (public.is_founder(auth.uid()));
CREATE POLICY "Founder can delete event parking"
  ON public.event_parking FOR DELETE TO authenticated
  USING (public.is_founder(auth.uid()));

CREATE OR REPLACE FUNCTION public.founder_review_event_parking_submission(
  _submission_id uuid,
  _decision text,
  _review_note text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  s public.event_parking_submissions%ROWTYPE;
  v_event_id uuid;
  v_groups jsonb;
  v_note text;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_founder(auth.uid()) THEN
    RAISE EXCEPTION 'Only the Founder can review event parking applications';
  END IF;

  IF _decision NOT IN ('approved', 'rejected', 'revoked') THEN
    RAISE EXCEPTION 'Invalid review decision';
  END IF;

  SELECT * INTO s
  FROM public.event_parking_submissions
  WHERE id = _submission_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Application not found';
  END IF;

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
      CASE WHEN s.expected_attendance IS NOT NULL THEN 'Expected attendance submitted: ' || s.expected_attendance::text END,
      'Authorisation document: ' || s.authorisation_document_url
    );

    IF s.published_event_id IS NULL THEN
      INSERT INTO public.event_parking (
        title, city, area, starts_on, ends_on, source, note, groups,
        is_hidden, verified_partner_name, verified_by_founder
      ) VALUES (
        s.event_name, s.city, NULLIF(trim(s.area), ''), s.starts_on, s.ends_on,
        'Verified event parking partner: ' || s.organisation_name,
        v_note, v_groups, false, s.organisation_name, true
      ) RETURNING id INTO v_event_id;
    ELSE
      v_event_id := s.published_event_id;
      UPDATE public.event_parking SET
        title = s.event_name, city = s.city, area = NULLIF(trim(s.area), ''),
        starts_on = s.starts_on, ends_on = s.ends_on,
        source = 'Verified event parking partner: ' || s.organisation_name,
        note = v_note, groups = v_groups, is_hidden = false,
        verified_partner_name = s.organisation_name, verified_by_founder = true,
        updated_at = now()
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
    status = _decision,
    founder_reviewed_by = auth.uid(),
    reviewed_at = now(),
    review_note = NULLIF(trim(_review_note), ''),
    published_event_id = CASE WHEN _decision = 'approved' THEN v_event_id ELSE published_event_id END,
    updated_at = now()
  WHERE id = _submission_id;

  RETURN v_event_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.founder_review_event_parking_submission(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.founder_review_event_parking_submission(uuid, text, text) TO authenticated;
