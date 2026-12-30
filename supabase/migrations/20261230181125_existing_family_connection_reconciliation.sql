-- Phase 5: accepted-connection reconciliation. No existing records are rewritten on deployment.
create or replace function family_calendar_private.reconciliation_connections()
returns table(account_id uuid,first_name text,last_name text,display_name text,birth_month integer,birth_day integer,relationship_type text)
language sql stable security definer set search_path=''
as $$
 with a as (select auth.uid() uid),
 requests as (
 select distinct on (other_id) other_id,typ from (
 select case when r.requester_user_id=a.uid then r.recipient_user_id else r.requester_user_id end other_id,
 case when r.requester_user_id=a.uid then r.relationship_type else family_calendar_private.inverse_group(r.relationship_type) end typ,
 r.responded_at,r.id from public.family_connection_requests r,a
 where a.uid is not null and a.uid in (r.requester_user_id,r.recipient_user_id) and r.status='accepted'
 ) q order by other_id,responded_at desc nulls last,id
 )
 select r.other_id,coalesce(nullif(btrim(p.first_name),''),nullif(btrim(f.first_name),'')),
 coalesce(nullif(btrim(p.last_name),''),nullif(btrim(f.last_name),'')),
 coalesce(nullif(btrim(p.display_name),''),nullif(btrim(concat_ws(' ',f.first_name,f.last_name)),''),'Family member'),
 case when p.birth_date<=current_date and p.is_living is distinct from false and p.death_date is null then extract(month from p.birth_date)::int end,
 case when p.birth_date<=current_date and p.is_living is distinct from false and p.death_date is null then extract(day from p.birth_date)::int end,
 coalesce(r.typ,'other_family')
 from requests r join public.profiles f on f.id=r.other_id
 left join lateral(select x.first_name,x.last_name,x.display_name,x.birth_date,x.is_living,x.death_date from public.people x
 where x.created_by_user_id=r.other_id and x.linked_user_id=r.other_id order by x.updated_at desc nulls last,x.id limit 1) p on true;
$$;
revoke all on function family_calendar_private.reconciliation_connections() from public,anon,service_role;
grant execute on function family_calendar_private.reconciliation_connections() to authenticated;
create or replace function public.get_my_family_reconciliation_connections()
returns table(account_id uuid,first_name text,last_name text,display_name text,birth_month integer,birth_day integer,relationship_type text)
language sql stable security invoker set search_path=''
as $$ select * from family_calendar_private.reconciliation_connections(); $$;
revoke all on function public.get_my_family_reconciliation_connections() from public,anon,service_role;
grant execute on function public.get_my_family_reconciliation_connections() to authenticated;

-- An explicit owner-selected link only. Existing rows and attached memories are never deleted.
create or replace function public.reconcile_family_connection(target_account uuid, target_person uuid, expected_links uuid[])
returns uuid language plpgsql security invoker set search_path=''
as $$
declare
 actor uuid:=auth.uid(); root_id uuid; candidate public.people%rowtype; existing_links uuid[]; requested_type text; requested_group text; group_count int; has_relation boolean;
begin
 if actor is null or target_account is null or actor=target_account or target_person is null then raise exception 'Invalid family connection'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(least(actor,target_account)::text||greatest(actor,target_account)::text,0));
 perform 1 from public.family_connection_requests r where r.status='accepted' and ((r.requester_user_id=actor and r.recipient_user_id=target_account) or (r.recipient_user_id=actor and r.requester_user_id=target_account)) for update;
 if not found then raise exception 'An accepted family connection is required'; end if;
 select c.relationship_type into requested_type from public.get_my_family_reconciliation_connections() c where c.account_id=target_account;
 if not found then raise exception 'Connected profile not available'; end if;
 -- Legacy "other" is deliberately non-specific.
 requested_group:=family_calendar_private.relationship_group(requested_type);
 select count(distinct g) into group_count from (
 select case when r.requester_user_id=actor then family_calendar_private.relationship_group(r.relationship_type) else family_calendar_private.inverse_group(r.relationship_type) end g
 from public.family_connection_requests r where r.status='accepted' and ((r.requester_user_id=actor and r.recipient_user_id=target_account) or (r.recipient_user_id=actor and r.requester_user_id=target_account))
 ) x where g is not null and g<>'other_family';
 if group_count>1 then requested_group:=null; end if;
 select p.id into root_id from public.people p where p.created_by_user_id=actor and p.linked_user_id=actor and p.is_living is distinct from false and p.death_date is null order by p.updated_at desc nulls last,p.id limit 1;
 if root_id is null then raise exception 'Create your own family tree profile first'; end if;
 select * into candidate from public.people p where p.id=target_person and p.created_by_user_id=actor for update;
 if not found or candidate.id=root_id or candidate.is_living is false or candidate.death_date is not null or (candidate.linked_user_id is not null and candidate.linked_user_id<>target_account) then raise exception 'This tree record is not eligible'; end if;
 perform 1 from public.people p where p.created_by_user_id=actor and p.linked_user_id=target_account order by p.id for update;
 select coalesce(array_agg(p.id order by p.id),'{}'::uuid[]) into existing_links from public.people p where p.created_by_user_id=actor and p.linked_user_id=target_account;
 if expected_links is null or existing_links is distinct from (select coalesce(array_agg(x order by x),'{}'::uuid[]) from unnest(expected_links) x) then raise exception 'Links changed; refresh and review again'; end if;
 select exists(select 1 from public.family_relationships r where r.created_by_user_id=actor and ((r.person_id=root_id and r.related_person_id=target_person) or (r.person_id=target_person and r.related_person_id=root_id))) into has_relation;
 if requested_group is not null and requested_group<>'other_family' and exists(select 1 from public.family_relationships r where r.created_by_user_id=actor and ((r.person_id=root_id and r.related_person_id=target_person and family_calendar_private.relationship_group(r.relationship_type) is distinct from requested_group) or (r.person_id=target_person and r.related_person_id=root_id and family_calendar_private.inverse_group(r.relationship_type) is distinct from requested_group))) then
 raise exception 'This person has a conflicting family relationship. Review the relationship before linking';
 end if;
 if not has_relation and requested_group is not null then
 insert into public.family_relationships(created_by_user_id,person_id,related_person_id,relationship_type,nickname)
 values(actor,root_id,target_person,case when requested_group='other_family' then 'other_family' else requested_type end,null);
 end if;
 update public.people set linked_user_id=null,updated_at=now() where created_by_user_id=actor and linked_user_id=target_account and id<>target_person;
 update public.people set linked_user_id=target_account,updated_at=now() where id=target_person and created_by_user_id=actor and linked_user_id is distinct from target_account;
 return target_person;
end;
$$;
revoke all on function public.reconcile_family_connection(uuid,uuid,uuid[]) from public,anon,service_role;
grant execute on function public.reconcile_family_connection(uuid,uuid,uuid[]) to authenticated;
