-- Add validation to organiser edits of already-approved event parking.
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
  IF _ends_on < _starts_on OR _ends_on > _starts_on + 60 THEN
    RAISE EXCEPTION 'Check the event dates';
  END IF;
  IF cardinality(_vehicle_types) NOT BETWEEN 1 AND 2
     OR NOT (_vehicle_types <@ ARRAY['car','bike']::text[]) THEN
    RAISE EXCEPTION 'Choose car, bike, or both';
  END IF;
  IF jsonb_typeof(_parking_sites) <> 'array'
     OR jsonb_array_length(_parking_sites) NOT BETWEEN 1 AND 20 THEN
    RAISE EXCEPTION 'Add between 1 and 20 parking locations';
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(_parking_sites) x
    WHERE COALESCE(trim(x->>'name'),'')=''
       OR COALESCE(trim(x->>'address'),'')=''
       OR COALESCE((x->>'capacity')::integer,0)<1
       OR jsonb_typeof(x->'vehicle_types')<>'array'
       OR jsonb_array_length(x->'vehicle_types')=0
  ) THEN
    RAISE EXCEPTION 'Each parking location needs a name, address, capacity and vehicle type';
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(_parking_sites) x
    WHERE COALESCE(x->>'maps_link','')<>''
      AND (length(x->>'maps_link')>2048 OR x->>'maps_link' !~* '^https?://')
  ) THEN
    RAISE EXCEPTION 'Enter valid map links';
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
END;
$function$;
