create function public.homepage_report(p_days integer default 30)
returns table(source text, action text, section text, total bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not coalesce(public.is_legacy_link_admin(auth.uid()),false) then
    raise exception 'Admin access required' using errcode='42501';
  end if;
  if p_days is null or p_days not in (1,7,30,90) then raise exception 'Invalid range'; end if;
  return query
    select c.source,c.action,c.section,sum(c.total)::bigint
    from public.homepage_daily_counts c
    where c.day >= (now() at time zone 'America/Chicago')::date - (p_days-1)
    group by c.source,c.action,c.section;
end;
$$;
revoke all on function public.homepage_report(integer) from public,anon;
grant execute on function public.homepage_report(integer) to authenticated;
