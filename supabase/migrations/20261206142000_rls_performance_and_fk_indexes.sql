-- Add indexes for foreign-key columns identified by the Supabase performance advisor.
CREATE INDEX IF NOT EXISTS idx_admin_permissions_updated_by ON public.admin_permissions(updated_by);
CREATE INDEX IF NOT EXISTS idx_app_settings_updated_by ON public.app_settings(updated_by);
CREATE INDEX IF NOT EXISTS idx_bookings_vehicle_id ON public.bookings(vehicle_id);
CREATE INDEX IF NOT EXISTS idx_car_partner_ratings_car_partner_id ON public.car_partner_ratings(car_partner_id);
CREATE INDEX IF NOT EXISTS idx_car_partner_ratings_rater_id ON public.car_partner_ratings(rater_id);
CREATE INDEX IF NOT EXISTS idx_chat_reports_parking_space_id ON public.chat_reports(parking_space_id);
CREATE INDEX IF NOT EXISTS idx_event_parking_submissions_founder_reviewed_by ON public.event_parking_submissions(founder_reviewed_by);
CREATE INDEX IF NOT EXISTS idx_event_parking_submissions_published_event_id ON public.event_parking_submissions(published_event_id);
CREATE INDEX IF NOT EXISTS idx_favorite_spaces_parking_space_id ON public.favorite_spaces(parking_space_id);
CREATE INDEX IF NOT EXISTS idx_parking_spaces_area_id ON public.parking_spaces(area_id);
CREATE INDEX IF NOT EXISTS idx_reviews_parking_space_id ON public.reviews(parking_space_id);
CREATE INDEX IF NOT EXISTS idx_reviews_user_id ON public.reviews(user_id);
CREATE INDEX IF NOT EXISTS idx_search_events_user_id ON public.search_events(user_id);
CREATE INDEX IF NOT EXISTS idx_support_tickets_user_id ON public.support_tickets(user_id);
CREATE INDEX IF NOT EXISTS idx_transactions_booking_id ON public.transactions(booking_id);
CREATE INDEX IF NOT EXISTS idx_transactions_user_id ON public.transactions(user_id);
CREATE INDEX IF NOT EXISTS idx_vehicles_user_id ON public.vehicles(user_id);

-- Cache auth claim lookups once per statement instead of once per row in RLS policies.
DO $$
DECLARE
  p record;
  v_using text;
  v_check text;
  v_roles text;
  v_sql text;
BEGIN
  FOR p IN
    SELECT schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
    FROM pg_policies
    WHERE schemaname = 'public'
      AND (
        coalesce(qual, '') ~* 'auth\.(uid|role|jwt)\('
        OR coalesce(with_check, '') ~* 'auth\.(uid|role|jwt)\('
      )
  LOOP
    v_using := p.qual;
    v_check := p.with_check;
    IF v_using IS NOT NULL THEN
      v_using := regexp_replace(v_using, 'auth\.uid\(\)', '(select auth.uid())', 'gi');
      v_using := regexp_replace(v_using, 'auth\.role\(\)', '(select auth.role())', 'gi');
      v_using := regexp_replace(v_using, 'auth\.jwt\(\)', '(select auth.jwt())', 'gi');
    END IF;
    IF v_check IS NOT NULL THEN
      v_check := regexp_replace(v_check, 'auth\.uid\(\)', '(select auth.uid())', 'gi');
      v_check := regexp_replace(v_check, 'auth\.role\(\)', '(select auth.role())', 'gi');
      v_check := regexp_replace(v_check, 'auth\.jwt\(\)', '(select auth.jwt())', 'gi');
    END IF;
    v_roles := array_to_string(p.roles, ', ');
    EXECUTE format('DROP POLICY %I ON %I.%I', p.policyname, p.schemaname, p.tablename);
    v_sql := format('CREATE POLICY %I ON %I.%I AS %s FOR %s TO %s',
      p.policyname, p.schemaname, p.tablename, p.permissive, p.cmd, v_roles);
    IF v_using IS NOT NULL THEN v_sql := v_sql || format(' USING (%s)', v_using); END IF;
    IF v_check IS NOT NULL THEN v_sql := v_sql || format(' WITH CHECK (%s)', v_check); END IF;
    EXECUTE v_sql;
  END LOOP;
END $$;
