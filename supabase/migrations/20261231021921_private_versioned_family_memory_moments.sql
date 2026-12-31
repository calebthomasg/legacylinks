create schema memory_moment_private;
revoke all on schema memory_moment_private from public,anon,authenticated;
grant usage on schema memory_moment_private to authenticated;

create table memory_moment_private.slideshows(
 scope text not null check(scope in ('account','person')), subject_id uuid not null,
 owner_id uuid not null references auth.users(id) on delete cascade,
 version integer not null default 0 check(version>=0), track_id text not null default 'first-light',
 updated_by uuid references auth.users(id) on delete set null, updated_at timestamptz not null default now(),
 primary key(scope,subject_id), check(track_id in ('first-light','golden-afternoons','always-with-us','none'))
);
create table memory_moment_private.photos(
 scope text not null, subject_id uuid not null, position integer not null check(position between 0 and 79),
 bucket text not null check(bucket in ('legacy-gallery-photos','journal-images','person-photos','home-feed-private')),
 path text not null, contributor uuid not null references auth.users(id) on delete cascade, grant_view boolean not null,
 primary key(scope,subject_id,position), unique(scope,subject_id,bucket,path),
 foreign key(scope,subject_id) references memory_moment_private.slideshows(scope,subject_id) on delete cascade
);
create index moment_photo_access on memory_moment_private.photos(bucket,path) where grant_view;
create table memory_moment_private.versions(
 scope text not null, subject_id uuid not null, version integer not null, track_id text not null,
 photos jsonb not null, edited_by uuid references auth.users(id) on delete set null, edited_at timestamptz not null default now(),
 primary key(scope,subject_id,version),
 foreign key(scope,subject_id) references memory_moment_private.slideshows(scope,subject_id) on delete cascade
);
alter table memory_moment_private.slideshows enable row level security;
alter table memory_moment_private.photos enable row level security;
alter table memory_moment_private.versions enable row level security;
revoke all on all tables in schema memory_moment_private from public,anon,authenticated;

create function memory_moment_private.connected(a uuid,b uuid) returns boolean language sql stable set search_path='' as $$
 select a is not null and b is not null and (a=b or exists(
 select 1 from public.family_connection_requests r where r.status='accepted'
 and ((r.requester_user_id=a and r.recipient_user_id=b) or (r.requester_user_id=b and r.recipient_user_id=a))));
$$;
create function memory_moment_private.owns_photo(u uuid,b text,p text) returns boolean language sql stable set search_path='' as $$
 select u is not null and split_part(p,'/',1)=u::text and case b
 when 'legacy-gallery-photos' then exists(select 1 from public.person_gallery_photos g where g.uploaded_by_user_id=u and g.storage_path=p)
 when 'journal-images' then exists(select 1 from public.journal_entry_images g where g.user_id=u and g.storage_path=p)
 when 'person-photos' then exists(select 1 from public.people g where g.created_by_user_id=u and g.profile_photo_path=p) or exists(select 1 from public.person_profile_photos g where g.uploaded_by_user_id=u and g.storage_path=p)
 when 'home-feed-private' then exists(select 1 from public.home_feed_posts g where g.author_id=u and (g.image_path=p or p=any(g.media_paths)))
 else false end;
$$;
-- Only account photos already visible to their confirmed family can be selected by someone other than the owner.
create function memory_moment_private.account_shared_photo(u uuid,b text,p text) returns boolean language sql stable set search_path='' as $$
 select split_part(p,'/',1)=u::text and case b
 when 'home-feed-private' then exists(select 1 from public.home_feed_posts g where g.author_id=u and (g.image_path=p or p=any(g.media_paths)))
 when 'person-photos' then exists(select 1 from public.people g where g.created_by_user_id=u and g.linked_user_id=u and g.profile_photo_path=p and g.merged_into_person_id is null)
 else false end;
$$;
create function memory_moment_private.valid_photo_ref(b text,p text) returns boolean language sql immutable set search_path='' as $$
 select b in ('legacy-gallery-photos','journal-images','person-photos','home-feed-private') and p is not null and char_length(p) between 3 and 1024
 and p !~ '(^|/)\.\.?(/|$)' and p !~ '[[:cntrl:]]' and position(chr(92) in p)=0
 and p ~* '\.(jpg|jpeg|png|webp|avif|heic|heif)$';
