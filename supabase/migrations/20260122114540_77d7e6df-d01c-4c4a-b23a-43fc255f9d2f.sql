-- Add RLS policy for owners to update booking status (confirm/reject)
CREATE POLICY "Owners can update bookings for their parking spaces"
ON public.bookings
FOR UPDATE
USING (
  EXISTS (
    SELECT 1 FROM public.parking_spaces ps
    WHERE ps.id = bookings.parking_space_id
    AND ps.owner_id = auth.uid()
  )
);

-- Create a notifications table for owner booking alerts
CREATE TABLE public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  data JSONB DEFAULT '{}',
  is_read BOOLEAN DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Enable RLS on notifications
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- Users can only view their own notifications
CREATE POLICY "Users can view own notifications"
ON public.notifications
FOR SELECT
USING (auth.uid() = user_id);

-- Users can update own notifications (mark as read)
CREATE POLICY "Users can update own notifications"
ON public.notifications
FOR UPDATE
USING (auth.uid() = user_id);

-- System can insert notifications (via trigger)
CREATE POLICY "System can insert notifications"
ON public.notifications
FOR INSERT
WITH CHECK (true);

-- Create a function to notify owner when booking is created
CREATE OR REPLACE FUNCTION public.notify_owner_on_booking()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  owner_id UUID;
  space_name TEXT;
BEGIN
  -- Get the owner_id and space name
  SELECT ps.owner_id, ps.name INTO owner_id, space_name
  FROM public.parking_spaces ps
  WHERE ps.id = NEW.parking_space_id;
  
  -- Insert notification for owner
  INSERT INTO public.notifications (user_id, type, title, message, data)
  VALUES (
    owner_id,
    'new_booking',
    'New Booking Request',
    'You have a new booking request for ' || space_name,
    jsonb_build_object(
      'booking_id', NEW.id,
      'parking_space_id', NEW.parking_space_id,
      'start_time', NEW.start_time,
      'end_time', NEW.end_time,
      'amount', NEW.amount
    )
  );
  
  RETURN NEW;
END;
$$;

-- Create trigger for new bookings
CREATE TRIGGER on_booking_created
  AFTER INSERT ON public.bookings
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_owner_on_booking();

-- Enable realtime for notifications
ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;