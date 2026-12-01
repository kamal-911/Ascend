-- Ascend: Phase 1 schema
-- Run once in the Supabase SQL editor (or `supabase db push`).
-- Day model: a "day" runs 8:00 AM -> 8:00 AM in the user's own timezone.
-- A day is editable while it is today or yesterday; after that it is locked.

create extension if not exists pgcrypto;

create schema if not exists private;

-- =========================================================================
-- Tables
-- =========================================================================

create table public.teams (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 2 and 60),
  invite_code text not null unique default encode(gen_random_bytes(6), 'hex'),
  created_by  uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now()
);

create table public.profiles (
  id                uuid primary key references auth.users(id) on delete cascade,
  team_id           uuid references public.teams(id) on delete set null,
  username          text unique check (username ~ '^[a-z0-9_]{3,20}$'),
  display_name      text check (char_length(display_name) <= 40),
  bio               text check (char_length(bio) <= 200),
  avatar_url        text,
  gender            text check (gender in ('male', 'female')),
  role              text not null default 'member' check (role in ('member', 'admin')),
  is_platform_admin boolean not null default false,
  disabled          boolean not null default false,
  onboarded         boolean not null default false,
  created_at        timestamptz not null default now()
);

create table public.gyms (
  id         uuid primary key default gen_random_uuid(),
  team_id    uuid not null references public.teams(id) on delete cascade,
  name       text not null check (char_length(name) between 2 and 60),
  lat        double precision not null check (lat between -90 and 90),
  lng        double precision not null check (lng between -180 and 180),
  radius_m   integer not null default 150 check (radius_m between 50 and 1000),
  approved   boolean not null default false,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- Private per-user settings and targets (owner only).
create table public.settings (
  user_id              uuid primary key references auth.users(id) on delete cascade,
  timezone             text not null default 'Asia/Karachi',
  city                 text,
  lat                  double precision,
  lng                  double precision,
  prayer_method        text not null default 'Karachi',
  asr_school           text not null default 'Hanafi' check (asr_school in ('Hanafi', 'Shafi')),
  deep_work_target_min integer not null default 240 check (deep_work_target_min between 15 and 960),
  wind_down_at         time not null default '22:30',
  sleep_by             time not null default '00:00',
  gym_start            time not null default '21:00',
  gym_end              time not null default '22:30',
  gym_id               uuid references public.gyms(id) on delete set null,
  calorie_target       integer check (calorie_target between 800 and 6000),
  height_cm            numeric check (height_cm between 100 and 250),
  birth_year           integer check (birth_year between 1920 and 2020),
  goal                 text check (goal in ('lose', 'maintain', 'gain')),
  activity             text check (activity in ('low', 'moderate', 'high')),
  updated_at           timestamptz not null default now()
);

create table public.deep_work_sessions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day        date not null,
  source     text not null check (source in ('timer', 'manual')),
  started_at timestamptz,
  ended_at   timestamptz,
  minutes    integer not null default 0 check (minutes between 0 and 1440),
  note       text check (char_length(note) <= 120),
  created_at timestamptz not null default now()
);
-- Only one running timer per user.
create unique index one_running_timer on public.deep_work_sessions (user_id)
  where source = 'timer' and ended_at is null;
create index on public.deep_work_sessions (user_id, day);

create table public.prayer_logs (
  user_id   uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day       date not null,
  prayer    text not null check (prayer in ('fajr', 'dhuhr', 'asr', 'maghrib', 'isha')),
  status    text not null check (status in ('on_time', 'jamaat', 'late', 'missed', 'excused')),
  logged_at timestamptz not null default now(),
  primary key (user_id, day, prayer)
);

create table public.sleep_logs (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day     date not null,
  bed_at  timestamptz not null,
  wake_at timestamptz not null,
  primary key (user_id, day),
  check (wake_at > bed_at and wake_at - bed_at <= interval '20 hours')
);

create table public.gym_checkins (
  user_id    uuid not null references auth.users(id) on delete cascade,
  day        date not null,
  gym_id     uuid references public.gyms(id) on delete set null,
  checked_at timestamptz not null default now(),
  distance_m integer not null,
  primary key (user_id, day)
);