$$;
-- Resolve a viewer-owned tree record to its confirmed linked account, otherwise to the exact tree record.
-- A non-owner may open a legacy tree record only after its owner explicitly saves and shares a slideshow.
create function memory_moment_private.resolve_subject(input_id uuid,input_scope text)
returns table(resolved_scope text,resolved_id uuid,resolved_owner uuid,display_name text)
language plpgsql stable security definer set search_path='' as $$
declare u uuid:=auth.uid(); p record; n text;
begin
 if u is null or input_scope not in ('person','account') then return; end if;
 if input_scope='person' then
  select t.id,t.created_by_user_id,t.linked_user_id,t.display_name,t.first_name,t.last_name into p from public.people t
   where t.id=input_id and t.merged_into_person_id is null and
   (t.created_by_user_id=u or (memory_moment_private.connected(u,t.created_by_user_id)
    and exists(select 1 from memory_moment_private.slideshows s where s.scope='person' and s.subject_id=t.id and s.owner_id=t.created_by_user_id and s.version>0)));
  if not found then return; end if;
  if p.created_by_user_id=u and p.linked_user_id is not null and memory_moment_private.connected(u,p.linked_user_id) then
   input_id:=p.linked_user_id;input_scope:='account';
  else
   return query select 'person'::text,p.id,p.created_by_user_id,coalesce(nullif(p.display_name,''),nullif(concat_ws(' ',p.first_name,p.last_name),''),'Family member');
   return;
  end if;
 end if;
 if input_scope='account' and memory_moment_private.connected(u,input_id) then
  select nullif(concat_ws(' ',t.first_name,t.last_name),'') into n from public.profiles t where t.id=input_id;
  if found then return query select 'account'::text,input_id,input_id,coalesce(n,'Family member'); end if;
 end if;
end;
$$;
create function memory_moment_private.can_read_photo(b text,p text) returns boolean
language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists(
  select 1 from memory_moment_private.photos f join memory_moment_private.slideshows s using(scope,subject_id)
  where f.bucket=b and f.path=p and f.grant_view and s.version>0
  and memory_moment_private.connected(auth.uid(),s.owner_id)
  and memory_moment_private.connected(f.contributor,s.owner_id)
  and (s.scope='account' or exists(select 1 from public.people t where t.id=s.subject_id and t.created_by_user_id=s.owner_id and t.merged_into_person_id is null))
  and memory_moment_private.owns_photo(f.contributor,f.bucket,f.path));
$$;
create policy memory_moment_selected_photo_read on storage.objects for select to authenticated using (
 bucket_id in ('legacy-gallery-photos','journal-images','person-photos','home-feed-private') and memory_moment_private.can_read_photo(bucket_id,name)
);

