-- Owner-confirmed, transactional non-destructive person merge. Original records are archived, never deleted.
alter table public.people add column if not exists merged_into_person_id uuid;
-- All normal owner-facing reads exclude archived people; existing active rows are unchanged.
alter policy "Users can view people they created" on public.people using (auth.uid()=created_by_user_id and merged_into_person_id is null);
alter policy "Users can update people they created" on public.people using (auth.uid()=created_by_user_id and merged_into_person_id is null) with check (auth.uid()=created_by_user_id and merged_into_person_id is null);
-- Prevent normal clients from creating an archive marker, or modifying an archived record
-- through any earlier privileged matching endpoint. The merge procedure alone marks an active row.
create or replace function family_calendar_private.guard_archived_person()
returns trigger language plpgsql set search_path='' as $$
begin
 if tg_op='INSERT' then
  if new.merged_into_person_id is not null then raise exception 'Cannot insert an archived profile';end if;
  return new;
 end if;
 if tg_op='UPDATE' and old.merged_into_person_id is not null then raise exception 'This profile has been merged';end if;
 if tg_op='UPDATE' and new.merged_into_person_id is not null and current_user in ('authenticated','anon') then raise exception 'Use the profile merge operation';end if;
 return new;
end $$;
create trigger guard_archived_person before insert or update on public.people for each row execute function family_calendar_private.guard_archived_person();
create table if not exists family_calendar_private.person_merge_history (
 id uuid primary key default gen_random_uuid(),
 owner_user_id uuid not null,
 retained_person_id uuid not null,
 merged_person_id uuid not null unique,
 merged_at timestamptz not null default now(),
 backup jsonb not null
);
alter table family_calendar_private.person_merge_history enable row level security;
revoke all on family_calendar_private.person_merge_history from public,anon,authenticated,service_role;

create or replace function family_calendar_private.merge_tree_people(keep_id uuid,remove_id uuid,keep_version timestamptz,remove_version timestamptz)
returns uuid language plpgsql security definer set search_path=''
as $$
declare
 actor uuid:=auth.uid();
 k public.people%rowtype;
 s public.people%rowtype;
 account uuid;
 snapshot jsonb;
