-- Reconcile RLS policies to the reviewed production policy set.
-- Replace the broad anonymous parking-space deny with approved/available-only access.
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT schemaname, tablename, policyname FROM pg_policies WHERE schemaname='public' LOOP
    EXECUTE format('DROP POLICY %I ON %I.%I', r.policyname, r.schemaname, r.tablename);
  END LOOP;
END;
$$;

CREATE POLICY "Founder manages admin permissions" ON public.admin_permissions AS PERMISSIVE FOR ALL TO authenticated USING (is_founder(( SELECT auth.uid() AS uid))) WITH CHECK (is_founder(( SELECT auth.uid() AS uid)));
CREATE POLICY "Anyone can read app settings" ON public.app_settings AS PERMISSIVE FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Founder can insert app settings" ON public.app_settings AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK (is_founder(( SELECT auth.uid() AS uid)));
CREATE POLICY "Founder can update app settings" ON public.app_settings AS PERMISSIVE FOR UPDATE TO authenticated USING (is_founder(( SELECT auth.uid() AS uid))) WITH CHECK (is_founder(( SELECT auth.uid() AS uid)));
CREATE POLICY "Anyone can view areas" ON public.areas AS PERMISSIVE FOR SELECT TO PUBLIC USING (true);
CREATE POLICY "Permitted admins can manage areas" ON public.areas AS PERMISSIVE FOR ALL TO authenticated USING (has_admin_permission('manage_cities'::text)) WITH CHECK (has_admin_permission('manage_cities'::text));
CREATE POLICY "Owners can update bookings for their parking spaces" ON public.bookings AS PERMISSIVE FOR UPDATE TO authenticated USING ((EXISTS ( SELECT 1
   FROM parking_spaces ps
  WHERE ((ps.id = bookings.parking_space_id) AND (ps.owner_id = ( SELECT auth.uid() AS uid))))));
CREATE POLICY "Permitted admins can view bookings" ON public.bookings AS PERMISSIVE FOR SELECT TO authenticated USING (has_admin_permission('view_bookings'::text));
CREATE POLICY "Users and owners can view bookings" ON public.bookings AS PERMISSIVE FOR SELECT TO authenticated USING (((user_id = ( SELECT auth.uid() AS uid)) OR (EXISTS ( SELECT 1
   FROM parking_spaces ps
  WHERE ((ps.id = bookings.parking_space_id) AND (ps.owner_id = ( SELECT auth.uid() AS uid)))))));
