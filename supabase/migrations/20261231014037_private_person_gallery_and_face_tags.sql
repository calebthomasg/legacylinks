create table public.person_gallery_photos (
 id uuid primary key default gen_random_uuid(),
 uploaded_by_user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
 person_id uuid references public.people(id) on delete set null,
 storage_path text not null unique,
 file_name text not null check (char_length(file_name) between 1 and 255),
 created_at timestamptz not null default now(),
 check (split_part(storage_path,'/',1)=uploaded_by_user_id::text),
 check (storage_path ~ '^[0-9a-f-]+/[0-9a-f-]+\.(jpg|jpeg|png|webp|avif)$')
);
create index person_gallery_owner_person_created on public.person_gallery_photos(uploaded_by_user_id,person_id,created_at desc);
alter table public.person_gallery_photos enable row level security;
grant select,insert,delete on public.person_gallery_photos to authenticated;
create policy gallery_photo_read on public.person_gallery_photos for select to authenticated using (uploaded_by_user_id=(select auth.uid()));
create policy gallery_photo_insert on public.person_gallery_photos for insert to authenticated with check (
 uploaded_by_user_id=(select auth.uid()) and person_id is not null and exists(select 1 from public.people p where p.id=person_id and p.created_by_user_id=(select auth.uid()) and p.merged_into_person_id is null)
);
create policy gallery_photo_delete on public.person_gallery_photos for delete to authenticated using (uploaded_by_user_id=(select auth.uid()));
create table public.person_gallery_face_tags (
 id uuid primary key default gen_random_uuid(),
 photo_id uuid not null references public.person_gallery_photos(id) on delete cascade,
 person_id uuid not null references public.people(id) on delete cascade,
 tagged_by_user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
 x numeric(8,6) not null, y numeric(8,6) not null, width numeric(8,6) not null, height numeric(8,6) not null,
 created_at timestamptz not null default now(),
 check (x>=0 and y>=0 and width>=.015 and height>=.015 and x+width<=1 and y+height<=1)
);
create index person_gallery_tags_owner_person on public.person_gallery_face_tags(tagged_by_user_id,person_id,photo_id);
create index person_gallery_tags_photo on public.person_gallery_face_tags(photo_id);
alter table public.person_gallery_face_tags enable row level security;
grant select,insert,delete on public.person_gallery_face_tags to authenticated;
create policy gallery_tag_read on public.person_gallery_face_tags for select to authenticated using (tagged_by_user_id=(select auth.uid()));
create policy gallery_tag_insert on public.person_gallery_face_tags for insert to authenticated with check (
 tagged_by_user_id=(select auth.uid()) and exists(select 1 from public.person_gallery_photos f where f.id=photo_id and f.uploaded_by_user_id=(select auth.uid()))
 and exists(select 1 from public.people p where p.id=person_id and p.created_by_user_id=(select auth.uid()) and p.merged_into_person_id is null)
);
create policy gallery_tag_delete on public.person_gallery_face_tags for delete to authenticated using (tagged_by_user_id=(select auth.uid()));
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('legacy-gallery-photos','legacy-gallery-photos',false,20971520,array['image/jpeg','image/png','image/webp','image/avif']);
create policy gallery_storage_insert on storage.objects for insert to authenticated with check (bucket_id='legacy-gallery-photos' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy gallery_storage_read on storage.objects for select to authenticated using (bucket_id='legacy-gallery-photos' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy gallery_storage_delete on storage.objects for delete to authenticated using (bucket_id='legacy-gallery-photos' and (storage.foldername(name))[1]=(select auth.uid())::text);
