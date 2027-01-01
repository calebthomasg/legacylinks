-- One USB pilot. Separate from simulator data. Provision the eligible account privately.
create table private.dh_pilot (
 serial text primary key check(serial='LL-DH-000001'),
 eligible uuid not null references auth.users(id) on delete restrict,
 owner_id uuid references auth.users(id) on delete restrict,
 challenge bytea, link_hash bytea, expires timestamptz, match_code text,
 device_hash bytea, activated timestamptz, progress text, backed_up timestamptz,
 check(owner_id is null or owner_id=eligible),
 check((activated is null)=(owner_id is null))
);
alter table private.dh_pilot enable row level security;
revoke all on private.dh_pilot from public,anon,authenticated;
create function public.dh_pilot_phone(op text,t text default '',digits text default '')
returns jsonb language plpgsql security definer set search_path='' as $$
declare r private.dh_pilot;u uuid:=auth.uid();
begin
 if u is null then raise insufficient_privilege;end if;
 select * into r from private.dh_pilot where eligible=u for update;
 if not found then return '{"state":"unavailable"}';end if;
 if r.owner_id=u then
   return jsonb_build_object('state','active','serial',r.serial,'activated',r.activated,'backup',r.backed_up,'progress',r.progress);
 end if;
 if op='mine' then return '{"state":"ready"}';end if;
 if t is null or t!~'^[a-f0-9]{32}$' or public.is_legacy_link_admin(u) is not true then raise insufficient_privilege;end if;
 if op='claim' then
   if digits is null or digits!~'^[0-9]{8}$' then raise invalid_parameter_value;end if;
   update private.dh_pilot set challenge=extensions.digest(t||digits,'sha256'),
     link_hash=extensions.digest(t,'sha256'),expires=clock_timestamp()+interval '10 minutes',
     match_code=upper(left(gen_random_uuid()::text,6)) where serial=r.serial returning * into r;
 end if;
 if r.link_hash=extensions.digest(t,'sha256') and r.expires>clock_timestamp() then
   return jsonb_build_object('state','pending','match',r.match_code);
 end if;
 return '{"state":"ready"}';
end $$;
revoke all on function public.dh_pilot_phone(text,text,text) from public,anon;
grant execute on function public.dh_pilot_phone(text,text,text) to authenticated;
create function public.dh_pilot_unit(device_key text,ticket text,pin text,proof text,progress text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r private.dh_pilot; h bytea; waiting jsonb:='{"state":"waiting"}'; b bytea;
begin
 if device_key is null or device_key!~'^[a-f0-9]{64}$' then return waiting;end if;
 h:=extensions.digest(device_key,'sha256');
 select * into r from private.dh_pilot where device_hash=h and owner_id is not null;
 if found then
   if progress is null or progress='' then return jsonb_build_object('state','active','progress',r.progress);end if;
   if progress!~'^01[a-f0-9]{84}$' then raise invalid_parameter_value;end if;
   b:=decode(progress,'hex');
   if substring(progress,3,16)='0000000000000000' or get_byte(b,9)>3 or get_byte(b,10)>4 or get_byte(b,11)>5 or get_byte(b,12)>9 or get_byte(b,13)>1 or get_byte(b,14)=0 or get_byte(b,37)<>0 then raise invalid_parameter_value;end if;
   update private.dh_pilot set progress=dh_pilot_unit.progress,backed_up=clock_timestamp()
     where device_hash=h and (dh_pilot.progress is null or left(dh_pilot.progress,26)=left(dh_pilot_unit.progress,26));
   if not found then return '{"state":"conflict"}';end if;
   return '{"state":"active","saved":true}';
 end if;
 if ticket is null or ticket!~'^[a-f0-9]{32}$' or pin is null or pin!~'^[0-9]{8}$' then return waiting;end if;
 select * into r from private.dh_pilot where owner_id is null and expires>clock_timestamp()
   and challenge=extensions.digest(ticket||pin,'sha256') for update;
 if not found then return waiting;end if;
 if proof is null or proof='' then return jsonb_build_object('state','pending','match',r.match_code);end if;
 if proof is distinct from r.match_code then return waiting;end if;
 update private.dh_pilot set owner_id=eligible,device_hash=h,activated=clock_timestamp(),
    link_hash=null,challenge=null,match_code=null,expires=null where serial=r.serial;
 return '{"state":"active"}';
end $$;
revoke all on function public.dh_pilot_unit(text,text,text,text,text) from public,authenticated;
grant execute on function public.dh_pilot_unit(text,text,text,text,text) to anon;

insert into private.dh_pilot(serial,eligible) select 'LL-DH-000001',user_id from public.admin_users limit 1;
do $$
declare a uuid:=(select eligible from private.dh_pilot); t text:=repeat('f',32); k text:=repeat('d',64); p text:='12345678'; r jsonb; m text; v text:='01'||repeat('ab',8)||'0000000001'||'466967'||repeat('00',21)||'0102030405';
begin
 perform set_config('request.jwt.claim.sub',(select id::text from auth.users where id<>a limit 1),true);
 if public.dh_pilot_phone('claim',t,p)->>'state'<>'unavailable' then raise exception 'user scope';end if;
 perform set_config('request.jwt.claim.sub',a::text,true);
 r:=public.dh_pilot_phone('claim',t,p);m:=r->>'match';
 if m is null or public.dh_pilot_unit(k,t,p,'','')->>'match' is distinct from m then raise exception 'pending';end if;
 if public.dh_pilot_unit(k,t,'00000000',m,'')->>'state'<>'waiting' or public.dh_pilot_unit(k,t,p,'wrong','')->>'state'<>'waiting' then raise exception 'incorrect credentials';end if;
 update private.dh_pilot set expires=now();
 if public.dh_pilot_unit(k,t,p,m,'')->>'state'<>'waiting' then raise exception 'expired';end if;
 m:=public.dh_pilot_phone('claim',t,p)->>'match';
 if public.dh_pilot_unit(k,t,p,m,'')->>'state'<>'active' or public.dh_pilot_unit(repeat('e',64),t,p,m,'')->>'state'<>'waiting' then raise exception 'ownership';end if;
 if public.dh_pilot_unit(k,'','','',v)->>'saved' is distinct from 'true' then raise exception 'save';end if;
 if public.dh_pilot_unit(k,'','','',replace(v,'ab','cc'))->>'state' is distinct from 'conflict' then raise exception 'replacement';end if;
 if public.dh_pilot_phone('mine')->>'progress' is distinct from v or public.dh_pilot_unit(k,'','','','')->>'progress' is distinct from v then raise exception 'restore';end if;
end $$;
select 'pilot account and progress passed';