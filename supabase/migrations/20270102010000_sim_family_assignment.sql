-- A family save uses the existing people.id. Never create people or link accounts.
-- Retain the key after a tree change, but disable play until eligibility is restored.
alter table private.sim_trailblazers add column family_save boolean not null default false;

create function private.sim_children() returns table(person uuid, label text)
language sql stable set search_path='' as $$
 select c.id,coalesce(nullif(trim(c.display_name),''),nullif(trim(concat_ws(' ',c.first_name,c.last_name)),''),'Unnamed child')
 from public.people c
 where c.created_by_user_id=auth.uid() and c.linked_user_id is null and c.is_living is true
 and c.death_date is null and c.merged_into_person_id is null
 and exists (
   select from public.family_relationships r join public.people me on me.id=r.person_id
   where r.related_person_id=c.id and r.created_by_user_id=auth.uid()
     and r.relationship_type in ('daughter','son','child')
     and me.created_by_user_id=auth.uid() and me.linked_user_id=auth.uid()
     and me.merged_into_person_id is null
 )
$$;
revoke all on function private.sim_children() from public,anon,authenticated;

create function public.sim_family_choices() returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',person,'name',label) order by label,person),'[]'::jsonb)
 from private.sim_children() c where public.is_legacy_link_admin(auth.uid()) is true
 and not exists(select from private.sim_trailblazers t where t.id=c.person)
$$;
revoke all on function public.sim_family_choices() from public,anon;
grant execute on function public.sim_family_choices() to authenticated;

CREATE OR REPLACE FUNCTION private.sim_limits(tid uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 select case when exists(select from private.sim_trailblazers t where t.id=tid and t.family_save
   and (t.owner_id is distinct from auth.uid() or not exists(select from private.sim_children() where person=tid)
      or not exists(select from private.sim_child_controls where trail_id=tid)))
 then '{"paused":true,"petopia":false,"trailhead":false,"quiet":false,"archived":true,"revision":0,"zone":"UTC"}'::jsonb
 else (select jsonb_build_object('paused',c.paused,'petopia',c.petopia,'trailhead',c.trailhead,
   'start',to_char(c.quiet_start,'HH24:MI'),'end',to_char(c.quiet_end,'HH24:MI'),'zone',c.zone,
   'quiet',private.sim_quiet_at((now() at time zone c.zone)::time,c.quiet_start,c.quiet_end),
   'archived',c.archived,'revision',c.revision)
 from private.sim_child_controls c where c.trail_id=tid) end
$function$
;

CREATE OR REPLACE FUNCTION public.sim_dashboard(op text DEFAULT 'list'::text, device uuid DEFAULT NULL::uuid, trail uuid DEFAULT NULL::uuid, val text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
   elsif op='assign' then
     if not exists(select from private.sim_trailblazers t where t.owner_id=uid and t.id=trail and not t.family_save) then
       if val is distinct from 'guardian' or not exists(select from private.sim_children() c where c.person=trail)
         then raise insufficient_privilege; end if;
       if not exists(select from private.sim_trailblazers t where t.id=trail and t.owner_id=uid and t.family_save) then
         -- Keep the compatibility label opaque. Display names always come from the tree.
         insert into private.sim_trailblazers(id,owner_id,nickname,family_save)
           values(trail,uid,'Child-'||left(replace(trail::text,'-',''),18),true);
         insert into private.sim_child_controls(trail_id,petopia,trailhead) values(trail,true,false);
       end if;
       if not exists(select from private.sim_child_controls c where c.trail_id=trail and not c.archived)
          then raise insufficient_privilege; end if;
     end if;
     select nickname into strict nick from private.sim_trailblazers where owner_id=uid and id=trail;
     update private.sim_devices set trail_id=trail,last_sync=case when trail_id=trail then last_sync end
        where owner_id=uid and device_id=device;
     update private.dh_simulator set player=nick,session_id=case when d.trail_id=trail then session_id else gen_random_uuid() end where operator_id=uid;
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
   select jsonb_agg(jsonb_build_object('id',t.id,'family',t.family_save,'unavailable',t.family_save and c.person is null,'name',case when t.family_save then coalesce(c.label,'Unavailable family member') else t.nickname end,'pet',p.name,'petId',p.pet_id,'cat',p.cat,'fed',p.fed,
     'found',exists(select from private.sim_stamps x where x.trail_id=t.id)) order by t.created_at,t.nickname)
   from private.sim_trailblazers t left join private.sim_children() c on c.person=t.id and t.family_save left join private.sim_pets p on p.trail_id=t.id where t.owner_id=uid
 ),'[]'::jsonb));
