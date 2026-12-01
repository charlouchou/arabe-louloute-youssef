create table if not exists public.youssef_sessions (
  id text primary key,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  date date not null,
  prenom text,
  genre text,
  level int,
  turns jsonb not null default '[]'::jsonb,
  errors jsonb not null default '[]'::jsonb,
  words jsonb not null default '[]'::jsonb,
  ended boolean not null default false,
  bilan jsonb
);
create index if not exists youssef_sessions_date_idx on public.youssef_sessions (date);
alter table public.youssef_sessions enable row level security;

create table if not exists public.youssef_config (
  id text primary key,
  actu jsonb not null default '[]'::jsonb,
  actu_date date,
  known_words text not null default '',
  review_words text not null default '',
  updated_at timestamptz not null default now()
);
alter table public.youssef_config enable row level security;
insert into public.youssef_config (id) values ('main') on conflict (id) do nothing;
