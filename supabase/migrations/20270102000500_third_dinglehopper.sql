alter table private.dh_pilot drop constraint dh_pilot_serial_check,
 add constraint dh_pilot_serial_check check(serial in ('LL-DH-000001','LL-DH-000002','LL-DH-000003'));
CREATE OR REPLACE FUNCTION public.dh_pilot_phone(op text, t text DEFAULT ''::text, digits text DEFAULT ''::text, member_id uuid DEFAULT NULL::uuid, guardian boolean DEFAULT false, unit text DEFAULT 'LL-DH-000001'::text, other_name text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r private.dh_pilot;u uuid:=auth.uid();name_input text:=nullif(trim(other_name),'');target bytea;options jsonb;
begin
 if u is null then raise insufficient_privilege;end if;
 select * into r from private.dh_pilot where eligible=u and serial=unit for update;
 if not found then return '{"state":"unavailable"}';end if;
 if r.owner_id=u then
   return jsonb_build_object('state','active','serial',r.serial,'activated',r.activated,'backup',r.backed_up,
    'assigned',coalesce(r.managed_name,(select label from private.dh_children(u) where person=r.member),'Family member'));
 end if;
 if op='mine' then return '{"state":"ready"}';end if;
 if t is null or t!~'^[a-f0-9]{32}$' or (unit <> 'LL-DH-000003' and public.is_legacy_link_admin(u) is not true) then raise insufficient_privilege;end if;
 target:=extensions.digest(t,'sha256');
 if op='verify' then
   if digits is null or digits!~'^[0-9]{8}$' then raise invalid_parameter_value;end if;
   update private.dh_pilot set challenge=extensions.digest(t||digits,'sha256'),link_hash=target,expires=clock_timestamp()+interval '10 minutes',
    member=null,managed_name=null,match_code=null,verified_key=null,mismatch=false where serial=unit;
   return '{"state":"checking"}';
 end if;
 if r.link_hash is distinct from target or r.expires<=clock_timestamp() then return '{"state":"ready"}';end if;
 if op='cancel' then
   update private.dh_pilot set challenge=null,link_hash=null,expires=null,member=null,managed_name=null,match_code=null,verified_key=null,mismatch=false where serial=unit;
   return '{"state":"ready"}';
 end if;
 if r.mismatch then return '{"state":"wrong"}';end if;
 if r.verified_key is null then return '{"state":"checking"}';end if;
 -- Only the preselected account, after device PIN verification, may choose itself.
 if op='self' and unit='LL-DH-000003' and r.match_code is null then
   if member_id is not null or name_input is not null then raise invalid_parameter_value;end if;
   select left(coalesce(nullif(trim(first_name),''),'Me'),48) into name_input from public.profiles where id=u;
   update private.dh_pilot set member=null,managed_name=coalesce(name_input,'Me'),match_code=upper(left(gen_random_uuid()::text,6)) where serial=unit returning * into r;
 elsif op='assign' and r.match_code is null then
   perform pg_advisory_xact_lock(hashtextextended(u::text,12));
   if guardian is not true or (member_id is null)=(name_input is null) then raise insufficient_privilege;end if;
   if member_id is not null and not exists(select from private.dh_children(u) where person=member_id) then raise insufficient_privilege;end if;
   if name_input is not null and (length(name_input)>48 or name_input~'[[:cntrl:]]') then raise invalid_parameter_value;end if;
   if exists(select from private.dh_pilot d where d.serial<>unit and d.eligible=u and d.member=member_id and (d.owner_id is not null or d.expires>clock_timestamp())) then raise unique_violation;end if;
   update private.dh_pilot set member=member_id,managed_name=name_input,match_code=upper(left(gen_random_uuid()::text,6)) where serial=unit returning * into r;
 end if;
 if r.match_code is not null then
   return jsonb_build_object('state','pending','match',r.match_code,'assigned',coalesce(r.managed_name,(select label from private.dh_children(u) where person=r.member)));
 end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',person,'name',label,'linked',linked,'assigned',assigned)
    order by linked desc,label,person),'[]'::jsonb) into options from private.dh_children(u);
 return jsonb_build_object('state','choose','choices',options);
end $function$
;