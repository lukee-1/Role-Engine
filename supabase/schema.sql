-- Run this once in the Supabase SQL editor.
-- Row-level security is on, so a signed-in person can only ever read and write their own rows.

create table if not exists profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  name        text default '',
  email       text default '',
  linkedin    text default '',
  github      text default '',
  eligibility text default '',
  resume      text default '',
  proof       text default '',
  voice       text default '',
  targets     text default '',
  updated_at  timestamptz default now()
);

create table if not exists runs (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  url        text default '',
  company    text default '',
  role       text default '',
  employer   text default '',
  status     text default 'running',
  jd         text default '',
  parsed     jsonb,
  research   jsonb,
  gate       jsonb,
  fit        jsonb,
  plan       text,
  people     jsonb,
  outreach   jsonb,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create index if not exists runs_user_created on runs (user_id, created_at desc);

alter table profiles enable row level security;
alter table runs     enable row level security;

create policy "own profile" on profiles
  for all using (auth.uid() = id) with check (auth.uid() = id);

create policy "own runs" on runs
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
