-- Prevent authenticated clients from reading parking owner phone numbers
-- directly through PostgREST. Preserve SELECT on every other current column.
-- Phone access remains available only through the permission-aware RPCs.
REVOKE SELECT ON TABLE public.parking_spaces FROM authenticated;
REVOKE SELECT (owner_phone) ON TABLE public.parking_spaces FROM authenticated;

DO $$
DECLARE
  cols text;
BEGIN
  SELECT string_agg(format('%I', attname), ', ' ORDER BY attnum)
    INTO cols
  FROM pg_attribute
  WHERE attrelid = 'public.parking_spaces'::regclass
    AND attnum > 0
    AND NOT attisdropped
    AND attname <> 'owner_phone';

  IF cols IS NULL THEN
    RAISE EXCEPTION 'No readable parking_spaces columns found';
  END IF;

  EXECUTE format(
    'GRANT SELECT (%s) ON TABLE public.parking_spaces TO authenticated',
    cols
  );
END
$$;

DO $$
BEGIN
  IF has_table_privilege('authenticated', 'public.parking_spaces', 'SELECT') THEN
    RAISE EXCEPTION 'Authenticated role still has table-level SELECT on parking_spaces';
  END IF;
  IF has_column_privilege('authenticated', 'public.parking_spaces', 'owner_phone', 'SELECT') THEN
    RAISE EXCEPTION 'Authenticated role can still read parking_spaces.owner_phone';
  END IF;
  IF NOT has_column_privilege('authenticated', 'public.parking_spaces', 'id', 'SELECT') THEN
    RAISE EXCEPTION 'Authenticated role lost access to public parking listing columns';
  END IF;
END
$$;
