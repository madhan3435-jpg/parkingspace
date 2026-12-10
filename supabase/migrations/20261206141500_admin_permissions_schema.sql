-- Reconstruct the admin permission store and helper in migration history.
-- This table/helper already exist in production; IF NOT EXISTS and
-- CREATE OR REPLACE keep applying this migration safe on that database.

CREATE TABLE IF NOT EXISTS public.admin_permissions (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  permission_key text NOT NULL CHECK (
    permission_key = ANY (ARRAY[
      'view_dashboard',
      'view_analytics',
      'view_customers',
      'manage_customers',
      'view_spaces',
      'approve_spaces',
      'view_bookings',
      'view_support',
      'manage_support',
      'view_event_applications',
      'manage_public_places',
      'manage_cities'
    ]::text[])
  ),
  enabled boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES auth.users(id),
  PRIMARY KEY (user_id, permission_key)
);

ALTER TABLE public.admin_permissions ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.admin_permissions FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.admin_permissions TO authenticated;
GRANT ALL ON TABLE public.admin_permissions TO service_role;

DROP POLICY IF EXISTS "Founder manages admin permissions" ON public.admin_permissions;
CREATE POLICY "Founder manages admin permissions"
ON public.admin_permissions
FOR ALL
TO authenticated
USING (public.is_founder((SELECT auth.uid())))
WITH CHECK (public.is_founder((SELECT auth.uid())));

CREATE OR REPLACE FUNCTION public.has_admin_permission(
  _permission text,
  _user_id uuid DEFAULT auth.uid()
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT CASE
    WHEN _user_id IS NULL OR auth.uid() IS NULL OR _user_id <> auth.uid() THEN false
    WHEN public.is_founder(_user_id) THEN true
    WHEN NOT public.has_role(_user_id, 'admin'::public.app_role) THEN false
    ELSE COALESCE((
      SELECT ap.enabled
      FROM public.admin_permissions ap
      WHERE ap.user_id = _user_id
        AND ap.permission_key = _permission
    ), false)
  END;
$$;

REVOKE EXECUTE ON FUNCTION public.has_admin_permission(text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_admin_permission(text, uuid) TO authenticated, service_role;
