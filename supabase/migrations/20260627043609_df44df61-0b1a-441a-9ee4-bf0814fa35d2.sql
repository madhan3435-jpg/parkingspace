-- 1. Restrict owner_phone exposure on parking_spaces to owner / admin / confirmed booker
REVOKE SELECT (owner_phone) ON public.parking_spaces FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_owner_phone(_parking_space_id uuid)
RETURNS text
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT ps.owner_phone
  FROM public.parking_spaces ps
  WHERE ps.id = _parking_space_id
    AND (
      ps.owner_id = auth.uid()
      OR public.has_role(auth.uid(), 'admin')
      OR EXISTS (
        SELECT 1 FROM public.bookings b
        WHERE b.parking_space_id = ps.id
          AND b.user_id = auth.uid()
          AND b.status = 'confirmed'
      )
    );
$$;

REVOKE EXECUTE ON FUNCTION public.get_owner_phone(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_owner_phone(uuid) TO authenticated;

-- 2. Reviews: remove public/anonymous read; only signed-in users can view
DROP POLICY IF EXISTS "Anyone can view reviews" ON public.reviews;
CREATE POLICY "Authenticated users can view reviews"
ON public.reviews FOR SELECT TO authenticated USING (true);

-- 3. user_activity_log: only allow entries attributed to the authenticated user
DROP POLICY IF EXISTS "Users can insert own activity" ON public.user_activity_log;
CREATE POLICY "Users can insert own activity"
ON public.user_activity_log FOR INSERT TO authenticated
WITH CHECK (auth.uid() = user_id);

-- 4. user_roles: prevent escalation / tampering of admin rows via self-update
DROP POLICY IF EXISTS "Users can update own role" ON public.user_roles;
CREATE POLICY "Users can update own role"
ON public.user_roles FOR UPDATE TO authenticated
USING (auth.uid() = user_id AND role <> 'admin')
WITH CHECK (auth.uid() = user_id AND role = ANY (ARRAY['driver'::app_role, 'owner'::app_role]));

-- 5. Lock down internal / trigger / unused SECURITY DEFINER functions from API roles
REVOKE EXECUTE ON FUNCTION public.update_updated_at_column() FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.notify_owner_on_booking() FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.notify_user_on_booking_status_change() FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.hash_otp(text) FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.get_user_role(uuid) FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.get_public_parking_spaces(uuid, text) FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.get_public_parking_spaces(uuid, text, integer) FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.get_parking_space_details(uuid) FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.insert_payment_transaction(uuid, uuid, numeric, text, text, text, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.insert_payment_transaction(uuid, uuid, numeric, text, text, text, text) TO service_role;

-- 6. Restrict auth-gated RPCs to signed-in users only (remove anonymous execute)
REVOKE EXECUTE ON FUNCTION public.create_booking(uuid, integer, text, integer, timestamp with time zone) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.create_booking(uuid, integer, text, integer, timestamp with time zone) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.create_phone_verification(uuid, text, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.create_phone_verification(uuid, text, text) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.verify_phone_otp(uuid, text, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.verify_phone_otp(uuid, text, text) TO authenticated;