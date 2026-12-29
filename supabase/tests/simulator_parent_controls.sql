-- Transactional integration test against an active self-linked simulator.
begin;
do $$
declare a uuid; dev uuid; ticket uuid; orig uuid; child uuid; before_pet uuid; r jsonb;
 prefs jsonb:='{"nickname":"Demo Junior","paused":false,"petopia":true,"trailhead":false,"zone":"America/Chicago","revision":0}';
 sample jsonb:='{"name":"Mochi","cat":2,"fed":false}';
begin
 select s.operator_id,s.device_id,s.session_id,d.trail_id into strict a,dev,ticket,orig
 from private.dh_simulator s join private.sim_devices d using(device_id)
 where s.operator_id=s.claimant and s.state='active' and d.state='active' limit 1;
 select pet_id into before_pet from private.sim_pets where trail_id=orig;
 perform set_config('request.jwt.claim.sub',a::text,true);
 assert private.sim_quiet_at('23:00','21:00','07:00') and private.sim_quiet_at('06:59','21:00','07:00');
 assert not private.sim_quiet_at('07:00','21:00','07:00') and private.sim_quiet_at('13:00','13:00','17:00');
 r:=public.sim_parent('create',null,prefs);
 select id into strict child from private.sim_trailblazers where owner_id=a and nickname='Demo Junior';
 assert (r->'controls'->child::text->>'petopia')::boolean;
 perform public.sim_dashboard('assign',dev,child);
 r:=public.sim_pair_v2('status');
 assert (r->>'trail')::uuid=child and r->'controls'->>'trailhead'='false';
 r:=public.sim_save_v2(a,ticket,child,true,sample);
 assert r->>'status'='saved' and not exists(select from private.sim_stamps where trail_id=child);
 begin
   perform public.sim_parent('archive',child,'{"revision":1}');raise exception 'archived assigned child';
 exception when foreign_key_violation then null; end;
 prefs:=prefs||'{"revision":1,"nickname":"River","petopia":false,"trailhead":true}'::jsonb;
 perform public.sim_parent('save',child,prefs);
 assert public.sim_pair_v2('status')->>'player'='River';
 r:=public.sim_save_v2(a,ticket,child,true,sample||'{"fed":true}'::jsonb);
 assert r->>'status'='restricted' and r->>'found'='true' and not (r?'pet');
 assert exists(select from private.sim_pets where trail_id=child and not fed);
 begin perform public.sim_parent('save',child,prefs);raise exception 'stale update';
 exception when serialization_failure then null; end;
 perform public.sim_parent('save',child,prefs||'{"revision":2,"paused":true,"petopia":true}'::jsonb);
 assert public.sim_save_v2(a,ticket,child,false,sample)->>'status'='restricted';
 perform public.sim_parent('save',child,prefs||'{"revision":3,"start":"00:00","end":"23:59","zone":"UTC"}'::jsonb);
 assert (public.sim_pair_v2('status')->'controls'->>'quiet')::boolean=((now() at time zone 'UTC')::time<time '23:59');
 perform public.sim_dashboard('assign',dev,orig);
 perform public.sim_parent('archive',child,'{"revision":4}');
 begin perform public.sim_dashboard('assign',dev,child);raise exception 'assigned archived child';
 exception when raise_exception then if sqlerrm not like 'Restore this profile%' then raise; end if;end;
 perform public.sim_parent('restore',child,'{"revision":5}');
 assert exists(select from private.sim_pets where trail_id=child and name='Mochi');
 perform public.sim_parent('unmanage',child,'{"revision":6}');
 assert private.sim_limits(child) is null;
 assert before_pet is not distinct from (select pet_id from private.sim_pets where trail_id=orig);
 perform set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
 assert (public.sim_parent()->'controls')='{}'::jsonb;
 begin perform public.sim_parent('save',child,prefs);raise exception 'wrong owner';exception when insufficient_privilege then null;end;
end $$;
select 'passed' as parental_controls;
rollback;