begin
 if actor is null or keep_id is null or remove_id is null or keep_id=remove_id then raise exception 'Choose two distinct tree records';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('merge-tree:'||actor::text,0));
 perform 1 from public.people p where p.id in (keep_id,remove_id) and p.created_by_user_id=actor order by p.id for update;
 select * into k from public.people where id=keep_id and created_by_user_id=actor;
 if not found then raise exception 'Primary profile does not belong to your tree';end if;
 select * into s from public.people where id=remove_id and created_by_user_id=actor;
 if not found then raise exception 'Duplicate profile does not belong to your tree';end if;
 if k.merged_into_person_id is not null or s.merged_into_person_id is not null then raise exception 'A record has already been merged';end if;
 if k.updated_at is distinct from keep_version or s.updated_at is distinct from remove_version then raise exception 'A profile changed. Refresh and review again';end if;
 if k.linked_user_id=actor or s.linked_user_id=actor then raise exception 'Your own account record cannot be merged here';end if;
 if k.linked_user_id is not null and s.linked_user_id is not null and k.linked_user_id<>s.linked_user_id then raise exception 'These records represent different accounts';end if;
 if not (k.linked_user_id is not null and k.linked_user_id=s.linked_user_id) and lower(btrim(coalesce(nullif(k.display_name,''),concat_ws(' ',k.first_name,k.last_name)))) is distinct from lower(btrim(coalesce(nullif(s.display_name,''),concat_ws(' ',s.first_name,s.last_name)))) then raise exception 'These records do not have the same name or account; review separately';end if;
 if k.is_living is not null and s.is_living is not null and k.is_living<>s.is_living or (k.death_date is not null and s.is_living=true) or (s.death_date is not null and k.is_living=true) then raise exception 'Living status conflicts. Resolve it before merging';end if;
 account:=coalesce(k.linked_user_id,s.linked_user_id);
 if account is not null then
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(least(actor,account)::text||greatest(actor,account)::text,0));
  if not exists(select 1 from public.family_connection_requests r where r.status='accepted' and ((r.requester_user_id=actor and r.recipient_user_id=account) or (r.recipient_user_id=actor and r.requester_user_id=account))) then raise exception 'The linked account is not an accepted connection';end if;
 end if;
 if exists(select 1 from public.family_relationships r where (r.person_id,r.related_person_id) in ((keep_id,remove_id),(remove_id,keep_id))) then raise exception 'These records are related directly. Review before merging';end if;
 -- Reject any new reference type rather than risking a cascade or a silent data loss.
 if exists(select 1 from pg_catalog.pg_constraint c where c.confrelid='public.people'::regclass and c.contype='f' and c.conrelid not in ('public.chat_thread_members'::regclass,'public.family_connection_requests'::regclass,'public.family_relationships'::regclass,'public.journal_entry_people'::regclass,'public.memorial_people'::regclass,'public.person_alternate_names'::regclass,'public.person_documents'::regclass,'public.person_life_events'::regclass,'public.person_profile_photos'::regclass)) then raise exception 'A new record dependency needs merge support';end if;
 -- Every affected ordinary record must belong to this tree owner.
 if exists(select 1 from public.family_relationships r where remove_id in(r.person_id,r.related_person_id) and r.created_by_user_id<>actor)
 or exists(select 1 from public.journal_entry_people r where r.person_id=remove_id and r.tagged_by_user_id<>actor)
 or exists(select 1 from public.person_life_events r where r.person_id=remove_id and r.created_by_user_id<>actor)
 or exists(select 1 from public.person_documents r where r.person_id=remove_id and r.uploaded_by_user_id<>actor)
 or exists(select 1 from public.person_profile_photos r where r.person_id=remove_id and r.uploaded_by_user_id<>actor)
 or exists(select 1 from public.person_alternate_names r where r.person_id=remove_id and r.created_by_user_id<>actor)
 or exists(select 1 from public.memorial_people r where r.person_id=remove_id and r.linked_by_user_id<>actor)
 or exists(select 1 from public.family_connection_requests r where remove_id in(r.requester_person_id,r.existing_related_person_id) and r.requester_user_id<>actor)
 or exists(select 1 from public.chat_thread_members r where r.person_id=remove_id and (account is null or r.user_id is distinct from account))
 then raise exception 'A record owned by another account needs manual review. Nothing was changed';end if;
 -- Unique tags/memorial links may be coalesced only if both are controlled by the actor.
 if exists(select 1 from public.journal_entry_people x join public.journal_entry_people y on y.journal_entry_id=x.journal_entry_id and y.person_id=keep_id where x.person_id=remove_id and y.tagged_by_user_id<>actor)
 or exists(select 1 from public.memorial_people x join public.memorial_people y on y.experience_id=x.experience_id and y.person_id=keep_id where x.person_id=remove_id and y.linked_by_user_id<>actor) then raise exception 'A duplicate tag belongs to another account. Nothing was changed';end if;
 -- Full before-image for the source, primary and every affected reference. No storage files are deleted.
 select jsonb_build_object(
 'retained',to_jsonb(k),'merged',to_jsonb(s),
 'relationships',(select coalesce(jsonb_agg(to_jsonb(r)),'[]') from public.family_relationships r where r.created_by_user_id=actor and (r.person_id in(keep_id,remove_id) or r.related_person_id in(keep_id,remove_id))),
 'journal_tags',(select coalesce(jsonb_agg(to_jsonb(r)),'[]') from public.journal_entry_people r where r.person_id in(keep_id,remove_id) and r.tagged_by_user_id=actor),
 'milestones',(select coalesce(jsonb_agg(to_jsonb(r)),'[]') from public.person_life_events r where r.person_id in(keep_id,remove_id) and r.created_by_user_id=actor),
 'documents',(select coalesce(jsonb_agg(to_jsonb(r)),'[]') from public.person_documents r where r.person_id in(keep_id,remove_id) and r.uploaded_by_user_id=actor),
 'photos',(select coalesce(jsonb_agg(to_jsonb(r)),'[]') from public.person_profile_photos r where r.person_id in(keep_id,remove_id) and r.uploaded_by_user_id=actor),
 'alternate_names',(select coalesce(jsonb_agg(to_jsonb(r)),'[]') from public.person_alternate_names r where r.person_id in(keep_id,remove_id) and r.created_by_user_id=actor),
 'memorials',(select coalesce(jsonb_agg(to_jsonb(r)),'[]') from public.memorial_people r where r.person_id in(keep_id,remove_id) and r.linked_by_user_id=actor),
 'chat_memberships',(select coalesce(jsonb_agg(to_jsonb(r)),'[]') from public.chat_thread_members r where r.person_id=remove_id and r.user_id=account),
 'connection_requests',(select coalesce(jsonb_agg(to_jsonb(r)),'[]') from public.family_connection_requests r where r.requester_user_id=actor and (r.requester_person_id in(keep_id,remove_id) or r.existing_related_person_id in(keep_id,remove_id)))) into snapshot;
 insert into family_calendar_private.person_merge_history(owner_user_id,retained_person_id,merged_person_id,backup) values(actor,keep_id,remove_id,snapshot);
 -- Use existing primary facts, fill missing fields, retain differing originals in the backup.
 update public.people set
 linked_user_id=account,first_name=coalesce(nullif(k.first_name,''),s.first_name),last_name=coalesce(nullif(k.last_name,''),s.last_name),display_name=coalesce(nullif(k.display_name,''),s.display_name),
 birth_date=coalesce(k.birth_date,s.birth_date),death_date=coalesce(k.death_date,s.death_date),is_living=coalesce(k.is_living,s.is_living),
 city=coalesce(nullif(k.city,''),s.city),state=coalesce(nullif(k.state,''),s.state),sex=coalesce(nullif(k.sex,''),s.sex),
 bio=case when nullif(k.bio,'') is null then s.bio when nullif(s.bio,'') is null or k.bio=s.bio then k.bio else k.bio||E'\n\n'||s.bio end,
 notes=case when nullif(k.notes,'') is null then s.notes when nullif(s.notes,'') is null or k.notes=s.notes then k.notes else k.notes||E'\n\n'||s.notes end,
 profile_summary=case when nullif(k.profile_summary,'') is null then s.profile_summary when nullif(s.profile_summary,'') is null or k.profile_summary=s.profile_summary then k.profile_summary else k.profile_summary||E'\n\n'||s.profile_summary end,
 profile_photo_path=coalesce(nullif(k.profile_photo_path,''),s.profile_photo_path),profile_photo_url=coalesce(nullif(k.profile_photo_url,''),s.profile_photo_url),
 cover_photo_path=coalesce(nullif(k.cover_photo_path,''),s.cover_photo_path),cover_photo_position_x=case when k.cover_photo_path is null then s.cover_photo_position_x else k.cover_photo_position_x end,cover_photo_position_y=case when k.cover_photo_path is null then s.cover_photo_position_y else k.cover_photo_position_y end,
 familysearch_person_id=coalesce(nullif(k.familysearch_person_id,''),s.familysearch_person_id),
 birth_place=coalesce(nullif(k.birth_place,''),s.birth_place),birth_city=coalesce(nullif(k.birth_city,''),s.birth_city),birth_state=coalesce(nullif(k.birth_state,''),s.birth_state),
 death_place=coalesce(nullif(k.death_place,''),s.death_place),death_city=coalesce(nullif(k.death_city,''),s.death_city),death_state=coalesce(nullif(k.death_state,''),s.death_state),
 burial_date=coalesce(k.burial_date,s.burial_date),burial_place=coalesce(nullif(k.burial_place,''),s.burial_place),burial_city=coalesce(nullif(k.burial_city,''),s.burial_city),burial_state=coalesce(nullif(k.burial_state,''),s.burial_state),
 christening_date=coalesce(k.christening_date,s.christening_date),christening_place=coalesce(nullif(k.christening_place,''),s.christening_place),christening_city=coalesce(nullif(k.christening_city,''),s.christening_city),christening_state=coalesce(nullif(k.christening_state,''),s.christening_state),
 baptism_date=coalesce(k.baptism_date,s.baptism_date),baptism_place=coalesce(nullif(k.baptism_place,''),s.baptism_place),baptism_city=coalesce(nullif(k.baptism_city,''),s.baptism_city),baptism_state=coalesce(nullif(k.baptism_state,''),s.baptism_state),
 updated_at=now() where id=keep_id and created_by_user_id=actor;
 update public.family_relationships set person_id=case when person_id=remove_id then keep_id else person_id end,related_person_id=case when related_person_id=remove_id then keep_id else related_person_id end where created_by_user_id=actor and remove_id in(person_id,related_person_id);
 -- Keep all relationship records; the reciprocal graph deduplicates identical meaning at read time.
 -- Move distinct tags. Duplicate tags stay on the archived record, since the primary already has the same association.
 update public.journal_entry_people x set person_id=keep_id where x.person_id=remove_id and x.tagged_by_user_id=actor and not exists(select 1 from public.journal_entry_people y where y.person_id=keep_id and y.journal_entry_id=x.journal_entry_id);
 update public.memorial_people x set person_id=keep_id where x.person_id=remove_id and x.linked_by_user_id=actor and not exists(select 1 from public.memorial_people y where y.person_id=keep_id and y.experience_id=x.experience_id);
 update public.person_life_events set person_id=keep_id where person_id=remove_id and created_by_user_id=actor;
 update public.person_documents set person_id=keep_id where person_id=remove_id and uploaded_by_user_id=actor;
 update public.person_alternate_names set person_id=keep_id where person_id=remove_id and created_by_user_id=actor;
 update public.person_profile_photos set person_id=keep_id,is_current=false where person_id=remove_id and uploaded_by_user_id=actor;
 -- Ensure both locally uploaded legacy avatars remain visible in photo history.
 insert into public.person_profile_photos(person_id,uploaded_by_user_id,storage_path,is_current)
 select keep_id,actor,p,false from (select distinct vals.p from (values(k.profile_photo_path),(s.profile_photo_path)) vals(p)) paths
 where p is not null and split_part(p,'/',1)=actor::text and not exists(select 1 from public.person_profile_photos r where r.person_id=keep_id and r.storage_path=p);
 update public.chat_thread_members set person_id=keep_id where person_id=remove_id and user_id=account;
 update public.family_connection_requests set requester_person_id=case when requester_person_id=remove_id then keep_id else requester_person_id end,existing_related_person_id=case when existing_related_person_id=remove_id then keep_id else existing_related_person_id end where requester_user_id=actor and remove_id in(requester_person_id,existing_related_person_id);
 -- Explicitly check every dependency before removing the redundant active row.
 if exists(select 1 from public.family_relationships r where remove_id in(r.person_id,r.related_person_id))
 or exists(select 1 from public.journal_entry_people r where r.person_id=remove_id and not exists(select 1 from public.journal_entry_people y where y.person_id=keep_id and y.journal_entry_id=r.journal_entry_id))
 or exists(select 1 from public.memorial_people r where r.person_id=remove_id and not exists(select 1 from public.memorial_people y where y.person_id=keep_id and y.experience_id=r.experience_id))
 or exists(select 1 from public.person_life_events r where r.person_id=remove_id)
 or exists(select 1 from public.person_documents r where r.person_id=remove_id)
 or exists(select 1 from public.person_alternate_names r where r.person_id=remove_id)
 or exists(select 1 from public.person_profile_photos r where r.person_id=remove_id)
 or exists(select 1 from public.chat_thread_members r where r.person_id=remove_id)
 or exists(select 1 from public.family_connection_requests r where remove_id in(r.requester_person_id,r.existing_related_person_id))
 then raise exception 'Some records could not be transferred. Nothing was changed';end if;
 update public.people set merged_into_person_id=keep_id,linked_user_id=null,updated_at=now() where id=remove_id and created_by_user_id=actor;
 if not found then raise exception 'Merge did not complete';end if;
 return keep_id;
