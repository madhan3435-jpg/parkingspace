
-- Trigger: Send notification to driver when booking status changes (confirmed/cancelled)
CREATE OR REPLACE FUNCTION public.notify_user_on_booking_status_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  space_name TEXT;
BEGIN
  -- Only fire when status actually changes
  IF OLD.status IS DISTINCT FROM NEW.status AND NEW.status IN ('confirmed', 'cancelled') THEN
    SELECT ps.name INTO space_name
    FROM public.parking_spaces ps
    WHERE ps.id = NEW.parking_space_id;

    -- Notify the driver (booking user)
    INSERT INTO public.notifications (user_id, type, title, message, data)
    VALUES (
      NEW.user_id,
      CASE WHEN NEW.status = 'confirmed' THEN 'booking_confirmed' ELSE 'booking_rejected' END,
      CASE WHEN NEW.status = 'confirmed' THEN 'Booking Confirmed! ✅' ELSE 'Booking Rejected ❌' END,
      CASE WHEN NEW.status = 'confirmed'
        THEN 'Your booking at ' || COALESCE(space_name, 'a parking space') || ' has been confirmed. Amount: ₹' || NEW.amount
        ELSE 'Your booking at ' || COALESCE(space_name, 'a parking space') || ' has been rejected by the owner.'
      END,
      jsonb_build_object('booking_id', NEW.id, 'parking_space_id', NEW.parking_space_id, 'amount', NEW.amount)
    );

    -- Also notify the owner about the update
    INSERT INTO public.notifications (user_id, type, title, message, data)
    SELECT ps.owner_id,
      'booking_status_update',
      'Booking ' || CASE WHEN NEW.status = 'confirmed' THEN 'Confirmed' ELSE 'Cancelled' END,
      'Booking at ' || COALESCE(space_name, 'your space') || ' has been ' || NEW.status || '.',
      jsonb_build_object('booking_id', NEW.id, 'parking_space_id', NEW.parking_space_id, 'amount', NEW.amount)
    FROM public.parking_spaces ps
    WHERE ps.id = NEW.parking_space_id;
  END IF;

  RETURN NEW;
END;
$$;

-- Create the trigger on bookings table
CREATE TRIGGER on_booking_status_change
  AFTER UPDATE OF status ON public.bookings
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_user_on_booking_status_change();
