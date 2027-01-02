-- Apply with the approved homepage release. Preview events never call this function.
create table public.homepage_daily_counts (
  day date not null,
  source text not null,
  action text not null,
  section text not null,
  total bigint not null default 1,
  primary key (day,source,action,section)
);
alter table public.homepage_daily_counts enable row level security;
revoke all on public.homepage_daily_counts from public, anon, authenticated;

create function public.count_homepage_action(p_event text,p_source text,p_block text)
returns void language sql security definer set search_path = '' as $$
  insert into public.homepage_daily_counts(day,source,action,section)
  select (now() at time zone 'America/Chicago')::date,p_source,p_event,p_block
  where (p_source in ('direct_or_unknown','internal','other')
    or p_source ~ '^(facebook|instagram|linkedin|email|messenger|sms|whatsapp)(_link)?$')
    and ((p_event = 'view' and p_block = 'page')
    or (p_event = 'signup_click' and p_block in ('header','hero','trailhead','family-chat','memories','say-hello')))
  on conflict(day,source,action,section) do update
    set total = homepage_daily_counts.total + 1;
$$;
revoke all on function public.count_homepage_action(text,text,text) from public, authenticated;
grant execute on function public.count_homepage_action(text,text,text) to anon;
