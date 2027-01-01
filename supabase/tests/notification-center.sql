begin;
create schema nav_fixture;
create table nav_fixture.users(id uuid primary key);
create table nav_fixture.family_connection_requests as select * from public.family_connection_requests with no data;
create table nav_fixture.chat_read_positions as select * from public.chat_read_positions with no data;
create table nav_fixture.home_feed_posts as select * from public.home_feed_posts with no data;
create table nav_fixture.caches as select * from public.caches with no data;
create table nav_fixture.chat_messages as select * from public.chat_messages with no data;
create table nav_fixture.journal_entry_images as select * from public.journal_entry_images with no data;
create table nav_fixture.journal_image_comments as select * from public.journal_image_comments with no data;
create table nav_fixture.people as select * from public.people with no data;
create table nav_fixture.home_feed_comments as select * from public.home_feed_comments with no data;
create table nav_fixture.home_feed_likes as select * from public.home_feed_likes with no data;
create table nav_fixture.treasure_box_finds as select * from public.treasure_box_finds with no data;
create table nav_fixture.chat_message_reactions as select * from public.chat_message_reactions with no data;
create table nav_fixture.journal_image_likes as select * from public.journal_image_likes with no data;
create table nav_fixture.journal_image_comment_likes as select * from public.journal_image_comment_likes with no data;
create table nav_fixture.person_gallery_face_tags as select * from public.person_gallery_face_tags with no data;
create table nav_fixture.journal_entry_people as select * from public.journal_entry_people with no data;
create table nav_fixture.chat_threads as select * from public.chat_threads with no data;
create table nav_fixture.chat_thread_members as select * from public.chat_thread_members with no data;
alter table nav_fixture.chat_threads add primary key(id);
create function nav_fixture.uid() returns uuid language sql as $$ select current_setting('test.viewer')::uuid $$;
create function nav_fixture.count_unread_chat_messages() returns bigint language sql as $$select 3::bigint$$;
create function nav_fixture.is_chat_thread_member(uuid) returns boolean language sql as $$select exists(select from nav_fixture.chat_thread_members where thread_id=$1 and user_id=nav_fixture.uid())$$;
create table nav_fixture.profiles as select * from public.profiles with no data;
create table nav_fixture.objects(name text,bucket_id text);
alter table nav_fixture.objects enable row level security;
grant select on nav_fixture.objects to authenticated;
-- No historical backfill. Store references only, never message, journal or profile content.
create schema if not exists notification_test;
revoke all on schema notification_test from public,anon,authenticated;
create table notification_test.events (
 id bigint generated always as identity primary key,
 recipient uuid not null references nav_fixture.users on delete cascade,
 area text not null, kind text not null, subject uuid not null,
 actors uuid[] not null, happened timestamptz not null default clock_timestamp(),
 seen boolean not null default false, opened boolean not null default false
);
create index inbox_history on notification_test.events(recipient,id desc);
create index inbox_unread on notification_test.events(recipient,area,subject) where not opened;
create table notification_test.mutes (
 recipient uuid references nav_fixture.users on delete cascade,
 scope text, primary key(recipient,scope)
);
-- The Realtime payload contains only the viewer's own ID and a revision.
create table nav_fixture.inbox_revisions (
 recipient uuid primary key references nav_fixture.users on delete cascade,
 revision bigint not null
);
alter table nav_fixture.inbox_revisions enable row level security;
revoke all on nav_fixture.inbox_revisions from public, anon, authenticated;
grant select on nav_fixture.inbox_revisions to authenticated;
create policy own_revision on nav_fixture.inbox_revisions for select to authenticated using (recipient=(select nav_fixture.uid()));


create function notification_test.emit(target uuid, actor uuid, section text, action_name text, item uuid, occurred timestamptz default clock_timestamp())
returns void language plpgsql set search_path='' as $$
declare prior uuid[];
begin
 if target is null or actor is null or actor=target or item is null then return; end if;
 if exists(select from notification_test.mutes where recipient=target and scope in (action_name,section||':'||item)) then return; end if;
 if action_name in ('reaction','photo_like','message_reaction') then
   perform pg_advisory_xact_lock(hashtextextended(target::text||item::text,0));
   delete from notification_test.events where id=(
    select id from notification_test.events where recipient=target and subject=item and area=section
      and kind=action_name and not opened and happened>now()-interval '1 day' order by id desc limit 1
   ) returning actors into prior;
 end if;
 insert into notification_test.events(recipient,actors,area,kind,subject,happened)
 values(target,array_prepend(actor,array_remove(coalesce(prior,'{}'),actor)),section,action_name,item,coalesce(occurred,clock_timestamp()));
 insert into nav_fixture.inbox_revisions as r values(target,1)
 on conflict(recipient) do update set revision=r.revision+1;
