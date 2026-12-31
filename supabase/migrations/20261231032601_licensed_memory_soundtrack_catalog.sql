-- Additive soundtrack catalog, preserve existing track ids and version history.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('memory-moment-soundtracks','memory-moment-soundtracks',false,3145728,array['audio/mpeg']);
create policy "Signed-in members access licensed moment tracks" on storage.objects for select to authenticated
using(bucket_id='memory-moment-soundtracks' and (select auth.uid()) is not null and name in ('029454e4-163b-4ce4-a4eb-052eb927bf7e/first-light.mp3','029454e4-163b-4ce4-a4eb-052eb927bf7e/golden-afternoons.mp3','029454e4-163b-4ce4-a4eb-052eb927bf7e/always-with-us.mp3','029454e4-163b-4ce4-a4eb-052eb927bf7e/brighter-days.mp3','029454e4-163b-4ce4-a4eb-052eb927bf7e/every-little-moment.mp3','029454e4-163b-4ce4-a4eb-052eb927bf7e/always-in-our-hearts.mp3','029454e4-163b-4ce4-a4eb-052eb927bf7e/echoes-of-home.mp3'));
alter table memory_moment_private.slideshows drop constraint slideshows_track_id_check;
alter table memory_moment_private.slideshows add constraint slideshows_track_id_check check(track_id in ('first-light','golden-afternoons','always-with-us','brighter-days','every-little-moment','always-in-our-hearts','echoes-of-home','none'));
do $$
declare def text; replacement text;
begin
 def:=pg_get_functiondef('memory_moment_private.save_moment(uuid,text,integer,text,jsonb)'::regprocedure);
 replacement:=replace(def,'selected_track not in (''first-light'',''golden-afternoons'',''always-with-us'',''none'')','selected_track not in (''first-light'',''golden-afternoons'',''always-with-us'',''brighter-days'',''every-little-moment'',''always-in-our-hearts'',''echoes-of-home'',''none'')');
 if replacement=def then raise exception 'Unexpected existing save validation'; end if;
 execute replacement;
end $$;
