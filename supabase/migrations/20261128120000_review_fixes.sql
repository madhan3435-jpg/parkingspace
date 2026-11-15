-- =====================================================================
-- Update 30: fixes from the bug review (15 Nov 2026)
--
--  1. Admin "Delete user" no longer deletes other people's bookings.
--     A new function closes the account instead and keeps all history.
--  2. A space partner cannot re-approve their own listing or type in
--     the free-slot numbers.
--  3. The old phone-verification functions are switched off.
--  4. People can clear their own notifications.
--  5. A blocked account cannot list a new space.
--  6. An admin warning now reaches the person as a notification.
--  7. A confirmed booking cannot be put back to "waiting".
--  8. One-slot spaces listed for "car and bike" take cars again.
--  9. Indexes for the busiest lookups.
--
-- Safe to run more than once.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. Admin: close a person's account (replaces the old "Delete user")
--    Nothing is deleted. Open requests are cancelled, their spaces are
--    hidden, their personal details are removed and the login is stopped.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_close_account(_user_id uuid, _reason text DEFAULT NULL)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _login_removed boolean := true;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Admins only'; END IF;
  IF _user_id IS NULL OR _user_id = auth.uid() THEN
    RAISE EXCEPTION 'You can''t close your own account from here';
  END IF;
  IF EXISTS (SELECT 1 FROM public.founders WHERE user_id = _user_id) THEN
    RAISE EXCEPTION 'The founder account can''t be closed';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE user_id = _user_id) THEN
    RAISE EXCEPTION 'Account not found';
  END IF;

  IF EXISTS (SELECT 1 FROM public.bookings WHERE user_id = _user_id AND status = 'active') THEN
    RAISE EXCEPTION 'This person is parked right now, or has a running monthly pass. Close the account after it ends.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.bookings b JOIN public.parking_spaces s ON s.id = b.parking_space_id
             WHERE s.owner_id = _user_id AND b.status = 'active') THEN
    RAISE EXCEPTION 'A car is parked at this person''s space, or a monthly pass is running there. Close the account after it ends.';
  END IF;

  -- Cancel open requests, as car partner and at their spaces (the other side is told by the usual alert)
  UPDATE public.bookings SET status = 'cancelled'
  WHERE status IN ('pending', 'confirmed')
    AND (user_id = _user_id OR parking_space_id IN (SELECT id FROM public.parking_spaces WHERE owner_id = _user_id));

  -- Hide their spaces. Finished bookings, ratings and chats are kept.
  UPDATE public.parking_spaces SET is_available = false, status = 'suspended', owner_phone = NULL
  WHERE owner_id = _user_id;

  UPDATE public.profiles
  SET full_name = 'Closed account', phone = NULL, phone_verified = false, avatar_url = NULL,
      govt_id_number = NULL, govt_id_type = NULL, govt_id_verified = false,
      is_verified = false, verified_at = NULL,
      is_blocked = true, blocked_at = now(),
      blocked_reason = COALESCE(NULLIF(trim(_reason), ''), 'Closed by admin'),
      closed_at = now()
  WHERE user_id = _user_id;

  DELETE FROM public.notifications WHERE user_id = _user_id;
  DELETE FROM public.user_roles WHERE user_id = _user_id AND role = 'admin';

  -- Stop logins and free the email / mobile number for a future sign-up
  BEGIN
    UPDATE auth.users
    SET email = 'closed-' || _user_id || '@deleted.invalid',
        phone = NULL,
        raw_user_meta_data = '{}'::jsonb,
        banned_until = 'infinity'
    WHERE id = _user_id;
    DELETE FROM auth.identities WHERE user_id = _user_id;
    DELETE FROM auth.sessions WHERE user_id = _user_id;
  EXCEPTION WHEN others THEN
    _login_removed := false;
    RAISE NOTICE 'Login could not be removed automatically: %', SQLERRM;
  END;

  RETURN CASE WHEN _login_removed THEN 'closed' ELSE 'closed_login_kept' END;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_close_account(uuid, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_close_account(uuid, text) TO authenticated;


-- ---------------------------------------------------------------------
-- 2. Listings: fields only the admin or the system may change
--    (status, owner, free-slot counts). Everything else as before.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.guard_space_admin_fields()
RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  -- Only restrict direct calls from the app, and never admins
  IF current_user NOT IN ('authenticated', 'anon')
     OR public.has_role(auth.uid(), 'admin') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.admin_checked    := false;
    NEW.admin_checked_at := NULL;
    NEW.deleted_at       := NULL;
    RETURN NEW;
  END IF;

  IF OLD.deleted_at IS NOT NULL THEN
    RAISE EXCEPTION 'This space was removed by TheParkingSpace. Write to support@theparkingspace.in.';
  END IF;
  NEW.deleted_at := NULL;

  -- New in update 30: approval, ownership and the free-slot counts are not the space partner's to set
  NEW.status          := OLD.status;
  NEW.owner_id        := OLD.owner_id;
  NEW.available_slots := OLD.available_slots;
  NEW.car_available   := OLD.car_available;
  NEW.bike_available  := OLD.bike_available;

  IF NEW.address   IS DISTINCT FROM OLD.address
     OR NEW.latitude  IS DISTINCT FROM OLD.latitude
     OR NEW.longitude IS DISTINCT FROM OLD.longitude THEN
    NEW.admin_checked    := false;
    NEW.admin_checked_at := NULL;
  ELSE
    NEW.admin_checked    := OLD.admin_checked;
    NEW.admin_checked_at := OLD.admin_checked_at;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.guard_space_admin_fields() FROM public, anon, authenticated;


-- ---------------------------------------------------------------------
-- 3. Phone verification is not built yet: switch the old functions off
--    (the caller could choose their own code and "verify" any number)
-- ---------------------------------------------------------------------
DO $$
BEGIN
  REVOKE EXECUTE ON FUNCTION public.create_phone_verification(uuid, text, text) FROM public, anon, authenticated;
EXCEPTION WHEN undefined_function THEN NULL;
END $$;
DO $$
BEGIN
  REVOKE EXECUTE ON FUNCTION public.verify_phone_otp(uuid, text, text) FROM public, anon, authenticated;
EXCEPTION WHEN undefined_function THEN NULL;
END $$;


-- ---------------------------------------------------------------------
-- 4. "Clear all" on the bell: people may delete their own notifications
-- ---------------------------------------------------------------------
DROP POLICY IF EXISTS "Users can delete own notifications" ON public.notifications;
CREATE POLICY "Users can delete own notifications" ON public.notifications
  FOR DELETE TO authenticated USING (auth.uid() = user_id);


-- ---------------------------------------------------------------------
-- 5. A blocked or closed account cannot list a new space
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.block_listing_when_blocked()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF public.has_role(auth.uid(), 'admin') THEN RETURN NEW; END IF;
  IF EXISTS (SELECT 1 FROM public.profiles p
             WHERE p.user_id = NEW.owner_id AND (p.is_blocked OR p.closed_at IS NOT NULL)) THEN
    RAISE EXCEPTION 'Your account is blocked. Please write to support@theparkingspace.in.';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.block_listing_when_blocked() FROM public, anon, authenticated;

DROP TRIGGER IF EXISTS a0_block_listing_when_blocked ON public.parking_spaces;
CREATE TRIGGER a0_block_listing_when_blocked
  BEFORE INSERT ON public.parking_spaces
  FOR EACH ROW EXECUTE FUNCTION public.block_listing_when_blocked();


-- ---------------------------------------------------------------------
-- 6. An admin warning is shown to the person (bell + push)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.notify_on_warning()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.tell_user(
    NEW.user_id, 'admin_warning', 'A message from TheParkingSpace',
    left(NEW.warning_message, 300), '/', jsonb_build_object('warning_id', NEW.id));
  RETURN NEW;
EXCEPTION WHEN others THEN
  RAISE NOTICE 'Warning alert not sent: %', SQLERRM;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.notify_on_warning() FROM public, anon, authenticated;

DROP TRIGGER IF EXISTS zz_notify_on_warning ON public.user_warnings;
CREATE TRIGGER zz_notify_on_warning
  AFTER INSERT ON public.user_warnings
  FOR EACH ROW EXECUTE FUNCTION public.notify_on_warning();


-- ---------------------------------------------------------------------
-- 7. Bookings: an accepted request cannot be put back to "waiting"
--    (same function as before, with one new check)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.guard_booking_changes()
RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  _is_admin boolean := public.has_role(auth.uid(), 'admin');
  _is_owner boolean;
BEGIN
  IF auth.uid() IS NULL OR _is_admin THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF current_user IN ('authenticated', 'anon') THEN
      RAISE EXCEPTION 'Please book through the app';
    END IF;
    NEW.status := 'pending';
    RETURN NEW;
  END IF;

  IF current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.parking_spaces ps
    WHERE ps.id = OLD.parking_space_id AND ps.owner_id = auth.uid()
  ) INTO _is_owner;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF OLD.status IN ('cancelled', 'completed') THEN
      RAISE EXCEPTION 'This booking is already %', OLD.status;
    END IF;
    IF OLD.status = 'active' THEN
      IF OLD.booking_type = 'monthly' THEN
        RAISE EXCEPTION 'This monthly pass has started. It ends by itself when its days are over.';
      END IF;
      RAISE EXCEPTION 'The driver is parked. Enter the leaving code to finish.';
    END IF;
    IF NEW.status = 'pending' THEN
      RAISE EXCEPTION 'This booking is already %', OLD.status;   -- new in update 30
    ELSIF NEW.status = 'confirmed' THEN
      IF NOT _is_owner THEN RAISE EXCEPTION 'Only the parking owner can confirm a booking'; END IF;
      IF OLD.status <> 'pending' THEN RAISE EXCEPTION 'This booking is already %', OLD.status; END IF;
    ELSIF NEW.status IN ('active', 'completed') THEN
      RAISE EXCEPTION 'Enter the driver''s code to %',
        CASE NEW.status WHEN 'active' THEN 'start parking' ELSE 'finish parking' END;
    END IF;
  END IF;

  NEW.user_id          := OLD.user_id;
  NEW.parking_space_id := OLD.parking_space_id;
  NEW.start_time       := OLD.start_time;
  NEW.end_time         := OLD.end_time;
  NEW.hours            := OLD.hours;
  NEW.amount           := OLD.amount;
  NEW.platform_fee     := OLD.platform_fee;
  NEW.total_amount     := OLD.total_amount;
  NEW.vehicle_count    := OLD.vehicle_count;
  NEW.checked_in_at    := OLD.checked_in_at;
  NEW.checked_out_at   := OLD.checked_out_at;
  NEW.paid_at          := OLD.paid_at;
  NEW.hourly_total     := OLD.hourly_total;
  NEW.fee_percent      := OLD.fee_percent;
  NEW.is_free          := OLD.is_free;
  NEW.billed_minutes   := OLD.billed_minutes;
  NEW.booking_type     := OLD.booking_type;
  NEW.vehicle_type     := OLD.vehicle_type;
  NEW.vehicle_number   := OLD.vehicle_number;
  NEW.for_self         := OLD.for_self;
  NEW.driver_name      := OLD.driver_name;
  NEW.driver_phone     := OLD.driver_phone;
  NEW.listed_amount    := OLD.listed_amount;
  NEW.car_size         := OLD.car_size;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.guard_booking_changes() FROM public, anon, authenticated;