end $$;

create function notification_test.capture() returns trigger language plpgsql security definer set search_path='' as $$
declare target uuid; item uuid; other_user uuid;
begin
 case tg_table_name
 when 'home_feed_comments','home_feed_likes' then
   select author_id into target from nav_fixture.home_feed_posts where id=new.post_id;
   if tg_table_name='home_feed_comments' then
     perform notification_test.emit(target,new.author_id,'home','comment',new.post_id);
   else
     perform notification_test.emit(target,new.user_id,'home','reaction',new.post_id);
   end if;
 when 'treasure_box_finds' then
   select coalesce(owner_id,creator_id) into target from nav_fixture.caches where id=new.cache_id;
   if tg_op='INSERT' then perform notification_test.emit(target,new.user_id,'trailhead','find',new.cache_id); end if;
   if new.rating is not null and (tg_op='INSERT' or new.rating is distinct from old.rating) then
     perform notification_test.emit(target,new.user_id,'trailhead','rating',new.cache_id);
   end if;
   if nullif(trim(new.comment),'') is not null and (tg_op='INSERT' or new.comment is distinct from old.comment) then
     perform notification_test.emit(target,new.user_id,'trailhead','review',new.cache_id);
   end if;
 when 'chat_messages' then
   if new.deleted_at is null and new.theme_change_id is null then
     for target in select user_id from nav_fixture.chat_thread_members where thread_id=new.thread_id and left_at is null and user_id<>new.sender_user_id
       and coalesce(message_alerts,true) and (muted_at is null or muted_until<=now()) order by user_id
     loop
       perform notification_test.emit(target,new.sender_user_id,'family-chat','message',new.thread_id,new.created_at);
     end loop;
   end if;
 when 'chat_message_reactions' then
   select sender_user_id into target from nav_fixture.chat_messages where id=new.message_id and thread_id=new.thread_id and deleted_at is null;
   perform notification_test.emit(target,new.user_id,'family-chat','message_reaction',new.thread_id);
 when 'chat_read_positions','chat_thread_members' then
   update notification_test.events set seen=true,opened=true where recipient=new.user_id and area='family-chat'
    and subject=new.thread_id and kind='message' and not opened
    and happened<=coalesce((to_jsonb(new)->>'read_through')::timestamptz,(to_jsonb(new)->>'last_read_at')::timestamptz);
 when 'journal_image_likes','journal_image_comments' then
   select user_id into target from nav_fixture.journal_entry_images where id=new.image_id;
   if tg_table_name='journal_image_comments' then
     perform notification_test.emit(target,new.user_id,'gallery','photo_comment',new.image_id);
     select user_id into other_user from nav_fixture.journal_image_comments where id=new.parent_comment_id and image_id=new.image_id;
     if other_user is distinct from target then perform notification_test.emit(other_user,new.user_id,'gallery','photo_reply',new.image_id); end if;
   else
     perform notification_test.emit(target,new.user_id,'gallery','photo_like',new.image_id);
   end if;
 when 'journal_image_comment_likes' then
   select user_id,image_id into target,item from nav_fixture.journal_image_comments where id=new.comment_id;
   perform notification_test.emit(target,new.user_id,'gallery','comment_like',item);
 when 'person_gallery_face_tags','journal_entry_people' then
   select linked_user_id into target from nav_fixture.people where id=new.person_id;
   if tg_table_name='person_gallery_face_tags' then
     perform notification_test.emit(target,new.tagged_by_user_id,'gallery','face_tag',new.photo_id);
   else
     perform notification_test.emit(target,new.tagged_by_user_id,'gallery','memory_tag',new.journal_entry_id);
   end if;
 when 'family_connection_requests' then
   if tg_op='INSERT' and new.status='pending' then
     perform notification_test.emit(new.recipient_user_id,new.requester_user_id,'tree','request',new.id);
   elsif new.status='accepted' and old.status is distinct from new.status then
     perform notification_test.emit(new.requester_user_id,new.recipient_user_id,'tree','accepted',new.id);
   end if;
 end case;
 return new;
