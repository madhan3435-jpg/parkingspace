
-- Fix 1: Notifications - remove permissive INSERT, only system/admin can insert
DROP POLICY IF EXISTS "Notifications inserted by system only" ON public.notifications;

-- No user-facing INSERT policy needed - notifications are created by triggers (SECURITY DEFINER)
-- Admins already have ALL via existing policy

-- Fix 2: Transactions - restrict user UPDATE to prevent status manipulation
DROP POLICY IF EXISTS "Users can update own transaction status" ON public.transactions;

-- Users should not be able to update transactions at all - only admins/system
-- The existing "Admins can update transactions" policy covers admin needs
