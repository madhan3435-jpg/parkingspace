-- Close legacy broad Admin RLS bypasses; use explicit Founder-granted permissions.
drop policy if exists "Users can update own bookings" on public.bookings;
create policy "Users can update own pending or cancelled bookings" on public.bookings
for update to authenticated using(auth.uid()=user_id)
with check(auth.uid()=user_id and status in ('pending'::public.booking_status,'cancelled'::public.booking_status));

drop policy if exists "Users can update own tickets" on public.support_tickets;
create policy "Users can update own tickets" on public.support_tickets
for update to authenticated using(auth.uid()=user_id) with check(auth.uid()=user_id);
drop policy if exists "Users can view own tickets" on public.support_tickets;
create policy "Users can view own tickets" on public.support_tickets
for select to authenticated using(auth.uid()=user_id or public.has_admin_permission('view_support'));

drop policy if exists "Admins can add public places" on public.public_places;
drop policy if exists "Admins can change public places" on public.public_places;
drop policy if exists "Admins can delete public places" on public.public_places;
drop policy if exists "Logged-in users can view public places" on public.public_places;
create policy "Permitted admins can add public places" on public.public_places for insert to authenticated
with check(public.has_admin_permission('manage_public_places'));
create policy "Permitted admins can change public places" on public.public_places for update to authenticated
using(public.has_admin_permission('manage_public_places')) with check(public.has_admin_permission('manage_public_places'));
create policy "Permitted admins can delete public places" on public.public_places for delete to authenticated
using(public.has_admin_permission('manage_public_places'));
create policy "Users can view visible public places" on public.public_places for select to authenticated
using(not is_hidden or public.has_admin_permission('manage_public_places'));

drop policy if exists "Admins can manage page visits" on public.page_visits;
drop policy if exists "Admins can view page visits" on public.page_visits;
create policy "Permitted admins can view page visits" on public.page_visits for select to authenticated
using(public.has_admin_permission('view_analytics'));

drop policy if exists "Admins can manage all activity logs" on public.user_activity_log;
drop policy if exists "Admins can view all activity" on public.user_activity_log;
create policy "Permitted admins can view activity logs" on public.user_activity_log for select to authenticated
using(public.has_admin_permission('view_analytics') or public.has_admin_permission('view_customers'));

drop policy if exists "Admins can manage all warnings" on public.user_warnings;
create policy "Permitted admins can view warnings" on public.user_warnings for select to authenticated
using(auth.uid()=user_id or public.has_admin_permission('view_customers'));
create policy "Permitted admins can add warnings" on public.user_warnings for insert to authenticated
with check(public.has_admin_permission('manage_customers'));
create policy "Permitted admins can update warnings" on public.user_warnings for update to authenticated
using(public.has_admin_permission('manage_customers')) with check(public.has_admin_permission('manage_customers'));
create policy "Permitted admins can delete warnings" on public.user_warnings for delete to authenticated
using(public.has_admin_permission('manage_customers'));