-- Food library. owner_id null = shared library (AI-estimated, written by the server only).
create table public.foods (
  id           uuid primary key default gen_random_uuid(),
  owner_id     uuid references auth.users(id) on delete cascade,
  name         text not null check (char_length(name) between 1 and 80),
  name_key     text not null,
  kcal_100g    numeric not null check (kcal_100g between 0 and 950),
  protein_100g numeric not null default 0 check (protein_100g between 0 and 100),
  carbs_100g   numeric not null default 0 check (carbs_100g between 0 and 100),
  fat_100g     numeric not null default 0 check (fat_100g between 0 and 100),
  source       text not null check (source in ('ai', 'custom')),
  created_at   timestamptz not null default now()
);
create unique index foods_shared_key on public.foods (name_key) where owner_id is null;
create unique index foods_custom_key on public.foods (owner_id, name_key) where owner_id is not null;

create table public.meal_logs (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day        date not null,
  meal       text not null check (meal in ('breakfast', 'lunch', 'dinner', 'snack')),
  food_id    uuid references public.foods(id) on delete set null,
  food_name  text not null,
  grams      numeric not null check (grams > 0 and grams <= 5000),
  kcal       numeric not null check (kcal >= 0),
  protein    numeric not null default 0,
  carbs      numeric not null default 0,
  fat        numeric not null default 0,
  created_at timestamptz not null default now()
);
create index on public.meal_logs (user_id, day);

create table public.weight_logs (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day     date not null,
  kg      numeric not null check (kg between 20 and 400),
  primary key (user_id, day)
);

create table public.hobbies (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 40),
  unit       text not null check (unit in ('minutes', 'pages', 'km', 'count')),
  daily_goal numeric check (daily_goal > 0),
  archived   boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.hobby_logs (
  id       uuid primary key default gen_random_uuid(),
  user_id  uuid not null default auth.uid() references auth.users(id) on delete cascade,
  hobby_id uuid not null references public.hobbies(id) on delete cascade,
  day      date not null,
  amount   numeric not null check (amount > 0)
);
create index on public.hobby_logs (user_id, day);

-- The only per-user data teammates can read: points.
create table public.daily_scores (
  user_id       uuid not null references auth.users(id) on delete cascade,
  team_id       uuid references public.teams(id) on delete set null,
  day           date not null,
  prayer_pts    integer not null default 0,
  deep_work_pts integer not null default 0,
  sleep_pts     integer not null default 0,
  gym_pts       integer not null default 0,
  diet_pts      integer not null default 0,
  weight_pts    integer not null default 0,
  perfect       boolean not null default false,
  total         integer not null default 0,
  updated_at    timestamptz not null default now(),
  primary key (user_id, day)
);
create index on public.daily_scores (team_id, day);

-- =========================================================================
-- Helpers
-- =========================================================================

create or replace function private.day_key(ts timestamptz, tz text)
returns date language sql immutable as $$
  select ((ts at time zone tz) - interval '8 hours')::date
$$;

create or replace function private.user_tz(uid uuid)
returns text language sql stable security definer set search_path = '' as $$
  select coalesce((select timezone from public.settings where user_id = uid), 'Asia/Karachi')
$$;

create or replace function public.current_day()
returns date language sql stable security definer set search_path = '' as $$
  select private.day_key(now(), private.user_tz(auth.uid()))
$$;

create or replace function private.my_team()
returns uuid language sql stable security definer set search_path = '' as $$
  select team_id from public.profiles where id = auth.uid() and not disabled
$$;

create or replace function private.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles
                 where id = auth.uid() and role = 'admin' and not disabled and team_id is not null)
$$;

-- A user may write logs for today or yesterday only, and only while active in a team.
create or replace function private.can_edit_day(d date)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.my_team() is not null
     and d between public.current_day() - 1 and public.current_day()
$$;

-- =========================================================================
-- Points engine
-- =========================================================================

create or replace function private.score_day(uid uuid, d date)
returns void language plpgsql security definer set search_path = '' as $$
declare
  s            public.settings%rowtype;
  tz           text;
  v_team       uuid;
  pp           numeric := 0;
  prayers_ok   integer := 0;
  avg_pp       numeric;
  dw_min       integer;
  dw_pts       integer;
  dw_met       boolean;
  sl           public.sleep_logs%rowtype;
  sl_pts       integer := 0;
  sl_ok        boolean := false;
  deadline     timestamptz;
  gym_pts      integer := 0;
  meals        integer;
  kcal_sum     numeric;
  diet_pts     integer := 0;
  wt_pts       integer := 0;
  is_perfect   boolean;
  base         integer;
  r            record;
