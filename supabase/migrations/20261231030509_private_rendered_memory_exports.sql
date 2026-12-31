-- Private, rendered video snapshots; no source photo or journal access is changed.
create schema memory_export_private;
revoke all on schema memory_export_private from public,anon,authenticated;
grant usage on schema memory_export_private to anon,authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('memory-slideshow-exports','memory-slideshow-exports',false,26214400,array['video/mp4','video/webm','image/jpeg']);
create policy "Owner uploads rendered memory exports" on storage.objects for insert to authenticated
with check(bucket_id='memory-slideshow-exports' and name ~ ('^'||(select auth.uid())::text||'/[0-9a-f-]{36}/(video\.(mp4|webm)|poster\.jpg)$'));
create policy "Owner reads rendered memory exports" on storage.objects for select to authenticated
using(bucket_id='memory-slideshow-exports' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy "Owner deletes rendered memory exports" on storage.objects for delete to authenticated
using(bucket_id='memory-slideshow-exports' and (storage.foldername(name))[1]=(select auth.uid())::text);

create table memory_export_private.shares(
 id uuid primary key,owner_id uuid not null references auth.users(id) on delete cascade,
 scope text not null check(scope in ('person','account')),subject_id uuid not null,version int not null check(version>0),
 title text not null check(length(title) between 1 and 150),
 mime text not null check(mime in ('video/mp4','video/webm')),
 video_path text not null,poster_path text not null,video_url text not null,poster_url text not null,
 expires_at timestamptz not null,created_at timestamptz not null default now(),revoked_at timestamptz
);
create index memory_export_owner_subject on memory_export_private.shares(owner_id,scope,subject_id,created_at desc);
alter table memory_export_private.shares enable row level security;
revoke all on memory_export_private.shares from public,anon,authenticated;

create function memory_export_private.publish_share(p_id uuid,p_subject uuid,p_scope text,p_version int,p_mime text,p_video_url text,p_poster_url text)
returns uuid language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); m jsonb; vpath text; ppath text; prefix text:='https://sktylwlzmaraifoxtfeh.supabase.co/storage/v1/object/sign/memory-slideshow-exports/';
begin
 if u is null or p_id is null or p_version is null or p_version<1 or p_mime not in ('video/mp4','video/webm') then raise exception 'Invalid export' using errcode='42501'; end if;
 m:=memory_moment_private.read_moment(p_subject,p_scope);
 if m is null or (m->>'version')::int<>p_version or jsonb_array_length(m->'photos')=0 then raise exception 'Save or reload the current family slideshow first' using errcode='40001'; end if;
 vpath:=u::text||'/'||p_id::text||'/video.'||case when p_mime='video/mp4' then 'mp4' else 'webm' end;
 ppath:=u::text||'/'||p_id::text||'/poster.jpg';
 if p_video_url is null or p_poster_url is null or not starts_with(p_video_url,prefix||vpath||'?token=') or not starts_with(p_poster_url,prefix||ppath||'?token=') or length(p_video_url)>2048 or length(p_poster_url)>2048 then raise exception 'Invalid export URL'; end if;
 if not exists(select 1 from storage.objects o where o.bucket_id='memory-slideshow-exports' and o.name=vpath) or not exists(select 1 from storage.objects o where o.bucket_id='memory-slideshow-exports' and o.name=ppath) then raise exception 'Upload the export first'; end if;
 if (select count(*) from memory_export_private.shares s where s.owner_id=u and s.revoked_at is null and s.expires_at>now())>=20 then raise exception 'Revoke an older share first'; end if;
 insert into memory_export_private.shares(id,owner_id,scope,subject_id,version,title,mime,video_path,poster_path,video_url,poster_url,expires_at)
 values(p_id,u,m->>'scope',(m->>'subjectId')::uuid,p_version,left('Memories of '||coalesce(m->>'name','a loved one'),150),p_mime,vpath,ppath,p_video_url,p_poster_url,now()+interval '364 days');
 return p_id;
end; $$;

-- The token is an unguessable UUID. Guests see exactly one explicitly published snapshot, never source photo paths, accounts or journal data.
create function memory_export_private.read_share(p_id uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',s.id,'title',s.title,'mime',s.mime,'videoUrl',s.video_url,'posterUrl',s.poster_url,'expiresAt',s.expires_at)
 from memory_export_private.shares s where s.id=p_id and s.revoked_at is null and s.expires_at>now();
$$;
create function memory_export_private.list_shares(p_subject uuid,p_scope text) returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'title',s.title,'version',s.version,'expiresAt',s.expires_at,'revokedAt',s.revoked_at,'videoPath',s.video_path,'posterPath',s.poster_path) order by s.created_at desc),'[]'::jsonb)
 from memory_export_private.shares s where auth.uid() is not null and s.owner_id=auth.uid() and s.scope=p_scope and s.subject_id=p_subject;
$$;
create function memory_export_private.revoke_share(p_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare s memory_export_private.shares;
begin
 if auth.uid() is null then return null; end if;
 update memory_export_private.shares x set revoked_at=coalesce(x.revoked_at,now()) where x.id=p_id and x.owner_id=auth.uid() returning x.* into s;
 if not found then return null; end if;
 return jsonb_build_object('videoPath',s.video_path,'posterPath',s.poster_path);
end; $$;
revoke all on all functions in schema memory_export_private from public,anon,authenticated;
grant execute on function memory_export_private.read_share(uuid) to anon,authenticated;
grant execute on function memory_export_private.publish_share(uuid,uuid,text,int,text,text,text),memory_export_private.list_shares(uuid,text),memory_export_private.revoke_share(uuid) to authenticated;

create function public.publish_memory_export(p_id uuid,p_subject uuid,p_scope text,p_version int,p_mime text,p_video_url text,p_poster_url text) returns uuid
language sql security invoker set search_path='' as $$ select memory_export_private.publish_share(p_id,p_subject,p_scope,p_version,p_mime,p_video_url,p_poster_url); $$;
create function public.read_public_memory_export(p_id uuid) returns jsonb
language sql stable security invoker set search_path='' as $$ select memory_export_private.read_share(p_id); $$;
create function public.list_my_memory_exports(p_subject uuid,p_scope text) returns jsonb
language sql stable security invoker set search_path='' as $$ select memory_export_private.list_shares(p_subject,p_scope); $$;
create function public.revoke_memory_export(p_id uuid) returns jsonb
language sql security invoker set search_path='' as $$ select memory_export_private.revoke_share(p_id); $$;
revoke all on function public.publish_memory_export(uuid,uuid,text,int,text,text,text),public.read_public_memory_export(uuid),public.list_my_memory_exports(uuid,text),public.revoke_memory_export(uuid) from public,anon,authenticated;
grant execute on function public.read_public_memory_export(uuid) to anon,authenticated;
grant execute on function public.publish_memory_export(uuid,uuid,text,int,text,text,text),public.list_my_memory_exports(uuid,text),public.revoke_memory_export(uuid) to authenticated;
