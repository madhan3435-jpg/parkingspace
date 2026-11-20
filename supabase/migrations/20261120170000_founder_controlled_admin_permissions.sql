-- Founder-controlled Admin permissions. New Admins have no optional access until granted.
create table if not exists public.admin_permissions (
  user_id uuid not null references auth.users(id) on delete cascade,
  permission_key text not null check (permission_key in (
    'view_dashboard','view_analytics','view_customers','manage_customers',
    'view_spaces','approve_spaces','view_bookings','view_support','manage_support',
    'view_event_applications','manage_public_places','manage_cities'
  )),
  enabled boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id),
  primary key (user_id, permission_key)
);
alter table public.admin_permissions enable row level security;
revoke all on public.admin_permissions from anon, authenticated;
grant select, insert, update, delete on public.admin_permissions to authenticated;
create policy "Founder manages admin permissions" on public.admin_permissions
for all to authenticated using (public.is_founder(auth.uid())) with check (public.is_founder(auth.uid()));

create or replace function public.has_admin_permission(_permission text, _user_id uuid default auth.uid())
returns boolean language sql stable security definer set search_path = ''
as $$
 select case
  when _user_id is null or auth.uid() is null or _user_id <> auth.uid() then false
  when public.is_founder(_user_id) then true
  when not public.has_role(_user_id, 'admin'::public.app_role) then false
  else coalesce((select ap.enabled from public.admin_permissions ap where ap.user_id=_user_id and ap.permission_key=_permission), false)
 end;
$$;
revoke all on function public.has_admin_permission(text, uuid) from public, anon;
grant execute on function public.has_admin_permission(text, uuid) to authenticated;

create or replace function public.founder_set_admin_permission(_admin_id uuid, _permission text, _enabled boolean)
returns void language plpgsql security definer set search_path = ''
as $$
begin
 if auth.uid() is null or not public.is_founder(auth.uid()) then raise exception 'Only the Founder can manage Admin permissions' using errcode='42501'; end if;
 if not public.has_role(_admin_id, 'admin'::public.app_role) or public.is_founder(_admin_id) then raise exception 'Target must be a non-Founder Admin'; end if;
 if _permission not in ('view_dashboard','view_analytics','view_customers','manage_customers','view_spaces','approve_spaces','view_bookings','view_support','manage_support','view_event_applications','manage_public_places','manage_cities') then raise exception 'Invalid or Founder-only permission'; end if;
 insert into public.admin_permissions(user_id,permission_key,enabled,updated_at,updated_by)
 values(_admin_id,_permission,_enabled,now(),auth.uid())
 on conflict(user_id,permission_key) do update set enabled=excluded.enabled,updated_at=now(),updated_by=auth.uid();
end;
$$;
revoke all on function public.founder_set_admin_permission(uuid,text,boolean) from public, anon;
grant execute on function public.founder_set_admin_permission(uuid,text,boolean) to authenticated;

drop policy if exists "Admins can manage all roles" on public.user_roles;
create policy "Founder can manage user roles" on public.user_roles for all to authenticated
using(public.is_founder(auth.uid())) with check(public.is_founder(auth.uid()));

drop policy if exists "Users can view own profile" on public.profiles;
create policy "Users and permitted admins can view profiles" on public.profiles for select to authenticated
using(auth.uid()=user_id or public.has_admin_permission('view_customers'));

drop policy if exists "Admins can delete parking spaces" on public.parking_spaces;
drop policy if exists "Admins can insert parking spaces" on public.parking_spaces;
drop policy if exists "Authenticated users can view approved spaces" on public.parking_spaces;
drop policy if exists "Owners can update own parking spaces" on public.parking_spaces;
create policy "Users can view approved spaces or own spaces" on public.parking_spaces for select to authenticated
using(status='approved'::public.parking_space_status or owner_id=auth.uid() or public.has_admin_permission('view_spaces'));
create policy "Owners and permitted admins can update spaces" on public.parking_spaces for update to authenticated
using(owner_id=auth.uid() or public.has_admin_permission('approve_spaces'))
with check(owner_id=auth.uid() or public.has_admin_permission('approve_spaces'));
create policy "Permitted admins can insert spaces" on public.parking_spaces for insert to authenticated
with check(owner_id=auth.uid() or public.has_admin_permission('approve_spaces'));
create policy "Permitted admins can delete spaces" on public.parking_spaces for delete to authenticated
using(public.has_admin_permission('approve_spaces'));

drop policy if exists "Admins can view all bookings" on public.bookings;
drop policy if exists "Admins can delete bookings" on public.bookings;
drop policy if exists "Admins can insert bookings" on public.bookings;
create policy "Permitted admins can view bookings" on public.bookings for select to authenticated
using(public.has_admin_permission('view_bookings'));

drop policy if exists "Admins can manage all tickets" on public.support_tickets;
create policy "Permitted admins can view tickets" on public.support_tickets for select to authenticated
using(user_id=auth.uid() or public.has_admin_permission('view_support'));
create policy "Permitted admins can update tickets" on public.support_tickets for update to authenticated
using(user_id=auth.uid() or public.has_admin_permission('manage_support'))
with check(user_id=auth.uid() or public.has_admin_permission('manage_support'));
create policy "Permitted admins can delete tickets" on public.support_tickets for delete to authenticated
using(public.has_admin_permission('manage_support'));

drop policy if exists "Admins can manage cities" on public.cities;
create policy "Permitted admins can manage cities" on public.cities for all to authenticated
using(public.has_admin_permission('manage_cities')) with check(public.has_admin_permission('manage_cities'));

drop policy if exists "Organisers can view their own event parking applications" on public.event_parking_submissions;
create policy "Organisers and permitted admins can view event applications" on public.event_parking_submissions for select to authenticated
using(user_id=auth.uid() or public.is_founder(auth.uid()) or public.has_admin_permission('view_event_applications'));