-- ---------------------------------------------------------------------
-- 8. Repair: spaces listed for "car and bike" that ended up with no car
--    slot (the form split 1 slot as 0 cars + 1 bike). A space that has a
--    "biggest car that fits" answer was meant to take cars. Any slot can
--    now take either vehicle; the free counts are recounted by the trigger.
-- ---------------------------------------------------------------------
DO $$
DECLARE _id uuid; _n integer := 0;
BEGIN
  FOR _id IN
    SELECT id FROM public.parking_spaces
    WHERE COALESCE(car_capacity, 0) = 0
      AND COALESCE(bike_capacity, 0) > 0
      AND max_car_size IS NOT NULL
      AND deleted_at IS NULL
  LOOP
    BEGIN
      UPDATE public.parking_spaces
      SET car_capacity = total_slots, bike_capacity = total_slots
      WHERE id = _id;
      _n := _n + 1;
    EXCEPTION WHEN others THEN
      RAISE NOTICE 'Space % not repaired: %', _id, SQLERRM;   -- one odd row never stops the update
    END;
  END LOOP;
  RAISE NOTICE 'Spaces repaired to take cars again: %', _n;
END $$;


-- ---------------------------------------------------------------------
-- 9. Indexes for the busiest lookups
-- ---------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_bookings_user            ON public.bookings (user_id, start_time DESC);
CREATE INDEX IF NOT EXISTS idx_bookings_space_status    ON public.bookings (parking_space_id, status);
CREATE INDEX IF NOT EXISTS idx_notifications_user       ON public.notifications (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_parking_spaces_owner     ON public.parking_spaces (owner_id);
CREATE INDEX IF NOT EXISTS idx_parking_spaces_city      ON public.parking_spaces (city_id, status);


-- ---------------------------------------------------------------------
-- Result row
-- ---------------------------------------------------------------------
SELECT
  'Update 30 installed' AS status,
  (SELECT count(*) FROM public.parking_spaces WHERE deleted_at IS NULL) AS spaces,
  (SELECT count(*) FROM public.parking_spaces
   WHERE deleted_at IS NULL AND COALESCE(car_capacity, 0) = 0 AND COALESCE(bike_capacity, 0) > 0) AS bike_only_spaces;
