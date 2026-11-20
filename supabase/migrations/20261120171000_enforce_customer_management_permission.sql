-- Only Admins explicitly granted customer management may block or unblock customers.
create or replace function public.admin_set_user_blocked(_user_id uuid, _blocked boolean, _reason text default null)
returns void language plpgsql security definer set search_path = ''
as $$
begin
 if auth.uid() is null or not public.has_admin_permission('manage_customers') then raise exception 'You do not have permission to manage customers' using errcode='42501'; end if;
 if _user_id is null or _user_id=auth.uid() then raise exception 'You cannot block your own account'; end if;
 if _blocked is null then raise exception 'Choose whether to block or unblock this customer'; end if;
 if public.is_founder(_user_id) or public.has_role(_user_id,'admin') then raise exception 'Admin and Founder accounts cannot be managed as customers'; end if;
 if not exists(select 1 from public.profiles where user_id=_user_id) then raise exception 'Customer profile not found'; end if;
 if not _blocked and exists(select 1 from public.profiles where user_id=_user_id and closed_at is not null) then raise exception 'A deleted customer profile cannot be unblocked'; end if;
 update public.profiles set is_blocked=_blocked, blocked_at=case when _blocked then now() else null end,
 blocked_reason=case when _blocked then nullif(left(trim(coalesce(_reason,'')),500),'') else null end where user_id=_user_id;
 insert into public.user_activity_log(user_id,action,resource_type,resource_id,metadata)
 values(auth.uid(),case when _blocked then 'admin_block_customer' else 'admin_unblock_customer' end,'profile',_user_id,
 jsonb_build_object('target_user_id',_user_id,'reason',case when _blocked then nullif(left(trim(coalesce(_reason,'')),500),'') else null end));
end;
$$;
revoke all on function public.admin_set_user_blocked(uuid,boolean,text) from public,anon;
grant execute on function public.admin_set_user_blocked(uuid,boolean,text) to authenticated;
