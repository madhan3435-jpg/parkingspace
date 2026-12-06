-- OTP records are managed only by the authenticated SECURITY DEFINER RPCs.
-- Do not allow clients to insert, modify, or delete verification records directly.
DROP POLICY IF EXISTS "Users can insert own phone verifications" ON public.phone_verifications;
DROP POLICY IF EXISTS "Users can update own phone verifications" ON public.phone_verifications;
DROP POLICY IF EXISTS "Users can delete own phone verifications" ON public.phone_verifications;
REVOKE INSERT, UPDATE, DELETE ON TABLE public.phone_verifications FROM anon, authenticated;
