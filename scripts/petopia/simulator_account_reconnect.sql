-- Use only in disposable CI. Seed using simulator_account_fixture.sql before applying sim_account_ownership.
do $$
declare l jsonb; a uuid:=auth.uid(); t uuid; old_ticket uuid; res jsonb; other_id uuid;
begin
 if (select count(*) from original)<>1 then raise exception 'missing original'; end if;
 l:=public.sim_pair_v2('status'); t:=(l->>'trail')::uuid; old_ticket:=(l->>'ticket')::uuid;
 perform public.sim_pair_v2('unlink',old_ticket);
 l:=public.sim_pair_v2('status');
 l:=public.sim_pair_v2('start',(l->>'ticket')::uuid);
 select id into other_id from auth.users where id<>a limit 1;
 perform set_config('request.jwt.claim.sub',other_id::text,true);
 if public.sim_pair_v2('claim',(l->>'ticket')::uuid,l->>'pin','Scout')->>'state' is distinct from 'invalid' then raise exception 'foreign claim';end if;
 perform set_config('request.jwt.claim.sub',a::text,true);
 l:=public.sim_pair_v2('claim',(l->>'ticket')::uuid,l->>'pin','Changed');
 if l->>'player' is distinct from 'Scout' then raise exception 'name substituted'; end if;
 l:=public.sim_pair_v2('approve',(l->>'ticket')::uuid,l->>'match');
 if (l->>'trail')::uuid is distinct from t then raise exception 'switched'; end if;
 if public.sim_save_v4(a,old_ticket,t,false,null)->>'status' is distinct from 'unlinked' then raise exception 'stale ticket'; end if;
 perform public.sim_dashboard('replace',(select device_id from private.dh_simulator where operator_id=a));
 l:=public.sim_pair_v2('status');
 res:=public.sim_save_v4(a,(l->>'ticket')::uuid,t,false,null);
 if res#>>'{pet,name}' is distinct from 'Fig' or (select count(*) from private.sim_trailblazers where owner_id=a)<>1 or exists(table original except table progress) or exists(table progress except table original) then raise exception 'progress changed';end if;
 begin perform public.sim_dashboard('add',(select device_id from private.dh_simulator where operator_id=a),null,'New');raise exception 'nickname creation';exception when invalid_parameter_value then null;end;
end $$;
select 'preserved original progress' as reconnect;
