-- Trainwreck: real friends, @handles and the live Daily Wreck board.
-- Paste all of this into Supabase → SQL Editor → New query, then press Run.

alter table public.profiles add column if not exists handle text;
alter table public.profiles add column if not exists friend_code text;
alter table public.profiles add column if not exists hide_global boolean not null default false;
create unique index if not exists profiles_handle_key on public.profiles (lower(handle));
create unique index if not exists profiles_friend_code_key on public.profiles (friend_code);

create or replace function public.new_friend_code() returns text language plpgsql set search_path = '' as $$
declare c text; alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
begin
  loop
    c := '';
    for i in 1..6 loop c := c || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1); end loop;
    exit when not exists (select 1 from public.profiles where friend_code = c);
  end loop;
  return c;
end $$;

create or replace function public.profile_defaults() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.friend_code is null then new.friend_code := public.new_friend_code(); end if;
  return new;
end $$;
drop trigger if exists profile_defaults on public.profiles;
create trigger profile_defaults before insert on public.profiles for each row execute function public.profile_defaults();
update public.profiles set friend_code = public.new_friend_code() where friend_code is null;

-- handles and friend codes only change through the functions below
revoke update on public.profiles from authenticated;
grant update (name, colour, xp, level, streak, best_endless, league, week_key, week_xp, save, updated_at, hide_global) on public.profiles to authenticated;
revoke insert on public.profiles from authenticated;
grant insert (id, name, colour, xp, level, streak, best_endless, league, week_key, week_xp, save, updated_at, hide_global) on public.profiles to authenticated;

create table if not exists public.friendships (
  a uuid not null references auth.users (id) on delete cascade,
  b uuid not null references auth.users (id) on delete cascade,
  requested_by uuid not null references auth.users (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  primary key (a, b),
  check (a < b)
);
create index if not exists friendships_b on public.friendships (b);
create table if not exists public.blocks (
  blocker uuid not null references auth.users (id) on delete cascade,
  blocked uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked)
);
alter table public.friendships enable row level security;
alter table public.blocks enable row level security;
drop policy if exists "see own friendships" on public.friendships;
create policy "see own friendships" on public.friendships for select to authenticated using ((select auth.uid()) in (a, b));
drop policy if exists "see own blocks" on public.blocks;
create policy "see own blocks" on public.blocks for select to authenticated using ((select auth.uid()) = blocker);
grant select on public.friendships, public.blocks to authenticated;

create or replace function public.my_social() returns table (handle text, friend_code text, hide_global boolean)
language sql stable security definer set search_path = '' as $$
  select p.handle, p.friend_code, p.hide_global from public.profiles p where p.id = (select auth.uid());
$$;

create or replace function public.set_handle(p_handle text) returns text
language plpgsql security definer set search_path = '' as $$
declare h text := lower(trim(both '@ ' from p_handle)); me uuid := auth.uid();
begin
  if me is null then return 'Log in first.'; end if;
  if h !~ '^[a-z0-9_]{3,16}$' then return 'Use 3 to 16 letters, numbers or _.'; end if;
  if h in ('admin', 'trainwreck', 'support', 'help', 'mod', 'moderator', 'staff', 'official') then return 'That one is reserved. Try another.'; end if;
  if exists (select 1 from public.profiles where lower(handle) = h and id <> me) then return 'Taken. Try another.'; end if;
  insert into public.profiles (id, handle) values (me, h) on conflict (id) do update set handle = excluded.handle;
  return 'ok';
end $$;

create or replace function public.add_friend(p_code text) returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); them uuid; q text := upper(trim(both '@ ' from p_code)); lo uuid; hi uuid; f record;
begin
  if me is null then return 'Log in first.'; end if;
  select id into them from public.profiles where friend_code = q or lower(handle) = lower(trim(both '@ ' from p_code)) limit 1;
  if them is null then return 'No one with that code. Check it and try again.'; end if;
  if them = me then return 'That''s your own code.'; end if;
  if exists (select 1 from public.blocks where (blocker = me and blocked = them) or (blocker = them and blocked = me)) then return 'You can''t add this player.'; end if;
  lo := least(me, them); hi := greatest(me, them);
  select * into f from public.friendships where a = lo and b = hi;
  if found then
    if f.status = 'accepted' then return 'already'; end if;
    if f.requested_by = them then update public.friendships set status = 'accepted' where a = lo and b = hi; return 'accepted'; end if;
    return 'pending';
  end if;
  if (select count(*) from public.friendships where (a = me or b = me)) >= 200 then return 'You''ve hit the friend limit.'; end if;
  insert into public.friendships (a, b, requested_by) values (lo, hi, me);
  return 'sent';
end $$;