CREATE POLICY "Users can create bookings" ON public.bookings AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((( SELECT auth.uid() AS uid) = user_id));
CREATE POLICY "Users can update own pending or cancelled bookings" ON public.bookings AS PERMISSIVE FOR UPDATE TO authenticated USING ((( SELECT auth.uid() AS uid) = user_id)) WITH CHECK (((( SELECT auth.uid() AS uid) = user_id) AND (status = ANY (ARRAY['pending'::booking_status, 'cancelled'::booking_status]))));
CREATE POLICY "People can see their own blocks" ON public.chat_blocks AS PERMISSIVE FOR SELECT TO authenticated USING ((blocker_id = ( SELECT auth.uid() AS uid)));
CREATE POLICY "Anyone can view cities" ON public.cities AS PERMISSIVE FOR SELECT TO PUBLIC USING (true);
CREATE POLICY "Permitted admins can manage cities" ON public.cities AS PERMISSIVE FOR ALL TO authenticated USING (has_admin_permission('manage_cities'::text)) WITH CHECK (has_admin_permission('manage_cities'::text));
CREATE POLICY "People and permitted admins see city interest" ON public.city_interest AS PERMISSIVE FOR SELECT TO authenticated USING (((user_id = ( SELECT auth.uid() AS uid)) OR has_admin_permission('view_analytics'::text)));
CREATE POLICY "Founder can add event parking" ON public.event_parking AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK (is_founder(( SELECT auth.uid() AS uid)));
CREATE POLICY "Founder can change event parking" ON public.event_parking AS PERMISSIVE FOR UPDATE TO authenticated USING (is_founder(( SELECT auth.uid() AS uid))) WITH CHECK (is_founder(( SELECT auth.uid() AS uid)));
CREATE POLICY "Founder can delete event parking" ON public.event_parking AS PERMISSIVE FOR DELETE TO authenticated USING (is_founder(( SELECT auth.uid() AS uid)));
CREATE POLICY "Users view published event parking and Founder views all" ON public.event_parking AS PERMISSIVE FOR SELECT TO authenticated USING ((is_founder(( SELECT auth.uid() AS uid)) OR ((NOT is_hidden) AND ((starts_on - 2) <= india_today()) AND ((ends_on + 30) >= india_today()))));
CREATE POLICY "Only Founder can review event parking applications" ON public.event_parking_submissions AS PERMISSIVE FOR UPDATE TO authenticated USING (is_founder(( SELECT auth.uid() AS uid))) WITH CHECK (is_founder(( SELECT auth.uid() AS uid)));
CREATE POLICY "Organisers and permitted admins can view event applications" ON public.event_parking_submissions AS PERMISSIVE FOR SELECT TO authenticated USING (((user_id = ( SELECT auth.uid() AS uid)) OR is_founder(( SELECT auth.uid() AS uid)) OR has_admin_permission('view_event_applications'::text)));
CREATE POLICY "Organisers can submit event parking applications" ON public.event_parking_submissions AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK (((user_id = ( SELECT auth.uid() AS uid)) AND (status = 'pending'::text) AND (founder_reviewed_by IS NULL) AND (reviewed_at IS NULL) AND (published_event_id IS NULL)));
CREATE POLICY "Users can manage own favorites" ON public.favorite_spaces AS PERMISSIVE FOR ALL TO authenticated USING ((( SELECT auth.uid() AS uid) = user_id));
CREATE POLICY "Users can view own favorites" ON public.favorite_spaces AS PERMISSIVE FOR SELECT TO authenticated USING ((( SELECT auth.uid() AS uid) = user_id));
CREATE POLICY "Users can mark messages as read" ON public.messages AS PERMISSIVE FOR UPDATE TO authenticated USING ((( SELECT auth.uid() AS uid) = receiver_id));
CREATE POLICY "Users can send messages" ON public.messages AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((( SELECT auth.uid() AS uid) = sender_id));
CREATE POLICY "Users can view own messages" ON public.messages AS PERMISSIVE FOR SELECT TO authenticated USING (((( SELECT auth.uid() AS uid) = sender_id) OR (( SELECT auth.uid() AS uid) = receiver_id)));
CREATE POLICY "Users can delete own notifications" ON public.notifications AS PERMISSIVE FOR DELETE TO authenticated USING ((( SELECT auth.uid() AS uid) = user_id));
CREATE POLICY "Users can update own notifications" ON public.notifications AS PERMISSIVE FOR UPDATE TO authenticated USING ((( SELECT auth.uid() AS uid) = user_id));
CREATE POLICY "Users can view own notifications" ON public.notifications AS PERMISSIVE FOR SELECT TO authenticated USING ((( SELECT auth.uid() AS uid) = user_id));
CREATE POLICY "Authenticated users can insert page visits" ON public.page_visits AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((( SELECT auth.uid() AS uid) IS NOT NULL));
CREATE POLICY "Permitted admins can view page visits" ON public.page_visits AS PERMISSIVE FOR SELECT TO authenticated USING (has_admin_permission('view_analytics'::text));
CREATE POLICY "Owners and permitted admins can update spaces" ON public.parking_spaces AS PERMISSIVE FOR UPDATE TO authenticated USING (((owner_id = ( SELECT auth.uid() AS uid)) OR has_admin_permission('approve_spaces'::text))) WITH CHECK (((owner_id = ( SELECT auth.uid() AS uid)) OR has_admin_permission('approve_spaces'::text)));
CREATE POLICY "Permitted admins can delete spaces" ON public.parking_spaces AS PERMISSIVE FOR DELETE TO authenticated USING (has_admin_permission('approve_spaces'::text));
CREATE POLICY "Permitted admins can insert spaces" ON public.parking_spaces AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK (((owner_id = ( SELECT auth.uid() AS uid)) OR has_admin_permission('approve_spaces'::text)));
CREATE POLICY "Users can view approved own or booked spaces" ON public.parking_spaces AS PERMISSIVE FOR SELECT TO authenticated USING (((status = 'approved'::parking_space_status) OR (owner_id = ( SELECT auth.uid() AS uid)) OR has_admin_permission('view_spaces'::text) OR ((status <> 'approved'::parking_space_status) AND i_booked_space(id))));
CREATE POLICY "Users and permitted admins can view profiles" ON public.profiles AS PERMISSIVE FOR SELECT TO authenticated USING (((( SELECT auth.uid() AS uid) = user_id) OR has_admin_permission('view_customers'::text)));
CREATE POLICY "Users can insert own profile" ON public.profiles AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((( SELECT auth.uid() AS uid) = user_id));
CREATE POLICY "Users can update own profile" ON public.profiles AS PERMISSIVE FOR UPDATE TO authenticated USING ((( SELECT ( SELECT auth.uid() AS uid) AS uid) = user_id)) WITH CHECK ((( SELECT ( SELECT auth.uid() AS uid) AS uid) = user_id));
CREATE POLICY "Anyone can view active promo codes" ON public.promo_codes AS PERMISSIVE FOR SELECT TO PUBLIC USING ((is_active = true));
CREATE POLICY "Founder can manage promo codes" ON public.promo_codes AS PERMISSIVE FOR ALL TO authenticated USING (is_founder(( SELECT auth.uid() AS uid))) WITH CHECK (is_founder(( SELECT auth.uid() AS uid)));
CREATE POLICY "Anyone can view visible public places" ON public.public_places AS PERMISSIVE FOR SELECT TO anon USING ((NOT is_hidden));
CREATE POLICY "Permitted admins can add public places" ON public.public_places AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK (has_admin_permission('manage_public_places'::text));
CREATE POLICY "Permitted admins can change public places" ON public.public_places AS PERMISSIVE FOR UPDATE TO authenticated USING (has_admin_permission('manage_public_places'::text)) WITH CHECK (has_admin_permission('manage_public_places'::text));
CREATE POLICY "Permitted admins can delete public places" ON public.public_places AS PERMISSIVE FOR DELETE TO authenticated USING (has_admin_permission('manage_public_places'::text));
CREATE POLICY "Users can view visible public places" ON public.public_places AS PERMISSIVE FOR SELECT TO authenticated USING (((NOT is_hidden) OR has_admin_permission('manage_public_places'::text)));
CREATE POLICY "Authenticated users can view reviews" ON public.reviews AS PERMISSIVE FOR SELECT TO authenticated USING (true);
CREATE POLICY "Permitted admins manage search areas" ON public.search_areas AS PERMISSIVE FOR ALL TO authenticated USING (has_admin_permission('manage_cities'::text)) WITH CHECK (has_admin_permission('manage_cities'::text));
CREATE POLICY "Permitted admins can delete tickets" ON public.support_tickets AS PERMISSIVE FOR DELETE TO authenticated USING (has_admin_permission('manage_support'::text));
CREATE POLICY "Permitted admins can update tickets" ON public.support_tickets AS PERMISSIVE FOR UPDATE TO authenticated USING (has_admin_permission('manage_support'::text)) WITH CHECK (has_admin_permission('manage_support'::text));
CREATE POLICY "Permitted admins can view tickets" ON public.support_tickets AS PERMISSIVE FOR SELECT TO authenticated USING (((user_id = ( SELECT auth.uid() AS uid)) OR has_admin_permission('view_support'::text)));
CREATE POLICY "Users can create tickets" ON public.support_tickets AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((( SELECT auth.uid() AS uid) = user_id));
CREATE POLICY "Users and permitted admins can view transactions" ON public.transactions AS PERMISSIVE FOR SELECT TO authenticated USING (((user_id = ( SELECT auth.uid() AS uid)) OR has_admin_permission('view_bookings'::text)));
CREATE POLICY "Permitted admins can view activity logs" ON public.user_activity_log AS PERMISSIVE FOR SELECT TO authenticated USING ((has_admin_permission('view_analytics'::text) OR has_admin_permission('view_customers'::text)));
CREATE POLICY "Users can insert own activity" ON public.user_activity_log AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((( SELECT auth.uid() AS uid) = user_id));
CREATE POLICY "Founder can manage user roles" ON public.user_roles AS PERMISSIVE FOR ALL TO authenticated USING (is_founder(( SELECT auth.uid() AS uid))) WITH CHECK (is_founder(( SELECT auth.uid() AS uid)));
CREATE POLICY "Users can insert own role on signup" ON public.user_roles AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK (((( SELECT auth.uid() AS uid) = user_id) AND (role = ANY (ARRAY['driver'::app_role, 'owner'::app_role]))));
CREATE POLICY "Users can update own role" ON public.user_roles AS PERMISSIVE FOR UPDATE TO authenticated USING (((( SELECT auth.uid() AS uid) = user_id) AND (role <> 'admin'::app_role))) WITH CHECK (((( SELECT auth.uid() AS uid) = user_id) AND (role = ANY (ARRAY['driver'::app_role, 'owner'::app_role]))));
CREATE POLICY "Users can view own role and permitted admins can view roles" ON public.user_roles AS PERMISSIVE FOR SELECT TO authenticated USING (((user_id = ( SELECT auth.uid() AS uid)) OR has_admin_permission('view_customers'::text)));
CREATE POLICY "Permitted admins can add warnings" ON public.user_warnings AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK (has_admin_permission('manage_customers'::text));
CREATE POLICY "Permitted admins can delete warnings" ON public.user_warnings AS PERMISSIVE FOR DELETE TO authenticated USING (has_admin_permission('manage_customers'::text));
CREATE POLICY "Permitted admins can update warnings" ON public.user_warnings AS PERMISSIVE FOR UPDATE TO authenticated USING (has_admin_permission('manage_customers'::text)) WITH CHECK (has_admin_permission('manage_customers'::text));
CREATE POLICY "Permitted admins can view warnings" ON public.user_warnings AS PERMISSIVE FOR SELECT TO authenticated USING (((( SELECT auth.uid() AS uid) = user_id) OR has_admin_permission('view_customers'::text)));
CREATE POLICY "Users can view own warnings" ON public.user_warnings AS PERMISSIVE FOR SELECT TO authenticated USING ((( SELECT auth.uid() AS uid) = user_id));
CREATE POLICY "Permitted admins can view customer vehicles" ON public.vehicles AS PERMISSIVE FOR SELECT TO authenticated USING (has_admin_permission('view_customers'::text));
CREATE POLICY "Users can manage own vehicles" ON public.vehicles AS PERMISSIVE FOR ALL TO authenticated USING ((( SELECT auth.uid() AS uid) = user_id));
CREATE POLICY "Users can view own vehicles" ON public.vehicles AS PERMISSIVE FOR SELECT TO authenticated USING ((( SELECT auth.uid() AS uid) = user_id));