begin
  select * into s from public.settings where user_id = uid;
  tz := coalesce(s.timezone, 'Asia/Karachi');
  select team_id into v_team from public.profiles where id = uid;

  -- Prayers. Excused prayers score the user's own recent per-prayer average
  -- (last 14 days that had prayers logged and none excused); 10 if no history yet.
  select coalesce(avg(ds.prayer_pts) / 5.0, 10) into avg_pp
  from public.daily_scores ds
  where ds.user_id = uid
    and ds.day between d - 14 and d - 1
    and exists (select 1 from public.prayer_logs pl
                where pl.user_id = uid and pl.day = ds.day)
    and not exists (select 1 from public.prayer_logs pl
                    where pl.user_id = uid and pl.day = ds.day and pl.status = 'excused');

  for r in select status from public.prayer_logs where user_id = uid and day = d loop
    pp := pp + case r.status
                 when 'on_time' then 10
                 when 'jamaat'  then 15
                 when 'late'    then 4
                 when 'excused' then avg_pp
                 else 0 end;
    if r.status in ('on_time', 'jamaat', 'excused') then
      prayers_ok := prayers_ok + 1;
    end if;
  end loop;

  -- Deep work: 10 points per 30 minutes (pro-rated), +20 when the target is met.
  select coalesce(sum(minutes), 0) into dw_min
  from public.deep_work_sessions
  where user_id = uid and day = d and (source = 'manual' or ended_at is not null);
  dw_met := dw_min >= coalesce(s.deep_work_target_min, 240);
  dw_pts := (dw_min * 10) / 30 + case when dw_met then 20 else 0 end;

  -- Sleep: 5 for logging, +15 asleep by the target time, +10 for 7-9 hours.
  select * into sl from public.sleep_logs where user_id = uid and day = d;
  if found then
    deadline := (d::timestamp + coalesce(s.sleep_by, '00:00'::time)
                 + case when coalesce(s.sleep_by, '00:00'::time) < '08:00'::time
                        then interval '1 day' else interval '0' end) at time zone tz;
    sl_ok  := sl.bed_at <= deadline;
    sl_pts := 5
            + case when sl_ok then 15 else 0 end
            + case when sl.wake_at - sl.bed_at between interval '7 hours' and interval '9 hours'
                   then 10 else 0 end;
  end if;

  -- Gym: 30 for a check-in.
  if exists (select 1 from public.gym_checkins where user_id = uid and day = d) then
    gym_pts := 30;
  end if;

  -- Diet: 10 for 3+ meals, +15 if also within 10% of the calorie target.
  select count(distinct meal), coalesce(sum(kcal), 0) into meals, kcal_sum
  from public.meal_logs where user_id = uid and day = d;
  if meals >= 3 then
    diet_pts := 10;
    if s.calorie_target is not null and abs(kcal_sum - s.calorie_target) <= s.calorie_target * 0.1 then
      diet_pts := diet_pts + 15;
    end if;
  end if;

  -- Weight: 5 for logging.
  if exists (select 1 from public.weight_logs where user_id = uid and day = d) then
    wt_pts := 5;
  end if;

  -- Perfect Day: all 5 prayers ok, gym (Sunday is a rest day), asleep on time, deep work target.
  is_perfect := prayers_ok = 5
            and (gym_pts > 0 or extract(dow from d) = 0)
            and sl_ok
            and dw_met;

  base := round(pp)::integer + dw_pts + sl_pts + gym_pts + diet_pts + wt_pts;

  insert into public.daily_scores as t
    (user_id, team_id, day, prayer_pts, deep_work_pts, sleep_pts, gym_pts, diet_pts, weight_pts,
     perfect, total, updated_at)
  values
    (uid, v_team, d, round(pp)::integer, dw_pts, sl_pts, gym_pts, diet_pts, wt_pts,
     is_perfect, base * case when is_perfect then 2 else 1 end, now())
  on conflict (user_id, day) do update set
    team_id = excluded.team_id, prayer_pts = excluded.prayer_pts,
    deep_work_pts = excluded.deep_work_pts, sleep_pts = excluded.sleep_pts,
    gym_pts = excluded.gym_pts, diet_pts = excluded.diet_pts, weight_pts = excluded.weight_pts,
    perfect = excluded.perfect, total = excluded.total, updated_at = now();
