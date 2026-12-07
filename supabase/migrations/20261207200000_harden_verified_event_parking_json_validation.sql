-- Harden verified event-organiser updates: validate scalar fields and every parking-site JSON object.
CREATE OR REPLACE FUNCTION public.update_my_verified_event_parking_submission_v2(
  _submission_id uuid, _event_name text, _organiser_name text, _organisation_name text,
  _phone text, _city text, _venue text, _area text, _address text, _maps_link text,
  _starts_on date, _ends_on date, _parking_capacity integer, _parking_locations text,
  _vehicle_types text[], _parking_sites jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  s public.event_parking_submissions%ROWTYPE;
  v_groups jsonb;
  v_note text;
  v_site jsonb;
  v_site_capacity integer;
  v_capacity_total bigint := 0;
  v_site_vehicle_types text[];
  v_updated integer;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in required' USING ERRCODE='42501';
  END IF;

  SELECT * INTO s
  FROM public.event_parking_submissions
  WHERE id=_submission_id AND user_id=auth.uid()
    AND status='approved' AND published_event_id IS NOT NULL
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Only the verified organiser can edit an approved event';
  END IF;

  IF COALESCE(length(trim(_event_name)),0) NOT BETWEEN 2 AND 120
     OR COALESCE(length(trim(_organiser_name)),0) NOT BETWEEN 2 AND 120
     OR COALESCE(length(trim(_organisation_name)),0) NOT BETWEEN 2 AND 160
     OR COALESCE(length(trim(_phone)),0) NOT BETWEEN 7 AND 25
     OR COALESCE(length(trim(_city)),0) NOT BETWEEN 2 AND 100
     OR COALESCE(length(trim(_venue)),0) NOT BETWEEN 2 AND 180
     OR COALESCE(length(trim(_address)),0) NOT BETWEEN 5 AND 500
     OR COALESCE(length(trim(_parking_locations)),0) NOT BETWEEN 3 AND 5000
     OR COALESCE(length(trim(_area)),0) > 120 THEN
    RAISE EXCEPTION 'Check the event, organiser and address details';
  END IF;

  IF _starts_on IS NULL OR _ends_on IS NULL
     OR _ends_on < _starts_on OR _ends_on > _starts_on + 60 THEN
    RAISE EXCEPTION 'Check the event dates';
  END IF;
  IF _parking_capacity IS NULL OR _parking_capacity NOT BETWEEN 1 AND 1000000 THEN
    RAISE EXCEPTION 'Parking capacity must be between 1 and 10,00,000';
  END IF;
  IF _vehicle_types IS NULL OR cardinality(_vehicle_types) NOT BETWEEN 1 AND 2
     OR NOT (_vehicle_types <@ ARRAY['car','bike']::text[])
     OR cardinality(ARRAY(SELECT DISTINCT unnest(_vehicle_types))) <> cardinality(_vehicle_types) THEN
    RAISE EXCEPTION 'Choose car, bike, or both';
  END IF;
  IF _maps_link IS NOT NULL
     AND (length(_maps_link)>2048 OR _maps_link !~* '^https?://') THEN
    RAISE EXCEPTION 'Enter a valid map link';
  END IF;

  IF jsonb_typeof(_parking_sites) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Parking locations must be a list';
  END IF;
  IF jsonb_array_length(_parking_sites) NOT BETWEEN 1 AND 20 THEN
    RAISE EXCEPTION 'Add between 1 and 20 parking locations';
  END IF;

  FOR v_site IN SELECT value FROM jsonb_array_elements(_parking_sites)
  LOOP
    IF jsonb_typeof(v_site) IS DISTINCT FROM 'object' THEN
      RAISE EXCEPTION 'Each parking location must be an object with location details';
    END IF;
    IF COALESCE(length(trim(v_site->>'name')),0) NOT BETWEEN 2 AND 120
       OR COALESCE(length(trim(v_site->>'address')),0) NOT BETWEEN 5 AND 500
       OR jsonb_typeof(v_site->'capacity') IS DISTINCT FROM 'number'
       OR COALESCE(v_site->>'capacity','') !~ '^[0-9]{1,7}$'
       OR COALESCE(length(v_site->>'area'),0) > 120
       OR COALESCE(length(v_site->>'instructions'),0) > 1000 THEN
      RAISE EXCEPTION 'Each parking location needs a valid name, address and capacity';
    END IF;
    IF jsonb_typeof(v_site->'vehicle_types') IS DISTINCT FROM 'array' THEN
      RAISE EXCEPTION 'Each parking location needs vehicle types';
    END IF;
    IF jsonb_array_length(v_site->'vehicle_types') NOT BETWEEN 1 AND 2 THEN
      RAISE EXCEPTION 'Each parking location must select car, bike, or both';
    END IF;

    v_site_capacity := (v_site->>'capacity')::integer;
    IF v_site_capacity NOT BETWEEN 1 AND 1000000 THEN
      RAISE EXCEPTION 'Each parking location capacity must be between 1 and 10,00,000';
    END IF;
    v_site_vehicle_types := ARRAY(
      SELECT jsonb_array_elements_text(v_site->'vehicle_types')
    );
    IF cardinality(v_site_vehicle_types) NOT BETWEEN 1 AND 2
       OR NOT (v_site_vehicle_types <@ ARRAY['car','bike']::text[])
       OR cardinality(ARRAY(SELECT DISTINCT unnest(v_site_vehicle_types))) <> cardinality(v_site_vehicle_types) THEN
      RAISE EXCEPTION 'Each parking location must select car, bike, or both';
    END IF;
    IF COALESCE(v_site->>'maps_link','') <> ''
       AND (length(v_site->>'maps_link') > 2048 OR v_site->>'maps_link' !~* '^https?://') THEN
      RAISE EXCEPTION 'Enter valid map links for each parking location';
    END IF;
    v_capacity_total := v_capacity_total + v_site_capacity;
  END LOOP;

  IF v_capacity_total <> _parking_capacity THEN
    RAISE EXCEPTION 'Total parking capacity must equal the sum of the individual parking locations';
  END IF;

  v_groups := jsonb_build_array(jsonb_build_object(
    'from','',
    'places',(SELECT jsonb_agg(x->>'name') FROM jsonb_array_elements(_parking_sites) x)
  ));
  v_note := concat_ws(E'\n\n',
    'Multiple verified parking locations are listed separately.',
    'Event organiser: ' || trim(_organisation_name)
  );

  UPDATE public.event_parking_submissions
  SET event_name=trim(_event_name), organiser_name=trim(_organiser_name),
      organisation_name=trim(_organisation_name), phone=trim(_phone),
      city=trim(_city), venue=trim(_venue), area=nullif(trim(_area),''),
      address=trim(_address), maps_link=nullif(trim(_maps_link),''),
      starts_on=_starts_on, ends_on=_ends_on, parking_capacity=_parking_capacity,
      parking_locations=trim(_parking_locations), vehicle_types=_vehicle_types,
      parking_sites=_parking_sites, updated_at=now()
  WHERE id=_submission_id;

  UPDATE public.event_parking
  SET title=trim(_event_name), city=trim(_city), area=nullif(trim(_area),''),
      starts_on=_starts_on, ends_on=_ends_on, note=v_note, groups=v_groups,
      maps_link=nullif(trim(_maps_link),''), vehicle_types=_vehicle_types,
      parking_sites=_parking_sites, verified_partner_name=trim(_organisation_name),
      updated_at=now()
  WHERE id=s.published_event_id;
  GET DIAGNOSTICS v_updated = ROW_COUNT;
  IF v_updated <> 1 THEN
    RAISE EXCEPTION 'The published event could not be found. Contact support before editing this event';
  END IF;
END;
$function$;
