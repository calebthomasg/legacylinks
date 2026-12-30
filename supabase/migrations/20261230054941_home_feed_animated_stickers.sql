-- Only curated sticker identifiers are persisted, never arbitrary SVG or remote URLs.
alter table public.home_feed_posts add column sticker_keys text[] not null default '{}';
alter table public.home_feed_posts add constraint home_feed_sticker_keys_check check (
 cardinality(sticker_keys) <= 4 and array_position(sticker_keys,null) is null
 and sticker_keys <@ array['tears-of-joy','heart-eyes','fire','mind-blown','melting','party','crying','dead','hundred','clapping','eyes','salute','thinking','eye-roll','star-struck','cool']::text[]
);
alter table public.home_feed_posts drop constraint home_feed_posts_body_check;
alter table public.home_feed_posts add constraint home_feed_posts_body_check check (
 length(btrim(body)) <= 2000 and
 (length(btrim(body)) > 0 or image_path is not null or cardinality(media_paths)>0 or cardinality(sticker_keys)>0)
 and (highlight_theme is null or length(btrim(body))>0)
);
grant insert(sticker_keys) on public.home_feed_posts to authenticated;

create or replace function public.save_home_post_to_journal(p_post_id uuid) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare post_body text; post_stickers text[]; entry_id uuid;
begin
 if auth.uid() is null then raise exception 'Sign in required'; end if;
 select body,sticker_keys into post_body,post_stickers from public.home_feed_posts where id=p_post_id;
 if not found then raise exception 'Post unavailable'; end if;
 if cardinality(post_stickers)>0 then
   post_body:=concat_ws(E'\n\n',nullif(btrim(post_body),''),'Stickers: '||replace(array_to_string(post_stickers,', '),'-',' '));
 end if;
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