end $$;
create trigger inbox_capture after insert on nav_fixture.home_feed_comments
 for each row execute function notification_test.capture();
create trigger inbox_capture after insert on nav_fixture.home_feed_likes
 for each row execute function notification_test.capture();
create trigger inbox_capture after insert or update of rating,comment on nav_fixture.treasure_box_finds
 for each row execute function notification_test.capture();
create trigger inbox_capture after insert on nav_fixture.chat_messages
 for each row execute function notification_test.capture();
create trigger inbox_capture after insert on nav_fixture.chat_message_reactions
 for each row execute function notification_test.capture();
create trigger inbox_capture after insert or update of read_through on nav_fixture.chat_read_positions
 for each row execute function notification_test.capture();
create trigger inbox_capture after update of last_read_at on nav_fixture.chat_thread_members
 for each row execute function notification_test.capture();
create trigger inbox_capture after insert on nav_fixture.journal_image_likes
 for each row execute function notification_test.capture();
create trigger inbox_capture after insert on nav_fixture.journal_image_comments
 for each row execute function notification_test.capture();
create trigger inbox_capture after insert on nav_fixture.journal_image_comment_likes
 for each row execute function notification_test.capture();
create trigger inbox_capture after insert on nav_fixture.person_gallery_face_tags
 for each row execute function notification_test.capture();
create trigger inbox_capture after insert on nav_fixture.journal_entry_people
 for each row execute function notification_test.capture();
create trigger inbox_capture after insert or update of status on nav_fixture.family_connection_requests
 for each row execute function notification_test.capture();
create table notification_test.last_ring (
  caller uuid references nav_fixture.users on delete cascade,
  thread uuid references nav_fixture.chat_threads on delete cascade,
  call_id uuid not null,
  sent_at timestamptz not null,
  primary key (caller,thread)
);

