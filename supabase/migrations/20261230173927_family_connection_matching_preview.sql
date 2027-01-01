-- Additive preview acceptance endpoint; no existing records are modified by this migration.
create or replace function family_calendar_private.accept_connection_with_match(request_id uuid, recipient_match_id uuid default null)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
 actor uuid := auth.uid();
 req public.family_connection_requests%rowtype;
 candidate public.people%rowtype;
 recipient_profile public.profiles%rowtype;
 requester_match uuid;
 existing_count integer;
begin
 if actor is null then raise exception 'Authentication required'; end if;
 select * into req from public.family_connection_requests
 where id=request_id and recipient_user_id=actor and status='pending' for update;
 if not found then raise exception 'Pending request not found'; end if;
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
 if recipient_match_id is not null then
  select * into candidate from public.people where id=recipient_match_id for update;
  if not found or candidate.created_by_user_id<>actor or candidate.is_living is false or candidate.death_date is not null or (candidate.linked_user_id is not null and candidate.linked_user_id<>req.requester_user_id) then raise exception 'Your match is no longer eligible'; end if;
  if exists(select 1 from public.people p where p.created_by_user_id=actor and p.linked_user_id=req.requester_user_id and p.id<>recipient_match_id) then raise exception 'Your tree already has a different linked record'; end if;
  update public.people set linked_user_id=req.requester_user_id,updated_at=now() where id=recipient_match_id and linked_user_id is distinct from req.requester_user_id;
 end if;
 if not exists(select 1 from public.family_relationships r where r.created_by_user_id=req.requester_user_id and r.person_id=req.requester_person_id and r.related_person_id=requester_match and r.relationship_type=req.relationship_type) then
  insert into public.family_relationships(created_by_user_id,person_id,related_person_id,relationship_type,nickname)
  values(req.requester_user_id,req.requester_person_id,requester_match,req.relationship_type,req.nickname);
 end if;
 update public.family_connection_requests set status='accepted',responded_at=now(),updated_at=now() where id=req.id;
 return requester_match;
end;
$$;
revoke all on function family_calendar_private.accept_connection_with_match(uuid,uuid) from public, anon, service_role;
grant execute on function family_calendar_private.accept_connection_with_match(uuid,uuid) to authenticated;
create or replace function public.accept_family_connection_with_match(request_id uuid, recipient_match_id uuid default null)
returns uuid language sql security invoker set search_path = ''
as $$ select family_calendar_private.accept_connection_with_match(request_id,recipient_match_id); $$;
revoke all on function public.accept_family_connection_with_match(uuid,uuid) from public, anon, service_role;
grant execute on function public.accept_family_connection_with_match(uuid,uuid) to authenticated;
