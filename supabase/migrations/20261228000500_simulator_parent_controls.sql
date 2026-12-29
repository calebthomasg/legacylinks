-- Simulator only. A managed nickname is owned by the same authenticated operator.
create table private.sim_child_controls (
  trail_id uuid primary key references private.sim_trailblazers(id) on delete cascade,
  paused boolean not null default false,
  petopia boolean not null default true,
  trailhead boolean not null default false,
  quiet_start time,
  quiet_end time,
  zone text not null default 'UTC',
  archived boolean not null default false,
  revision integer not null default 1,
  check ((quiet_start is null and quiet_end is null) or
         (quiet_start is not null and quiet_end is not null and quiet_start<>quiet_end))
);
alter table private.sim_child_controls enable row level security;
revoke all on private.sim_child_controls from public,anon,authenticated;

create function private.sim_quiet_at(moment time, starts time, ends time) returns boolean
language sql immutable set search_path='' as $$
  select case when starts is null then false when starts<ends then moment>=starts and moment<ends
    else moment>=starts or moment<ends end
$$;
create function private.sim_limits(tid uuid) returns jsonb
language sql stable set search_path='' as $$
 select jsonb_build_object('paused',c.paused,'petopia',c.petopia,'trailhead',c.trailhead,
   'start',to_char(c.quiet_start,'HH24:MI'),'end',to_char(c.quiet_end,'HH24:MI'),'zone',c.zone,
   'quiet',private.sim_quiet_at((now() at time zone c.zone)::time,c.quiet_start,c.quiet_end),
   'archived',c.archived,'revision',c.revision)
 from private.sim_child_controls c where c.trail_id=tid
$$;
revoke all on function private.sim_quiet_at(time,time,time),private.sim_limits(uuid) from public,anon,authenticated;

-- Guard the common assignment boundary, including older pairing clients.
create function private.sim_check_assignment() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.state='active' and exists(select from private.sim_child_controls c where c.trail_id=new.trail_id and c.archived)
 then raise exception 'Restore this profile before assigning it'; end if;
 return new;
end $$;
revoke all on function private.sim_check_assignment() from public,anon,authenticated;
create trigger sim_check_assignment before insert or update of trail_id,state on private.sim_devices
 for each row execute function private.sim_check_assignment();

create function public.sim_parent(op text default 'list',trail uuid default null,settings jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 uid uuid:=auth.uid(); target uuid:=trail; current_rev int; nick text:=trim(settings->>'nickname');
 z text:=coalesce(settings->>'zone','UTC'); qs time; qe time; result jsonb;
begin
 if uid is null then raise insufficient_privilege; end if;
 if op is distinct from 'list' then
   if public.is_legacy_link_admin(uid) is not true then raise insufficient_privilege; end if;
   perform 1 from private.dh_simulator where operator_id=uid for update;
   if not found then raise insufficient_privilege; end if;
   if op='create' then
     if (select count(*) from private.sim_trailblazers where owner_id=uid)>=20 then raise exception 'Profile limit reached'; end if;
     insert into private.sim_trailblazers(owner_id,nickname) values(uid,nick) returning id into target;
   else
     perform 1 from private.sim_trailblazers where owner_id=uid and id=target for update;
     if not found then raise insufficient_privilege; end if;
   end if;
   select revision into current_rev from private.sim_child_controls where trail_id=target for update;
   if coalesce(current_rev,0) is distinct from (settings->>'revision')::int then raise exception 'Stale controls' using errcode='40001'; end if;
   if op in ('create','save') then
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
end $$;
revoke all on function public.sim_parent(text,uuid,jsonb) from public,anon;
grant execute on function public.sim_parent(text,uuid,jsonb) to authenticated;

-- Keep older clients subject to the same write restrictions.
alter function public.sim_save_v2(uuid,uuid,uuid,boolean,jsonb) set schema private;
revoke all on function private.sim_save_v2(uuid,uuid,uuid,boolean,jsonb) from public,anon,authenticated;
create function public.sim_save_v2(expected_owner uuid,ticket uuid,trail uuid,discovered boolean,local_pet jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare limits jsonb; result jsonb;
begin
 if auth.uid() is null or expected_owner is distinct from auth.uid() then raise insufficient_privilege; end if;
 perform 1 from private.dh_simulator where operator_id=auth.uid() and claimant=auth.uid()
    and state='active' and session_id=ticket for update;
 if not found then return '{"status":"unlinked"}'::jsonb; end if;
 if not exists(select from private.sim_devices d join private.dh_simulator s using(device_id)
    where s.operator_id=auth.uid() and d.trail_id=trail and d.state='active') then return '{"status":"unlinked"}'::jsonb; end if;
 limits:=private.sim_limits(trail);
 if limits is null then return private.sim_save_v2(expected_owner,ticket,trail,discovered,local_pet); end if;
 if (limits->>'paused')::boolean or (limits->>'quiet')::boolean or (limits->>'archived')::boolean
    then return '{"status":"restricted"}'::jsonb; end if;
 result:=private.sim_save_v2(expected_owner,ticket,trail,discovered and (limits->>'trailhead')::boolean,
    case when (limits->>'petopia')::boolean then local_pet end);
 if not (limits->>'petopia')::boolean then result:=jsonb_build_object('status','restricted','found',result->'found'); end if;
 if not (limits->>'trailhead')::boolean then result:=result-'found'; end if;
 return result;
end $$;
revoke all on function public.sim_save_v2(uuid,uuid,uuid,boolean,jsonb) from public,anon;
grant execute on function public.sim_save_v2(uuid,uuid,uuid,boolean,jsonb) to authenticated;

create or replace function public.sim_pair_v2(op text,ticket uuid default null,code text default null,nickname text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb; d private.sim_devices;
begin
 result:=public.dh_simulator_pair(op,ticket,code,nickname);
 if result->>'state'='active' then
   select dev.* into d from private.sim_devices dev join private.dh_simulator s using(device_id)
     where s.session_id=(result->>'ticket')::uuid and s.operator_id=auth.uid() and s.claimant=auth.uid() and dev.owner_id=auth.uid();
   if found then result:=result||jsonb_build_object('trail',d.trail_id,'controls',private.sim_limits(d.trail_id),'lost',d.state='lost','legacy',(select legacy_cache from private.sim_trailblazers where id=d.trail_id)); end if;
 end if;
 return result;
end $$;
