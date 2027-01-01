-- Only for synthetic accounts in a disposable database.
insert into private.dh_pilot(serial,eligible) select 'LL-DH-000001',user_id from public.admin_users limit 1;
do $$
declare me uuid:=gen_random_uuid();kid uuid:=gen_random_uuid();a uuid:=(select eligible from private.dh_pilot); t text:=repeat('f',32); k text:=repeat('d',64); p text:='12345678'; r jsonb; m text; v text:='01'||repeat('ab',8)||'0000000001'||'466967'||repeat('00',21)||'0102030405';
begin
 perform set_config('request.jwt.claim.sub',(select id::text from auth.users where id<>a limit 1),true);
 if public.dh_pilot_phone('claim',t,p,kid,true)->>'state'<>'unavailable' then raise exception 'user scope';end if;
 perform set_config('request.jwt.claim.sub',a::text,true);
 insert into public.people(id,created_by_user_id,linked_user_id,first_name,is_living) values(me,a,a,'Me',true),(kid,a,null,'River',true);
 insert into public.family_relationships(created_by_user_id,person_id,related_person_id,relationship_type) values(a,me,kid,'child');
 begin perform public.dh_pilot_phone('claim',t,p,kid,false);raise exception 'guardian missing';exception when insufficient_privilege then null;end;
 begin perform public.dh_pilot_phone('claim',t,p,me,true);raise exception 'invalid relation';exception when insufficient_privilege then null;end;
 r:=public.dh_pilot_phone('claim',t,p,kid,true);m:=r->>'match';
 if m is null or public.dh_pilot_unit(k,t,p,'','')->>'match' is distinct from m then raise exception 'pending';end if;
 if public.dh_pilot_unit(k,t,'00000000',m,'')->>'state'<>'waiting' or public.dh_pilot_unit(k,t,p,'wrong','')->>'state'<>'waiting' then raise exception 'incorrect credentials';end if;
 update private.dh_pilot set expires=now();
 if public.dh_pilot_unit(k,t,p,m,'')->>'state'<>'waiting' then raise exception 'expired';end if;
 m:=public.dh_pilot_phone('claim',t,p,kid,true)->>'match';
 if public.dh_pilot_unit(k,t,p,m,'')->>'state'<>'active' or public.dh_pilot_unit(repeat('e',64),t,p,m,'')->>'state'<>'waiting' then raise exception 'ownership';end if;
 if public.dh_pilot_unit(k,'','','',v)->>'saved' is distinct from 'true' then raise exception 'save';end if;
 if public.dh_pilot_unit(k,'','','',replace(v,'ab','cc'))->>'state' is distinct from 'conflict' then raise exception 'replacement';end if;
 if public.dh_pilot_phone('mine')->>'assigned' is distinct from 'River' or public.dh_pilot_unit(k,'','','','')->>'progress' is distinct from v then raise exception 'restore';end if;
 insert into private.dh_pilot(serial,eligible) values('LL-DH-000002',a);
 begin perform public.dh_pilot_phone('claim',t,p,kid,true,'LL-DH-000002');raise exception 'reuse';exception when unique_violation then null;end;
end $$;
select 'pilot account and progress passed';
