begin;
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
 if link->>'state'<>'active' or link is distinct from public.petopia_desktop(true) or public.is_legacy_link_admin(tester) then raise exception 'link';end if;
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
