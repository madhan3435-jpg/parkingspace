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
        coalesce(qual, '') ~* '(has_role|is_founder|has_admin_permission)\\s*\\('
        OR coalesce(with_check, '') ~* '(has_role|is_founder|has_admin_permission)\\s*\\('
      )
  LOOP
    EXECUTE format('ALTER POLICY %I ON %I.%I TO authenticated',
      p.policyname, p.schemaname, p.tablename);
  END LOOP;
END $$;
