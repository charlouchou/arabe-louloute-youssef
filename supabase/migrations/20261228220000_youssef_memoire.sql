-- Avis laissés sur la page d'appel (sans compte), lus chaque matin par la tâche « Feedback Louloute ».
create table if not exists public.youssef_feedback (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  prenom text,
  cat text not null default 'autre',
  texte text not null,
  status text not null default 'new' check (status in ('new', 'a_valider', 'fait', 'non_retenu')),
  proposition text,
  reponse text,
  done_at timestamptz
);
-- Clé secrète de chaque appel : sans elle, impossible de réécouter.
create table if not exists public.youssef_cles (
  session_id text primary key,
  cle uuid not null,
  created_at timestamptz not null default now()
);
create table if not exists public.youssef_audio (
  session_id text not null references public.youssef_cles (session_id) on delete cascade,
  turn_id text not null,
  path text not null,
  created_at timestamptz not null default now(),
  primary key (session_id, turn_id)
);
create index if not exists youssef_audio_created_idx on public.youssef_audio (created_at);
alter table public.youssef_feedback enable row level security;
alter table public.youssef_cles enable row level security;
alter table public.youssef_audio enable row level security;
revoke all on public.youssef_feedback, public.youssef_cles, public.youssef_audio from anon, authenticated;
grant select, insert, update, delete on public.youssef_feedback, public.youssef_cles, public.youssef_audio to service_role;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('youssef-audio', 'youssef-audio', false, 450000, array['audio/webm', 'audio/mp4', 'audio/ogg'])
on conflict (id) do nothing;