end;
$$;

create or replace function private.rescore_trigger()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op in ('UPDATE', 'DELETE') then
    perform private.score_day(old.user_id, old.day);
  end if;
  if tg_op in ('INSERT', 'UPDATE') then
    if tg_op = 'INSERT' or new.day <> old.day or new.user_id <> old.user_id then
      perform private.score_day(new.user_id, new.day);
    end if;
  end if;
  return null;
end;
$$;

create trigger rescore after insert or update or delete on public.prayer_logs
  for each row execute function private.rescore_trigger();
create trigger rescore after insert or update or delete on public.deep_work_sessions
  for each row execute function private.rescore_trigger();
create trigger rescore after insert or update or delete on public.sleep_logs
  for each row execute function private.rescore_trigger();
create trigger rescore after insert or update or delete on public.gym_checkins
  for each row execute function private.rescore_trigger();
create trigger rescore after insert or update or delete on public.meal_logs
  for each row execute function private.rescore_trigger();
create trigger rescore after insert or update or delete on public.weight_logs
  for each row execute function private.rescore_trigger();

-- Changing targets re-scores the days that are still editable (only days with a score).
create or replace function private.settings_rescore()
returns trigger language plpgsql security definer set search_path = '' as $$
declare d date := private.day_key(now(), new.timezone); r record;
begin
  for r in select day from public.daily_scores
            where user_id = new.user_id and day between d - 1 and d loop
    perform private.score_day(new.user_id, r.day);
  end loop;
  return null;
end;
$$;
create trigger rescore after update on public.settings
  for each row execute function private.settings_rescore();

-- =========================================================================
-- Validation triggers
-- =========================================================================

-- Only women can mark a prayer as excused.
create or replace function private.check_excused()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'excused' and coalesce(
       (select gender from public.profiles where id = new.user_id), '') <> 'female' then
    raise exception 'Excused is only available for women';
  end if;
  return new;
end;
$$;
create trigger check_excused before insert or update on public.prayer_logs
  for each row execute function private.check_excused();

-- Timer sessions: minutes are computed from start/end, never typed.
create or replace function private.deep_work_fill()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.source = 'timer' then
    if tg_op = 'INSERT' then
      -- Close any forgotten timer first (e.g. one whose day is already locked).
      update public.deep_work_sessions set ended_at = now()
       where user_id = new.user_id and source = 'timer' and ended_at is null;
      new.started_at := now();
      new.ended_at := null;
      new.day := private.day_key(now(), private.user_tz(new.user_id));
    end if;
    if new.ended_at is not null then
      if new.ended_at > now() then new.ended_at := now(); end if;
      -- A single timer session counts at most 12 hours (protects against a forgotten timer).
      new.minutes := least(720, floor(extract(epoch from (new.ended_at - new.started_at)) / 60));
    else
      new.minutes := 0;
    end if;
  else
    new.started_at := null;
    new.ended_at := null;
  end if;
  return new;
end;
$$;
create trigger deep_work_fill before insert or update on public.deep_work_sessions
  for each row execute function private.deep_work_fill();

-- New gyms need admin approval; members cannot approve their own.
create or replace function private.gym_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then
    new.approved := false;
  end if;
  new.created_by := coalesce(new.created_by, auth.uid());
  return new;
end;
$$;
create trigger gym_guard before insert on public.gyms
  for each row execute function private.gym_guard();

-- Every new account gets an empty profile and settings row.
create or replace function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id) values (new.id) on conflict do nothing;
  insert into public.settings (user_id) values (new.id) on conflict do nothing;
  return new;
end;
$$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

-- =========================================================================
-- RPCs (callable from the app)
-- =========================================================================

-- Create a team. The very first team's creator becomes platform admin;
-- after that only platform admins can create teams (invite-only).
create or replace function public.create_team(p_name text)
returns public.teams language plpgsql security definer set search_path = '' as $$
declare t public.teams; first_team boolean;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  first_team := not exists (select 1 from public.teams);
  if not first_team and not coalesce(
       (select is_platform_admin from public.profiles where id = auth.uid()), false) then
    raise exception 'Only the platform admin can create teams';
  end if;
  insert into public.teams (name, created_by) values (p_name, auth.uid()) returning * into t;
  update public.profiles
     set team_id = t.id, role = 'admin',
         is_platform_admin = is_platform_admin or first_team
   where id = auth.uid();
  return t;
