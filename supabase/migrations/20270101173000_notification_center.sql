-- No historical backfill. Store references only, never message, journal or profile content.
create schema if not exists notification_private;
revoke all on schema notification_private from public,anon,authenticated;
create table notification_private.events (
 id bigint generated always as identity primary key,
 recipient uuid not null references auth.users on delete cascade,
 area text not null, kind text not null, subject uuid not null,
 actors uuid[] not null, happened timestamptz not null default clock_timestamp(),
 seen boolean not null default false, opened boolean not null default false
);
create index inbox_history on notification_private.events(recipient,id desc);
create index inbox_unread on notification_private.events(recipient,area,subject) where not opened;
create table notification_private.mutes (
 recipient uuid references auth.users on delete cascade,
 scope text, primary key(recipient,scope)
);
-- The Realtime payload contains only the viewer's own ID and a revision.
create table public.inbox_revisions (
 recipient uuid primary key references auth.users on delete cascade,
 revision bigint not null
);
alter table public.inbox_revisions enable row level security;
revoke all on public.inbox_revisions from public, anon, authenticated;
grant select on public.inbox_revisions to authenticated;
create policy own_revision on public.inbox_revisions for select to authenticated using (recipient=(select auth.uid()));
alter publication supabase_realtime add table public.inbox_revisions;

create function notification_private.emit(target uuid, actor uuid, section text, action_name text, item uuid, occurred timestamptz default clock_timestamp())
returns void language plpgsql set search_path='' as $$
declare prior uuid[];
begin
 if target is null or actor is null or actor=target or item is null then return; end if;
 if exists(select from notification_private.mutes where recipient=target and scope in (action_name,section||':'||item)) then return; end if;
 if action_name in ('reaction','photo_like','message_reaction') then
   perform pg_advisory_xact_lock(hashtextextended(target::text||item::text,0));
   delete from notification_private.events where id=(
    select id from notification_private.events where recipient=target and subject=item and area=section
      and kind=action_name and not opened and happened>now()-interval '1 day' order by id desc limit 1
   ) returning actors into prior;
 end if;
 insert into notification_private.events(recipient,actors,area,kind,subject,happened)
 values(target,array_prepend(actor,array_remove(coalesce(prior,'{}'),actor)),section,action_name,item,coalesce(occurred,clock_timestamp()));
 insert into public.inbox_revisions as r values(target,1)
 on conflict(recipient) do update set revision=r.revision+1;
end $$;

