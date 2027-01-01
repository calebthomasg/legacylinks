-- Simulator only. Keep the existing ownership, feeding, passport and parent checks.
create table private.sim_pet_engine (
 pet_id uuid primary key references private.sim_pets(pet_id) on delete cascade,
 traits jsonb,
 outfit jsonb,
 revision integer not null default 0
);
alter table private.sim_pet_engine enable row level security;
revoke all on private.sim_pet_engine from public, anon, authenticated;

create function public.sim_save_v3(expected_owner uuid, ticket uuid, trail uuid, discovered boolean, local_pet jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 result jsonb;
 style private.sim_pet_engine;
 pid uuid;
 appearance jsonb := local_pet->'traits';
 gear jsonb := local_pet->'look';
 stale boolean := false;
begin
 -- The v2 call locks the linked simulator until this transaction completes.
 result := public.sim_save_v2(expected_owner,ticket,trail,discovered,null);
 if result->>'status' not in ('saved','empty') then return result; end if;
 if local_pet is not null then
   if appearance is not null and (appearance::text !~ '^\[[0-3], [0-4], [0-5], [0-9]\]$'
      or appearance->>0 is distinct from local_pet->>'cat') then raise invalid_parameter_value; end if;
   if gear is not null and gear::text !~ '^\[([0-9]|1[0-4]), ([0-9]|1[01]), ([0-9]|1[01]), ([0-9]|1[0-2])\]$' then raise invalid_parameter_value; end if;
   if result->>'status'='saved' then
     select * into style from private.sim_pet_engine where pet_id=(result#>>'{pet,id}')::uuid for update;
     if appearance is distinct from style.traits then return '{"status":"conflict"}'::jsonb; end if;
   elsif local_pet->>'id' is not null then return '{"status":"conflict"}'::jsonb;
   end if;
   result := public.sim_save_v2(expected_owner,ticket,trail,false,local_pet);
 end if;
 if result->>'status'<>'saved' then return result; end if;
 pid := (result#>>'{pet,id}')::uuid;
 insert into private.sim_pet_engine(pet_id,traits) values(pid,appearance) on conflict do nothing;
 select * into strict style from private.sim_pet_engine where pet_id=pid for update;
 if gear is not null and gear is distinct from style.outfit then
   if (gear->>0='14' and coalesce(result->>'found','false')<>'true')
     or (local_pet->>'revision') is distinct from style.revision::text then
     stale := true;
   else
     update private.sim_pet_engine set outfit=gear,revision=revision+1 where pet_id=pid returning * into style;
   end if;
 end if;
 return result || jsonb_build_object('stale',stale,'pet',(result->'pet') ||
    jsonb_strip_nulls(jsonb_build_object('traits',style.traits,'look',style.outfit,'revision',style.revision)));
end $$;
revoke all on function public.sim_save_v3(uuid,uuid,uuid,boolean,jsonb) from public,anon;
grant execute on function public.sim_save_v3(uuid,uuid,uuid,boolean,jsonb) to authenticated;
