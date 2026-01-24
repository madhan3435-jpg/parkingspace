-- Update RLS policy to allow any authenticated user to insert parking spaces
DROP POLICY IF EXISTS "Owners can insert parking spaces" ON public.parking_spaces;

CREATE POLICY "Authenticated users can insert parking spaces"
ON public.parking_spaces
FOR INSERT
WITH CHECK (auth.uid() = owner_id);

-- Allow users to update their own roles (for role switching)
DROP POLICY IF EXISTS "Users can update own role" ON public.user_roles;

CREATE POLICY "Users can update own role"
ON public.user_roles
FOR UPDATE
USING (auth.uid() = user_id);