-- Revoke accidental default grants and restore the exact production table grants.
REVOKE ALL PRIVILEGES ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE public.admin_permissions TO authenticated;
GRANT SELECT ON TABLE public.app_settings TO anon;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, UPDATE ON TABLE public.app_settings TO authenticated;
GRANT SELECT ON TABLE public.areas TO anon;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, UPDATE ON TABLE public.areas TO authenticated;
GRANT REFERENCES, SELECT, TRIGGER ON TABLE public.bookings TO authenticated;
GRANT SELECT ON TABLE public.chat_blocks TO authenticated;
GRANT SELECT ON TABLE public.cities TO anon;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, UPDATE ON TABLE public.cities TO authenticated;
GRANT SELECT ON TABLE public.city_interest TO authenticated;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, UPDATE ON TABLE public.event_parking TO authenticated;
GRANT INSERT, REFERENCES, SELECT, TRIGGER, UPDATE ON TABLE public.event_parking_submissions TO authenticated;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, UPDATE ON TABLE public.favorite_spaces TO authenticated;
GRANT INSERT, REFERENCES, SELECT, TRIGGER ON TABLE public.messages TO authenticated;
GRANT DELETE, REFERENCES, SELECT, TRIGGER ON TABLE public.notifications TO authenticated;
GRANT SELECT ON TABLE public.owner_bookings_view TO authenticated;
GRANT INSERT, REFERENCES, SELECT, TRIGGER ON TABLE public.page_visits TO authenticated;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, UPDATE ON TABLE public.parking_spaces TO authenticated;
GRANT SELECT ON TABLE public.parking_spaces_public TO anon;
GRANT SELECT ON TABLE public.parking_spaces_public TO authenticated;
GRANT REFERENCES, SELECT, TRIGGER ON TABLE public.profiles TO authenticated;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, UPDATE ON TABLE public.promo_codes TO authenticated;
GRANT SELECT ON TABLE public.public_places TO anon;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, UPDATE ON TABLE public.public_places TO authenticated;
GRANT REFERENCES, SELECT, TRIGGER ON TABLE public.reviews TO authenticated;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, UPDATE ON TABLE public.search_areas TO authenticated;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER ON TABLE public.support_tickets TO authenticated;
GRANT REFERENCES, SELECT, TRIGGER ON TABLE public.transactions TO authenticated;
GRANT INSERT, REFERENCES, SELECT, TRIGGER ON TABLE public.user_activity_log TO authenticated;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, UPDATE ON TABLE public.user_roles TO authenticated;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, UPDATE ON TABLE public.user_warnings TO authenticated;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, UPDATE ON TABLE public.vehicles TO authenticated;

-- Anonymous listing access is row-filtered and column-limited by the preceding migration.
CREATE POLICY "Anon users can read approved available parking spaces"
  ON public.parking_spaces AS PERMISSIVE FOR SELECT TO anon
  USING (status = 'approved'::public.parking_space_status AND is_available = true);
