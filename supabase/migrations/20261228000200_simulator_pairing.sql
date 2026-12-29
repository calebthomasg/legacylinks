-- One virtual device per administrator. No hardware tables, firmware, telemetry or pet data.
create table private.dh_simulator (
  operator_id uuid primary key references auth.users(id) on delete cascade,
  device_id uuid unique not null default gen_random_uuid(),
  session_id uuid unique not null default gen_random_uuid(),
  state text not null default 'welcome' check(state in ('welcome','pair','pending','active')),
  pin text,
  expires timestamptz,
  attempts int not null default 0,
  claimant uuid references auth.users(id) on delete set null,
  player text,
  match_code text
);
alter table private.dh_simulator enable row level security;
revoke all on private.dh_simulator from public, anon, authenticated;

create function public.dh_simulator_pair(op text, ticket uuid default null, code text default null, nickname text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  uid uuid := auth.uid();
  unit private.dh_simulator;
  phone boolean := op in ('claim','check','assign');
  invalid constant jsonb := '{"state":"invalid"}';
  digits text;
begin
  if uid is null or op is null then return invalid; end if;
  if phone then
    select * into unit from private.dh_simulator where session_id=ticket for update;
    if not found then return invalid; end if;
  else
    if public.is_legacy_link_admin(uid) is not true then raise insufficient_privilege; end if;
    if op='status' then
      insert into private.dh_simulator(operator_id) values(uid) on conflict do nothing;
    end if;
    select * into unit from private.dh_simulator where operator_id=uid for update;
    if not found or (op<>'status' and ticket is distinct from unit.session_id) then return invalid; end if;
  end if;

  if (unit.state in ('pair','pending') and unit.expires<=clock_timestamp())
      or (unit.state in ('pending','active') and unit.claimant is null) then
    update private.dh_simulator set state='welcome',session_id=gen_random_uuid(),pin=null,
      expires=null,claimant=null,player=null,match_code=null where operator_id=unit.operator_id returning * into unit;
    if phone or op<>'status' then return invalid; end if;
  end if;

  if op='start' and unit.state in ('welcome','pair') then
    -- Generate eight digits from database randomness, preserving leading zeros.
    select string_agg((get_byte(extensions.gen_random_bytes(1),0)%10)::text,'')
      into digits from generate_series(1,8);
    update private.dh_simulator set state='pair',session_id=gen_random_uuid(),pin=digits,
      expires=clock_timestamp()+interval '10 minutes',attempts=0 where operator_id=uid returning * into unit;
  elsif op='claim' and unit.state='pair' then
    if code is distinct from unit.pin then
      update private.dh_simulator set attempts=attempts+1,
        expires=case when attempts>=4 then clock_timestamp() else expires end
        where operator_id=unit.operator_id;
      return invalid;
    end if;
    if nickname is null or nickname !~ '^[A-Za-z0-9 ._-]{1,24}$' or trim(nickname)='' then return invalid; end if;
    update private.dh_simulator set state='pending',pin=null,claimant=uid,player=trim(nickname),
      match_code=upper(left(gen_random_uuid()::text,6)) where operator_id=unit.operator_id returning * into unit;
  elsif op='approve' and unit.state='pending' and code=unit.match_code then
    update private.dh_simulator set state='active',expires=null,match_code=null where operator_id=uid returning * into unit;
  elsif op='assign' and unit.state='active' and uid=unit.claimant and nickname ~ '^[A-Za-z0-9 ._-]{1,24}$' and trim(nickname)<>'' then
    update private.dh_simulator set player=trim(nickname) where operator_id=unit.operator_id returning * into unit;
  elsif op in ('unlink','reset') or (op='cancel' and unit.state in ('pair','pending')) then
    update private.dh_simulator set state='welcome',session_id=gen_random_uuid(),pin=null,expires=null,
      attempts=0,claimant=null,player=null,match_code=null where operator_id=uid returning * into unit;
  elsif op not in ('status','check') then return invalid;
  end if;
  if phone and unit.claimant is distinct from uid then return invalid; end if;
  return jsonb_build_object('state',unit.state,'ticket',unit.session_id,'serial','SIM-'||upper(left(unit.device_id::text,8)),
    'pin',case when not phone then unit.pin end,'expires',unit.expires,'player',unit.player,'match',unit.match_code);
end $$;
revoke all on function public.dh_simulator_pair(text,uuid,text,text) from public,anon;
grant execute on function public.dh_simulator_pair(text,uuid,text,text) to authenticated;
