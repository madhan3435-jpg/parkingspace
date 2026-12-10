-- OTP records are managed only by the authenticated SECURITY DEFINER RPCs.
-- Do not allow clients to insert, modify, or delete verification records directly.
DROP POLICY IF EXISTS "Users can insert own phone verifications" ON public.phone_verifications;
DROP POLICY IF EXISTS "Users can update own phone verifications" ON public.phone_verifications;
DROP POLICY IF EXISTS "Users can delete own phone verifications" ON public.phone_verifications;
REVOKE INSERT, UPDATE, DELETE ON TABLE public.phone_verifications FROM anon, authenticated;

-- The admin-permission schema was historically created outside migration
-- history. Keep it in this pre-index migration so a clean database bootstrap
-- has the same authorization objects as production before later policies run.
CREATE TABLE IF NOT EXISTS public.admin_permissions (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  permission_key text NOT NULL CHECK (
    permission_key = ANY (ARRAY[
      'view_dashboard', 'view_analytics', 'view_customers', 'manage_customers',
      'view_spaces', 'approve_spaces', 'view_bookings', 'view_support',
      'manage_support', 'view_event_applications', 'manage_public_places',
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
ON public.admin_permissions FOR ALL TO authenticated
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
      SELECT ap.enabled FROM public.admin_permissions ap
      WHERE ap.user_id = _user_id AND ap.permission_key = _permission
    ), false)
  END;
$$;
REVOKE EXECUTE ON FUNCTION public.has_admin_permission(text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_admin_permission(text, uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.founder_set_admin_permission(
  _admin_id uuid, _permission text, _enabled boolean
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_founder(auth.uid()) THEN
    RAISE EXCEPTION 'Only the Founder can manage Admin permissions' USING errcode = '42501';
  END IF;
  IF NOT public.has_role(_admin_id, 'admin'::public.app_role)
     OR public.is_founder(_admin_id) THEN
    RAISE EXCEPTION 'Target must be a non-Founder Admin';
  END IF;
  IF _permission NOT IN (
    'view_dashboard', 'view_analytics', 'view_customers', 'manage_customers',
    'view_spaces', 'approve_spaces', 'view_bookings', 'view_support',
    'manage_support', 'view_event_applications', 'manage_public_places', 'manage_cities'
  ) THEN
    RAISE EXCEPTION 'Invalid or Founder-only permission';
  END IF;

  INSERT INTO public.admin_permissions(user_id, permission_key, enabled, updated_at, updated_by)
  VALUES (_admin_id, _permission, _enabled, now(), auth.uid())
  ON CONFLICT (user_id, permission_key) DO UPDATE
    SET enabled = EXCLUDED.enabled, updated_at = now(), updated_by = auth.uid();

  IF _permission = 'manage_customers' AND _enabled THEN
    INSERT INTO public.admin_permissions(user_id, permission_key, enabled, updated_at, updated_by)
    VALUES (_admin_id, 'view_customers', true, now(), auth.uid())
    ON CONFLICT (user_id, permission_key) DO UPDATE
      SET enabled = true, updated_at = now(), updated_by = auth.uid();
  ELSIF _permission = 'view_customers' AND NOT _enabled THEN
    UPDATE public.admin_permissions SET enabled = false, updated_at = now(), updated_by = auth.uid()
    WHERE user_id = _admin_id AND permission_key = 'manage_customers';
  END IF;

  IF _permission = 'approve_spaces' AND _enabled THEN
    INSERT INTO public.admin_permissions(user_id, permission_key, enabled, updated_at, updated_by)
    VALUES (_admin_id, 'view_spaces', true, now(), auth.uid())
    ON CONFLICT (user_id, permission_key) DO UPDATE
      SET enabled = true, updated_at = now(), updated_by = auth.uid();
  ELSIF _permission = 'view_spaces' AND NOT _enabled THEN
    UPDATE public.admin_permissions SET enabled = false, updated_at = now(), updated_by = auth.uid()
    WHERE user_id = _admin_id AND permission_key = 'approve_spaces';
  END IF;

  IF _permission = 'manage_support' AND _enabled THEN
    INSERT INTO public.admin_permissions(user_id, permission_key, enabled, updated_at, updated_by)
    VALUES (_admin_id, 'view_support', true, now(), auth.uid())
    ON CONFLICT (user_id, permission_key) DO UPDATE
      SET enabled = true, updated_at = now(), updated_by = auth.uid();
  ELSIF _permission = 'view_support' AND NOT _enabled THEN
    UPDATE public.admin_permissions SET enabled = false, updated_at = now(), updated_by = auth.uid()
    WHERE user_id = _admin_id AND permission_key = 'manage_support';
  END IF;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.founder_set_admin_permission(uuid, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.founder_set_admin_permission(uuid, text, boolean) TO authenticated;

-- The chat moderation table was also created outside the original migration
-- history. Recreate its production shape for fresh database bootstraps.
CREATE TABLE IF NOT EXISTS public.chat_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id uuid NOT NULL,
  reported_id uuid NOT NULL,
  parking_space_id uuid NOT NULL REFERENCES public.parking_spaces(id) ON DELETE CASCADE,
  reason text NOT NULL CHECK (reason = ANY (ARRAY['abusive','spam','money','other']::text[])),
  note text CHECK (note IS NULL OR length(note) <= 500),
  status text NOT NULL DEFAULT 'open'::text CHECK (status = ANY (ARRAY['open','closed']::text[])),
  admin_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  closed_at timestamptz,
  closed_by uuid
);
ALTER TABLE public.chat_reports ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.chat_reports FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.chat_reports TO service_role;
CREATE UNIQUE INDEX IF NOT EXISTS chat_reports_one_open
ON public.chat_reports (reporter_id, reported_id, parking_space_id)
WHERE status = 'open';
