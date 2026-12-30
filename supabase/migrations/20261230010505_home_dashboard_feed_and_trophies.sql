-- New, explicitly shared content only. Existing journal, gallery, chat and
-- genealogy access rules remain unchanged.
create table public.home_feed_posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (length(btrim(body)) between 1 and 2000),
  image_path text unique,
  created_at timestamptz not null default now(),
  check (image_path is null or image_path ~ ('^' || author_id::text || '/' || id::text || '\.(jpg|png|webp)$'))
);
create index home_feed_posts_author_date on public.home_feed_posts(author_id,created_at desc);
create index home_feed_posts_date on public.home_feed_posts(created_at desc);
create table public.home_feed_likes (
  post_id uuid references public.home_feed_posts(id) on delete cascade,
  user_id uuid references auth.users(id) on delete cascade,
  primary key(post_id,user_id)
);
create table public.home_feed_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.home_feed_posts(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (length(btrim(body)) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index home_feed_comments_post_date on public.home_feed_comments(post_id,created_at);
alter table public.home_feed_posts enable row level security;
alter table public.home_feed_likes enable row level security;
alter table public.home_feed_comments enable row level security;
revoke all on public.home_feed_posts,public.home_feed_likes,public.home_feed_comments from public,anon,authenticated;
grant select,delete on public.home_feed_posts,public.home_feed_likes,public.home_feed_comments to authenticated;
grant insert(id,author_id,body,image_path) on public.home_feed_posts to authenticated;
grant insert(post_id,user_id) on public.home_feed_likes to authenticated;
grant insert(post_id,author_id,body) on public.home_feed_comments to authenticated;
create policy "Read own or connected family posts" on public.home_feed_posts for select to authenticated
  using(author_id=(select auth.uid()) or author_id in (select public.chat_connected_user_ids()));
create policy "Create own family post" on public.home_feed_posts for insert to authenticated
  with check(author_id=(select auth.uid()));
create policy "Delete own family post" on public.home_feed_posts for delete to authenticated
  using(author_id=(select auth.uid()));
create policy "Read likes on visible posts" on public.home_feed_likes for select to authenticated
  using(exists(select 1 from public.home_feed_posts p where p.id=post_id));
create policy "Like visible posts as self" on public.home_feed_likes for insert to authenticated
  with check(user_id=(select auth.uid()) and exists(select 1 from public.home_feed_posts p where p.id=post_id));
create policy "Remove own like" on public.home_feed_likes for delete to authenticated
  using(user_id=(select auth.uid()) and exists(select 1 from public.home_feed_posts p where p.id=post_id));
create policy "Read comments on visible posts" on public.home_feed_comments for select to authenticated
  using(exists(select 1 from public.home_feed_posts p where p.id=post_id));
create policy "Comment on visible posts as self" on public.home_feed_comments for insert to authenticated
  with check(author_id=(select auth.uid()) and exists(select 1 from public.home_feed_posts p where p.id=post_id));
create policy "Delete own comments or moderate own post" on public.home_feed_comments for delete to authenticated
  using(exists(select 1 from public.home_feed_posts p where p.id=post_id and
    (home_feed_comments.author_id=(select auth.uid()) or p.author_id=(select auth.uid()))));

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('home-feed-private','home-feed-private',false,8388608,array['image/jpeg','image/png','image/webp']);
create policy "Upload own home feed photo" on storage.objects for insert to authenticated
  with check(bucket_id='home-feed-private' and (storage.foldername(name))[1]=(select auth.uid())::text
    and array_length(storage.foldername(name),1)=1 and storage.extension(name) in ('jpg','png','webp'));
create policy "Read own or explicitly shared feed photo" on storage.objects for select to authenticated
  using(bucket_id='home-feed-private' and ((storage.foldername(name))[1]=(select auth.uid())::text
      or exists(select 1 from public.home_feed_posts p where p.image_path=name)));
create policy "Delete own home feed photo" on storage.objects for delete to authenticated
  using(bucket_id='home-feed-private' and (storage.foldername(name))[1]=(select auth.uid())::text);

-- Trophy awards persist once earned. Clients cannot claim arbitrary awards.
create table public.home_trophy_awards (
  user_id uuid not null references auth.users(id) on delete cascade,
  trophy_key text not null check(trophy_key in ('first-journal','ten-journals','first-photo','first-find','five-finds','first-connection')),
  earned_at timestamptz not null default now(),
  primary key(user_id,trophy_key)
);
alter table public.home_trophy_awards enable row level security;
revoke all on public.home_trophy_awards from public,anon,authenticated;
grant select on public.home_trophy_awards to authenticated;
grant insert(user_id,trophy_key) on public.home_trophy_awards to authenticated;
create policy "Read own earned trophies" on public.home_trophy_awards for select to authenticated using(user_id=(select auth.uid()));
create policy "Award only verified own milestones" on public.home_trophy_awards for insert to authenticated
  with check(user_id=(select auth.uid()) and case trophy_key
    when 'first-journal' then exists(select 1 from public.journal_entries j where j.user_id=(select auth.uid()))
    when 'ten-journals' then (select count(*) from public.journal_entries j where j.user_id=(select auth.uid()))>=10
    when 'first-photo' then exists(select 1 from public.journal_entry_images j where j.user_id=(select auth.uid()))
    when 'first-find' then exists(select 1 from public.get_my_treasure_box_find_history())
    when 'five-finds' then (select count(distinct cache_id) from public.get_my_treasure_box_find_history())>=5
    when 'first-connection' then exists(select public.chat_connected_user_ids())
    else false end);