end $function$
;

CREATE OR REPLACE FUNCTION public.sim_parent(op text DEFAULT 'list'::text, trail uuid DEFAULT NULL::uuid, settings jsonb DEFAULT NULL::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 uid uuid:=auth.uid(); target uuid:=trail; current_rev int; nick text:=trim(settings->>'nickname');
 z text:=coalesce(settings->>'zone','UTC'); qs time; qe time; result jsonb;
begin
 if uid is null then raise insufficient_privilege; end if;
 if op is distinct from 'list' then
   if public.is_legacy_link_admin(uid) is not true then raise insufficient_privilege; end if;
   perform 1 from private.dh_simulator where operator_id=uid for update;
   if not found then raise insufficient_privilege; end if;
   if op='create' then raise invalid_parameter_value;
   else
     perform 1 from private.sim_trailblazers where owner_id=uid and id=target for update;
     if not found then raise insufficient_privilege; end if;
   end if;
   select revision into current_rev from private.sim_child_controls where trail_id=target for update;
   if coalesce(current_rev,0) is distinct from (settings->>'revision')::int then raise exception 'Stale controls' using errcode='40001'; end if;
   if exists(select from private.sim_trailblazers where id=target and family_save) then
     if op='unmanage' or not exists(select from private.sim_children() where person=target)
       then raise insufficient_privilege; end if;
     select nickname into strict nick from private.sim_trailblazers where id=target;
   end if;
   if op='save' then
     if nick is null or nick !~ '^[A-Za-z0-9 ._-]{1,24}$' then raise invalid_parameter_value; end if;
     if jsonb_typeof(settings->'paused') is distinct from 'boolean'
       or jsonb_typeof(settings->'petopia') is distinct from 'boolean'
       or jsonb_typeof(settings->'trailhead') is distinct from 'boolean'
       or not exists(select from pg_timezone_names where name=z) then raise invalid_parameter_value; end if;
     qs:=(settings->>'start')::time; qe:=(settings->>'end')::time;
     if qs>=time '24:00' or qe>=time '24:00' then raise invalid_parameter_value; end if;
     insert into private.sim_child_controls as c(trail_id,paused,petopia,trailhead,quiet_start,quiet_end,zone)
       values(target,(settings->>'paused')::boolean,(settings->>'petopia')::boolean,
         (settings->>'trailhead')::boolean,qs,qe,z)
       on conflict(trail_id) do update set paused=excluded.paused,petopia=excluded.petopia,
       trailhead=excluded.trailhead,quiet_start=qs,quiet_end=qe,zone=z,revision=c.revision+1;
     if exists(select from private.sim_child_controls where trail_id=target and archived) then raise invalid_parameter_value; end if;
     update private.sim_trailblazers set nickname=nick where id=target and nickname<>nick;
     update private.dh_simulator u set player=nick from private.sim_devices d
       where u.device_id=d.device_id and u.operator_id=uid and u.claimant=uid and u.state='active'
         and d.trail_id=target and u.player<>nick;
   elsif op in ('archive','restore') and current_rev is not null then
     if op='archive' and exists(select from private.sim_devices d join private.dh_simulator u using(device_id)
        where d.trail_id=target and u.state='active' and u.claimant=uid) then raise exception 'Assigned profile' using errcode='23503'; end if;
     update private.sim_child_controls set archived=(op='archive'),revision=revision+1 where trail_id=target;
   elsif op='unmanage' and current_rev is not null then
     delete from private.sim_child_controls where trail_id=target and not archived;
     if not found then raise invalid_parameter_value; end if;
   else raise invalid_parameter_value; end if;
 end if;
 select coalesce(jsonb_object_agg(t.id,private.sim_limits(t.id)),'{}'::jsonb) into result
    from private.sim_trailblazers t join private.sim_child_controls c on c.trail_id=t.id where t.owner_id=uid;
 return jsonb_build_object('controls',result,'dashboard',public.sim_dashboard());
end $function$
;

CREATE OR REPLACE FUNCTION public.dh_simulator_pair(op text, ticket uuid DEFAULT NULL::uuid, code text DEFAULT NULL::text, nickname text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := auth.uid();
  unit private.dh_simulator;
  phone boolean := op in ('claim','check','assign');
  invalid constant jsonb := '{"state":"invalid"}';
  digits text;
begin
  if uid is null or op is null then return invalid; end if;
  if phone then
    select * into unit from private.dh_simulator where session_id=ticket for update;
    if not found or unit.operator_id is distinct from uid then return invalid; end if;
  else
    if public.is_legacy_link_admin(uid) is not true then raise insufficient_privilege; end if;
    if op='status' then
      insert into private.dh_simulator(operator_id) values(uid) on conflict do nothing;
    end if;
    select * into unit from private.dh_simulator where operator_id=uid for update;
    if not found or (op<>'status' and ticket is distinct from unit.session_id) then return invalid; end if;
  end if;

  if (unit.state in ('pair','pending') and unit.expires<=clock_timestamp())
      or (unit.state in ('pending','active') and unit.claimant is null) then
    update private.dh_simulator set state='welcome',session_id=gen_random_uuid(),pin=null,
      expires=null,claimant=null,player=null,match_code=null where operator_id=unit.operator_id returning * into unit;
    if phone or op<>'status' then return invalid; end if;
  end if;

  if op='start' and unit.state in ('welcome','pair') then
    -- Generate eight digits from database randomness, preserving leading zeros.
    select string_agg((get_byte(extensions.gen_random_bytes(1),0)%10)::text,'')
      into digits from generate_series(1,8);
    update private.dh_simulator set state='pair',session_id=gen_random_uuid(),pin=digits,
      expires=clock_timestamp()+interval '10 minutes',attempts=0 where operator_id=uid returning * into unit;
  elsif op='claim' and unit.state='pair' then
    if code is distinct from unit.pin then
      update private.dh_simulator set attempts=attempts+1,
        expires=case when attempts>=4 then clock_timestamp() else expires end
        where operator_id=unit.operator_id;
      return invalid;
    end if;
    -- A phone claim can only resume the account's existing assignment.
    select t.nickname into nickname from private.sim_devices d
      join private.sim_trailblazers t on t.owner_id=d.owner_id and t.id=d.trail_id
      where d.device_id=unit.device_id and d.owner_id=uid and d.state='active';
    if not found then
      if exists(select from private.sim_trailblazers where owner_id=uid and id<>uid)
         and not exists(select from private.sim_trailblazers where owner_id=uid and id=uid)
      then return invalid; end if;
      select coalesce((select t.nickname from private.sim_trailblazers t where t.id=uid and t.owner_id=uid),'My account') into nickname;
    end if;
    update private.dh_simulator set state='pending',pin=null,claimant=uid,player=trim(nickname),
      match_code=upper(left(gen_random_uuid()::text,6)) where operator_id=unit.operator_id returning * into unit;
  elsif op='approve' and unit.claimant=uid and unit.state='pending' and code=unit.match_code then
    update private.dh_simulator set state='active',expires=null,match_code=null where operator_id=uid returning * into unit;
  elsif op='assign' then return invalid;
  elsif op in ('unlink','reset') or (op='cancel' and unit.state in ('pair','pending')) then
    update private.dh_simulator set state='welcome',session_id=gen_random_uuid(),pin=null,expires=null,
      attempts=0,claimant=null,player=null,match_code=null where operator_id=uid returning * into unit;
  elsif op not in ('status','check') then return invalid;
  end if;
  if phone and unit.claimant is distinct from uid then return invalid; end if;
  return jsonb_build_object('state',unit.state,'ticket',unit.session_id,'serial','SIM-'||upper(left(unit.device_id::text,8)),
    'pin',case when not phone then unit.pin end,'expires',unit.expires,'player',case when unit.player is null then null else coalesce(
      (select coalesce(c.label,'Unavailable family member') from private.sim_devices d
       join private.sim_trailblazers t on t.id=d.trail_id and t.family_save
       left join private.sim_children() c on c.person=t.id where d.device_id=unit.device_id and d.owner_id=uid),unit.player) end,'match',unit.match_code);
end $function$
;

