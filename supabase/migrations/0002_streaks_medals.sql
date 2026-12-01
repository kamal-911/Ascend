-- Ascend: Phase 2 — streaks, freezes, medals, achievements, level unlocks.
-- Run once in the Supabase SQL editor, after 0001_init.sql.

-- =========================================================================
-- Tables
-- =========================================================================

-- Per-day result for each streak category. Private: it could reveal excused days.
-- Status values: 'met', 'miss', 'pause' (excused prayers), 'rest' (Sunday gym).
create table public.day_flags (
  user_id   uuid not null references auth.users(id) on delete cascade,
  day       date not null,
  salah     text not null,
  deep_work text not null,
  sleep     text not null,
  gym       text not null,
  diet      text not null,
  perfect   text not null,
  primary key (user_id, day)
);

-- Freeze wallet: shared by all streaks, at most 3 held.
create table public.freeze_wallet (
  user_id      uuid primary key references auth.users(id) on delete cascade,
  available    integer not null default 0 check (available between 0 and 3),
  earned_total integer not null default 0
);

create table public.freeze_uses (
  user_id  uuid not null references auth.users(id) on delete cascade,
  day      date not null,
  category text not null check (category in ('salah', 'deep_work', 'sleep', 'gym', 'diet', 'perfect')),
  used_at  timestamptz not null default now(),
  primary key (user_id, day, category)
);

-- Streak bookkeeping (private). run_start = first day of the current run.
create table public.streak_state (
  user_id   uuid not null references auth.users(id) on delete cascade,
  category  text not null,
  current   integer not null default 0,
  best      integer not null default 0,
  run_start date,
  f7_run    date,   -- run that already earned its 7-day freeze
  f14_run   date,   -- run that already earned its 14-day freeze
  primary key (user_id, category)
);

-- Medals: public to teammates. tier 1..6 for streak medals, 1..3 for milestones.
create table public.medals (
  user_id     uuid not null references auth.users(id) on delete cascade,
  key         text not null,
  tier        integer not null check (tier between 1 and 6),
  value       integer not null default 0,
  earned_at   timestamptz not null default now(),
  upgraded_at timestamptz not null default now(),
  pinned      boolean not null default false,
  primary key (user_id, key)
);

-- Level unlocks on the profile.
alter table public.profiles
  add column accent text check (accent in ('indigo', 'emerald', 'rose', 'amber', 'sky', 'violet', 'orange', 'teal')),
  add column show_frame boolean not null default false,
  add column custom_title_key text;

-- =========================================================================
-- Helpers
-- =========================================================================

create or replace function private.xp(uid uuid)
returns integer language sql stable security definer set search_path = '' as $$
  select coalesce(sum(total), 0)::integer from public.daily_scores where user_id = uid
$$;

-- Level n is the highest n (max 50) with 100 * n * (n - 1) <= xp.
create or replace function private.level(uid uuid)
returns integer language sql stable security definer set search_path = '' as $$
  select coalesce(max(n), 1) from generate_series(1, 50) n where 100 * n * (n - 1) <= private.xp(uid)
$$;

create or replace function private.user_day(uid uuid)
returns date language sql stable security definer set search_path = '' as $$
  select private.day_key(now(), private.user_tz(uid))
$$;

-- Walk back from today. Today counts only once met; 'pause', 'rest' and frozen days
-- keep the streak alive without adding to it; a 'miss' (or a day with nothing logged) ends it.
create or replace function private.streak(uid uuid, cat text, from_day date)
returns table (current integer, run_start date)
language plpgsql stable security definer set search_path = '' as $$
declare
  today date := private.user_day(uid);
  cnt integer := 0;
  rs date;
  st text;
  r record;
begin
  for r in
    select g::date as day,
           case cat when 'salah' then f.salah when 'deep_work' then f.deep_work when 'sleep' then f.sleep
                    when 'gym' then f.gym when 'diet' then f.diet else f.perfect end as status,
           fu.day is not null as frozen
      from generate_series(from_day::timestamp, (from_day - 800)::timestamp, interval '-1 day') g
      left join public.day_flags f on f.user_id = uid and f.day = g::date
      left join public.freeze_uses fu on fu.user_id = uid and fu.day = g::date and fu.category = cat
     order by g desc
  loop
    st := case
            when r.frozen then 'pause'
            when r.status is not null then r.status
            when cat = 'gym' and extract(dow from r.day) = 0 then 'rest'
            else 'miss' end;
    if st = 'met' then
      cnt := cnt + 1; rs := r.day;
    elsif st in ('pause', 'rest') then
      null;
    elsif r.day = today then
      null;  -- today isn't over yet
    else
      exit;
    end if;
  end loop;
  return query select cnt, rs;
