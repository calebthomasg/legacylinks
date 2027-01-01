-- Disposable Postgres only. Run after simulator_account_fixture and account migration.
do $$
declare
 a uuid:=auth.uid(); other_account uuid; me uuid:=gen_random_uuid(); kid uuid:=gen_random_uuid();
 sibling uuid:=gen_random_uuid(); independent uuid:=gen_random_uuid(); stranger uuid:=gen_random_uuid();
 unit uuid; home uuid; original_ticket uuid; link jsonb; ticket uuid; result jsonb; bad uuid;
begin
 select id into strict other_account from auth.users where id<>a limit 1;
 insert into public.people(id,created_by_user_id,linked_user_id,first_name,is_living)
 values(me,a,a,'Parent',true),(kid,a,null,'River',true),(sibling,a,null,'River',true),
 (independent,a,other_account,'Independent',true),(stranger,other_account,null,'River',true);
 insert into public.family_relationships(created_by_user_id,person_id,related_person_id,relationship_type)
 values(a,me,kid,'daughter'),(a,me,sibling,'sister'),(a,me,independent,'son'),(a,me,stranger,'child');
 select device_id,trail_id into strict unit,home from private.sim_devices where state='active' and owner_id=a;
 original_ticket:=(public.sim_pair_v2('status')->>'ticket')::uuid;
 if public.sim_family_choices() is distinct from jsonb_build_array(jsonb_build_object('id',kid,'name','River')) then raise exception 'choices';end if;
 foreach bad in array array[me,sibling,independent,stranger] loop
   begin perform public.sim_dashboard('assign',unit,bad,'guardian'); raise exception 'bad assignment'; exception when insufficient_privilege then null;end;
 end loop;
 begin perform public.sim_dashboard('assign',unit,kid);raise exception 'missing confirmation'; exception when insufficient_privilege then null;end;
 perform public.sim_dashboard('assign',unit,kid,'guardian');
 link:=public.sim_pair_v2('status');ticket:=(link->>'ticket')::uuid;
 if ticket=original_ticket or link->>'player' is distinct from 'River' or (link->>'trail')::uuid is distinct from kid or
 not (link->'controls' @> '{"petopia":true,"trailhead":false}') then raise exception 'managed link';end if;
 if public.sim_save_v4(a,original_ticket,home,false,null)->>'status' is distinct from 'unlinked' then raise exception 'stale parent';end if;
 if public.sim_save_v4(a,ticket,kid,false,null)->>'status' is distinct from 'empty' then raise exception 'inherited parent save';end if;
 result:=public.sim_save_v4(a,ticket,kid,true,'{"name":"Pepper","cat":1,"fed":false,"look":[0,0,0,0],"home":{"room":"peach","bed":"blue"},"homeRevision":0}');
 if result#>>'{pet,name}' is distinct from 'Pepper' or exists(select from private.sim_stamps where trail_id=kid) then raise exception 'child save'; end if;
 perform public.sim_parent('save',kid,'{"revision":1,"paused":true,"petopia":true,"trailhead":false}');
 if public.sim_save_v4(a,ticket,kid,false,null)->>'status' is distinct from 'restricted' then raise exception 'pause';end if;
 begin perform public.sim_parent('unmanage',kid,'{"revision":2}');raise exception 'unmanage';exception when insufficient_privilege then null;end;
 perform public.sim_parent('save',kid,'{"revision":2,"paused":false,"petopia":true,"trailhead":false}');
 perform public.sim_dashboard('assign',unit,home);
 perform public.sim_dashboard('assign',unit,kid,'guardian');
 update public.people set first_name='Renamed' where id=kid;
 link:=public.sim_pair_v2('status');ticket:=(link->>'ticket')::uuid;
 if link->>'player' is distinct from 'Renamed' or public.sim_save_v4(a,ticket,kid,false,null)#>>'{pet,name}' is distinct from 'Pepper' then raise exception 'reopen';end if;
 update public.people set linked_user_id=other_account where id=kid;
 if public.sim_save_v4(a,ticket,kid,false,null)->>'status' is distinct from 'restricted' then raise exception 'independent account';end if;
 perform public.sim_dashboard('assign',unit,home);
 link:=public.sim_pair_v2('status');
 if public.sim_save_v4(a,(link->>'ticket')::uuid,home,false,null)#>>'{pet,name}' is distinct from 'Fig'
 or exists(table original except table progress) or exists(table progress except table original) then raise exception 'parent save changed';end if;
 if (select count(*) from private.sim_trailblazers where owner_id=a)<>2 then raise exception 'duplicated';end if;
end $$;
select 'family assignment passed';
