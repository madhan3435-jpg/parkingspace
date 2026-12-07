-- Staff Admin role alone must not reveal hidden or out-of-window event parking.
DROP POLICY IF EXISTS "Logged-in users can view event parking" ON public.event_parking;
CREATE POLICY "Users view published event parking and Founder views all"
ON public.event_parking FOR SELECT TO authenticated
USING (
  public.is_founder((SELECT auth.uid()))
  OR (
    NOT is_hidden
    AND (starts_on - 2) <= public.india_today()
    AND (ends_on + 30) >= public.india_today()
  )
);