create function notification_private.capture() returns trigger language plpgsql security definer set search_path='' as $$
declare target uuid; item uuid; other_user uuid;
begin
 case tg_table_name
 when 'home_feed_comments','home_feed_likes' then
   select author_id into target from public.home_feed_posts where id=new.post_id;
   if tg_table_name='home_feed_comments' then
     perform notification_private.emit(target,new.author_id,'home','comment',new.post_id);
   else
     perform notification_private.emit(target,new.user_id,'home','reaction',new.post_id);
   end if;
 when 'treasure_box_finds' then
   select coalesce(owner_id,creator_id) into target from public.caches where id=new.cache_id;
   if tg_op='INSERT' then perform notification_private.emit(target,new.user_id,'trailhead','find',new.cache_id); end if;
   if new.rating is not null and (tg_op='INSERT' or new.rating is distinct from old.rating) then
     perform notification_private.emit(target,new.user_id,'trailhead','rating',new.cache_id);
   end if;
   if nullif(trim(new.comment),'') is not null and (tg_op='INSERT' or new.comment is distinct from old.comment) then
     perform notification_private.emit(target,new.user_id,'trailhead','review',new.cache_id);
   end if;
 when 'chat_messages' then
   if new.deleted_at is null and new.theme_change_id is null then
     for target in select user_id from public.chat_thread_members where thread_id=new.thread_id and left_at is null and user_id<>new.sender_user_id
       and coalesce(message_alerts,true) and (muted_at is null or muted_until<=now()) order by user_id
     loop
       perform notification_private.emit(target,new.sender_user_id,'family-chat','message',new.thread_id,new.created_at);
     end loop;
   end if;
 when 'chat_message_reactions' then
   select sender_user_id into target from public.chat_messages where id=new.message_id and thread_id=new.thread_id and deleted_at is null;
   perform notification_private.emit(target,new.user_id,'family-chat','message_reaction',new.thread_id);
 when 'chat_read_positions','chat_thread_members' then
   update notification_private.events set seen=true,opened=true where recipient=new.user_id and area='family-chat'
    and subject=new.thread_id and kind='message' and not opened
    and happened<=coalesce((to_jsonb(new)->>'read_through')::timestamptz,(to_jsonb(new)->>'last_read_at')::timestamptz);
 when 'journal_image_likes','journal_image_comments' then
   select user_id into target from public.journal_entry_images where id=new.image_id;
   if tg_table_name='journal_image_comments' then
     perform notification_private.emit(target,new.user_id,'gallery','photo_comment',new.image_id);
     select user_id into other_user from public.journal_image_comments where id=new.parent_comment_id and image_id=new.image_id;
     if other_user is distinct from target then perform notification_private.emit(other_user,new.user_id,'gallery','photo_reply',new.image_id); end if;
   else
     perform notification_private.emit(target,new.user_id,'gallery','photo_like',new.image_id);
   end if;
 when 'journal_image_comment_likes' then
   select user_id,image_id into target,item from public.journal_image_comments where id=new.comment_id;
   perform notification_private.emit(target,new.user_id,'gallery','comment_like',item);
 when 'person_gallery_face_tags','journal_entry_people' then
   select linked_user_id into target from public.people where id=new.person_id;
   if tg_table_name='person_gallery_face_tags' then
     perform notification_private.emit(target,new.tagged_by_user_id,'gallery','face_tag',new.photo_id);
   else
     perform notification_private.emit(target,new.tagged_by_user_id,'gallery','memory_tag',new.journal_entry_id);
   end if;
 when 'family_connection_requests' then
   if tg_op='INSERT' and new.status='pending' then
     perform notification_private.emit(new.recipient_user_id,new.requester_user_id,'tree','request',new.id);
   elsif new.status='accepted' and old.status is distinct from new.status then
     perform notification_private.emit(new.requester_user_id,new.recipient_user_id,'tree','accepted',new.id);
   end if;
 end case;
 return new;
end $$;
create trigger inbox_capture after insert on public.home_feed_comments
 for each row execute function notification_private.capture();
create trigger inbox_capture after insert on public.home_feed_likes
 for each row execute function notification_private.capture();
create trigger inbox_capture after insert or update of rating,comment on public.treasure_box_finds
 for each row execute function notification_private.capture();
create trigger inbox_capture after insert on public.chat_messages
 for each row execute function notification_private.capture();
create trigger inbox_capture after insert on public.chat_message_reactions
 for each row execute function notification_private.capture();
create trigger inbox_capture after insert or update of read_through on public.chat_read_positions
 for each row execute function notification_private.capture();
create trigger inbox_capture after update of last_read_at on public.chat_thread_members
 for each row execute function notification_private.capture();
create trigger inbox_capture after insert on public.journal_image_likes
 for each row execute function notification_private.capture();
create trigger inbox_capture after insert on public.journal_image_comments
 for each row execute function notification_private.capture();
create trigger inbox_capture after insert on public.journal_image_comment_likes
 for each row execute function notification_private.capture();
create trigger inbox_capture after insert on public.person_gallery_face_tags
 for each row execute function notification_private.capture();
create trigger inbox_capture after insert on public.journal_entry_people
 for each row execute function notification_private.capture();
create trigger inbox_capture after insert or update of status on public.family_connection_requests
 for each row execute function notification_private.capture();
create table notification_private.last_ring (
  caller uuid references auth.users on delete cascade,
  thread uuid references public.chat_threads on delete cascade,
  call_id uuid not null,
  sent_at timestamptz not null,
  primary key (caller,thread)
);

