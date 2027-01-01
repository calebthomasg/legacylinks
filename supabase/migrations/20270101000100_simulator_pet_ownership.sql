-- Simulator only. Profiles, not device tickets, determine ownership.
lock table private.sim_trailblazers, private.sim_pets in share row exclusive mode;
create table private.sim_pet_ownership (
  pet_id uuid primary key references private.sim_pets(pet_id) on delete cascade,
  owner_id uuid not null,
  trail_id uuid not null,
  origin text not null check(origin in ('adopted','existing')),
  recorded_at timestamptz not null default statement_timestamp(),
  foreign key(owner_id,trail_id) references private.sim_trailblazers(owner_id,id) on delete cascade
);
alter table private.sim_pet_ownership enable row level security;
revoke all on private.sim_pet_ownership from public, anon, authenticated;
-- A legacy update is evidence the pet already existed, not a known adoption date.
insert into private.sim_pet_ownership(pet_id,owner_id,trail_id,origin,recorded_at)
 select p.pet_id,t.owner_id,t.id,'existing',least(p.updated_at,b.updated_at)
 from private.sim_pets p join private.sim_trailblazers t on t.id=p.trail_id
 left join private.dh_simulator_pet b on b.pet_id=p.pet_id and b.owner_id=t.owner_id;

create function private.sim_pet_guard() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if tg_op='INSERT' then
   insert into private.sim_pet_ownership(pet_id,owner_id,trail_id,origin)
     values(new.pet_id,(select owner_id from private.sim_trailblazers where id=new.trail_id),new.trail_id,'adopted');
   return new;
 elsif tg_op='DELETE' then
   -- Preserve the existing cascade for intentional account deletion.
   if not exists(select from private.sim_trailblazers where id=old.trail_id) then return old; end if;
 end if;
 raise exception 'A simulator pet cannot be erased, replaced or reassigned' using errcode='23514';
end $$;
revoke all on function private.sim_pet_guard() from public,anon,authenticated;
create trigger sim_pet_birth after insert on private.sim_pets
 for each row execute function private.sim_pet_guard();
create trigger sim_fixed_identity before update of pet_id,trail_id,cat,name or delete on private.sim_pets
 for each row execute function private.sim_pet_guard();
create trigger sim_fixed_origin before update or delete on private.sim_pet_ownership
 for each row execute function private.sim_pet_guard();

create function private.sim_protect_pet_profile() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if exists(select from private.sim_pets where trail_id=old.id)
    and exists(select from auth.users where id=old.owner_id) then
    raise exception 'Archive a Trailblazer with a pet instead' using errcode='23514';
 end if;
 return old;
end $$;
revoke all on function private.sim_protect_pet_profile() from public,anon,authenticated;
create trigger sim_keep_pet_profile before delete on private.sim_trailblazers
 for each row execute function private.sim_protect_pet_profile();

create function public.sim_pet_records() returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_object_agg(o.pet_id,jsonb_build_object(
   'origin',o.origin,'recordedAt',o.recorded_at,'trail',o.trail_id)), '{}'::jsonb)
 from private.sim_pet_ownership o
 where o.owner_id=auth.uid() and public.is_legacy_link_admin(auth.uid()) is true
$$;
revoke all on function public.sim_pet_records() from public,anon;
grant execute on function public.sim_pet_records() to authenticated;
