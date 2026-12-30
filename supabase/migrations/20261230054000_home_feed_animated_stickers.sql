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
