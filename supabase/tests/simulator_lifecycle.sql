-- Run inside a transaction on a linked preview fixture with a pet. No changes retained.
begin;
do $$
declare uid uuid; device uuid; old_ticket uuid; orig uuid; other uuid; figure uuid; r jsonb; before_pet jsonb;
begin
 select u.operator_id,u.device_id,u.session_id,d.trail_id,p.pet_id into strict uid,device,old_ticket,orig,figure
 from private.dh_simulator u join private.sim_devices d using(device_id) join private.sim_pets p on p.trail_id=d.trail_id
 where u.state='active' and u.operator_id=u.claimant and d.state='active' limit 1;
 perform set_config('request.jwt.claim.sub',uid::text,true);
 r:=public.sim_pair_v2('status');
 assert (r->>'trail')::uuid=orig;
 before_pet:=public.sim_save_v2(uid,old_ticket,orig,false)->'pet';
 assert (before_pet->>'id')::uuid=figure;
 perform public.sim_dashboard('rename',device,null,'Test unit');
 perform public.sim_dashboard('add',device,null,'Test '||left(gen_random_uuid()::text,7));
 select id into other from private.sim_trailblazers where owner_id=uid and id<>orig order by created_at desc limit 1;
 perform public.sim_dashboard('assign',device,other);
 assert public.sim_save_v2(uid,old_ticket,orig,true,before_pet)->>'status'='unlinked';
 assert public.sim_save_v2(uid,old_ticket,other,false)->>'status'='empty';
 r:=public.sim_save_v2(uid,old_ticket,other,true,'{"cat":1,"name":"Mochi","fed":false}');
 assert r->>'status'='saved' and r->>'found'='true';
 perform public.sim_save_v2(uid,old_ticket,other,true);
 assert (select count(*) from private.sim_stamps where trail_id=other)=1;
 perform public.sim_dashboard('assign',device,orig);
 assert public.sim_save_v2(uid,old_ticket,orig,false)->'pet'=before_pet;
 perform public.sim_dashboard('lost',device);
 assert public.sim_save_v2(uid,old_ticket,orig,false)->>'status'='unlinked';
 perform public.sim_dashboard('recover',device);
 assert public.sim_save_v2(uid,old_ticket,orig,false)->'pet'=before_pet;
 perform public.sim_dashboard('replace',device);
 assert public.sim_save_v2(uid,old_ticket,orig,false)->>'status'='unlinked';
 r:=public.sim_pair_v2('status');
 assert r->>'ticket'<>old_ticket::text and (r->>'trail')::uuid=orig;
 assert public.sim_save_v2(uid,(r->>'ticket')::uuid,orig,false)->'pet'=before_pet;
 assert exists(select from private.sim_devices where device_id=device and state='replaced');
 perform set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
 assert jsonb_array_length(public.sim_dashboard()->'devices')=0;
 begin
   perform public.sim_dashboard('assign',device,orig);
   raise exception 'foreign assignment accepted';
 exception when insufficient_privilege then null; end;
end $$;
select 'passed' as simulator_lifecycle;
rollback;
