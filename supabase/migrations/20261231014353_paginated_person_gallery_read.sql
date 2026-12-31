create function public.read_my_person_gallery(subject_id uuid, requested_limit integer default 48, requested_offset integer default 0)
returns table(id uuid, person_id uuid, storage_path text, file_name text, created_at timestamptz)
language sql stable security invoker set search_path = '' as $$
 select f.id,f.person_id,f.storage_path,f.file_name,f.created_at
 from public.person_gallery_photos f
 where f.uploaded_by_user_id=(select auth.uid())
 and exists (select 1 from public.people p where p.id=subject_id and p.created_by_user_id=(select auth.uid()) and p.merged_into_person_id is null)
 and (f.person_id=subject_id or exists(select 1 from public.person_gallery_face_tags t where t.photo_id=f.id and t.person_id=subject_id and t.tagged_by_user_id=(select auth.uid())))
 order by f.created_at desc,f.id desc
 limit least(120,greatest(1,coalesce(requested_limit,48)))
 offset least(360000,greatest(0,coalesce(requested_offset,0)));
$$;
revoke execute on function public.read_my_person_gallery(uuid,integer,integer) from public,anon;
grant execute on function public.read_my_person_gallery(uuid,integer,integer) to authenticated;
