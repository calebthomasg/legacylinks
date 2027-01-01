alter table public.person_profile_photos
 add column source_storage_path text,
 add column crop_x numeric(8,6),
 add column crop_y numeric(8,6),
 add column crop_zoom numeric(8,6),
 add constraint person_profile_photos_crop_valid check (
  (source_storage_path is null and crop_x is null and crop_y is null and crop_zoom is null)
  or (source_storage_path is not null and crop_x is not null and crop_y is not null and crop_zoom is not null
  and split_part(source_storage_path,'/',1)=uploaded_by_user_id::text and source_storage_path<>storage_path
  and crop_x between 0 and 1 and crop_y between 0 and 1 and crop_zoom between 1 and 4)
 );
create index profile_photo_source_owner_idx on public.person_profile_photos(uploaded_by_user_id,source_storage_path) where source_storage_path is not null;

create function public.save_profile_photo_crop(target_person uuid,avatar_path text,original_path text,original_name text,position_x numeric,position_y numeric,zoom numeric)
returns uuid language plpgsql security invoker set search_path='' as $$
declare u uuid:=auth.uid(); new_id uuid;
begin
 if u is null then raise exception 'Authentication required' using errcode='42501'; end if;
 perform 1 from public.people p where p.id=target_person and p.created_by_user_id=u and p.merged_into_person_id is null for update;
 if not found then raise exception 'Not authorized to edit this profile' using errcode='42501'; end if;
 if avatar_path is null or original_path is null or original_path=avatar_path
 or split_part(avatar_path,'/',1)<>u::text or split_part(avatar_path,'/',2)<>target_person::text
 or split_part(original_path,'/',1)<>u::text or avatar_path !~* '\.jpg$'
 or position_x is null or position_y is null or zoom is null
 or position_x not between 0 and 1 or position_y not between 0 and 1 or zoom not between 1 and 4
 then raise exception 'Invalid photo crop'; end if;
 if not exists(select 1 from storage.objects o where o.bucket_id='person-photos' and o.name=avatar_path and o.metadata->>'mimetype'='image/jpeg')
 or not exists(select 1 from storage.objects o where o.bucket_id='person-photos' and o.name=original_path)
 then raise exception 'Photo upload is unavailable'; end if;
 update public.person_profile_photos h set is_current=false where h.person_id=target_person and h.uploaded_by_user_id=u and h.is_current;
 insert into public.person_profile_photos(person_id,uploaded_by_user_id,storage_path,file_name,is_current,source_storage_path,crop_x,crop_y,crop_zoom)
 values(target_person,u,avatar_path,left(original_name,255),true,original_path,position_x,position_y,zoom) returning id into new_id;
 update public.people p set profile_photo_path=avatar_path,updated_at=now() where p.id=target_person and p.created_by_user_id=u;
 return new_id;
end $$;
revoke all on function public.save_profile_photo_crop(uuid,text,text,text,numeric,numeric,numeric) from public,anon;
grant execute on function public.save_profile_photo_crop(uuid,text,text,text,numeric,numeric,numeric) to authenticated;

create function public.restore_profile_photo_version(target_person uuid,photo_version uuid)
returns text language plpgsql security invoker set search_path='' as $$
declare u uuid:=auth.uid(); selected_path text;
begin
 if u is null then raise exception 'Authentication required' using errcode='42501'; end if;
 perform 1 from public.people p where p.id=target_person and p.created_by_user_id=u and p.merged_into_person_id is null for update;
 if not found then raise exception 'Not authorized to edit this profile' using errcode='42501'; end if;
 select h.storage_path into selected_path from public.person_profile_photos h where h.id=photo_version and h.person_id=target_person and h.uploaded_by_user_id=u;
 if selected_path is null or not exists(select 1 from storage.objects o where o.bucket_id='person-photos' and o.name=selected_path) then raise exception 'Photo version is unavailable'; end if;
 update public.person_profile_photos h set is_current=(h.id=photo_version) where h.person_id=target_person and h.uploaded_by_user_id=u;
 update public.people p set profile_photo_path=selected_path,updated_at=now() where p.id=target_person and p.created_by_user_id=u;
 return selected_path;
end $$;
revoke all on function public.restore_profile_photo_version(uuid,uuid) from public,anon;
grant execute on function public.restore_profile_photo_version(uuid,uuid) to authenticated;

CREATE OR REPLACE FUNCTION memory_moment_private.owns_photo(u uuid, b text, p text)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 select u is not null and split_part(p,'/',1)=u::text and case b
 when 'legacy-gallery-photos' then exists(select 1 from public.person_gallery_photos g where g.uploaded_by_user_id=u and g.storage_path=p)
 when 'journal-images' then exists(select 1 from public.journal_entry_images g where g.user_id=u and g.storage_path=p)
 when 'person-photos' then exists(select 1 from public.people g where g.created_by_user_id=u and g.profile_photo_path=p) or exists(select 1 from public.person_profile_photos g where g.uploaded_by_user_id=u and (g.storage_path=p or g.source_storage_path=p))
 when 'home-feed-private' then exists(select 1 from public.home_feed_posts g where g.author_id=u and (g.image_path=p or p=any(g.media_paths)))
 else false end;
$function$
;
