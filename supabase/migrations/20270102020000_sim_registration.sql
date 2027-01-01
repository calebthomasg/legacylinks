-- Fulfillment rehearsal only. No hardware, game, or role writes.
create table private.sim_registrations (
 id uuid primary key default gen_random_uuid(),
 serial bigint generated always as identity unique,
 label text not null check (length(label) between 1 and 40),
 registered_by uuid references auth.users(id) on delete set null,
 registered_at timestamptz not null default now(),
 state text not null default 'registered' check(state in ('registered','ready','pair','pending','active')),
 ticket uuid unique, expires timestamptz, pin_hash text, attempts smallint not null default 0,
 claimant uuid references auth.users(id) on delete set null,
 match_code text, owner_id uuid references auth.users(id) on delete set null,
 person_id uuid, activated_at timestamptz,
 check((state='active')=(activated_at is not null))
);
create unique index sim_registration_label on private.sim_registrations(lower(label));
create index sim_registration_owner on private.sim_registrations(owner_id);
alter table private.sim_registrations enable row level security;
revoke all on private.sim_registrations from public,anon,authenticated;

create function public.sim_registration(op text, unit uuid default null, token uuid default null,
 entry text default null, person uuid default null, guardian boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 uid uuid:=auth.uid(); staff boolean:=public.is_legacy_link_admin(auth.uid()) is true;
 r private.sim_registrations; digits text; phone boolean:=op in ('check','claim');
 result jsonb; answer jsonb:='{"state":"invalid"}'; choices jsonb;
begin
 if uid is null or op is null then raise insufficient_privilege; end if;
 if op in ('inventory','mine') then
   if op='inventory' and not staff then raise insufficient_privilege; end if;
   select coalesce(jsonb_agg(jsonb_build_object('id',d.id,'label',d.label,
      'serial','SIM-DH-'||to_char(d.serial,'FM000000000'),
      'state',case when d.state in ('pair','pending') and d.expires<=clock_timestamp() then 'expired' else d.state end,
      'registered',d.registered_at,'activated',d.activated_at,'operator',d.registered_by=uid,
      'assigned',case when op='mine' then case when d.person_id is null then 'Myself' else coalesce(c.label,'Unavailable family member') end end)
      order by d.serial desc),'[]'::jsonb) into result
    from private.sim_registrations d left join private.sim_children() c on op='mine' and c.person=d.person_id
    where op='inventory' or (d.owner_id=uid and d.state='active');
   return result;
 end if;
 if op='choices' then
   if not exists(select from private.sim_registrations where owner_id=uid and state='active') then raise insufficient_privilege; end if;
   return (select coalesce(jsonb_agg(jsonb_build_object('id',c.person,'name',c.label) order by c.label),'[]'::jsonb)
     from private.sim_children() c);
 end if;
 if op='register' then
   if not staff then raise insufficient_privilege; end if;
   if trim(entry) !~ '^[A-Za-z0-9 ._-]{1,40}$' or entry is null then raise invalid_parameter_value; end if;
   insert into private.sim_registrations(label,registered_by) values(trim(entry),uid) returning * into r;
 elsif phone then
   select * into r from private.sim_registrations where ticket=token for update;
   if not found then return '{"state":"unknown"}'; end if;
 elsif op='assign' then
   select * into r from private.sim_registrations where id=unit and owner_id=uid and state='active' for update;
   if not found then raise insufficient_privilege; end if;
 else
   if not staff then raise insufficient_privilege; end if;
   select * into r from private.sim_registrations where id=unit and registered_by=uid for update;
   if not found then raise insufficient_privilege; end if;
 end if;
 if r.state in ('pair','pending') and (r.expires<=clock_timestamp() or (r.state='pending' and r.claimant is null)) then
   update private.sim_registrations set state='ready',ticket=null,expires=null,pin_hash=null,
    claimant=null,match_code=null,person_id=null where id=r.id returning * into r;
   if phone or op='approve' then return '{"state":"expired"}';end if;
 end if;
 if op in ('assign','claim') and person is not null and
   (guardian is not true or not exists(select from private.sim_children() c where c.person=sim_registration.person))
   then raise insufficient_privilege; end if;
 if op='prepare' and r.state='registered' then
   update private.sim_registrations set state='ready' where id=r.id returning * into r;
 elsif op='start' and r.state in ('ready','pair') then
   select string_agg((get_byte(extensions.gen_random_bytes(1),0)%10)::text,'') into digits from generate_series(1,8);
   update private.sim_registrations set state='pair',ticket=gen_random_uuid(),expires=clock_timestamp()+interval '10 minutes',
     pin_hash=extensions.crypt(digits,extensions.gen_salt('bf',8)),attempts=0 where id=r.id returning * into r;
 elsif op='claim' and r.state='pair' then
   if entry is null or entry !~ '^[0-9]{8}$' or extensions.crypt(entry,r.pin_hash) is distinct from r.pin_hash then
     update private.sim_registrations set attempts=attempts+1,expires=case when attempts>=4 then clock_timestamp() else expires end where id=r.id;
     return answer;
   end if;
   update private.sim_registrations set claimant=uid,person_id=person,state='pending',pin_hash=null,
    match_code=upper(left(gen_random_uuid()::text,6)) where id=r.id returning * into r;
 elsif op='approve' and r.state='pending' and token=r.ticket and entry=r.match_code then
   update private.sim_registrations set owner_id=claimant,state='active',activated_at=clock_timestamp(),
    match_code=null,pin_hash=null,claimant=null where id=r.id returning * into r;
 elsif op='cancel' and r.state in ('pair','pending') and r.ticket=token then
   update private.sim_registrations set state='ready',ticket=null,expires=null,pin_hash=null,claimant=null,
    match_code=null,person_id=null where id=r.id returning * into r;
 elsif op='assign' then
   update private.sim_registrations set person_id=person where id=r.id returning * into r;
 elsif op not in ('check','status','register') then return answer;
 end if;
 if phone and ((r.state='pending' and r.claimant is distinct from uid) or
     (r.state='active' and (r.owner_id is distinct from uid or clock_timestamp()>r.expires))) then return answer;end if;
 result:=jsonb_build_object('id',r.id,'serial','SIM-DH-'||to_char(r.serial,'FM000000000'),'state',r.state,
   'expires',r.expires,'match',r.match_code);
 if op='check' and r.state='pair' then
   select coalesce(jsonb_agg(jsonb_build_object('id',c.person,'name',c.label) order by c.label),'[]'::jsonb)
     into choices from private.sim_children() c;
   result:=result||jsonb_build_object('choices',choices);
 end if;
 if not phone and op<>'assign' and r.state in ('pair','pending') then
   result:=result||jsonb_build_object('ticket',r.ticket,'pin',digits);
 end if;
 return result;
end $$;
revoke all on function public.sim_registration(text,uuid,uuid,text,uuid,boolean) from public,anon;
grant execute on function public.sim_registration(text,uuid,uuid,text,uuid,boolean) to authenticated;

