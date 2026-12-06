-- User-owned rows never need PUBLIC access. Keep only the explicit public
-- directory/settings reads public; make every other PUBLIC policy authenticated.
DO $$
DECLARE p record;
BEGIN
  FOR p IN
    SELECT schemaname, tablename, policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND 'public' = ANY(roles)
      AND tablename NOT IN ('areas', 'cities', 'promo_codes')
  LOOP
    EXECUTE format('ALTER POLICY %I ON %I.%I TO authenticated',
      p.policyname, p.schemaname, p.tablename);
  END LOOP;
END $$;
