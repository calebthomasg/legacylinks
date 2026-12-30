-- Additive enhancement to the connected-family feed. No public media access.
alter table public.home_feed_posts
  add column highlight_theme text check (highlight_theme in ('sunshine','forest','sky')),
  add column media_paths text[] not null default '{}';
create function public.home_feed_media_valid(author uuid, post uuid, paths text[])
returns boolean language sql immutable security invoker set search_path = '' as $$
 select cardinality(paths) <= 6 and not exists (
   select 1 from unnest(paths) p where p is null or
   p !~ ('^' || author::text || '/' || post::text || '/[0-9a-f-]{36}\.(jpg|png|webp|gif|mp4|webm|mov)$')
 );
$$;
revoke all on function public.home_feed_media_valid(uuid,uuid,text[]) from public,anon;
grant execute on function public.home_feed_media_valid(uuid,uuid,text[]) to authenticated;
alter table public.home_feed_posts add constraint home_feed_media_paths_check
  check (public.home_feed_media_valid(author_id,id,media_paths));
alter table public.home_feed_posts drop constraint home_feed_posts_body_check;
alter table public.home_feed_posts add constraint home_feed_posts_body_check
  check (length(btrim(body)) <= 2000 and
    (length(btrim(body)) > 0 or image_path is not null or cardinality(media_paths)>0)
    and (highlight_theme is null or length(btrim(body))>0));
grant insert(highlight_theme,media_paths) on public.home_feed_posts to authenticated;
alter table public.home_feed_likes add column kind text not null default 'like' check(kind in ('like','heart'));
grant insert(kind),update(kind) on public.home_feed_likes to authenticated;
create policy "Change own reaction on visible post" on public.home_feed_likes for update to authenticated
  using(user_id=(select auth.uid()) and exists(select 1 from public.home_feed_posts p where p.id=post_id))
  with check(user_id=(select auth.uid()) and exists(select 1 from public.home_feed_posts p where p.id=post_id));
update storage.buckets set file_size_limit=26214400,
  allowed_mime_types=array['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm','video/quicktime']
  where id='home-feed-private';
create policy "Upload own home feed media" on storage.objects for insert to authenticated
  with check(bucket_id='home-feed-private' and (storage.foldername(name))[1]=(select auth.uid())::text
    and array_length(storage.foldername(name),1)=2
    and name ~ ('^' || (select auth.uid())::text || '/[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp|gif|mp4|webm|mov)$'));
create policy "Read media attached to visible family posts" on storage.objects for select to authenticated
  using(bucket_id='home-feed-private' and exists(select 1 from public.home_feed_posts p where name=any(p.media_paths)));

-- A private, idempotent snapshot; never share a private existing journal entry.
alter table public.journal_entries add column source_home_post_id uuid;
create unique index journal_entries_home_post_unique on public.journal_entries(user_id,source_home_post_id);
create function public.save_home_post_to_journal(p_post_id uuid) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare post_body text; entry_id uuid;
begin
 if auth.uid() is null then raise exception 'Sign in required'; end if;
 select body into post_body from public.home_feed_posts where id=p_post_id;
 if not found then raise exception 'Post unavailable'; end if;
 insert into public.journal_entries(user_id,title,body,source_home_post_id)
 values(auth.uid(),'Family memory',coalesce(nullif(btrim(post_body),''),'A shared family photo or video.'),p_post_id)
 on conflict(user_id,source_home_post_id) do nothing returning id into entry_id;
 if entry_id is null then
   select id into entry_id from public.journal_entries where user_id=auth.uid() and source_home_post_id=p_post_id;
 end if;
 return entry_id;
end;
$$;
revoke all on function public.save_home_post_to_journal(uuid) from public,anon;
grant execute on function public.save_home_post_to_journal(uuid) to authenticated;

-- Monthly journaling badge, independently verified from seven distinct dates.
alter table public.home_trophy_awards drop constraint home_trophy_awards_trophy_key_check;
alter table public.home_trophy_awards add constraint home_trophy_awards_trophy_key_check
 check(trophy_key in ('first-journal','ten-journals','first-photo','first-find','five-finds','first-connection')
  or trophy_key ~ '^monthly-journal-[0-9]{4}-(0[1-9]|1[0-2])$');
create policy "Earn verified monthly journal badge" on public.home_trophy_awards for insert to authenticated
 with check(user_id=(select auth.uid()) and trophy_key ~ '^monthly-journal-[0-9]{4}-(0[1-9]|1[0-2])$'
  and (select count(distinct coalesce(j.entry_date,(j.created_at at time zone 'UTC')::date))
       from public.journal_entries j where j.user_id=(select auth.uid())
       and to_char(coalesce(j.entry_date,(j.created_at at time zone 'UTC')::date),'YYYY-MM')=right(trophy_key,7)
       and coalesce(j.entry_date,(j.created_at at time zone 'UTC')::date)<=current_date)>=7);
