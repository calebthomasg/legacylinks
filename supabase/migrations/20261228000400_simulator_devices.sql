-- Preview only. Preserve the first account save as a migration snapshot.
create table private.sim_trailblazers (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users on delete cascade,
  nickname text not null check (nickname ~ '^[A-Za-z0-9 ._-]{1,24}$' and btrim(nickname)<>''),
  legacy_cache boolean not null default false,
  created_at timestamptz not null default now(),
  unique(owner_id,id)
);
create unique index sim_player_name on private.sim_trailblazers(owner_id,lower(nickname));
create table private.sim_devices (
  device_id uuid primary key,
  owner_id uuid not null references auth.users on delete cascade,
  trail_id uuid not null,
  label text not null default 'My Dinglehopper',
  state text not null default 'active' check(state in ('active','lost','replaced')),
  activated_at timestamptz,
  last_sync timestamptz,
  replaced_at timestamptz,
  foreign key (owner_id,trail_id) references private.sim_trailblazers(owner_id,id)
);
create table private.sim_pets (
  trail_id uuid primary key references private.sim_trailblazers on delete cascade,
  pet_id uuid not null unique default gen_random_uuid(),
  cat integer not null check(cat between 0 and 4),
  name text not null check(name in ('Biscuit','Pepper','Juniper','Maple','Pebble','Clover','Pippin','Mochi','Fig','Bean','Pickle','Waffles','Dumpling','Olive','Sprout','Poppy')),
  fed boolean not null,
  updated_at timestamptz not null default now()
);
create table private.sim_stamps (
  trail_id uuid references private.sim_trailblazers on delete cascade,
  box text check(box='lost-scout'),
  source_device uuid references private.sim_devices on delete set null,
  synced_at timestamptz not null default now(),
  primary key(trail_id,box)
);
alter table private.sim_trailblazers enable row level security;
alter table private.sim_devices enable row level security;
alter table private.sim_pets enable row level security;
alter table private.sim_stamps enable row level security;
revoke all on private.sim_trailblazers,private.sim_devices,private.sim_pets,private.sim_stamps from public,anon,authenticated;
lock table private.dh_simulator,private.dh_simulator_pet in share row exclusive mode;
insert into private.sim_trailblazers(owner_id,nickname,legacy_cache)
  select claimant,player,true from private.dh_simulator where state='active' and operator_id=claimant;
insert into private.sim_devices(device_id,owner_id,trail_id)
  select s.device_id,t.owner_id,t.id from private.dh_simulator s join private.sim_trailblazers t on t.owner_id=s.claimant
  where s.operator_id=s.claimant and s.state='active';
insert into private.sim_pets(trail_id,pet_id,cat,name,fed,updated_at)
  select t.id,p.pet_id,p.cat,p.name,p.fed,p.updated_at from private.dh_simulator_pet p
  join private.sim_trailblazers t on t.owner_id=p.owner_id;
do $$ begin
 if exists(select pet_id from private.dh_simulator_pet except select pet_id from private.sim_pets)
 then raise exception 'Unmatched legacy pet'; end if;
end $$;
-- Older clients must refresh before they can write again.
revoke execute on function public.dh_simulator_pet_sync(uuid,uuid,jsonb) from authenticated;

create function private.sim_record_link() returns trigger language plpgsql security definer set search_path='' as $$
declare tid uuid;
begin
  if old.state='active' and new.state<>'active' and exists(select from private.sim_devices where device_id=old.device_id and state='lost')
    then raise exception 'Recover before unlinking'; end if;
  if new.state<>'active' or new.claimant is distinct from new.operator_id then return new; end if;
  if old.state='active' and new.player is not distinct from old.player and new.device_id=old.device_id then return new; end if;
  if exists(select from private.sim_devices where device_id=new.device_id and state<>'active') then
    raise exception 'Recover this simulator before reassigning it';
  end if;
  insert into private.sim_trailblazers(owner_id,nickname) values(new.claimant,trim(new.player))
    on conflict(owner_id,lower(nickname)) do update set nickname=excluded.nickname returning id into tid;
  insert into private.sim_devices(device_id,owner_id,trail_id,activated_at)
    values(new.device_id,new.claimant,tid,now())
    on conflict(device_id) do update set trail_id=tid,
      last_sync=case when sim_devices.trail_id=tid then sim_devices.last_sync end;
  return new;