create function memory_moment_private.read_moment(input_id uuid,input_scope text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare r record; s record; selected jsonb;
begin
 select * into r from memory_moment_private.resolve_subject(input_id,input_scope);
 if not found then return null; end if;
 select * into s from memory_moment_private.slideshows m where m.scope=r.resolved_scope and m.subject_id=r.resolved_id;
 if not found then return jsonb_build_object('scope',r.resolved_scope,'subjectId',r.resolved_id,'name',r.display_name,'version',0,'trackId','first-light','photos','[]'::jsonb); end if;
 select coalesce(jsonb_agg(jsonb_build_object('bucket',f.bucket,'path',f.path) order by f.position),'[]'::jsonb) into selected
 from memory_moment_private.photos f where f.scope=s.scope and f.subject_id=s.subject_id
 and memory_moment_private.connected(f.contributor,s.owner_id)
 and (case when f.grant_view then memory_moment_private.owns_photo(f.contributor,f.bucket,f.path) else memory_moment_private.account_shared_photo(f.contributor,f.bucket,f.path) end)
 and exists(select 1 from storage.objects o where o.bucket_id=f.bucket and o.name=f.path);
 return jsonb_build_object('scope',r.resolved_scope,'subjectId',r.resolved_id,'name',r.display_name,'version',s.version,'trackId',s.track_id,'photos',selected,'updatedAt',s.updated_at);
end;
$$;

create function memory_moment_private.save_moment(input_id uuid,input_scope text,expected_version integer,selected_track text,selected_photos jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); r record; s record; item jsonb; b text; p text; prior record; contributor uuid; share_photo boolean; validated jsonb:='[]'::jsonb; idx integer:=0;
begin
 select * into r from memory_moment_private.resolve_subject(input_id,input_scope);
 if not found or u is null then raise exception 'Not authorized to edit this moment' using errcode='42501'; end if;
 if expected_version is null or expected_version<0 or selected_track is null or selected_track not in ('first-light','golden-afternoons','always-with-us','none') then raise exception 'Invalid slideshow settings'; end if;
 if selected_photos is null or jsonb_typeof(selected_photos)<>'array' then raise exception 'Invalid photo selection'; end if;
 if jsonb_array_length(selected_photos) not between 1 and 80 then raise exception 'Select between 1 and 80 photos'; end if;
 insert into memory_moment_private.slideshows(scope,subject_id,owner_id) values(r.resolved_scope,r.resolved_id,r.resolved_owner) on conflict do nothing;
 select * into s from memory_moment_private.slideshows m where m.scope=r.resolved_scope and m.subject_id=r.resolved_id for update;
 if s.version<>expected_version then raise exception 'The family slideshow has changed. Refresh before saving.' using errcode='40001'; end if;
 for item in select value from jsonb_array_elements(selected_photos) loop
  b:=item->>'bucket';p:=item->>'path';
  if not coalesce(memory_moment_private.valid_photo_ref(b,p),false) or not exists(select 1 from storage.objects o where o.bucket_id=b and o.name=p) then raise exception 'A selected photo is unavailable'; end if;
  if exists(select 1 from jsonb_array_elements(validated) z where z->>'bucket'=b and z->>'path'=p) then raise exception 'Duplicate photo'; end if;
  select * into prior from memory_moment_private.photos f where f.scope=s.scope and f.subject_id=s.subject_id and f.bucket=b and f.path=p;
  if found and memory_moment_private.connected(prior.contributor,s.owner_id) and (case when prior.grant_view then memory_moment_private.owns_photo(prior.contributor,b,p) else memory_moment_private.account_shared_photo(prior.contributor,b,p) end) then
   contributor:=prior.contributor;share_photo:=prior.grant_view;
  elsif memory_moment_private.owns_photo(u,b,p) then
   contributor:=u;share_photo:=true;
  elsif s.scope='account' and memory_moment_private.account_shared_photo(s.subject_id,b,p) then
   contributor:=s.subject_id;share_photo:=false;
  else raise exception 'You cannot publish that photo' using errcode='42501'; end if;
  validated:=validated||jsonb_build_array(jsonb_build_object('bucket',b,'path',p,'contributor',contributor,'grant_view',share_photo,'position',idx));idx:=idx+1;
 end loop;
 delete from memory_moment_private.photos f where f.scope=s.scope and f.subject_id=s.subject_id;
 insert into memory_moment_private.photos(scope,subject_id,position,bucket,path,contributor,grant_view)
 select s.scope,s.subject_id,z.position,z.bucket,z.path,z.contributor,z.grant_view from jsonb_to_recordset(validated) z(position integer,bucket text,path text,contributor uuid,grant_view boolean);
 update memory_moment_private.slideshows m set version=s.version+1,track_id=selected_track,updated_by=u,updated_at=now() where m.scope=s.scope and m.subject_id=s.subject_id;
 insert into memory_moment_private.versions(scope,subject_id,version,track_id,photos,edited_by) values(s.scope,s.subject_id,s.version+1,selected_track,validated,u);
 return memory_moment_private.read_moment(r.resolved_id,r.resolved_scope);
end;
$$;
revoke all on all functions in schema memory_moment_private from public,anon,authenticated;
grant execute on function memory_moment_private.can_read_photo(text,text),memory_moment_private.read_moment(uuid,text),memory_moment_private.save_moment(uuid,text,integer,text,jsonb) to authenticated;

create function public.read_memory_moment(subject_id uuid,subject_scope text) returns jsonb
language sql stable security invoker set search_path='' as $$ select memory_moment_private.read_moment(subject_id,subject_scope); $$;
create function public.save_memory_moment(subject_id uuid,subject_scope text,expected_version integer,track_id text,photos jsonb) returns jsonb
language sql security invoker set search_path='' as $$ select memory_moment_private.save_moment(subject_id,subject_scope,expected_version,track_id,photos); $$;
revoke all on function public.read_memory_moment(uuid,text),public.save_memory_moment(uuid,text,integer,text,jsonb) from public,anon;
grant execute on function public.read_memory_moment(uuid,text),public.save_memory_moment(uuid,text,integer,text,jsonb) to authenticated;
