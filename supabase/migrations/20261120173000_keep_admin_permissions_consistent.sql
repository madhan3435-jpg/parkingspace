-- Ensure management grants always include the matching read permission.
create or replace function public.founder_set_admin_permission(_admin_id uuid, _permission text, _enabled boolean)
returns void language plpgsql security definer set search_path = ''
as $$
begin
 if auth.uid() is null or not public.is_founder(auth.uid()) then raise exception 'Only the Founder can manage Admin permissions' using errcode='42501'; end if;
 if not public.has_role(_admin_id,'admin'::public.app_role) or public.is_founder(_admin_id) then raise exception 'Target must be a non-Founder Admin'; end if;
 if _permission not in ('view_dashboard','view_analytics','view_customers','manage_customers','view_spaces','approve_spaces','view_bookings','view_support','manage_support','view_event_applications','manage_public_places','manage_cities') then raise exception 'Invalid or Founder-only permission'; end if;
 insert into public.admin_permissions(user_id,permission_key,enabled,updated_at,updated_by) values(_admin_id,_permission,_enabled,now(),auth.uid())
 on conflict(user_id,permission_key) do update set enabled=excluded.enabled,updated_at=now(),updated_by=auth.uid();
 if _permission='manage_customers' and _enabled then
  insert into public.admin_permissions(user_id,permission_key,enabled,updated_at,updated_by) values(_admin_id,'view_customers',true,now(),auth.uid())
  on conflict(user_id,permission_key) do update set enabled=true,updated_at=now(),updated_by=auth.uid();
 elsif _permission='view_customers' and not _enabled then
  update public.admin_permissions set enabled=false,updated_at=now(),updated_by=auth.uid() where user_id=_admin_id and permission_key='manage_customers';
 end if;
 if _permission='approve_spaces' and _enabled then
  insert into public.admin_permissions(user_id,permission_key,enabled,updated_at,updated_by) values(_admin_id,'view_spaces',true,now(),auth.uid())
  on conflict(user_id,permission_key) do update set enabled=true,updated_at=now(),updated_by=auth.uid();
 elsif _permission='view_spaces' and not _enabled then
  update public.admin_permissions set enabled=false,updated_at=now(),updated_by=auth.uid() where user_id=_admin_id and permission_key='approve_spaces';
 end if;
 if _permission='manage_support' and _enabled then
  insert into public.admin_permissions(user_id,permission_key,enabled,updated_at,updated_by) values(_admin_id,'view_support',true,now(),auth.uid())
  on conflict(user_id,permission_key) do update set enabled=true,updated_at=now(),updated_by=auth.uid();
 elsif _permission='view_support' and not _enabled then
  update public.admin_permissions set enabled=false,updated_at=now(),updated_by=auth.uid() where user_id=_admin_id and permission_key='manage_support';
 end if;
end;
$$;
revoke all on function public.founder_set_admin_permission(uuid,text,boolean) from public,anon;
grant execute on function public.founder_set_admin_permission(uuid,text,boolean) to authenticated;