end $$;
revoke all on function family_calendar_private.merge_tree_people(uuid,uuid,timestamptz,timestamptz) from public,anon,service_role;
grant execute on function family_calendar_private.merge_tree_people(uuid,uuid,timestamptz,timestamptz) to authenticated;
create or replace function public.merge_my_tree_people(keep_id uuid,remove_id uuid,keep_version timestamptz,remove_version timestamptz)
returns uuid language sql security invoker set search_path=''
as $$ select family_calendar_private.merge_tree_people(keep_id,remove_id,keep_version,remove_version); $$;
revoke all on function public.merge_my_tree_people(uuid,uuid,timestamptz,timestamptz) from public,anon,service_role;
grant execute on function public.merge_my_tree_people(uuid,uuid,timestamptz,timestamptz) to authenticated;

create or replace function family_calendar_private.resolve_merged_tree_person(old_id uuid)
returns uuid language sql stable security definer set search_path=''
as $$
with recursive lineage(id,depth) as (
 select old_id,0 union all select h.retained_person_id,l.depth+1 from lineage l join family_calendar_private.person_merge_history h on h.merged_person_id=l.id where h.owner_user_id=auth.uid() and l.depth<50)
select l.id from lineage l join public.people p on p.id=l.id and p.created_by_user_id=auth.uid() where l.depth>0 and p.merged_into_person_id is null order by l.depth desc limit 1;
$$;
revoke all on function family_calendar_private.resolve_merged_tree_person(uuid) from public,anon,service_role;
grant execute on function family_calendar_private.resolve_merged_tree_person(uuid) to authenticated;
create or replace function public.resolve_my_merged_tree_person(old_id uuid)
returns uuid language sql stable security invoker set search_path=''
as $$ select family_calendar_private.resolve_merged_tree_person(old_id); $$;
revoke all on function public.resolve_my_merged_tree_person(uuid) from public,anon,service_role;
grant execute on function public.resolve_my_merged_tree_person(uuid) to authenticated;
