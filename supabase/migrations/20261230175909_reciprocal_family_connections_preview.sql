-- Bidirectional accepted connections: additive preview endpoints. No data backfill.
create or replace function family_calendar_private.relationship_group(value text)
returns text language sql immutable security invoker set search_path=''
as $$ select case when value in ('father','mother','parent') then 'parent'
  when value in ('son','daughter','child') then 'child'
  when value in ('brother','sister','sibling') then 'sibling'
  when value in ('husband','wife','spouse') then 'spouse'
  when value in ('grandfather','grandmother','grandparent') then 'grandparent'
  when value in ('grandson','granddaughter','grandchild') then 'grandchild'
  when value in ('uncle','aunt','aunt_or_uncle') then 'aunt_or_uncle'
  when value in ('nephew','niece','niece_or_nephew') then 'niece_or_nephew'
  when value in ('cousin') then 'cousin'
  when value in ('other','other_family') then 'other_family' else null end; $$;
create or replace function family_calendar_private.inverse_group(value text)
returns text language sql immutable security invoker set search_path=''
as $$ select case family_calendar_private.relationship_group(value) when 'parent' then 'child'
  when 'child' then 'parent'
  when 'sibling' then 'sibling'
  when 'spouse' then 'spouse'
  when 'grandparent' then 'grandchild'
  when 'grandchild' then 'grandparent'
  when 'aunt_or_uncle' then 'niece_or_nephew'
  when 'niece_or_nephew' then 'aunt_or_uncle'
  when 'cousin' then 'cousin'
  when 'other_family' then 'other_family' else null end; $$;
revoke all on function family_calendar_private.relationship_group(text),family_calendar_private.inverse_group(text) from public,anon;
grant execute on function family_calendar_private.relationship_group(text),family_calendar_private.inverse_group(text) to authenticated;
create or replace function family_calendar_private.accept_connection_bidirectional(request_id uuid, recipient_match_id uuid, create_recipient boolean, recipient_relationship text)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
 actor uuid := auth.uid();
 req public.family_connection_requests%rowtype;
 candidate public.people%rowtype;
 recipient_profile public.profiles%rowtype;
 requester_match uuid;
 existing_count integer;
 recipient_root uuid;
 recipient_local uuid;
 requester_profile public.profiles%rowtype;
 request_group text;
 reverse_group text;
