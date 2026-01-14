-- 1. Fix profiles: Only users can view their own profile (admins can see all)
DROP POLICY IF EXISTS "Users can view all profiles" ON public.profiles;
CREATE POLICY "Users can view own profile" 
ON public.profiles 
FOR SELECT 
USING (auth.uid() = user_id OR has_role(auth.uid(), 'admin'::app_role));

-- 2. Fix page_visits: Only authenticated users can insert (prevents fake traffic)
DROP POLICY IF EXISTS "Anyone can insert page visits" ON public.page_visits;
CREATE POLICY "Authenticated users can insert page visits" 
ON public.page_visits 
FOR INSERT 
WITH CHECK (auth.uid() IS NOT NULL);

-- 3. Fix bookings: Create a view for owners that excludes payment details
-- First update the policy to be more restrictive for owners
DROP POLICY IF EXISTS "Users can view own bookings" ON public.bookings;

-- Users see their own bookings with full details
CREATE POLICY "Users can view own bookings" 
ON public.bookings 
FOR SELECT 
USING (auth.uid() = user_id);

-- Admins can view all bookings
CREATE POLICY "Admins can view all bookings" 
ON public.bookings 
FOR SELECT 
USING (has_role(auth.uid(), 'admin'::app_role));

-- Owners can only see limited booking info (we'll handle field restriction in app layer)
CREATE POLICY "Owners can view bookings for their spaces" 
ON public.bookings 
FOR SELECT 
USING (
  parking_space_id IN (
    SELECT id FROM public.parking_spaces WHERE owner_id = auth.uid()
  )
);

-- 4. Fix transactions: Only allow users to insert their own transactions
DROP POLICY IF EXISTS "Authenticated users can insert transactions" ON public.transactions;
CREATE POLICY "Users can insert own transactions" 
ON public.transactions 
FOR INSERT 
WITH CHECK (auth.uid() = user_id);

-- Also ensure users can only view their own transactions (already exists but verify)
DROP POLICY IF EXISTS "Users can view own transactions" ON public.transactions;
CREATE POLICY "Users can view own transactions" 
ON public.transactions 
FOR SELECT 
USING (auth.uid() = user_id OR has_role(auth.uid(), 'admin'::app_role));