create or replace function public.respond_friend(p_other uuid, p_accept boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if p_accept then
    update public.friendships set status = 'accepted' where a = least(me, p_other) and b = greatest(me, p_other) and requested_by = p_other;
  else
    delete from public.friendships where a = least(me, p_other) and b = greatest(me, p_other);
  end if;
  return 'ok';
end $$;

create or replace function public.remove_friend(p_other uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  delete from public.friendships where a = least(me, p_other) and b = greatest(me, p_other);
  return 'ok';
end $$;

create or replace function public.block_user(p_other uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  delete from public.friendships where a = least(me, p_other) and b = greatest(me, p_other);
  insert into public.blocks (blocker, blocked) values (me, p_other) on conflict do nothing;
  return 'ok';
end $$;

create or replace function public.friends_list(p_day text)
returns table (id uuid, handle text, name text, colour text, status text, streak integer, tries integer, rode boolean, rode_on integer, best_time real, best_held integer)
language sql stable security definer set search_path = '' as $$
  with me as (select auth.uid() as id),
  f as (
    select case when fr.a = me.id then fr.b else fr.a end as other,
           case when fr.status = 'accepted' then 'friend' when fr.requested_by = me.id then 'outgoing' else 'incoming' end as status
    from public.friendships fr, me where me.id in (fr.a, fr.b)
  ),
  d as (
    select r.user_id, r.held, coalesce(r.time_s, r.lock_s) as t, row_number() over (partition by r.user_id order by r.ts) as n
    from public.runs r join f on f.other = r.user_id where r.day = p_day and r.mode = 'daily'
  ),
  agg as (
    select user_id, least(count(*), 3)::int as tries, bool_or(held >= 11 and n <= 3) as rode,
           min(n) filter (where held >= 11 and n <= 3)::int as rode_on,
           min(t) filter (where held >= 11 and n <= 3) as best_time, max(held)::int as best_held
    from d group by user_id
  )
  select f.other, p.handle, p.name, p.colour, f.status, p.streak, coalesce(agg.tries, 0), coalesce(agg.rode, false), agg.rode_on, agg.best_time, agg.best_held
  from f join public.profiles p on p.id = f.other left join agg on agg.user_id = f.other
  order by f.status = 'incoming' desc, coalesce(agg.rode, false) desc, agg.best_time asc nulls last, p.handle;
$$;

create or replace function public.daily_board(p_day text, p_scope text)
returns table (id uuid, handle text, name text, colour text, tries integer, rode boolean, rode_on integer, best_lock real, best_held integer, you boolean)
language sql stable security definer set search_path = '' as $$
  with me as (select auth.uid() as id),
  circle as (
    select case when fr.a = me.id then fr.b else fr.a end as uid from public.friendships fr, me where fr.status = 'accepted' and me.id in (fr.a, fr.b)
    union select id from me where id is not null
  ),
  d as (
    select r.user_id, r.ts, r.held, coalesce(r.time_s, r.lock_s) as t, row_number() over (partition by r.user_id order by r.ts) as n
    from public.runs r where r.day = p_day and r.mode = 'daily'
  ),
  agg as (
    select user_id, least(count(*), 3)::int as tries, bool_or(held >= 11 and n <= 3) as rode,
           min(n) filter (where held >= 11 and n <= 3)::int as rode_on,
           min(t) filter (where held >= 11 and n <= 3) as best_lock, max(held)::int as best_held
    from d group by user_id
  )
  select a.user_id, p.handle, p.name, p.colour, a.tries, coalesce(a.rode, false), a.rode_on, a.best_lock, a.best_held, coalesce(a.user_id = (select id from me), false)
  from agg a join public.profiles p on p.id = a.user_id
  where (p_scope = 'friends' and a.user_id in (select uid from circle))
     or (p_scope <> 'friends' and (not p.hide_global or a.user_id = (select id from me)))
  order by coalesce(a.rode, false) desc, a.best_lock asc nulls last, a.best_held desc
  limit 200;
$$;

create or replace function public.daily_summary(p_day text)
returns table (played integer, rode integer, fastest real)
language sql stable security definer set search_path = '' as $$
  with d as (
    select r.user_id, r.held, coalesce(r.time_s, r.lock_s) as t, row_number() over (partition by r.user_id order by r.ts) as n
    from public.runs r where r.day = p_day and r.mode = 'daily'
  ), agg as (
    select user_id, bool_or(held >= 11 and n <= 3) as rode, min(t) filter (where held >= 11 and n <= 3) as best from d group by user_id
  )
  select count(*)::int, (count(*) filter (where rode))::int, min(best) from agg;
$$;

create or replace function public.league_table(p_league smallint, p_week text)
returns table (id uuid, name text, colour text, week_xp integer, streak integer)
language sql stable security definer set search_path = '' as $$
  select p.id, coalesce(p.handle, p.name), p.colour, p.week_xp, p.streak
  from public.profiles p
  where p.league = p_league and p.week_key = p_week and p.id <> (select auth.uid())
  order by p.week_xp desc limit 29;
$$;

revoke all on function public.my_social(), public.set_handle(text), public.add_friend(text), public.respond_friend(uuid, boolean), public.remove_friend(uuid), public.block_user(uuid), public.friends_list(text) from public, anon;
grant execute on function public.my_social(), public.set_handle(text), public.add_friend(text), public.respond_friend(uuid, boolean), public.remove_friend(uuid), public.block_user(uuid), public.friends_list(text) to authenticated;
revoke all on function public.daily_board(text, text), public.daily_summary(text) from public;
grant execute on function public.daily_board(text, text), public.daily_summary(text) to anon, authenticated;
revoke all on function public.new_friend_code(), public.profile_defaults() from public, anon, authenticated;
