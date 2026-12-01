create table if not exists public.youssef_usage (
  day date not null,
  action text not null,
  n int not null default 0,
  primary key (day, action)
);
alter table public.youssef_usage enable row level security;

create or replace function public.youssef_bump(p_action text)
returns int
language sql
security invoker
set search_path = public
as $$
  insert into public.youssef_usage (day, action, n)
  values ((now() at time zone 'Europe/Paris')::date, p_action, 1)
  on conflict (day, action) do update set n = public.youssef_usage.n + 1
  returning n;
$$;
revoke all on function public.youssef_bump(text) from public, anon, authenticated;
grant execute on function public.youssef_bump(text) to service_role;