begin
 if actor is null then raise exception 'Authentication required'; end if;
 select * into req from public.family_connection_requests
 where id=request_id and recipient_user_id=actor and status='pending' for update;
 if not found then raise exception 'Pending request not found'; end if;
 request_group:=family_calendar_private.relationship_group(req.relationship_type);
 reverse_group:=family_calendar_private.inverse_group(req.relationship_type);
 if request_group is null or (recipient_relationship is not null and family_calendar_private.relationship_group(recipient_relationship) is distinct from reverse_group) then raise exception 'Invalid reciprocal relationship'; end if;
 if create_recipient and recipient_match_id is not null then raise exception 'Choose an existing record or create one'; end if;
 if (create_recipient or recipient_match_id is not null) and recipient_relationship is null then raise exception 'Choose a reciprocal relationship'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(least(req.requester_user_id,actor)::text||greatest(req.requester_user_id,actor)::text,0));
 if exists(select 1 from public.family_connection_requests r where r.id<>req.id and r.status='accepted' and ((r.requester_user_id=req.requester_user_id and r.recipient_user_id=actor) or (r.requester_user_id=actor and r.recipient_user_id=req.requester_user_id))) then
  raise exception 'Already connected';
 end if;
 if not exists(select 1 from public.people p where p.id=req.requester_person_id and p.created_by_user_id=req.requester_user_id and p.linked_user_id=req.requester_user_id) then
  raise exception 'Requester profile no longer valid';
 end if;
 select count(*) into existing_count from public.people p where p.created_by_user_id=req.requester_user_id and p.linked_user_id=actor;
 if existing_count>1 then raise exception 'Multiple existing links need review'; end if;
 if existing_count=1 then
  select p.id into requester_match from public.people p where p.created_by_user_id=req.requester_user_id and p.linked_user_id=actor;
  if req.existing_related_person_id is not null and req.existing_related_person_id<>requester_match then raise exception 'Requester already linked a different record'; end if;
 else requester_match:=req.existing_related_person_id; end if;
 if requester_match is not null then
  select * into candidate from public.people where id=requester_match for update;
  if not found or candidate.created_by_user_id<>req.requester_user_id or candidate.id=req.requester_person_id or candidate.is_living is false or candidate.death_date is not null or (candidate.linked_user_id is not null and candidate.linked_user_id<>actor) then raise exception 'Requester match is no longer eligible'; end if;
  update public.people set linked_user_id=actor,updated_at=now() where id=requester_match and linked_user_id is distinct from actor;
 else
  select * into recipient_profile from public.profiles where id=actor;
  if not found then raise exception 'Recipient profile not found'; end if;
  insert into public.people(linked_user_id,created_by_user_id,first_name,last_name,display_name,is_living)
  values(actor,req.requester_user_id,recipient_profile.first_name,recipient_profile.last_name,trim(concat_ws(' ',recipient_profile.first_name,recipient_profile.last_name)),true)
  returning id into requester_match;
 end if;
 -- Match or create only with explicit recipient choice, within this atomic acceptance.
 if create_recipient or recipient_match_id is not null then
  select p.id into recipient_root from public.people p where p.created_by_user_id=actor and p.linked_user_id=actor
   and p.is_living is distinct from false and p.death_date is null order by p.updated_at desc nulls last,p.id limit 1;
  if recipient_root is null then raise exception 'Create your own profile before linking a family member'; end if;
  select count(*) into existing_count from public.people p where p.created_by_user_id=actor and p.linked_user_id=req.requester_user_id;
  if existing_count>1 then raise exception 'Multiple existing links need review'; end if;
  if existing_count=1 then
    select p.id into recipient_local from public.people p where p.created_by_user_id=actor and p.linked_user_id=req.requester_user_id;
    if recipient_match_id is not null and recipient_match_id<>recipient_local then raise exception 'Your tree already has a different linked record'; end if;
  else recipient_local:=recipient_match_id; end if;
  if recipient_local is not null then
    select * into candidate from public.people where id=recipient_local for update;
    if not found or candidate.created_by_user_id<>actor or candidate.id=recipient_root or candidate.is_living is false or candidate.death_date is not null or (candidate.linked_user_id is not null and candidate.linked_user_id<>req.requester_user_id) then raise exception 'Your match is no longer eligible'; end if;
    update public.people set linked_user_id=req.requester_user_id,updated_at=now() where id=recipient_local and linked_user_id is distinct from req.requester_user_id;
  else
    select * into requester_profile from public.profiles where id=req.requester_user_id;
    if not found then raise exception 'Requester profile not found'; end if;
    insert into public.people(linked_user_id,created_by_user_id,first_name,last_name,display_name,is_living)
    values(req.requester_user_id,actor,requester_profile.first_name,requester_profile.last_name,trim(concat_ws(' ',requester_profile.first_name,requester_profile.last_name)),true) returning id into recipient_local;
  end if;
  -- Never replace contradictory existing labels or create a competing relationship.
  if exists(select 1 from public.family_relationships r where r.created_by_user_id=actor
     and ((r.person_id=recipient_root and r.related_person_id=recipient_local and family_calendar_private.relationship_group(r.relationship_type) is distinct from reverse_group)
       or (r.person_id=recipient_local and r.related_person_id=recipient_root and family_calendar_private.inverse_group(r.relationship_type) is distinct from reverse_group))) then
    raise exception 'Existing relationship conflicts with the requested relationship; review your tree';
  end if;
  if not exists(select 1 from public.family_relationships r where r.created_by_user_id=actor
     and ((r.person_id=recipient_root and r.related_person_id=recipient_local and family_calendar_private.relationship_group(r.relationship_type)=reverse_group)
       or (r.person_id=recipient_local and r.related_person_id=recipient_root and family_calendar_private.inverse_group(r.relationship_type)=reverse_group))) then
    insert into public.family_relationships(created_by_user_id,person_id,related_person_id,relationship_type,nickname)
     values(actor,recipient_root,recipient_local,recipient_relationship,null);
  end if;
 end if;
 if exists(select 1 from public.family_relationships r where r.created_by_user_id=req.requester_user_id
    and ((r.person_id=req.requester_person_id and r.related_person_id=requester_match and family_calendar_private.relationship_group(r.relationship_type) is distinct from request_group)
      or (r.person_id=requester_match and r.related_person_id=req.requester_person_id and family_calendar_private.inverse_group(r.relationship_type) is distinct from request_group))) then
   raise exception 'Existing requester relationship conflicts with the requested relationship';
 end if;
 if not exists(select 1 from public.family_relationships r where r.created_by_user_id=req.requester_user_id
    and ((r.person_id=req.requester_person_id and r.related_person_id=requester_match and family_calendar_private.relationship_group(r.relationship_type)=request_group)
      or (r.person_id=requester_match and r.related_person_id=req.requester_person_id and family_calendar_private.inverse_group(r.relationship_type)=request_group))) then
   insert into public.family_relationships(created_by_user_id,person_id,related_person_id,relationship_type,nickname)
   values(req.requester_user_id,req.requester_person_id,requester_match,req.relationship_type,req.nickname);
 end if;
 update public.family_connection_requests set status='accepted',responded_at=now(),updated_at=now() where id=req.id;
 return requester_match;
