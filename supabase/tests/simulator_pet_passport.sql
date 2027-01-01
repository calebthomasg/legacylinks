-- Disposable adoption, reset, relink and device replacement. Never commit.
begin;
do $$
declare
 uid uuid; dev uuid; ticket uuid; orig uuid; trial uuid; nick text:='Pet '||left(gen_random_uuid()::text,8);
 r jsonb; initial jsonb; adopted jsonb; record_before jsonb; pet_key text;
begin
 select u.operator_id,u.device_id,u.session_id,d.trail_id into strict uid,dev,ticket,orig
 from private.dh_simulator u join private.sim_devices d using(device_id)
 join private.sim_pets p on p.trail_id=d.trail_id
 where u.state='active' and u.operator_id=u.claimant and d.state='active' limit 1;
 perform set_config('request.jwt.claim.sub',uid::text,true);
 initial:=public.sim_pet_records();
 assert not exists(select from jsonb_each(initial) e where e.value->>'number' !~ '^LL-PET-[0-9]{6,8}$' or e.value->>'adopted' is null);
 assert initial ? (public.sim_save_v2(uid,ticket,orig,false)->'pet'->>'id');
 perform public.sim_dashboard('add',dev,null,nick);
 select id into strict trial from private.sim_trailblazers where owner_id=uid and nickname=nick;
 perform public.sim_dashboard('assign',dev,trial);
 adopted:=public.sim_save_v2(uid,ticket,trial,false,'{"cat":2,"name":"Bean","fed":false}')->'pet';
 pet_key:=adopted->>'id';
 record_before:=public.sim_pet_records()->pet_key;
 assert record_before->>'number' ~ '^LL-PET-[0-9]{6,8}$';
 assert record_before->>'discovery' is null;
 assert record_before->>'adopted'=((statement_timestamp() at time zone 'America/Chicago')::date)::text;
 assert not exists(select from jsonb_each(initial) e where e.value->>'number'=record_before->>'number');
 assert record_before->>'origin'='adopted' and (record_before->>'recordedAt')::timestamptz is not null;
 assert public.sim_save_v2(uid,ticket,trial,false,'{"cat":3,"name":"Maple","fed":false}')->>'status'='conflict';
 assert public.sim_save_v2(uid,ticket,trial,false,adopted||jsonb_build_object('id',gen_random_uuid()))->>'status'='conflict';
 assert public.sim_save_v2(uid,ticket,trial,false,adopted||'{"fed":true}'::jsonb)->'pet'->>'fed'='true';
 begin update private.sim_pets set pet_id=gen_random_uuid() where trail_id=trial; raise exception 'id changed'; exception when check_violation then null; end;
 begin delete from private.sim_pets where trail_id=trial; raise exception 'deleted'; exception when check_violation then null; end;
 begin delete from private.sim_trailblazers where id=trial; raise exception 'profile deleted'; exception when check_violation then null; end;
 r:=public.sim_pair_v2('reset',ticket);
 assert r->>'state'='welcome';
 assert public.sim_save_v2(uid,ticket,trial,false,adopted)->>'status'='unlinked';
 assert public.sim_pet_records()->pet_key=record_before;
 r:=public.sim_pair_v2('start',(r->>'ticket')::uuid);
 ticket:=(r->>'ticket')::uuid;
 r:=public.sim_pair_v2('claim',ticket,r->>'pin',nick);
 r:=public.sim_pair_v2('approve',ticket,r->>'match');
 assert r->>'trail'=trial::text;
 perform public.sim_dashboard('replace',dev);
 ticket:=(public.sim_pair_v2('status')->>'ticket')::uuid;
 assert public.sim_save_v2(uid,ticket,trial,false)->'pet'=(adopted||'{"fed":true}'::jsonb);
 assert public.sim_pet_records()=initial||jsonb_build_object(pet_key,record_before);
 perform set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
 assert public.sim_pet_records()='{}'::jsonb;
end $$;
select 'passed' as passport;
rollback;
