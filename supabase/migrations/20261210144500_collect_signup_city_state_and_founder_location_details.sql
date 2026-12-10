alter table public.profiles
  add column if not exists city text,
  add column if not exists state text;

grant update (city, state) on table public.profiles to authenticated;

alter table public.profiles
  drop constraint if exists profiles_city_length_check,
  add constraint profiles_city_length_check check (city is null or char_length(btrim(city)) between 2 and 100),
  drop constraint if exists profiles_state_length_check,
  add constraint profiles_state_length_check check (state is null or char_length(btrim(state)) between 2 and 100);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  _name text := coalesce(nullif(trim(new.raw_user_meta_data->>'full_name'), ''), nullif(trim(new.raw_user_meta_data->>'name'), ''));
  _phone text := nullif(trim(coalesce(new.raw_user_meta_data->>'phone', new.phone)), '');
  _city text := nullif(trim(new.raw_user_meta_data->>'city'), '');
  _state text := nullif(trim(new.raw_user_meta_data->>'state'), '');
  _email text := case when new.email ilike '%@phone.theparkingspace.in' then null else new.email end;
  _email_verified boolean := (new.email_confirmed_at is not null and new.email is not null and new.email not ilike '%@phone.theparkingspace.in');
begin
  insert into public.profiles (user_id, full_name, email, phone, city, state, email_verified, email_verified_at)
  values (new.id, _name, _email, _phone, _city, _state, _email_verified, case when _email_verified then new.email_confirmed_at else null end)
  on conflict (user_id) do update
    set city = coalesce(excluded.city, public.profiles.city),
        state = coalesce(excluded.state, public.profiles.state);

  insert into public.user_roles (user_id, role)
  values (new.id, 'driver'::public.app_role)
  on conflict (user_id, role) do nothing;

  begin
    perform public.tell_admins(
      'new_signup', 'New sign-up',
      concat_ws(' · ', coalesce(_name, 'No name given'), coalesce(_phone, 'No mobile number'), _email, concat_ws(', ', _city, _state)),
      '/admin/users', jsonb_build_object('user_id', new.id), new.id
    );
  exception when others then
    raise notice 'Sign-up admin alert not sent: %', sqlerrm;
  end;
  return new;
end;
$function$;

do $migration$
begin
  if to_regprocedure('public.admin_user_details_base(uuid)') is null and to_regprocedure('private.admin_user_details_base(uuid)') is null then
    alter function public.admin_user_details(uuid) rename to admin_user_details_base;
  end if;
  if to_regprocedure('private.admin_user_details_base(uuid)') is null and to_regprocedure('public.admin_user_details_base(uuid)') is not null then
    alter function public.admin_user_details_base(uuid) set schema private;
  end if;
end;
$migration$;

create or replace function public.admin_user_details(_user_id uuid)
returns jsonb
language plpgsql
stable
security invoker
set search_path = 'public'
as $function$
declare
  _result jsonb;
  _city text;
  _state text;
begin
  _result := private.admin_user_details_base(_user_id);
  select p.city, p.state into _city, _state from public.profiles p where p.user_id = _user_id;

  _result := jsonb_set(
    _result, '{profile}',
    coalesce(_result->'profile', '{}'::jsonb) || jsonb_build_object('city', _city, 'state', _state),
    true
  );

  _result := jsonb_set(
    _result, '{spaces}',
    coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', ps.id, 'name', ps.name, 'address', ps.address, 'status', ps.status::text,
          'monthly_price', ps.monthly_price, 'deleted', ps.deleted_at is not null,
          'latitude', ps.latitude, 'longitude', ps.longitude, 'images', coalesce(to_jsonb(ps.images), '[]'::jsonb),
          'hourly_rate', ps.hourly_rate, 'car_rate', ps.car_rate, 'bike_rate', ps.bike_rate,
          'is_available', ps.is_available
        ) order by ps.created_at desc
      )
      from public.parking_spaces ps
      where ps.owner_id = _user_id
    ), '[]'::jsonb),
    true
  );
  return _result;
end;
$function$;

revoke all on function public.admin_user_details(uuid) from public, anon;
grant execute on function public.admin_user_details(uuid) to authenticated;
grant usage on schema private to authenticated;
revoke all on function private.admin_user_details_base(uuid) from public, anon;
grant execute on function private.admin_user_details_base(uuid) to authenticated;