end;
$$;
revoke all on function family_calendar_private.accept_connection_bidirectional(uuid,uuid,boolean,text) from public,anon,service_role;
grant execute on function family_calendar_private.accept_connection_bidirectional(uuid,uuid,boolean,text) to authenticated;
create or replace function public.accept_family_connection_bidirectional(request_id uuid,recipient_match_id uuid,create_recipient boolean,recipient_relationship text)
returns uuid language sql security invoker set search_path=''
as $$ select family_calendar_private.accept_connection_bidirectional(request_id,recipient_match_id,create_recipient,recipient_relationship); $$;
revoke all on function public.accept_family_connection_bidirectional(uuid,uuid,boolean,text) from public,anon,service_role;
grant execute on function public.accept_family_connection_bidirectional(uuid,uuid,boolean,text) to authenticated;

-- Derived missing edges for confirmed, uniquely linked existing records. No writes and no disclosure of another tree.
create or replace function public.get_my_confirmed_family_edges()
returns table(id text,person_id uuid,related_person_id uuid,relationship_type text,nickname text)
language sql stable security invoker set search_path=''
as $$
 with actor as (select auth.uid() as uid),
 root as (
   select p.id from public.people p,actor a where p.created_by_user_id=a.uid and p.linked_user_id=a.uid and p.is_living is distinct from false and p.death_date is null order by p.updated_at desc nulls last,p.id limit 1
 ),
 unique_links as (
   select p.linked_user_id,(array_agg(p.id))[1] as id
   from public.people p,actor a where p.created_by_user_id=a.uid and p.linked_user_id<>a.uid and p.is_living is distinct from false and p.death_date is null
   group by p.linked_user_id having count(*)=1
 ),
 confirmed as (
   select distinct on (other_id) other_id,request_id,direct_type
   from (select case when r.requester_user_id=a.uid then r.recipient_user_id else r.requester_user_id end other_id,
      r.id request_id,case when r.requester_user_id=a.uid then r.relationship_type else family_calendar_private.inverse_group(r.relationship_type) end direct_type,r.responded_at
      from public.family_connection_requests r,actor a where r.status='accepted' and a.uid in (r.requester_user_id,r.recipient_user_id)) requests
   where family_calendar_private.relationship_group(direct_type) is not null order by other_id,responded_at desc nulls last,request_id
 ),
 oriented as (
   select c.request_id,r.id as from_id,l.id as to_id,c.direct_type as typ,'forward' as direction from confirmed c join unique_links l on l.linked_user_id=c.other_id cross join root r
   union all
   select c.request_id,l.id,r.id,family_calendar_private.inverse_group(c.direct_type),'reverse' from confirmed c join unique_links l on l.linked_user_id=c.other_id cross join root r
 )
 select 'confirmed:'||o.request_id::text||':'||o.direction,o.from_id,o.to_id,o.typ,null::text
 from oriented o,actor a
 where a.uid is not null and o.from_id<>o.to_id
 -- An explicit local edge takes precedence. A conflicting reverse edge also prevents projection.
 and not exists(select 1 from public.family_relationships x where x.created_by_user_id=a.uid and x.person_id=o.from_id and x.related_person_id=o.to_id)
 and not exists(select 1 from public.family_relationships x where x.created_by_user_id=a.uid and x.person_id=o.to_id and x.related_person_id=o.from_id and family_calendar_private.inverse_group(x.relationship_type) is distinct from family_calendar_private.relationship_group(o.typ));
$$;
revoke all on function public.get_my_confirmed_family_edges() from public,anon,service_role;
grant execute on function public.get_my_confirmed_family_edges() to authenticated;
