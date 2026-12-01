grant select, insert, update, delete on public.youssef_sessions, public.youssef_config, public.youssef_usage to service_role;
revoke all on public.youssef_sessions, public.youssef_config, public.youssef_usage from anon, authenticated;
