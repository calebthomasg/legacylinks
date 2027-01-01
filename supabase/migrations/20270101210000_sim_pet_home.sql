-- Only simulator pets. Older engine clients keep their existing RPC.
alter table private.sim_pet_engine
 add column home jsonb not null default '{"room":"sand","bed":"green"}',
 add column home_revision integer not null default 0;

create function public.sim_save_v4(expected_owner uuid, ticket uuid, trail uuid, discovered boolean, local_pet jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 result jsonb;
 style private.sim_pet_engine;
 choice jsonb := local_pet->'home';
 outdated boolean := false;
begin
 -- v3 checks operator, link, parental access and identity, and locks the pet.
 result := public.sim_save_v3(expected_owner,ticket,trail,discovered,local_pet);
 if result->>'status' is distinct from 'saved' then return result; end if;
 select * into strict style from private.sim_pet_engine where pet_id=(result#>>'{pet,id}')::uuid for update;
 if choice is not null and choice is distinct from style.home then
   if coalesce(choice->>'room','') not in ('sand','blush','peach','slate','rose')
      or coalesce(choice->>'bed','') not in ('green','yellow','blue','purple','orange')
      or choice is distinct from jsonb_build_object('room',choice->>'room','bed',choice->>'bed') then
     raise invalid_parameter_value;
   end if;
   if local_pet->'homeRevision' is distinct from to_jsonb(style.home_revision) then
     outdated := true;
   else
     update private.sim_pet_engine set home=choice,home_revision=home_revision+1
       where pet_id=style.pet_id returning * into style;
   end if;
 end if;
 return result || jsonb_build_object('homeStale',outdated,'pet',(result->'pet') ||
    jsonb_build_object('home',style.home,'homeRevision',style.home_revision));
end $$;
revoke all on function public.sim_save_v4(uuid,uuid,uuid,boolean,jsonb) from public,anon;
grant execute on function public.sim_save_v4(uuid,uuid,uuid,boolean,jsonb) to authenticated;
