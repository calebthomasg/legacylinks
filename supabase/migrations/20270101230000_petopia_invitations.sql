-- Invitations authorize the desktop game only. Never confer admin or hardware privileges.
create table private.petopia_invitations(
 account uuid primary key references auth.users(id) on delete cascade,
 granted_by uuid references auth.users(id) on delete set null,
 granted_at timestamptz not null default now()
);
alter table private.petopia_invitations enable row level security;
revoke all on private.petopia_invitations from public,anon,authenticated;

create function public.petopia_access() returns boolean
language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and (exists(select from public.admin_users where user_id=auth.uid() and role in ('admin','super_admin'))
 or exists(select from private.petopia_invitations where account=auth.uid()))
$$;
create function public.petopia_invite(address text, allow_play boolean) returns text
language plpgsql security definer set search_path='' as $$
declare target uuid;
begin
 if not exists(select from public.admin_users where user_id=auth.uid() and role in ('admin','super_admin')) then raise insufficient_privilege; end if;
 if allow_play is null then raise invalid_parameter_value; end if;
 select id into target from auth.users where lower(email)=lower(trim(address)) and deleted_at is null
 and (not allow_play or email_confirmed_at is not null);
 if target is null then return 'missing'; end if;
 if exists(select from public.admin_users where user_id=target and role in ('admin','super_admin')) then return 'admin'; end if;
 if allow_play then
   insert into private.petopia_invitations(account,granted_by) values(target,auth.uid()) on conflict do nothing;
   return 'allowed';
 end if;
 delete from private.petopia_invitations where account=target;
 return 'removed';
end $$;

-- Only an explicit first Play may create a virtual save slot. Never reassign an existing device.
create function public.petopia_desktop(start_play boolean default false) returns jsonb
language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); unit private.dh_simulator; d private.sim_devices;
begin
 if not public.petopia_access() or not exists(select from private.petopia_invitations where account=uid)
 then raise insufficient_privilege; end if;
 if start_play then
   insert into private.dh_simulator(operator_id) values(uid) on conflict do nothing;
   if found then
     update private.dh_simulator set state='active',claimant=uid,player='Trailblazer' where operator_id=uid;
     update private.sim_devices set label='Petopia Desktop' where owner_id=uid and device_id=(select device_id from private.dh_simulator where operator_id=uid);
   end if;
 end if;
 select * into unit from private.dh_simulator where operator_id=uid;
 if not found then return '{"state":"new"}'::jsonb; end if;
 if unit.claimant is distinct from uid or unit.state<>'active' then return '{"state":"unavailable"}'::jsonb; end if;
 select * into d from private.sim_devices where device_id=unit.device_id and owner_id=uid and state='active';
 if not found then return '{"state":"unavailable"}'::jsonb; end if;
 return jsonb_build_object('state','active','ticket',unit.session_id,'trail',d.trail_id,'controls',private.sim_limits(d.trail_id));
end $$;
revoke all on function public.petopia_access(),public.petopia_invite(text,boolean),public.petopia_desktop(boolean) from public,anon;
grant execute on function public.petopia_access(),public.petopia_invite(text,boolean),public.petopia_desktop(boolean) to authenticated;

CREATE OR REPLACE FUNCTION private.sim_save_v2(expected_owner uuid, ticket uuid, trail uuid, discovered boolean, local_pet jsonb DEFAULT NULL::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := auth.uid();
  saved private.sim_pets;
  device uuid; stamped boolean;
  incoming_cat integer;
  incoming_name text;
  incoming_fed boolean;
begin
  if uid is null or expected_owner is distinct from uid or (public.is_legacy_link_admin(uid) is not true and (discovered is not false or not public.petopia_access()))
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
end $function$
;
CREATE OR REPLACE FUNCTION public.sim_pet_records()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select coalesce(jsonb_object_agg(o.pet_id,jsonb_build_object(
   'origin',o.origin,'recordedAt',o.recorded_at,'trail',o.trail_id,
   'number','LL-PET-'||lpad(o.passport_no::text,greatest(6,length(o.passport_no::text)),'0'),
   'adopted',(o.recorded_at at time zone 'America/Chicago')::date,
   'days',greatest(0,(statement_timestamp() at time zone 'America/Chicago')::date-(o.recorded_at at time zone 'America/Chicago')::date),
   'discovery',(select (s.synced_at at time zone 'America/Chicago')::date
     from private.sim_stamps s where s.trail_id=o.trail_id and s.box='lost-scout' and s.synced_at>=o.recorded_at)
  )), '{}'::jsonb)
 from private.sim_pet_ownership o
 where o.owner_id=auth.uid() and (public.is_legacy_link_admin(auth.uid()) is true or public.petopia_access())
$function$
;

