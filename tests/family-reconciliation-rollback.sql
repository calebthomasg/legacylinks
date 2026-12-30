-- Integration check: run only against a seeded test database. All fixture changes roll back.
do $$ declare a uuid;b uuid;pid uuid;other_person uuid;ids uuid[];actual uuid[];i int; begin
for i in 0..1 loop
select s.actor,s.other into a,b from (select requester_user_id actor,recipient_user_id other from public.family_connection_requests where status='accepted' union select recipient_user_id,requester_user_id from public.family_connection_requests where status='accepted') s where exists(select 1 from public.people p where p.created_by_user_id=s.actor and p.linked_user_id=s.actor and p.is_living is distinct from false and p.death_date is null) and exists(select 1 from public.profiles f where f.id=s.other) and (select count(*) from public.people p where p.created_by_user_id=s.actor and p.linked_user_id=s.other)=case when i=0 then 0 else 2 end limit 1;
if a is null then raise exception 'No fixture';end if;
select coalesce(array_agg(id order by id),'{}'::uuid[]) into ids from public.people where created_by_user_id=a and linked_user_id=b;
select id into other_person from public.people where created_by_user_id=b limit 1;
begin
insert into public.people(created_by_user_id,first_name,last_name,display_name,birth_date,is_living) values(a,'Fixture','Reconcile','Fixture Reconcile','1980-01-01',true) returning id into pid;
perform set_config('request.jwt.claim.sub',a::text,true);
execute 'set local role authenticated';
if not exists(select 1 from public.get_my_family_reconciliation_connections() where account_id=b) then raise exception 'not listed';end if;
begin perform public.reconcile_family_connection(b,pid,null);raise exception 'null expected accepted' using errcode='P0004';exception when sqlstate 'P0001' then null;end;
begin perform public.reconcile_family_connection(b,other_person,ids);raise exception 'foreign record accepted' using errcode='P0004';exception when sqlstate 'P0001' then null;end;
if public.reconcile_family_connection(b,pid,ids)<>pid then raise exception 'wrong result';end if;
select array_agg(id order by id) into actual from public.people where created_by_user_id=a and linked_user_id=b;
if actual is distinct from array[pid] then raise exception 'not consolidated'; end if;
if not exists(select 1 from public.people where id=pid and birth_date='1980-01-01') or (select count(*) from public.people where id=any(ids))<>cardinality(ids) then raise exception 'data lost';end if;
raise exception 'rollback' using errcode='P0005';
exception when sqlstate 'P0005' then null;end;
execute 'reset role';
if exists(select 1 from public.people where id=pid) then raise exception 'fixture remains';end if;
select coalesce(array_agg(id order by id),'{}'::uuid[]) into actual from public.people where created_by_user_id=a and linked_user_id=b;
if actual is distinct from ids then raise exception 'links changed';end if;
end loop;end $$;select 'authenticated no-link and duplicate-link cases passed; all changes rolled back' as test;