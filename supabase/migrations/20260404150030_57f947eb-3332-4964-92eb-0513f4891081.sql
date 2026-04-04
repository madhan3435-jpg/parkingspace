
-- Fix 1: phone_verifications - Remove SELECT access to prevent OTP exposure
DROP POLICY IF EXISTS "Users can manage own phone verifications" ON public.phone_verifications;

CREATE POLICY "Users can insert own phone verifications"
ON public.phone_verifications FOR INSERT
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own phone verifications"
ON public.phone_verifications FOR UPDATE
USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own phone verifications"
ON public.phone_verifications FOR DELETE
USING (auth.uid() = user_id);

-- Admin can still read for debugging
CREATE POLICY "Admins can manage phone verifications"
ON public.phone_verifications FOR ALL
USING (public.has_role(auth.uid(), 'admin'))
WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- Fix 2: user_roles INSERT policy - restrict to driver/owner only
DROP POLICY IF EXISTS "Users can insert own role on signup" ON public.user_roles;

CREATE POLICY "Users can insert own role on signup"
ON public.user_roles FOR INSERT
WITH CHECK (auth.uid() = user_id AND role IN ('driver'::app_role, 'owner'::app_role));
