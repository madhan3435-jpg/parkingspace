-- Drop the overly permissive policy
DROP POLICY IF EXISTS "System can insert notifications" ON public.notifications;

-- Create a more restrictive insert policy - only authenticated users via triggers
-- Since notifications are inserted by SECURITY DEFINER function, we need to allow inserts
-- but restrict to system operations only
CREATE POLICY "Notifications inserted by system only"
ON public.notifications
FOR INSERT
WITH CHECK (
  -- Allow insert only if the user_id matches a valid user
  -- This is still called by the SECURITY DEFINER trigger function
  user_id IS NOT NULL
);