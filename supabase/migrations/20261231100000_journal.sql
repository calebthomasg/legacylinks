alter table public.journal_entries add column if not exists document_data jsonb;

-- Keep the existing plain text and attachment relations for other readers.
create or replace function public.save_journal_page(
  eid uuid, original timestamptz, fresh boolean, day_key date, heading text,
  prose text, paper jsonb, persons uuid[], photos jsonb
) returns timestamptz language plpgsql security invoker set search_path = '' as $$
declare
  owner_id uuid := auth.uid();
  stamp timestamptz;
begin
  if owner_id is null then raise exception 'Sign in again'; end if;
  if fresh then
    insert into public.journal_entries(id,user_id,entry_date,title,body,document_data,updated_at)
      values(eid,owner_id,day_key,heading,prose,paper,clock_timestamp()) returning updated_at into stamp;
  else
    update public.journal_entries set title=heading,body=prose,document_data=paper,updated_at=clock_timestamp()
      where id=eid and user_id=owner_id and updated_at is not distinct from original returning updated_at into stamp;
    if not found then raise exception 'Entry changed elsewhere. Copy your draft before reloading.'; end if;
  end if;
  delete from public.journal_entry_people where journal_entry_id=eid and tagged_by_user_id=owner_id and not(person_id=any(persons));
  insert into public.journal_entry_people(journal_entry_id,person_id,tagged_by_user_id)
    select eid,p.id,owner_id from public.people p where p.id=any(persons) and p.created_by_user_id=owner_id
    and not exists(select 1 from public.journal_entry_people j where j.journal_entry_id=eid and j.person_id=p.id);
  insert into public.journal_entry_images(journal_entry_id,user_id,storage_path,file_name)
    select eid,owner_id,item->>'path',item->>'name' from jsonb_array_elements(photos) item
    where starts_with(item->>'path',owner_id::text||'/'||eid::text||'/')
    and not exists(select 1 from public.journal_entry_images i where i.journal_entry_id=eid and i.storage_path=item->>'path');
  return stamp;
end $$;
revoke execute on function public.save_journal_page(uuid,timestamptz,boolean,date,text,text,jsonb,uuid[],jsonb) from public,anon;
grant execute on function public.save_journal_page(uuid,timestamptz,boolean,date,text,text,jsonb,uuid[],jsonb) to authenticated;
