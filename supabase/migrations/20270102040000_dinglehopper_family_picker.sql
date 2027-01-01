-- Keep the physical device and its saves owned by the parent.
alter table private.dh_pilot add column managed_name text check(length(managed_name) between 1 and 48),
 add column verified_key bytea, add column mismatch boolean not null default false,
 add constraint one_wearer check(member is null or managed_name is null);
create function private.dh_children(parent_id uuid)
returns table(person uuid,label text,linked boolean,assigned boolean)
language sql stable set search_path='' as $$
 select c.id,coalesce(nullif(trim(f.display_name),''),nullif(trim(concat_ws(' ',f.first_name,f.last_name)),''),
 nullif(trim(c.display_name),''),nullif(trim(concat_ws(' ',c.first_name,c.last_name)),''),'Family member'),
 c.linked_user_id is not null, exists(select from private.dh_pilot d where d.owner_id=parent_id and d.member=c.id)
 from public.people c left join public.get_connected_family_profile_facts() f
 on f.account_id=c.linked_user_id and auth.uid()=parent_id
 where c.created_by_user_id=parent_id and c.is_living and c.death_date is null and c.merged_into_person_id is null
 and c.linked_user_id is distinct from parent_id
 and exists(select from public.family_relationships rel join public.people me on me.id=rel.person_id
 where rel.related_person_id=c.id and rel.created_by_user_id=parent_id and rel.relationship_type in ('child','daughter','son')
 and me.created_by_user_id=parent_id and me.linked_user_id=parent_id and me.merged_into_person_id is null)
$$;
revoke all on function private.dh_children(uuid) from public,anon,authenticated;

drop function public.dh_pilot_phone(text,text,text,uuid,boolean,text);
create function public.dh_pilot_phone(op text,t text default '',digits text default '',member_id uuid default null,guardian boolean default false,unit text default 'LL-DH-000001',other_name text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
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
 if t is null or t!~'^[a-f0-9]{32}$' or public.is_legacy_link_admin(u) is not true then raise insufficient_privilege;end if;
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
 if op='assign' and r.match_code is null then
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
end $$;
revoke all on function public.dh_pilot_phone(text,text,text,uuid,boolean,text,text) from public,anon;
grant execute on function public.dh_pilot_phone(text,text,text,uuid,boolean,text,text) to authenticated;
create or replace function public.dh_pilot_unit(device_key text,ticket text,pin text,proof text,progress text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r private.dh_pilot; h bytea; waiting jsonb:='{"state":"waiting"}'; b bytea;
begin
 if device_key is null or device_key!~'^[a-f0-9]{64}$' then return waiting;end if;
 h:=extensions.digest(device_key,'sha256');
 select * into r from private.dh_pilot where device_hash=h and owner_id is not null;
 if found then
   if progress is null or progress='' then return jsonb_build_object('state','active','progress',r.progress);end if;
   if progress!~'^01[a-f0-9]{84}$' then raise invalid_parameter_value;end if;
   b:=decode(progress,'hex');
   if substring(progress,3,16)='0000000000000000' or get_byte(b,9)>3 or get_byte(b,10)>4 or get_byte(b,11)>5 or get_byte(b,12)>9 or get_byte(b,13)>1 or get_byte(b,14)=0 or get_byte(b,37)<>0 then raise invalid_parameter_value;end if;
   update private.dh_pilot set progress=dh_pilot_unit.progress,backed_up=clock_timestamp()
     where device_hash=h and (dh_pilot.progress is null or left(dh_pilot.progress,26)=left(dh_pilot_unit.progress,26));
   if not found then return '{"state":"conflict"}';end if;
   return '{"state":"active","saved":true}';
 end if;
 if ticket is null or ticket!~'^[a-f0-9]{32}$' or pin is null or pin!~'^[0-9]{8}$' then return waiting;end if;

 select * into r from private.dh_pilot where owner_id is null and expires>clock_timestamp()
   and link_hash=extensions.digest(ticket,'sha256') for update;
 if not found or r.mismatch then return waiting;end if;
 if r.verified_key is not null and r.verified_key<>h then return waiting;end if;
 if r.challenge is distinct from extensions.digest(ticket||pin,'sha256') then
   if r.verified_key is null then update private.dh_pilot set mismatch=true where serial=r.serial;end if;
   return waiting;
 end if;
 if r.verified_key is null then
   update private.dh_pilot set verified_key=h where serial=r.serial;
   return waiting;
 end if;
 if r.match_code is null then return waiting;end if;
 if r.managed_name is null and not exists(select from private.dh_children(r.eligible) where person=r.member) then return waiting;end if;
 if proof is null or proof='' then return jsonb_build_object('state','pending','match',r.match_code);end if;
 if proof is distinct from r.match_code then return waiting;end if;
 update private.dh_pilot set owner_id=eligible,device_hash=h,activated=clock_timestamp(),
    verified_key=null,link_hash=null,challenge=null,match_code=null,expires=null where serial=r.serial;
 return '{"state":"active"}';
end $$;
revoke all on function public.dh_pilot_unit(text,text,text,text,text) from public,authenticated;
grant execute on function public.dh_pilot_unit(text,text,text,text,text) to anon;

