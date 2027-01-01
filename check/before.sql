-- Disposable database only. Construct a pre-migration save through the legacy flow.
select set_config('request.jwt.claim.sub',(select user_id::text from public.admin_users limit 1),true);
do $$
declare l jsonb; res jsonb;
begin
 l:=public.sim_pair_v2('status');
 l:=public.sim_pair_v2('start',(l->>'ticket')::uuid);
 l:=public.sim_pair_v2('claim',(l->>'ticket')::uuid,l->>'pin','Scout');
 l:=public.sim_pair_v2('approve',(l->>'ticket')::uuid,l->>'match');
 res:=public.sim_save_v4(auth.uid(),(l->>'ticket')::uuid,(l->>'trail')::uuid,true,
 '{"name":"Fig","cat":0,"fed":true,"look":[8,1,2,12],"home":{"room":"blush","bed":"green"},"homeRevision":0}'::jsonb);
 if res->>'status' is distinct from 'saved' then raise exception 'fixture';end if;
 perform public.sim_pet_meters((l->>'ticket')::uuid,(l->>'trail')::uuid,(res#>>'{pet,id}')::uuid,gen_random_uuid(),125);
end $$;
create temporary view progress as select to_jsonb(p) pet,to_jsonb(e) engine,to_jsonb(o) ownership,to_jsonb(b) discovery,to_jsonb(w) walk
from private.sim_pets p join private.sim_pet_engine e using(pet_id) join private.sim_pet_ownership o using(pet_id,trail_id) join private.sim_stamps b using(trail_id) join private.sim_pet_walks w using(pet_id) where p.name='Fig';
create temporary table original as select * from progress;

