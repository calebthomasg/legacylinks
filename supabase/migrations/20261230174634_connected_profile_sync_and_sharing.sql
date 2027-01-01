-- Opt-in sharing preferences; no existing profile or family-tree record is changed.
create table public.family_profile_sharing (
  user_id uuid primary key references auth.users(id) on delete cascade,
  share_birth_year boolean not null default false,
  share_birthplace boolean not null default false,
  share_hometown boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.family_profile_sharing enable row level security;
revoke all on public.family_profile_sharing from public,anon,authenticated;
grant select,insert,update on public.family_profile_sharing to authenticated;
create policy "Read own family sharing preferences" on public.family_profile_sharing for select to authenticated using ((select auth.uid())=user_id);
create policy "Create own family sharing preferences" on public.family_profile_sharing for insert to authenticated with check ((select auth.uid())=user_id);
create policy "Update own family sharing preferences" on public.family_profile_sharing for update to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);

create or replace function family_calendar_private.connected_profile_facts()
returns table(account_id uuid,first_name text,last_name text,display_name text,birth_month integer,birth_day integer,full_birth_date date,birth_city text,birth_state text,birth_place text,city text,state text)
language sql stable security definer set search_path=''
as $$
  with connected as (
    select distinct case when r.requester_user_id=(select auth.uid()) then r.recipient_user_id else r.requester_user_id end as account_id
    from public.family_connection_requests r
    where r.status='accepted' and (select auth.uid()) in (r.requester_user_id,r.recipient_user_id)
      and r.requester_user_id<>r.recipient_user_id
  )
  select c.account_id,nullif(btrim(p.first_name),''),nullif(btrim(p.last_name),''),nullif(btrim(p.display_name),''),
    case when p.birth_date<=current_date then extract(month from p.birth_date)::integer end,
    case when p.birth_date<=current_date then extract(day from p.birth_date)::integer end,
    case when s.share_birth_year and p.birth_date<=current_date then p.birth_date end,
    case when s.share_birthplace then nullif(btrim(p.birth_city),'') end,
    case when s.share_birthplace then nullif(btrim(p.birth_state),'') end,
    case when s.share_birthplace then nullif(btrim(p.birth_place),'') end,
    case when s.share_hometown then nullif(btrim(p.city),'') end,
    case when s.share_hometown then nullif(btrim(p.state),'') end
  from connected c
  join lateral (
    select x.first_name,x.last_name,x.display_name,x.birth_date,x.is_living,x.death_date,x.birth_city,x.birth_state,x.birth_place,x.city,x.state
    from public.people x where x.created_by_user_id=c.account_id and x.linked_user_id=c.account_id
    order by x.updated_at desc nulls last,x.id limit 1
  ) p on true
  left join public.family_profile_sharing s on s.user_id=c.account_id
  where (select auth.uid()) is not null and p.is_living is distinct from false and p.death_date is null
    and exists(select 1 from public.people local where local.created_by_user_id=(select auth.uid()) and local.linked_user_id=c.account_id);
$$;
revoke all on function family_calendar_private.connected_profile_facts() from public,anon,service_role;
grant execute on function family_calendar_private.connected_profile_facts() to authenticated;
create or replace function public.get_connected_family_profile_facts()
returns table(account_id uuid,first_name text,last_name text,display_name text,birth_month integer,birth_day integer,full_birth_date date,birth_city text,birth_state text,birth_place text,city text,state text)
language sql stable security invoker set search_path=''
as $$ select * from family_calendar_private.connected_profile_facts(); $$;
revoke all on function public.get_connected_family_profile_facts() from public,anon,service_role;
grant execute on function public.get_connected_family_profile_facts() to authenticated;

-- Self-only account name synchronization; RLS remains in effect and both writes are atomic.
create or replace function public.set_my_family_profile_name(given_name text,family_name text)
returns void language plpgsql security invoker set search_path=''
as $$
declare actor uuid:=auth.uid(); first text:=nullif(btrim(given_name),''); last text:=nullif(btrim(family_name),'');
begin
 if actor is null or first is null or length(first)>100 or length(coalesce(last,''))>100 then raise exception 'Valid first name required'; end if;
 insert into public.profiles(id,first_name,last_name,updated_at) values(actor,first,last,now())
 on conflict(id) do update set first_name=excluded.first_name,last_name=excluded.last_name,updated_at=now();
 update public.people set first_name=first,last_name=last,display_name=concat_ws(' ',first,last),updated_at=now()
 where id=(select p.id from public.people p where p.created_by_user_id=actor and p.linked_user_id=actor order by p.updated_at desc nulls last,p.id limit 1);
end;
$$;
revoke all on function public.set_my_family_profile_name(text,text) from public,anon,service_role;
grant execute on function public.set_my_family_profile_name(text,text) to authenticated;
