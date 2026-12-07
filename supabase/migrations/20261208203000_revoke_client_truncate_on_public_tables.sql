DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT schemaname, tablename
    FROM pg_tables
    WHERE schemaname = 'public'
  LOOP
    EXECUTE format('REVOKE TRUNCATE ON TABLE %I.%I FROM anon, authenticated', r.schemaname, r.tablename);
  END LOOP;
END $$;