end;
$$;

create or replace function public.join_team(p_code text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare t uuid;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  select id into t from public.teams where invite_code = lower(trim(p_code));
  if t is null then raise exception 'Invalid invite code'; end if;
  update public.profiles set team_id = t, role = 'member'
   where id = auth.uid() and team_id is null;
  if not found then raise exception 'You are already in a team'; end if;
  return t;
end;
$$;

-- Gym check-in: allowed once per day, only within the gym's radius.
create or replace function public.gym_check_in(p_lat double precision, p_lng double precision)
returns integer language plpgsql security definer set search_path = '' as $$
declare g public.gyms; dist double precision; d date;
begin
  if private.my_team() is null then raise exception 'Not in a team'; end if;
  select gy.* into g from public.gyms gy
    join public.settings st on st.gym_id = gy.id
   where st.user_id = auth.uid();
  if g.id is null then raise exception 'Pick your gym in Settings first'; end if;
  if not g.approved then raise exception 'Your gym is waiting for admin approval'; end if;
  if g.team_id <> private.my_team() then raise exception 'Gym is not in your team'; end if;
  -- Haversine distance in metres.
  dist := 2 * 6371000 * asin(sqrt(
            power(sin(radians(p_lat - g.lat) / 2), 2) +
            cos(radians(g.lat)) * cos(radians(p_lat)) * power(sin(radians(p_lng - g.lng) / 2), 2)));
  if dist > g.radius_m then
    raise exception 'You are % m from your gym. Check-in works within % m.', round(dist), g.radius_m;
  end if;
  d := public.current_day();
  insert into public.gym_checkins (user_id, day, gym_id, distance_m)
  values (auth.uid(), d, g.id, round(dist)) on conflict do nothing;
  return round(dist)::integer;
end;
$$;

-- Leaderboard for the caller's team over a range of days (points only).
create or replace function public.leaderboard(p_from date, p_to date)
returns table (
  user_id uuid, username text, display_name text, avatar_url text,
  prayer integer, deep_work integer, sleep integer, gym integer, diet integer, weight integer,
  perfect_days integer, total integer, xp integer
) language sql stable security definer set search_path = '' as $$
  select p.id, p.username, p.display_name, p.avatar_url,
         coalesce(sum(ds.prayer_pts), 0)::int, coalesce(sum(ds.deep_work_pts), 0)::int,
         coalesce(sum(ds.sleep_pts), 0)::int, coalesce(sum(ds.gym_pts), 0)::int,
         coalesce(sum(ds.diet_pts), 0)::int, coalesce(sum(ds.weight_pts), 0)::int,
         coalesce(count(*) filter (where ds.perfect), 0)::int,
         coalesce(sum(ds.total), 0)::int,
         (select coalesce(sum(x.total), 0) from public.daily_scores x where x.user_id = p.id)::int
    from public.profiles p
    left join public.daily_scores ds
      on ds.user_id = p.id and ds.day between p_from and p_to
   where p.team_id = private.my_team() and not p.disabled and p.onboarded
   group by p.id
   order by 12 desc, p.username
$$;

-- Admin: regenerate the team invite code.
create or replace function public.admin_new_invite_code()
returns text language plpgsql security definer set search_path = '' as $$
declare c text;
begin
  if not private.is_admin() then raise exception 'Admins only'; end if;
  update public.teams set invite_code = encode(extensions.gen_random_bytes(6), 'hex')
   where id = private.my_team() returning invite_code into c;
  return c;
end;
$$;

-- Admin: disable or re-enable a member.
create or replace function public.admin_set_disabled(p_user uuid, p_disabled boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Admins only'; end if;
  if p_user = auth.uid() then raise exception 'You cannot disable yourself'; end if;
  update public.profiles set disabled = p_disabled
   where id = p_user and team_id = private.my_team();
end;
$$;

-- =========================================================================
-- Row-level security
-- =========================================================================

alter table public.teams              enable row level security;
alter table public.profiles           enable row level security;
alter table public.gyms               enable row level security;
alter table public.settings           enable row level security;
alter table public.deep_work_sessions enable row level security;
alter table public.prayer_logs        enable row level security;
alter table public.sleep_logs         enable row level security;
alter table public.gym_checkins       enable row level security;
alter table public.foods              enable row level security;
alter table public.meal_logs          enable row level security;
alter table public.weight_logs        enable row level security;
alter table public.hobbies            enable row level security;
alter table public.hobby_logs         enable row level security;
alter table public.daily_scores       enable row level security;

-- Teams: members see their own team. Invite code readable by members (admin shares it).
create policy team_read on public.teams for select using (id = private.my_team());

-- Profiles: teammates see public profile fields; you can edit only safe columns of your own.
create policy profile_read on public.profiles for select
  using (id = auth.uid() or team_id = private.my_team());
create policy profile_update on public.profiles for update
  using (id = auth.uid()) with check (id = auth.uid());
revoke update on public.profiles from authenticated, anon;
grant update (username, display_name, bio, avatar_url, gender, onboarded) on public.profiles to authenticated;

-- Gyms: team can read; members propose; admins approve/edit/delete.
create policy gym_read on public.gyms for select using (team_id = private.my_team());
create policy gym_insert on public.gyms for insert with check (team_id = private.my_team());
create policy gym_admin_update on public.gyms for update
  using (private.is_admin() and team_id = private.my_team())
  with check (team_id = private.my_team());
create policy gym_admin_delete on public.gyms for delete
  using (private.is_admin() and team_id = private.my_team());

-- Settings: owner only.
create policy settings_own on public.settings for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Personal logs: owner only; writes limited to editable days.
do $$
declare t text;
begin
  foreach t in array array['deep_work_sessions', 'prayer_logs', 'sleep_logs',
                           'meal_logs', 'weight_logs', 'hobby_logs'] loop
    execute format('create policy own_read on public.%I for select using (user_id = auth.uid())', t);
    execute format('create policy own_insert on public.%I for insert
                    with check (user_id = auth.uid() and private.can_edit_day(day))', t);
    execute format('create policy own_update on public.%I for update
                    using (user_id = auth.uid() and private.can_edit_day(day))
                    with check (user_id = auth.uid() and private.can_edit_day(day))', t);
    execute format('create policy own_delete on public.%I for delete
                    using (user_id = auth.uid() and private.can_edit_day(day))', t);
  end loop;
end $$;

-- Gym check-ins: read own; written only through gym_check_in(); deletable while editable.
create policy checkin_read on public.gym_checkins for select using (user_id = auth.uid());
create policy checkin_delete on public.gym_checkins for delete
  using (user_id = auth.uid() and private.can_edit_day(day));

-- Hobbies: owner only.
create policy hobby_own on public.hobbies for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Foods: shared library readable by signed-in users; custom foods by owner only.
create policy food_read on public.foods for select
  using (auth.uid() is not null and (owner_id is null or owner_id = auth.uid()));
create policy food_custom_insert on public.foods for insert
  with check (owner_id = auth.uid() and source = 'custom');
create policy food_custom_update on public.foods for update
  using (owner_id = auth.uid()) with check (owner_id = auth.uid() and source = 'custom');
create policy food_custom_delete on public.foods for delete using (owner_id = auth.uid());

-- Scores: readable by teammates (points only). Written only by the points engine.
create policy score_read on public.daily_scores for select
  using (user_id = auth.uid() or team_id = private.my_team());

-- Lock down internal schema.
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;
revoke all on all functions in schema private from public, anon, authenticated;
grant execute on function private.my_team(), private.is_admin(), private.can_edit_day(date),
  private.user_tz(uuid), private.day_key(timestamptz, text) to authenticated;
revoke execute on function public.create_team(text), public.join_team(text),
  public.gym_check_in(double precision, double precision), public.leaderboard(date, date),
  public.admin_new_invite_code(), public.admin_set_disabled(uuid, boolean),
  public.current_day() from public, anon;
grant execute on function public.create_team(text), public.join_team(text),
  public.gym_check_in(double precision, double precision), public.leaderboard(date, date),
  public.admin_new_invite_code(), public.admin_set_disabled(uuid, boolean),
  public.current_day() to authenticated;

-- =========================================================================
-- Storage: profile photos (public read, write to your own folder)
-- =========================================================================

insert into storage.buckets (id, name, public)
values ('avatars', 'avatars', true)
on conflict (id) do nothing;

create policy avatar_read on storage.objects for select using (bucket_id = 'avatars');
create policy avatar_write on storage.objects for insert
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy avatar_update on storage.objects for update
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy avatar_delete on storage.objects for delete
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
