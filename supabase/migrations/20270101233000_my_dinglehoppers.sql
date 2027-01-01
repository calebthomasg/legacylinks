-- Only the signed-in manager can read the device summary. Never expose the save or pairing credentials.
create or replace function public.my_dinglehoppers()
returns table(serial text, assigned text, activated timestamptz, backup timestamptz, pet text)
language plpgsql stable security definer set search_path = '' as $$
declare
  d record;
  uid uuid := auth.uid();
  raw_name bytea;
begin
  if uid is null then return; end if;
  for d in select h.serial,h.activated,h.backed_up,h.progress,
    coalesce(nullif(h.managed_name,''),c.label,'Family member') as label
    from private.dh_pilot h
    left join private.dh_children(uid) c on c.person=h.member
    where h.owner_id=uid and h.activated is not null order by h.serial
  loop
    serial:=d.serial; assigned:=d.label; activated:=d.activated; backup:=d.backed_up;
    pet:=null;
    -- StarterRecord v1 has a 24-byte null-terminated name at offset 14.
    if d.progress ~ '^01[0-9a-f]{84}$' then
      raw_name:=decode(substr(d.progress,29,48),'hex');
      begin
        pet:=nullif(convert_from(substr(raw_name,1,position(decode('00','hex') in raw_name)-1),'UTF8'),'');
      exception when character_not_in_repertoire or substring_error then pet:=null;
      end;
    end if;
    return next;
  end loop;
end;
$$;
revoke all on function public.my_dinglehoppers() from public,anon;
grant execute on function public.my_dinglehoppers() to authenticated;