end $$;
revoke all on function private.sim_record_link() from public,anon,authenticated;
create trigger sim_record_link after update of state,player,device_id on private.dh_simulator
  for each row execute function private.sim_record_link();

create function public.sim_pair_v2(op text,ticket uuid default null,code text default null,nickname text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb; d private.sim_devices;
begin
 result:=public.dh_simulator_pair(op,ticket,code,nickname);
 if result->>'state'='active' then
   select dev.* into d from private.sim_devices dev join private.dh_simulator s using(device_id)
     where s.session_id=(result->>'ticket')::uuid and s.operator_id=auth.uid() and s.claimant=auth.uid() and dev.owner_id=auth.uid();
   if found then result:=result||jsonb_build_object('trail',d.trail_id,'lost',d.state='lost','legacy',(select legacy_cache from private.sim_trailblazers where id=d.trail_id)); end if;
 end if;
 return result;
end $$;

create function public.sim_dashboard(op text default 'list',device uuid default null,trail uuid default null,val text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); s private.dh_simulator; d private.sim_devices; nick text; can_manage boolean;
begin
 if uid is null then raise insufficient_privilege; end if;
 can_manage:=public.is_legacy_link_admin(uid) is true;
 if op<>'list' then
   if not can_manage then raise insufficient_privilege; end if;
   select * into s from private.dh_simulator where operator_id=uid and claimant=uid and state='active' and device_id=device for update;
   if not found then raise exception 'Refresh this device'; end if;
   select * into strict d from private.sim_devices where device_id=device and owner_id=uid and state<>'replaced' for update;
   if d.state='lost' and op not in ('recover','replace') then raise exception 'Device is lost'; end if;
   if op='rename' and trim(val) ~ '^[A-Za-z0-9 ._-]{1,32}$' then
     update private.sim_devices set label=trim(val) where device_id=device;
   elsif op='add' and trim(val)<>'' and (select count(*) from private.sim_trailblazers where owner_id=uid)<20 then
     insert into private.sim_trailblazers(owner_id,nickname) values(uid,trim(val));
   elsif op='assign' then
     select nickname into strict nick from private.sim_trailblazers where owner_id=uid and id=trail;
     update private.dh_simulator set player=nick where operator_id=uid;
   elsif op='lost' or (op='recover' and d.state='lost') then
     update private.sim_devices set state=case when op='lost' then 'lost' else 'active' end where device_id=device;
   elsif op='replace' then
     update private.sim_devices set state='replaced',replaced_at=now() where device_id=device;
     update private.dh_simulator set device_id=gen_random_uuid(),session_id=gen_random_uuid()
       where operator_id=uid returning * into s;
     update private.sim_devices set label=d.label where device_id=s.device_id;
   else raise invalid_parameter_value; end if;
 end if;
 return jsonb_build_object('admin',can_manage,'devices',coalesce((
   select jsonb_agg(jsonb_build_object('id',dev.device_id,'serial','SIM-'||upper(left(dev.device_id::text,8)),
      'label',dev.label,'state',dev.state,'trail',dev.trail_id,'activated',dev.activated_at,'synced',dev.last_sync,
      'replaced',dev.replaced_at,'finds',(select count(*) from private.sim_stamps st where st.source_device=dev.device_id))
      order by dev.replaced_at desc nulls first)
   from private.sim_devices dev where dev.owner_id=uid and (dev.state='replaced' or exists(
     select from private.dh_simulator u where u.device_id=dev.device_id and u.claimant=uid and u.operator_id=uid and u.state='active'))
 ),'[]'::jsonb),'players',coalesce((
   select jsonb_agg(jsonb_build_object('id',t.id,'name',t.nickname,'pet',p.name,'petId',p.pet_id,'cat',p.cat,'fed',p.fed,
     'found',exists(select from private.sim_stamps x where x.trail_id=t.id)) order by t.created_at,t.nickname)
   from private.sim_trailblazers t left join private.sim_pets p on p.trail_id=t.id where t.owner_id=uid
 ),'[]'::jsonb));
end $$;
create function public.sim_save_v2(expected_owner uuid,ticket uuid,trail uuid,discovered boolean,local_pet jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  uid uuid := auth.uid();
  saved private.sim_pets;
  device uuid; stamped boolean;
  incoming_cat integer;
  incoming_name text;
  incoming_fed boolean;
begin
  if uid is null or expected_owner is distinct from uid or public.is_legacy_link_admin(uid) is not true
    then raise insufficient_privilege; end if;
  perform 1 from private.dh_simulator where operator_id=uid and claimant=uid
    and state='active' and session_id=ticket for update;
  if not found then return jsonb_build_object('status','unlinked'); end if;

  select d.device_id into device from private.sim_devices d join private.dh_simulator s using(device_id)
    where s.operator_id=uid and d.owner_id=uid and d.trail_id=trail and d.state='active';
  if not found then return jsonb_build_object('status','unlinked'); end if;
  if discovered then
    insert into private.sim_stamps(trail_id,box,source_device) values(trail,'lost-scout',device) on conflict do nothing;
  end if;
  select exists(select from private.sim_stamps where trail_id=trail) into stamped;
  update private.sim_devices set last_sync=now() where device_id=device;
  if local_pet is not null then
    if jsonb_typeof(local_pet->'cat') is distinct from 'number'
      or (local_pet->>'cat') !~ '^[0-4]$'
      or jsonb_typeof(local_pet->'fed') is distinct from 'boolean'
      or jsonb_typeof(local_pet->'name') is distinct from 'string'
      then raise invalid_parameter_value; end if;
    incoming_cat := (local_pet->>'cat')::int;
    incoming_name := local_pet->>'name';
    incoming_fed := (local_pet->>'fed')::boolean;
    insert into private.sim_pets(trail_id,cat,name,fed)
      select trail,incoming_cat,incoming_name,incoming_fed where local_pet->>'id' is null
      on conflict (trail_id) do nothing;
  end if;

  select * into saved from private.sim_pets where trail_id=trail;
  if not found then return jsonb_build_object('status','empty','found',stamped); end if;
  if local_pet is not null and (incoming_cat<>saved.cat or incoming_name<>saved.name
    or (local_pet->>'id' is not null and local_pet->>'id'<>saved.pet_id::text)) then
    return jsonb_build_object('status','conflict');
  end if;
  -- The current simulator has one starter snack. A stale tab cannot undo feeding.
  if incoming_fed and not saved.fed then
    update private.sim_pets set fed=true,updated_at=now()
      where trail_id=trail returning * into saved;
  end if;
  return jsonb_build_object('status','saved','found',stamped,'pet',
    jsonb_build_object('id',saved.pet_id,'cat',saved.cat,'name',saved.name,'fed',saved.fed));
end $$;
revoke all on function public.sim_save_v2(uuid,uuid,uuid,boolean,jsonb) from public,anon;
grant execute on function public.sim_save_v2(uuid,uuid,uuid,boolean,jsonb) to authenticated;
revoke all on function public.sim_dashboard(text,uuid,uuid,text) from public,anon;
grant execute on function public.sim_dashboard(text,uuid,uuid,text) to authenticated;
revoke all on function public.sim_pair_v2(text,uuid,text,text) from public,anon;
grant execute on function public.sim_pair_v2(text,uuid,text,text) to authenticated;
