-- Account-bound simulator progress, independent of pairing tickets and hardware.
create table private.dh_simulator_pet (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  pet_id uuid not null unique default gen_random_uuid(),
  cat integer not null check (cat between 0 and 4),
  name text not null check (name in ('Biscuit','Pepper','Juniper','Maple','Pebble','Clover','Pippin','Mochi','Fig','Bean','Pickle','Waffles','Dumpling','Olive','Sprout','Poppy')),
  fed boolean not null,
  updated_at timestamptz not null default now()
);
alter table private.dh_simulator_pet enable row level security;
revoke all on private.dh_simulator_pet from public, anon, authenticated;

create function public.dh_simulator_pet_sync(expected_owner uuid, ticket uuid, local_pet jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  uid uuid := auth.uid();
  saved private.dh_simulator_pet;
  incoming_cat integer;
  incoming_name text;
  incoming_fed boolean;
begin
  if uid is null or expected_owner is distinct from uid or public.is_legacy_link_admin(uid) is not true
    then raise insufficient_privilege; end if;
  perform 1 from private.dh_simulator where operator_id=uid and claimant=uid
    and state='active' and session_id=ticket for update;
  if not found then return jsonb_build_object('status','unlinked'); end if;

  if local_pet is not null then
    if jsonb_typeof(local_pet->'cat') is distinct from 'number'
      or (local_pet->>'cat') !~ '^[0-4]$'
      or jsonb_typeof(local_pet->'fed') is distinct from 'boolean'
      or jsonb_typeof(local_pet->'name') is distinct from 'string'
      then raise invalid_parameter_value; end if;
    incoming_cat := (local_pet->>'cat')::int;
    incoming_name := local_pet->>'name';
    incoming_fed := (local_pet->>'fed')::boolean;
    insert into private.dh_simulator_pet(owner_id,cat,name,fed)
      select uid,incoming_cat,incoming_name,incoming_fed where local_pet->>'id' is null
      on conflict (owner_id) do nothing;
  end if;

  select * into saved from private.dh_simulator_pet where owner_id=uid;
  if not found then return jsonb_build_object('status','empty'); end if;
  if local_pet is not null and (incoming_cat<>saved.cat or incoming_name<>saved.name
    or (local_pet->>'id' is not null and local_pet->>'id'<>saved.pet_id::text)) then
    return jsonb_build_object('status','conflict');
  end if;
  -- The current simulator has one starter snack. A stale tab cannot undo feeding.
  if incoming_fed and not saved.fed then
    update private.dh_simulator_pet set fed=true,updated_at=now()
      where owner_id=uid returning * into saved;
  end if;
  return jsonb_build_object('status','saved','pet',
    jsonb_build_object('id',saved.pet_id,'cat',saved.cat,'name',saved.name,'fed',saved.fed));
end $$;
revoke all on function public.dh_simulator_pet_sync(uuid,uuid,jsonb) from public,anon;
grant execute on function public.dh_simulator_pet_sync(uuid,uuid,jsonb) to authenticated;
