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
 perform public.sim_dashboard('lost',unit);
 if public.sim_save_v4(a,ticket,kid,false,null)->>'status' is distinct from 'unlinked' then raise exception 'lost';end if;
 perform public.sim_dashboard('recover',unit);
 perform public.sim_dashboard('replace',unit);
 select device_id into strict unit from private.sim_devices where owner_id=a and state='active';
 link:=public.sim_pair_v2('status');ticket:=(link->>'ticket')::uuid;
 if public.sim_save_v4(a,ticket,kid,false,null)#>>'{pet,name}' is distinct from 'Pepper' then raise exception 'replacement';end if;
 perform public.sim_parent('save',kid,'{"revision":3,"paused":false,"petopia":false,"trailhead":false}');
 if public.sim_save_v4(a,ticket,kid,false,null)->>'status' is distinct from 'restricted' then raise exception 'Petopia disabled';end if;
 perform public.sim_parent('save',kid,'{"revision":4,"paused":false,"petopia":true,"trailhead":false}');
 update public.people set merged_into_person_id=independent where id=kid;
 if public.sim_save_v4(a,ticket,kid,false,null)->>'status' is distinct from 'restricted' then raise exception 'merged record';end if;
 update public.people set merged_into_person_id=null where id=kid;
 delete from public.family_relationships where related_person_id=kid;
 if public.sim_save_v4(a,ticket,kid,false,null)->>'status' is distinct from 'restricted' then raise exception 'removed relationship';end if;
 insert into public.family_relationships(created_by_user_id,person_id,related_person_id,relationship_type) values(a,me,kid,'child');
 if public.sim_save_v4(a,ticket,kid,false,null)#>>'{pet,name}' is distinct from 'Pepper' then raise exception 'relationship restored';end if;
 update public.people set linked_user_id=other_account where id=kid;
 if public.sim_save_v4(a,ticket,kid,false,null)->>'status' is distinct from 'restricted' then raise exception 'independent account';end if;
 perform public.sim_dashboard('assign',unit,home);
 link:=public.sim_pair_v2('status');
 if public.sim_save_v4(a,(link->>'ticket')::uuid,home,false,null)#>>'{pet,name}' is distinct from 'Fig'
 or exists(table original except table progress) or exists(table progress except table original) then raise exception 'parent save changed';end if;
 if (select count(*) from private.sim_trailblazers where owner_id=a)<>2 then raise exception 'duplicated';end if;
end $$;
select 'family assignment passed';
do $test$
declare tester uuid; a uuid; result jsonb; link jsonb; address text;
begin
 select user_id into strict a from public.admin_users where role='super_admin' limit 1;
 select id,email into strict tester,address from auth.users u where email_confirmed_at is not null and deleted_at is null and email is not null and not public.is_legacy_link_admin(id) and not exists(select from private.dh_simulator where operator_id=u.id) and not exists(select from private.petopia_invitations where account=u.id) limit 1;
 perform set_config('request.jwt.claim.sub',tester::text,true);
 if public.petopia_access() then raise exception 'uninvited'; end if;
 begin perform public.petopia_desktop(true);raise exception 'unguarded';exception when insufficient_privilege then null;end;
 begin perform public.petopia_invite(address,true);raise exception 'self grant';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',a::text,true);
 if not public.petopia_access() or public.petopia_invite(address,true)<>'allowed' then raise exception 'grant';end if;
 perform set_config('request.jwt.claim.sub',tester::text,true);
 if not public.petopia_access() or public.petopia_desktop()->>'state'<>'new' then raise exception 'access';end if;
 link:=public.petopia_desktop(true);
 if (link->>'trail')::uuid is distinct from tester then raise exception 'separate account'; end if; if link->>'state'<>'active' or link is distinct from public.petopia_desktop(true) or public.is_legacy_link_admin(tester) then raise exception 'link';end if;
 result:=public.sim_save_v4(tester,(link->>'ticket')::uuid,(link->>'trail')::uuid,false,null);
 if result->>'status' is distinct from 'empty' then raise exception 'read';end if;
 result:=public.sim_save_v4(tester,(link->>'ticket')::uuid,(link->>'trail')::uuid,false,'{"name":"Fig","cat":0,"fed":false,"traits":[0,4,3,5],"look":[1,1,1,1],"home":{"room":"slate","bed":"purple"},"homeRevision":0}'::jsonb);
 if result->>'status' is distinct from 'saved' or result#>>'{pet,home,room}' is distinct from 'slate' or public.sim_passports_v2()='{}'::jsonb then raise exception 'adoption %',result;end if;
 begin perform public.sim_save_v4(tester,(link->>'ticket')::uuid,(link->>'trail')::uuid,true,null);raise exception 'find';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',a::text,true);
 perform public.petopia_invite(address,false);
 perform set_config('request.jwt.claim.sub',tester::text,true);
 if public.petopia_access() then raise exception 'revocation';end if;
 begin perform public.sim_save_v4(tester,(link->>'ticket')::uuid,(link->>'trail')::uuid,false,null);raise exception 'revoked save';exception when insufficient_privilege then null;end;
end $test$;
select 'passed' as invitation_checks;
rollback;
