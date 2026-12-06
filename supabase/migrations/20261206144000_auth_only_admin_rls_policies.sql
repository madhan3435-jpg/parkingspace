-- Policies that call the authenticated-only has_role helper must not target
-- PUBLIC (which includes anon). Keep their admin checks for signed-in users.
DO $$
DECLARE p record;
BEGIN
  FOR p IN
    SELECT schemaname, tablename, policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND 'public' = ANY(roles)
      AND (
        position('has_role(' in coalesce(qual, '')) > 0
        OR position('is_founder(' in coalesce(qual, '')) > 0
        OR position('has_admin_permission(' in coalesce(qual, '')) > 0
        OR position('has_role(' in coalesce(with_check, '')) > 0
        OR position('is_founder(' in coalesce(with_check, '')) > 0
        OR position('has_admin_permission(' in coalesce(with_check, '')) > 0
      )
  LOOP
    EXECUTE format('ALTER POLICY %I ON %I.%I TO authenticated',
      p.policyname, p.schemaname, p.tablename);
  END LOOP;
END $$;
