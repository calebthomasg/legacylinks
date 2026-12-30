-- Shared calendar read model. No existing people, events, relationships or photos are changed.
create schema if not exists family_calendar_private;
revoke all on schema family_calendar_private from public, anon;
grant usage on schema family_calendar_private to authenticated;

create or replace function family_calendar_private.connected_birthdays()
returns table(account_id uuid, display_name text, birth_month integer, birth_day integer)
language sql stable security definer set search_path = ''
as $$
  with connected as (
    select distinct case when r.requester_user_id = (select auth.uid())
      then r.recipient_user_id else r.requester_user_id end as account_id
    from public.family_connection_requests r
    where r.status = 'accepted'
      and (select auth.uid()) in (r.requester_user_id, r.recipient_user_id)
      and r.requester_user_id <> r.recipient_user_id
  )
  select c.account_id,
    coalesce(nullif(btrim(p.display_name), ''), nullif(btrim(concat_ws(' ', p.first_name, p.last_name)), ''), 'Family member'),
    extract(month from p.birth_date)::integer, extract(day from p.birth_date)::integer
  from connected c
  join lateral (
    select x.display_name, x.first_name, x.last_name, x.birth_date, x.is_living, x.death_date
    from public.people x
    where x.linked_user_id = c.account_id and x.created_by_user_id = c.account_id
    order by x.updated_at desc nulls last, x.id
    limit 1
  ) p on true
  where (select auth.uid()) is not null
    and p.birth_date is not null and p.birth_date <= current_date
    and p.is_living is distinct from false and p.death_date is null;
$$;
revoke all on function family_calendar_private.connected_birthdays() from public, anon, service_role;
grant execute on function family_calendar_private.connected_birthdays() to authenticated;

create or replace function public.get_connected_family_birthdays()
returns table(account_id uuid, display_name text, birth_month integer, birth_day integer)
language sql stable security invoker set search_path = ''
as $$ select * from family_calendar_private.connected_birthdays(); $$;
revoke all on function public.get_connected_family_birthdays() from public, anon, service_role;
grant execute on function public.get_connected_family_birthdays() to authenticated;
