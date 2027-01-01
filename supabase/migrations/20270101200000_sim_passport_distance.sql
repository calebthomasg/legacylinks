-- Simulator-only route progress. No coordinates, owner profile changes or hardware writes.
create table private.sim_pet_walks (
 pet_id uuid not null references private.sim_pets(pet_id) on delete cascade,
 walk_id uuid not null,
 meters integer not null check(meters between 1 and 966),
 primary key(pet_id,walk_id)
);
alter table private.sim_pet_walks enable row level security;
revoke all on private.sim_pet_walks from public, anon, authenticated;

create function public.sim_pet_meters(ticket uuid, trail uuid, pet uuid, walk_id_in uuid, meters_in integer)
returns bigint language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); limits jsonb;
begin
 if uid is null or public.is_legacy_link_admin(uid) is not true then raise insufficient_privilege; end if;
 perform 1 from private.dh_simulator s
 join private.sim_devices d using(device_id)
 join private.sim_pets p on p.trail_id=d.trail_id
 join private.sim_pet_ownership o on o.pet_id=p.pet_id and o.trail_id=p.trail_id
 where s.operator_id=uid and s.claimant=uid and s.state='active' and s.session_id=ticket
 and d.state='active' and d.owner_id=uid and d.trail_id=trail and o.owner_id=uid and p.pet_id=pet
 for update of s;
 if not found then raise insufficient_privilege; end if;
 limits:=private.sim_limits(trail);
 if limits is not null and not (limits @> '{"paused":false,"quiet":false,"archived":false,"petopia":true,"trailhead":true}') then raise insufficient_privilege; end if;
 insert into private.sim_pet_walks as w(pet_id,walk_id,meters) values(pet,walk_id_in,meters_in)
 on conflict(pet_id,walk_id) do update set meters=excluded.meters where w.meters<excluded.meters;
 return (select sum(meters) from private.sim_pet_walks where pet_id=pet);
end $$;
create function public.sim_passports_v2()
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_object_agg(p.key,p.value || jsonb_build_object('meters',
   coalesce((select sum(w.meters) from private.sim_pet_walks w where w.pet_id=p.key::uuid),0))), '{}'::jsonb)
 from jsonb_each(public.sim_pet_records()) p
$$;
revoke all on function public.sim_passports_v2(), public.sim_pet_meters(uuid,uuid,uuid,uuid,integer) from public,anon;
grant execute on function public.sim_passports_v2(), public.sim_pet_meters(uuid,uuid,uuid,uuid,integer) to authenticated;
