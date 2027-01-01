-- Number only simulator pets. The existing UUID remains the private join key.
alter table private.sim_pet_ownership
 add column passport_no bigint generated always as identity (maxvalue 99999999 no cycle) unique;
revoke all on sequence private.sim_pet_ownership_passport_no_seq from public,anon,authenticated;
create or replace function public.sim_pet_records() returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_object_agg(o.pet_id,jsonb_build_object(
   'origin',o.origin,'recordedAt',o.recorded_at,'trail',o.trail_id,
   'number','LL-PET-'||lpad(o.passport_no::text,greatest(6,length(o.passport_no::text)),'0'),
   'adopted',(o.recorded_at at time zone 'America/Chicago')::date,
   'days',greatest(0,(statement_timestamp() at time zone 'America/Chicago')::date-(o.recorded_at at time zone 'America/Chicago')::date),
   'discovery',(select (s.synced_at at time zone 'America/Chicago')::date
     from private.sim_stamps s where s.trail_id=o.trail_id and s.box='lost-scout' and s.synced_at>=o.recorded_at)
  )), '{}'::jsonb)
 from private.sim_pet_ownership o
 where o.owner_id=auth.uid() and public.is_legacy_link_admin(auth.uid()) is true
$$;
revoke all on function public.sim_pet_records() from public,anon;
grant execute on function public.sim_pet_records() to authenticated;
