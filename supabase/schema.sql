-- Trainwreck: accounts, cloud saves, runs and the league table.
-- Run once on a new Supabase project (SQL editor, or the migration tool).

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text,
  colour text,
  xp integer not null default 0,
  level smallint not null default 0,          -- the player's chosen experience level, not XP level
  streak integer not null default 0,
  best_endless integer not null default 0,
  league smallint not null default 0,         -- 0 Shellac … 5 Platinum
  week_key text,                              -- Monday's date of the current league week
  week_xp integer not null default 0,
  save jsonb not null default '{}'::jsonb,    -- the full device save, merged on every sign-in
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.runs (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  ts bigint not null,                         -- the device's timestamp, keeps uploads idempotent
  day text not null,
  mode text not null check (mode in ('daily', 'practice', 'endless', 'lesson')),
  seed bigint,
  lock_s real,
  held smallint,
  time_s real,
  grade text,
  score integer,
  mixes integer,
  try_no smallint,
  lesson_id integer,
  passed boolean,
  run jsonb,
  created_at timestamptz not null default now(),
  unique (user_id, ts)
);
create index if not exists runs_daily on public.runs (day, mode);

-- new Supabase projects don't grant table access to the API roles: without this every save fails
grant select, insert, update on public.profiles to authenticated;
grant select, insert, update on public.runs to authenticated;
grant usage, select on all sequences in schema public to authenticated;
revoke all on public.profiles from anon;
revoke all on public.runs from anon;

alter table public.profiles enable row level security;
alter table public.runs enable row level security;

-- you can only read and write your own save and runs
drop policy if exists "own profile" on public.profiles;
create policy "own profile" on public.profiles for all to authenticated
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
drop policy if exists "own runs" on public.runs;
create policy "own runs" on public.runs for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- what other players can see: name, colour and league numbers, never the save
create or replace function public.league_table(p_league smallint, p_week text)
returns table (id uuid, name text, colour text, week_xp integer, streak integer)
language sql stable security definer set search_path = '' as $$
  select p.id, p.name, p.colour, p.week_xp, p.streak
  from public.profiles p
  where p.league = p_league and p.week_key = p_week and p.id <> (select auth.uid())
  order by p.week_xp desc
  limit 29;
$$;
revoke all on function public.league_table(smallint, text) from public, anon;
grant execute on function public.league_table(smallint, text) to authenticated;

-- light sanity check so the league can't be topped with a typed-in number
create or replace function public.clamp_profile() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.week_xp > 5000 then new.week_xp := 5000; end if;
  if new.week_xp < 0 then new.week_xp := 0; end if;
  if new.league > 5 then new.league := 5; end if;
  if tg_op = 'UPDATE' and new.league > old.league + 1 then new.league := old.league + 1; end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists clamp_profile on public.profiles;
create trigger clamp_profile before insert or update on public.profiles
  for each row execute function public.clamp_profile();