end;
$$;

create or replace function private.tier_for(value integer, thresholds integer[])
returns integer language sql immutable as $$
  select count(*)::integer from unnest(thresholds) t where value >= t
$$;

create or replace function private.award(uid uuid, k text, t integer, v integer)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if t < 1 then return; end if;
  insert into public.medals (user_id, key, tier, value) values (uid, k, t, v)
  on conflict (user_id, key) do update
    set value = greatest(public.medals.value, excluded.value),
        upgraded_at = case when excluded.tier > public.medals.tier then now() else public.medals.upgraded_at end,
        tier = greatest(public.medals.tier, excluded.tier);
end;
$$;

-- Recompute streaks, freezes and medals for one user.
create or replace function private.recompute_progress(uid uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  cats text[] := array['salah', 'deep_work', 'sleep', 'gym', 'diet', 'perfect'];
  c text;
  s record;
  ss public.streak_state;
  new_best integer;
  gained integer := 0;
  v integer;
begin
  insert into public.freeze_wallet (user_id) values (uid) on conflict do nothing;

  foreach c in array cats loop
    select * into s from private.streak(uid, c, private.user_day(uid));
    insert into public.streak_state (user_id, category) values (uid, c) on conflict do nothing;
    select * into ss from public.streak_state where user_id = uid and category = c;
    new_best := greatest(ss.best, s.current);

    -- Freezes: one when a run reaches 7 days, another when it reaches 14.
    if s.current >= 7 and ss.f7_run is distinct from s.run_start then
      gained := gained + 1; ss.f7_run := s.run_start;
    end if;
    if s.current >= 14 and ss.f14_run is distinct from s.run_start then
      gained := gained + 1; ss.f14_run := s.run_start;
    end if;

    update public.streak_state
       set current = s.current, best = new_best, run_start = s.run_start,
           f7_run = ss.f7_run, f14_run = ss.f14_run
     where user_id = uid and category = c;

    perform private.award(uid, 'streak_' || c,
      private.tier_for(new_best, array[7, 14, 30, 60, 100, 365]), new_best);
  end loop;

  if gained > 0 then
    update public.freeze_wallet
       set available = least(3, available + gained), earned_total = earned_total + gained
     where user_id = uid;
  end if;

  -- Milestones.
  select count(*) into v from public.prayer_logs
   where user_id = uid and prayer = 'fajr' and status in ('on_time', 'jamaat');
  perform private.award(uid, 'fajr_warrior', private.tier_for(v, array[30, 100, 365]), v);

  select coalesce(sum(minutes), 0) / 60 into v from public.deep_work_sessions
   where user_id = uid and (source = 'manual' or ended_at is not null);
  perform private.award(uid, 'deep_diver', private.tier_for(v, array[100, 500, 1000]), v);

  select coalesce(max(m), 0) into v from (
    select sum(minutes) m from public.deep_work_sessions
     where user_id = uid and (source = 'manual' or ended_at is not null) group by day) x;
  perform private.award(uid, 'marathon_mind', private.tier_for(v, array[360, 480, 600]), v);
end;
$$;

-- Derive the day's streak flags from the logs, then refresh progress.
create or replace function private.flag_day()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  ok integer; excused integer; dw integer; target integer; salah text;
begin
  select count(*) filter (where status in ('on_time', 'jamaat', 'excused')),
         count(*) filter (where status = 'excused')
    into ok, excused
    from public.prayer_logs where user_id = new.user_id and day = new.day;
  salah := case when excused > 0 then 'pause' when ok = 5 then 'met' else 'miss' end;

  select coalesce(sum(minutes), 0) into dw from public.deep_work_sessions
   where user_id = new.user_id and day = new.day and (source = 'manual' or ended_at is not null);
  select coalesce(deep_work_target_min, 240) into target from public.settings where user_id = new.user_id;

  insert into public.day_flags as f (user_id, day, salah, deep_work, sleep, gym, diet, perfect)
  values (
    new.user_id, new.day, salah,
    case when dw >= coalesce(target, 240) then 'met' else 'miss' end,
    case when new.sleep_pts >= 20 then 'met' else 'miss' end,
    case when new.gym_pts > 0 then 'met' when extract(dow from new.day) = 0 then 'rest' else 'miss' end,
    case when new.diet_pts >= 25 then 'met' else 'miss' end,
    case when new.perfect then 'met' else 'miss' end)
  on conflict (user_id, day) do update set
    salah = excluded.salah, deep_work = excluded.deep_work, sleep = excluded.sleep,
    gym = excluded.gym, diet = excluded.diet, perfect = excluded.perfect;

  perform private.recompute_progress(new.user_id);
  return null;
end;
$$;

create trigger flag_day after insert or update on public.daily_scores
  for each row execute function private.flag_day();

-- Profile unlocks are checked against the user's level.
create or replace function private.profile_unlocks()
returns trigger language plpgsql security definer set search_path = '' as $$
declare lvl integer;
begin
  if new.accent is distinct from old.accent
     or new.show_frame is distinct from old.show_frame
     or new.custom_title_key is distinct from old.custom_title_key then
    lvl := private.level(new.id);
    if new.accent is not null and new.accent is distinct from old.accent and lvl < 5 then
      raise exception 'Accent colors unlock at level 5';
    end if;
    if new.show_frame and not old.show_frame and lvl < 10 then
      raise exception 'Profile frames unlock at level 10';
    end if;
    if new.custom_title_key is not null and new.custom_title_key is distinct from old.custom_title_key then
      if lvl < 25 then raise exception 'Custom titles unlock at level 25'; end if;
      if not exists (select 1 from public.medals where user_id = new.id and key = new.custom_title_key) then
        raise exception 'You can only use a medal you have earned as your title';
      end if;
    end if;
  end if;
  return new;
end;
$$;
create trigger profile_unlocks before update on public.profiles
  for each row execute function private.profile_unlocks();

-- At most 3 pinned medals.
create or replace function private.medal_pins()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.pinned and not old.pinned and
     (select count(*) from public.medals where user_id = new.user_id and pinned) >= 3 then
    raise exception 'You can pin up to 3 medals';
  end if;
  return new;
end;
$$;
create trigger medal_pins before update on public.medals
  for each row execute function private.medal_pins();

-- =========================================================================
-- RPCs
-- =========================================================================

-- Your streaks right now, plus whether yesterday's miss can still be saved with a freeze.
create or replace function public.my_streaks()
returns table (category text, current integer, best integer, yesterday text, rescue integer, freezes integer)
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  d date;
  c text;
  s record;
  y text;
  r record;
begin
  if uid is null then raise exception 'Not signed in'; end if;
  perform private.recompute_progress(uid);
  d := private.user_day(uid);
  foreach c in array array['salah', 'deep_work', 'sleep', 'gym', 'diet', 'perfect'] loop
    select * into s from private.streak(uid, c, d);
    select case when exists (select 1 from public.freeze_uses fu
                              where fu.user_id = uid and fu.day = d - 1 and fu.category = c) then 'frozen'
                else coalesce(
                  (select case c when 'salah' then f.salah when 'deep_work' then f.deep_work
                                 when 'sleep' then f.sleep when 'gym' then f.gym
                                 when 'diet' then f.diet else f.perfect end
                     from public.day_flags f where f.user_id = uid and f.day = d - 1),
                  case when c = 'gym' and extract(dow from d - 1) = 0 then 'rest' else 'miss' end)
           end into y;
    select * into r from private.streak(uid, c, d - 2);
    return query select c, s.current,
      (select st.best from public.streak_state st where st.user_id = uid and st.category = c),
      y,
      case when y = 'miss' then r.current else 0 end,
      (select w.available from public.freeze_wallet w where w.user_id = uid);
  end loop;
end;
$$;

-- Spend a freeze on yesterday for one streak.
create or replace function public.use_freeze(p_category text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  y date;
  st text;
begin
  if private.my_team() is null then raise exception 'Not in a team'; end if;
  if p_category not in ('salah', 'deep_work', 'sleep', 'gym', 'diet', 'perfect') then
    raise exception 'Unknown streak';
  end if;
  y := private.user_day(uid) - 1;
  if exists (select 1 from public.freeze_uses
              where user_id = uid and day = y and category = p_category) then
    raise exception 'Yesterday is already frozen for this streak';
  end if;
  select status into st from (
    select case p_category when 'salah' then f.salah when 'deep_work' then f.deep_work
                           when 'sleep' then f.sleep when 'gym' then f.gym
                           when 'diet' then f.diet when 'perfect' then f.perfect end as status
      from public.day_flags f where f.user_id = uid and f.day = y) x;
  if coalesce(st, 'miss') <> 'miss' or (p_category = 'gym' and extract(dow from y) = 0) then
    raise exception 'Yesterday does not need a freeze for this streak';
  end if;
  update public.freeze_wallet set available = available - 1
   where user_id = uid and available > 0;
  if not found then raise exception 'You have no freezes'; end if;
  insert into public.freeze_uses (user_id, day, category) values (uid, y, p_category);
  perform private.recompute_progress(uid);
end;
$$;

-- Leaderboard now also returns profile unlocks.
drop function public.leaderboard(date, date);
create or replace function public.leaderboard(p_from date, p_to date)
returns table (
  user_id uuid, username text, display_name text, avatar_url text,
  prayer integer, deep_work integer, sleep integer, gym integer, diet integer, weight integer,
  perfect_days integer, total integer, xp integer,
  accent text, show_frame boolean, custom_title_key text, custom_title_tier integer
) language sql stable security definer set search_path = '' as $$
  select p.id, p.username, p.display_name, p.avatar_url,
         coalesce(sum(ds.prayer_pts), 0)::int, coalesce(sum(ds.deep_work_pts), 0)::int,
         coalesce(sum(ds.sleep_pts), 0)::int, coalesce(sum(ds.gym_pts), 0)::int,
         coalesce(sum(ds.diet_pts), 0)::int, coalesce(sum(ds.weight_pts), 0)::int,
         coalesce(count(*) filter (where ds.perfect), 0)::int,
         coalesce(sum(ds.total), 0)::int,
         private.xp(p.id),
         p.accent, p.show_frame, p.custom_title_key,
         (select m.tier from public.medals m where m.user_id = p.id and m.key = p.custom_title_key)
    from public.profiles p
    left join public.daily_scores ds
      on ds.user_id = p.id and ds.day between p_from and p_to
   where p.team_id = private.my_team() and not p.disabled and p.onboarded
   group by p.id
   order by 12 desc, p.username
$$;

-- =========================================================================
-- Security
-- =========================================================================

alter table public.day_flags     enable row level security;
alter table public.freeze_wallet enable row level security;
alter table public.freeze_uses   enable row level security;
alter table public.streak_state  enable row level security;
alter table public.medals        enable row level security;

create policy own_read on public.day_flags     for select using (user_id = auth.uid());
create policy own_read on public.freeze_wallet for select using (user_id = auth.uid());
create policy own_read on public.freeze_uses   for select using (user_id = auth.uid());
create policy own_read on public.streak_state  for select using (user_id = auth.uid());

create policy medal_read on public.medals for select
  using (user_id = auth.uid()
         or user_id in (select id from public.profiles where team_id = private.my_team()));
create policy medal_pin on public.medals for update
  using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke insert, update, delete on public.medals from authenticated, anon;
grant update (pinned) on public.medals to authenticated;
revoke insert, update, delete on public.day_flags, public.freeze_wallet, public.freeze_uses, public.streak_state
  from authenticated, anon;

grant update (accent, show_frame, custom_title_key) on public.profiles to authenticated;

revoke all on all functions in schema private from public, anon, authenticated;
grant execute on function private.my_team(), private.is_admin(), private.can_edit_day(date),
  private.user_tz(uuid), private.day_key(timestamptz, text) to authenticated;
revoke execute on function public.my_streaks(), public.use_freeze(text), public.leaderboard(date, date)
  from public, anon;
grant execute on function public.my_streaks(), public.use_freeze(text), public.leaderboard(date, date)
  to authenticated;

-- =========================================================================
-- Backfill flags, streaks and medals for days already logged.
-- =========================================================================
-- Oldest day first, so each run keeps one start date and earns its freezes once.
do $$
declare r record;
begin
  for r in select user_id, day from public.daily_scores order by user_id, day loop
    update public.daily_scores set updated_at = updated_at where user_id = r.user_id and day = r.day;
  end loop;
end;
$$;