create function public.record_navigation_ring(thread_uuid uuid, call_uuid uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  target uuid;
begin
  if actor is null or not public.is_chat_thread_member(thread_uuid) then return; end if;
  insert into notification_private.last_ring as r values(actor,thread_uuid,call_uuid,now())
    on conflict (caller,thread) do update set call_id = excluded.call_id, sent_at = excluded.sent_at
    where r.call_id <> excluded.call_id and r.sent_at < now() - interval '5 seconds';
  if not found then return; end if;
  for target in select user_id from public.chat_thread_members
    where thread_id = thread_uuid and left_at is null and user_id <> actor order by user_id
  loop
    perform notification_private.emit(target,actor,'family-chat','call',thread_uuid);
  end loop;
end;
$$;


-- Both reads and mutations are scoped to auth.uid(). A watermark protects concurrent arrivals.
create function public.notification_center(command text default 'counts', item_id bigint default null,
 filter_area text default null, only_unread boolean default false, before_id bigint default null,
 scope_key text default null, page_size int default 18)
returns jsonb language plpgsql security definer set search_path='' as $$
declare viewer uuid := auth.uid(); result jsonb; rows_json jsonb;
begin
 if viewer is null then raise exception 'Sign in required'; end if;
 case command
 when 'seen','read_all' then
   update notification_private.events set seen=true,opened=opened or command='read_all'
    where recipient=viewer and id<=item_id and not opened and (not seen or command='read_all');
 when 'read' then
   update notification_private.events set opened=true,seen=true where recipient=viewer and id=item_id;
 when 'delete' then delete from notification_private.events where recipient=viewer and id=item_id;
 when 'mute_item' then
   insert into notification_private.mutes select viewer,area||':'||subject from notification_private.events
    where recipient=viewer and id=item_id on conflict do nothing;
 when 'mute' then
   if scope_key=any(array['reaction','comment','rating','find','review','message','call','message_reaction','photo_like','photo_comment','photo_reply','comment_like','face_tag','memory_tag','request','accepted','system']) then
     insert into notification_private.mutes values(viewer,scope_key) on conflict do nothing;
   end if;
 when 'unmute' then delete from notification_private.mutes where recipient=viewer and scope=scope_key;
 when 'counts','list' then null;
 else raise exception 'Unknown action';
 end case;
 if command not in ('counts','list') then return '{}'::jsonb; end if;
 select jsonb_build_object('fresh',count(*) filter(where not seen),'watermark',coalesce(max(id),0),
  'home',count(*) filter(where area='home'),'trailhead',count(*) filter(where area='trailhead'),
  'gallery',count(*) filter(where area='gallery'),'tree',count(*) filter(where area='tree'),
  'family-chat',count(*) filter(where area='family-chat' and kind<>'message')+public.count_unread_chat_messages())
 into result from notification_private.events where recipient=viewer and not opened;
 if command='counts' then return result; end if;
 select coalesce(jsonb_agg(to_jsonb(e) order by e.id desc),'[]') into rows_json from (
   select id,area,kind,subject,actors,happened,opened from notification_private.events
   where recipient=viewer and (not only_unread or not opened) and (filter_area is null or area=filter_area)
   and (before_id is null or id<before_id) order by id desc limit least(greatest(page_size,1),51)
 ) e;
 return result || jsonb_build_object('items',rows_json,'muted',coalesce((select jsonb_agg(scope) from notification_private.mutes where recipient=viewer),'[]'));
end $$;
revoke all on function public.notification_center(text,bigint,text,boolean,bigint,text,int),public.record_navigation_ring(uuid,uuid) from public,anon;
grant execute on function public.notification_center(text,bigint,text,boolean,bigint,text,int),public.record_navigation_ring(uuid,uuid) to authenticated;

-- Restrict identity lookup to actors on the caller's own notifications.
create function public.notification_people(ids uuid[])
returns table(id uuid,first_name text,last_name text,photo_path text)
language sql stable security definer set search_path='' as $$
 select p.id,p.first_name::text,p.last_name::text,
   case when split_part(a.profile_photo_path,'/',1)=p.id::text
     and split_part(a.profile_photo_path,'/',2)=a.id::text then a.profile_photo_path end
 from public.profiles p
 left join lateral (
   select person.id,person.profile_photo_path from public.people person
   where person.created_by_user_id=p.id and person.linked_user_id=p.id and person.merged_into_person_id is null
   order by person.created_at desc,person.id desc limit 1
 ) a on true
 where p.id=any(ids) and exists (
   select 1 from notification_private.events e
   where e.recipient=(select auth.uid()) and p.id=any(e.actors)
 );
$$;
revoke all on function public.notification_people(uuid[]) from public,anon;
grant execute on function public.notification_people(uuid[]) to authenticated;
create policy "Current avatars of notification actors" on storage.objects for select to authenticated
 using (bucket_id='person-photos' and exists (
   select 1 from public.notification_people(array[case when split_part(objects.name,'/',1)
   ~* '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$'
   then split_part(objects.name,'/',1)::uuid end]) actor
   where actor.photo_path=objects.name
 ));