create function nav_fixture.record_navigation_ring(thread_uuid uuid, call_uuid uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := nav_fixture.uid();
  target uuid;
begin
  if actor is null or not nav_fixture.is_chat_thread_member(thread_uuid) then return; end if;
  insert into notification_test.last_ring as r values(actor,thread_uuid,call_uuid,now())
    on conflict (caller,thread) do update set call_id = excluded.call_id, sent_at = excluded.sent_at
    where r.call_id <> excluded.call_id and r.sent_at < now() - interval '5 seconds';
  if not found then return; end if;
  for target in select user_id from nav_fixture.chat_thread_members
    where thread_id = thread_uuid and left_at is null and user_id <> actor order by user_id
  loop
    perform notification_test.emit(target,actor,'family-chat','call',thread_uuid);
  end loop;
end;
$$;


-- Both reads and mutations are scoped to nav_fixture.uid(). A watermark protects concurrent arrivals.
create function nav_fixture.notification_center(command text default 'counts', item_id bigint default null,
 filter_area text default null, only_unread boolean default false, before_id bigint default null,
 scope_key text default null, page_size int default 18)
returns jsonb language plpgsql security definer set search_path='' as $$
declare viewer uuid := nav_fixture.uid(); result jsonb; rows_json jsonb;
begin
 if viewer is null then raise exception 'Sign in required'; end if;
 case command
 when 'seen','read_all' then
   update notification_test.events set seen=true,opened=opened or command='read_all'
    where recipient=viewer and id<=item_id and not opened and (not seen or command='read_all');
 when 'read' then
   update notification_test.events set opened=true,seen=true where recipient=viewer and id=item_id;
 when 'delete' then delete from notification_test.events where recipient=viewer and id=item_id;
 when 'mute_item' then
   insert into notification_test.mutes select viewer,area||':'||subject from notification_test.events
    where recipient=viewer and id=item_id on conflict do nothing;
 when 'mute' then
   if scope_key=any(array['reaction','comment','rating','find','review','message','call','message_reaction','photo_like','photo_comment','photo_reply','comment_like','face_tag','memory_tag','request','accepted','system']) then
     insert into notification_test.mutes values(viewer,scope_key) on conflict do nothing;
   end if;
 when 'unmute' then delete from notification_test.mutes where recipient=viewer and scope=scope_key;
 when 'counts','list' then null;
 else raise exception 'Unknown action';
 end case;
 if command not in ('counts','list') then return '{}'::jsonb; end if;
 select jsonb_build_object('fresh',count(*) filter(where not seen),'watermark',coalesce(max(id),0),
  'home',count(*) filter(where area='home'),'trailhead',count(*) filter(where area='trailhead'),
  'gallery',count(*) filter(where area='gallery'),'tree',count(*) filter(where area='tree'),
  'family-chat',count(*) filter(where area='family-chat' and kind<>'message')+nav_fixture.count_unread_chat_messages())
 into result from notification_test.events where recipient=viewer and not opened;
 if command='counts' then return result; end if;
 select coalesce(jsonb_agg(to_jsonb(e) order by e.id desc),'[]') into rows_json from (
   select id,area,kind,subject,actors,happened,opened from notification_test.events
   where recipient=viewer and (not only_unread or not opened) and (filter_area is null or area=filter_area)
   and (before_id is null or id<before_id) order by id desc limit least(greatest(page_size,1),51)
 ) e;
 return result || jsonb_build_object('items',rows_json,'muted',coalesce((select jsonb_agg(scope) from notification_test.mutes where recipient=viewer),'[]'));
end $$;
revoke all on function nav_fixture.notification_center(text,bigint,text,boolean,bigint,text,int),nav_fixture.record_navigation_ring(uuid,uuid) from public,anon;
grant execute on function nav_fixture.notification_center(text,bigint,text,boolean,bigint,text,int),nav_fixture.record_navigation_ring(uuid,uuid) to authenticated;

-- Restrict identity lookup to actors on the caller's own notifications.
create function nav_fixture.notification_people(ids uuid[])
returns table(id uuid,first_name text,last_name text,photo_path text)
language sql stable security definer set search_path='' as $$
 select p.id,p.first_name::text,p.last_name::text,
   case when split_part(a.profile_photo_path,'/',1)=p.id::text
     and split_part(a.profile_photo_path,'/',2)=a.id::text then a.profile_photo_path end
 from nav_fixture.profiles p
 left join lateral (
   select person.id,person.profile_photo_path from nav_fixture.people person
   where person.created_by_user_id=p.id and person.linked_user_id=p.id and person.merged_into_person_id is null
   order by person.created_at desc,person.id desc limit 1
 ) a on true
 where p.id=any(ids) and exists (
   select 1 from notification_test.events e
   where e.recipient=(select nav_fixture.uid()) and p.id=any(e.actors)
 );
$$;
revoke all on function nav_fixture.notification_people(uuid[]) from public,anon;
grant execute on function nav_fixture.notification_people(uuid[]) to authenticated;
create policy "Current avatars of notification actors" on nav_fixture.objects for select to authenticated
 using (bucket_id='person-photos' and exists (
   select 1 from nav_fixture.notification_people(array[case when split_part(objects.name,'/',1)
   ~* '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$'
   then split_part(objects.name,'/',1)::uuid end]) actor
   where actor.photo_path=objects.name
 ));
do $$
declare a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); x uuid := gen_random_uuid(); y uuid := gen_random_uuid(); result jsonb;
begin
insert into nav_fixture.users values(a),(b);
insert into nav_fixture.home_feed_posts(id,author_id) values(x,a);
insert into nav_fixture.home_feed_comments(post_id,author_id) values(x,a),(x,b);
insert into nav_fixture.home_feed_likes(post_id,user_id) values(x,b);
insert into nav_fixture.caches(id,owner_id) values(x,a);
insert into nav_fixture.treasure_box_finds(cache_id,user_id,rating) values(x,b,4);
update nav_fixture.treasure_box_finds set rating=4,comment='nice';
insert into nav_fixture.people(id,linked_user_id) values(x,a);
insert into nav_fixture.person_gallery_face_tags(person_id,tagged_by_user_id,photo_id) values(x,b,y);
insert into nav_fixture.journal_entry_people(person_id,tagged_by_user_id,journal_entry_id) values(x,b,y);
insert into nav_fixture.journal_entry_images(id,user_id) values(x,a);
insert into nav_fixture.journal_image_likes(image_id,user_id) values(x,b);
insert into nav_fixture.journal_image_comments(id,image_id,user_id) values(y,x,b);
insert into nav_fixture.journal_image_comment_likes(comment_id,user_id) values(y,a);
insert into nav_fixture.chat_threads(id) values(x);
insert into nav_fixture.chat_thread_members(thread_id,user_id) values(x,a),(x,b);
insert into nav_fixture.chat_messages(thread_id,id,sender_user_id) values(x,y,a);
insert into nav_fixture.chat_message_reactions(thread_id,message_id,user_id) values(x,y,b);
perform set_config('test.viewer',b::text,true);
perform nav_fixture.record_navigation_ring(x,y);
perform nav_fixture.record_navigation_ring(x,y);
perform nav_fixture.notification_center('read_all',999);
perform set_config('test.viewer',a::text,true);
result:=nav_fixture.notification_center('list');
if result->>'home'<>'2' or result->>'family-chat'<>'5' or result->>'trailhead'<>'3' or result->>'gallery'<>'4' or result->>'fresh'<>'11' then raise exception 'unexpected %',result; end if;
perform nav_fixture.notification_center('seen',(result->>'watermark')::bigint);
if nav_fixture.notification_center()->>'fresh'<>'0' or nav_fixture.notification_center()->>'home'<>'2' then raise exception 'seen'; end if;
perform nav_fixture.notification_center('mute',scope_key=>'comment');
insert into nav_fixture.home_feed_comments(post_id,author_id) values(x,b);
if nav_fixture.notification_center()->>'fresh'<>'0' then raise exception 'mute'; end if;
perform nav_fixture.notification_center('unmute',scope_key=>'comment');
insert into nav_fixture.home_feed_comments(post_id,author_id) values(x,b);
perform nav_fixture.notification_center('read_all',(result->>'watermark')::bigint);
if nav_fixture.notification_center()->>'fresh'<>'1' or nav_fixture.notification_center()->>'family-chat'<>'3' then raise exception 'watermark'; end if;
insert into nav_fixture.chat_messages(thread_id,sender_user_id) values(x,b);
insert into nav_fixture.chat_read_positions(thread_id,user_id,read_through) values(x,a,clock_timestamp());
if nav_fixture.notification_center()->>'fresh'<>'1' then raise exception 'chat'; end if;
insert into nav_fixture.family_connection_requests(id,recipient_user_id,requester_user_id,status) values(y,a,b,'pending');
if nav_fixture.notification_center()->>'tree'<>'1' then raise exception 'family'; end if;
insert into nav_fixture.home_feed_likes(post_id,user_id) values(x,b),(x,b);
if nav_fixture.notification_center()->>'home'<>'2' then raise exception 'reaction grouping'; end if;
result:=nav_fixture.notification_center('list',filter_area=>'home',only_unread=>true,page_size=>1);
if jsonb_array_length(result->'items')<>1 then raise exception 'page size'; end if;
perform nav_fixture.notification_center('read',(result->'items'->0->>'id')::bigint);
if nav_fixture.notification_center()->>'home'<>'1' then raise exception 'read'; end if;
insert into nav_fixture.profiles(id) values(a),(b);
insert into nav_fixture.people(id,created_by_user_id,linked_user_id,profile_photo_path) values(y,b,b,b||'/'||y||'/avatar.jpg'),(a,a,a,a||'/'||a||'/other.jpg');
insert into nav_fixture.objects values(b||'/'||y||'/avatar.jpg','person-photos'),(b||'/'||y||'/source.jpg','person-photos'),(a||'/'||a||'/other.jpg','person-photos');
perform nav_fixture.notification_center('mute_item',(result->'items'->0->>'id')::bigint);
insert into nav_fixture.home_feed_comments(post_id,author_id) values(x,b);
if nav_fixture.notification_center()->>'home'<>'1' then raise exception 'muted post'; end if;
perform nav_fixture.notification_center('delete',(result->'items'->0->>'id')::bigint);
if nav_fixture.notification_center()->>'home'<>'1' then raise exception 'delete'; end if;
end $$;
grant usage on schema nav_fixture to authenticated;
set local role authenticated;
do $$
begin
 if (select count(*) from nav_fixture.objects)<>1 or not exists(select from nav_fixture.objects where name like '%/avatar.jpg') then raise exception 'avatar access'; end if;
 if (select count(*) from nav_fixture.inbox_revisions)<>1 then raise exception 'revision visibility'; end if;
 if has_table_privilege('authenticated','nav_fixture.inbox_revisions','INSERT') then raise exception 'unexpected client write'; end if;
 if nav_fixture.notification_center()->>'home'<>'1' then raise exception 'client scope'; end if;
 if has_schema_privilege('authenticated','notification_test','USAGE') then raise exception 'private schema'; end if;
 if has_function_privilege('anon','nav_fixture.notification_center(text,bigint,text,boolean,bigint,text,int)','EXECUTE') then raise exception 'anon access'; end if;
end $$;
reset role;
select 'access checks passed' as tests;
rollback;
