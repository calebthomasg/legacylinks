-- Match the actual gallery, profile and journal filters and ordering.
set local lock_timeout = '2s';
create index if not exists journal_entry_images_user_created_id_idx on public.journal_entry_images(user_id,created_at desc,id desc);
create index if not exists journal_entry_images_entry_user_created_idx on public.journal_entry_images(journal_entry_id,user_id,created_at);
create index if not exists journal_entry_people_person_tagger_created_idx on public.journal_entry_people(person_id,tagged_by_user_id,created_at desc);
create index if not exists family_relationships_creator_idx on public.family_relationships(created_by_user_id);
create index if not exists person_life_events_person_creator_date_idx on public.person_life_events(person_id,created_by_user_id,event_date desc nulls last,created_at desc);
create index if not exists person_life_events_creator_idx on public.person_life_events(created_by_user_id);
create index if not exists journal_entries_user_entry_date_idx on public.journal_entries(user_id,entry_date desc);
create index if not exists gallery_media_owner_source_created_idx on public.gallery_media(user_id,source_type,created_at desc);
