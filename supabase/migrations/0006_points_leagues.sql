-- Ascend Phase 6, part 1: harder points, penalties, bad streaks, leagues, streak countdowns.
-- Run once in the Supabase SQL Editor after 0005. Safe to run again.
--
-- Points (best day about 138):
--   prayer on time 3 · jamaat 5 · late 1 · missed or unlogged by day end minus 2
--   deep work 0 for the first hour, then 5 per 30 min up to 4 h, +10 at target
--   sleep 10 on time, +5 for 7-9 h · gym 10, skipped (not Sunday) minus 5
--   diet 2 on target · weight 10 a week toward goal · Perfect Day x1.5
-- Past days keep their points. Today and yesterday are re-scored.

-- =========================================================================
-- Scoring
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
  wt_kg        numeric;
  over         boolean;
  n_logged     integer := 0;
  joined       date;
  prev_kg      numeric;
  is_perfect   boolean;
  base         integer;
  bonus        integer;
  r            record;
begin
  select * into s from public.settings where user_id = uid;
  tz := coalesce(s.timezone, 'Asia/Karachi');
  select team_id, private.day_key(created_at, tz) into v_team, joined from public.profiles where id = uid;
  -- Penalties apply only to days that are over, and never before the person joined.
  over := d < private.day_key(now(), tz) and d >= coalesce(joined, d);

  -- Prayers. Excused prayers score the user's own recent per-prayer average
  -- (last 14 days that had prayers logged and none excused), capped at 5; 3 if no history yet.
  select least(coalesce(avg(ds.prayer_pts) / 5.0, 3), 5) into avg_pp
  from public.daily_scores ds
  where ds.user_id = uid
    and ds.day between d - 14 and d - 1
    and exists (select 1 from public.prayer_logs pl
                where pl.user_id = uid and pl.day = ds.day)
    and not exists (select 1 from public.prayer_logs pl
                    where pl.user_id = uid and pl.day = ds.day and pl.status = 'excused');

  for r in select status from public.prayer_logs where user_id = uid and day = d loop
    pp := pp + case r.status
                 when 'on_time' then 3
                 when 'jamaat'  then 5
                 when 'late'    then 1
                 when 'missed'  then -2
                 when 'excused' then avg_pp
                 else 0 end;
    n_logged := n_logged + 1;
    if r.status in ('on_time', 'jamaat', 'excused') then
      prayers_ok := prayers_ok + 1;
    end if;
  end loop;
  -- A prayer still unlogged when the day is over counts as missed.
  if over then
    pp := pp - 2 * greatest(0, 5 - n_logged);
  end if;

  -- Deep work: nothing for the first hour, then 5 per 30 minutes (pro-rated) up to 4 hours,
  -- +10 when the target is met.
  select coalesce(sum(minutes), 0) into dw_min
  from public.deep_work_sessions
  where user_id = uid and day = d and (source = 'manual' or ended_at is not null);
  dw_met := dw_min >= coalesce(s.deep_work_target_min, 240);
  dw_pts := (greatest(0, least(dw_min, 240) - 60) * 5) / 30 + case when dw_met then 10 else 0 end;

  -- Sleep: 10 asleep by the target time, +5 for 7-9 hours. Logging alone earns nothing.
  select * into sl from public.sleep_logs where user_id = uid and day = d;
  if found then
    deadline := (d::timestamp + coalesce(s.sleep_by, '00:00'::time)
                 + case when coalesce(s.sleep_by, '00:00'::time) < '08:00'::time
                        then interval '1 day' else interval '0' end) at time zone tz;
    sl_ok  := sl.bed_at <= deadline;
    sl_pts := case when sl_ok then 10 else 0 end
            + case when sl.wake_at - sl.bed_at between interval '7 hours' and interval '9 hours'
                   then 5 else 0 end;
  end if;

  -- Gym: 10 for a check-in; minus 5 for a day with none (Sunday is a rest day).
  if exists (select 1 from public.gym_checkins where user_id = uid and day = d) then
    gym_pts := 10;
  elsif over and extract(dow from d) <> 0 then
    gym_pts := -5;
  end if;

  -- Diet: 2 when the day's calories match the goal. Needs 3+ meals logged,
  -- so an empty log can't count as "under target". Logging alone earns nothing.
  --   lose: at or under target · gain: at or over target · maintain: within 10%.
  select count(distinct meal), coalesce(sum(kcal), 0) into meals, kcal_sum
  from public.meal_logs where user_id = uid and day = d;
  if meals >= 3 and s.calorie_target is not null and s.goal is not null then
    if (s.goal = 'lose'     and kcal_sum <= s.calorie_target)
    or (s.goal = 'gain'     and kcal_sum >= s.calorie_target)
    or (s.goal = 'maintain' and abs(kcal_sum - s.calorie_target) <= s.calorie_target * 0.1) then
      diet_pts := 2;
    end if;
  end if;

  -- Weight: 10, once a week, when the week's first weigh-in moves toward the goal
  -- compared with the last weigh-in of an earlier week.
  --   lose: lower · gain: higher · maintain: within 1 kg.
  select kg into wt_kg from public.weight_logs where user_id = uid and day = d;
  if wt_kg is not null and s.goal is not null
     and not exists (select 1 from public.weight_logs
                     where user_id = uid and day >= private.week_start(d) and day < d) then
    select kg into prev_kg from public.weight_logs
     where user_id = uid and day < private.week_start(d) order by day desc limit 1;
    if prev_kg is not null and (
         (s.goal = 'lose'     and wt_kg < prev_kg)
      or (s.goal = 'gain'     and wt_kg > prev_kg)
      or (s.goal = 'maintain' and abs(wt_kg - prev_kg) <= 1)) then
      wt_pts := 10;
    end if;
  end if;

  -- Perfect Day: all 5 prayers ok, gym (Sunday is a rest day), asleep on time, deep work target.
  is_perfect := prayers_ok = 5
            and (gym_pts > 0 or extract(dow from d) = 0)
            and sl_ok
            and dw_met;

  base := round(pp)::integer + dw_pts + sl_pts + gym_pts + diet_pts + wt_pts;

  -- Challenge, rival, chest and quest rewards land on a day as bonus points (never multiplied).
  select coalesce(sum(amount), 0) into bonus from public.bonus_points where user_id = uid and day = d;

  insert into public.daily_scores as t
    (user_id, team_id, day, prayer_pts, deep_work_pts, sleep_pts, gym_pts, diet_pts, weight_pts,
     perfect, bonus_pts, total, updated_at)
  values
    (uid, v_team, d, round(pp)::integer, dw_pts, sl_pts, gym_pts, diet_pts, wt_pts,
     is_perfect, bonus,
     case when is_perfect then round(base * 1.5)::integer else base end + bonus, now())
  on conflict (user_id, day) do update set
    team_id = excluded.team_id, prayer_pts = excluded.prayer_pts,
    deep_work_pts = excluded.deep_work_pts, sleep_pts = excluded.sleep_pts,
    gym_pts = excluded.gym_pts, diet_pts = excluded.diet_pts, weight_pts = excluded.weight_pts,
    perfect = excluded.perfect, bonus_pts = excluded.bonus_pts, total = excluded.total, updated_at = now();
end;
$$;

-- Close yesterday for everyone each hour, so unlogged prayers and skipped gym
-- days count even for people who logged nothing at all.
create or replace function private.close_days()
returns void language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  for r in select p.id, private.day_key(now(), private.user_tz(p.id)) - 1 as d,
                  private.day_key(p.created_at, private.user_tz(p.id)) as joined
             from public.profiles p
            where p.onboarded and not p.disabled and p.team_id is not null loop
    if r.d >= r.joined then
      perform private.score_day(r.id, r.d);
    end if;
  end loop;
  perform private.settle_leagues(t.id) from public.teams t;
end;
$$;

-- =========================================================================
-- Bad streaks and the Comeback medal
-- =========================================================================

create table if not exists public.comebacks (
  user_id  uuid not null references auth.users(id) on delete cascade,
  day      date not null,
  category text not null,
  run      integer not null,
  primary key (user_id, day, category)
);
alter table public.comebacks enable row level security;
drop policy if exists "own comebacks" on public.comebacks;
create policy "own comebacks" on public.comebacks for select using (user_id = auth.uid());

-- Days in a row a category was missed, ending the day before from_day.
-- Gym rest days are skipped; days before joining or with nothing scored end the run.
create or replace function private.bad_run(uid uuid, cat text, from_day date)
returns integer language plpgsql stable security definer set search_path = '' as $$
declare
  n integer := 0;
  st text;
  g date := from_day - 1;
  joined date := (select private.day_key(created_at, private.user_tz(uid)) from public.profiles where id = uid);
begin
  loop
    exit when g < coalesce(joined, g) or n > 400;
    select case cat when 'salah' then f.salah when 'deep_work' then f.deep_work when 'sleep' then f.sleep
                    when 'gym' then f.gym else f.diet end
      into st from public.day_flags f where f.user_id = uid and f.day = g;
    if st is null and cat = 'gym' and extract(dow from g) = 0 then st := 'rest'; end if;
    if st = 'miss' then n := n + 1;
    elsif st = 'rest' then null;
    else exit;
    end if;
    g := g - 1;
  end loop;
  return n;
end;
$$;

-- Ending a bad run of 3+ days earns the Comeback medal (1, 5, 15 comebacks).
create or replace function private.check_comeback(uid uuid, d date)
returns void language plpgsql security definer set search_path = '' as $$
declare
  c text; run integer; st text; total integer;
begin
  foreach c in array array['salah', 'deep_work', 'sleep', 'gym', 'diet'] loop
    select case c when 'salah' then f.salah when 'deep_work' then f.deep_work when 'sleep' then f.sleep
                  when 'gym' then f.gym else f.diet end
      into st from public.day_flags f where f.user_id = uid and f.day = d;
    if st = 'met' then
      run := private.bad_run(uid, c, d);
      if run >= 3 then
        insert into public.comebacks (user_id, day, category, run) values (uid, d, c, run)
        on conflict do nothing;
      end if;
    end if;
  end loop;
  select count(*) into total from public.comebacks where user_id = uid;
  perform private.award(uid, 'comeback', private.tier_for(total, array[1, 5, 15]), total);
end;
$$;

-- Sleep streak = asleep on time (10+ points). Also checks for comebacks.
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
    case when new.sleep_pts >= 10 then 'met' else 'miss' end,
    case when new.gym_pts > 0 then 'met' when extract(dow from new.day) = 0 then 'rest' else 'miss' end,
    case when new.diet_pts > 0 then 'met' else 'miss' end,
    case when new.perfect then 'met' else 'miss' end)
  on conflict (user_id, day) do update set
    salah = excluded.salah, deep_work = excluded.deep_work, sleep = excluded.sleep,
    gym = excluded.gym, diet = excluded.diet, perfect = excluded.perfect;

  perform private.check_comeback(new.user_id, new.day);
  perform private.recompute_progress(new.user_id);
  return null;
end;
$$;

-- Per category: the good streak before today, whether today already counts, and the bad run.
create or replace function private.alerts_for(uid uuid)
returns table (category text, current integer, today_met boolean, bad integer)
language plpgsql stable security definer set search_path = '' as $$
declare
  d date := private.user_day(uid);
  c text;
  st text;
  g record;
  goal_set boolean := exists (select 1 from public.settings s where s.user_id = uid
                               and s.goal is not null and s.calorie_target is not null);
begin
  foreach c in array array['salah', 'deep_work', 'sleep', 'gym', 'diet'] loop
    continue when c = 'diet' and not goal_set;
    select case c when 'salah' then f.salah when 'deep_work' then f.deep_work when 'sleep' then f.sleep
                  when 'gym' then f.gym else f.diet end
      into st from public.day_flags f where f.user_id = uid and f.day = d;
    select * into g from private.streak(uid, c, d - 1);
    return query select c, g.current,
      coalesce(st, '') in ('met', 'pause', 'rest') or (c = 'gym' and extract(dow from d) = 0),
      private.bad_run(uid, c, d);
  end loop;
end;
$$;

create or replace function public.streak_alerts()
returns table (category text, current integer, today_met boolean, bad integer)
language sql stable security definer set search_path = '' as $$
  select * from private.alerts_for(auth.uid())
$$;

-- For the push scheduler only (service role).
create or replace function public.streak_alerts_for(p_uid uuid)
returns table (category text, current integer, today_met boolean, bad integer)
language sql stable security definer set search_path = '' as $$
  select * from private.alerts_for(p_uid)
$$;
revoke execute on function public.streak_alerts_for(uuid) from public, anon, authenticated;
grant execute on function public.streak_alerts_for(uuid) to service_role;

-- =========================================================================
-- Leagues: points to stay, points to move up, stay in between
-- =========================================================================

alter table public.activity drop constraint if exists activity_kind_check;
alter table public.activity add constraint activity_kind_check
  check (kind in ('medal', 'level', 'season', 'challenge', 'rival', 'league'));

alter table public.teams add column if not exists league_rules jsonb not null default
  '{"bronze":{"stay":null,"up":250},"silver":{"stay":200,"up":375},"gold":{"stay":325,"up":500},"platinum":{"stay":450,"up":625},"diamond":{"stay":575,"up":null}}'::jsonb;

create table if not exists public.league_members (
  user_id         uuid primary key references auth.users(id) on delete cascade,
  league          text not null default 'bronze' check (league in ('bronze', 'silver', 'gold', 'platinum', 'diamond')),
  settled_through date not null   -- week_start of the last week already settled
);
create table if not exists public.league_weeks (
  user_id    uuid not null references auth.users(id) on delete cascade,
  week_start date not null,
  league     text not null,
  pts        integer not null,
  result     text not null check (result in ('promoted', 'demoted', 'stayed')),
  primary key (user_id, week_start)
);
alter table public.league_members enable row level security;
alter table public.league_weeks   enable row level security;
drop policy if exists "team league" on public.league_members;
create policy "team league" on public.league_members for select
  using (exists (select 1 from public.profiles p where p.id = user_id and p.team_id = private.my_team()));
drop policy if exists "team league weeks" on public.league_weeks;
create policy "team league weeks" on public.league_weeks for select
  using (exists (select 1 from public.profiles p where p.id = user_id and p.team_id = private.my_team()));

create or replace function private.league_order(l text)
returns integer language sql immutable as $$
  select array_position(array['bronze', 'silver', 'gold', 'platinum', 'diamond'], l)
$$;

-- Habit points only: chest, quest, challenge and rival rewards don't count.
create or replace function private.week_habit_pts(uid uuid, ws date)
returns integer language sql stable security definer set search_path = '' as $$
  select coalesce(sum(total - bonus_pts), 0)::integer from public.daily_scores
   where user_id = uid and day between ws and ws + 6
$$;

create or replace function private.ensure_league(uid uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.league_members (user_id, league, settled_through)
  values (uid, 'bronze', private.week_start(private.user_day(uid)) - 7)
  on conflict do nothing;
end;
$$;

-- Settle every finished week (late logging closes on the Monday, so settle from Tuesday).
create or replace function private.settle_leagues(t uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  m record; w date; pts integer; rules jsonb; rule jsonb; res text; nxt text;
  today date;
  tiers text[] := array['bronze', 'silver', 'gold', 'platinum', 'diamond'];
begin
  select league_rules into rules from public.teams where id = t;
  for m in select lm.* from public.league_members lm join public.profiles p on p.id = lm.user_id
            where p.team_id = t and not p.disabled
            for update of lm skip locked loop
    today := private.user_day(m.user_id);
    w := m.settled_through + 7;
    while w + 8 <= today loop
      pts := private.week_habit_pts(m.user_id, w);
      rule := rules -> m.league;
      if rule ->> 'up' is not null and pts >= (rule ->> 'up')::integer then
        res := 'promoted'; nxt := tiers[private.league_order(m.league) + 1];
      elsif rule ->> 'stay' is not null and pts < (rule ->> 'stay')::integer then
        res := 'demoted'; nxt := tiers[private.league_order(m.league) - 1];
      else
        res := 'stayed'; nxt := m.league;
      end if;
      insert into public.league_weeks (user_id, week_start, league, pts, result)
      values (m.user_id, w, m.league, pts, res) on conflict do nothing;
      if res <> 'stayed' then
        perform private.notify(m.user_id, 'league', jsonb_build_object('result', res, 'from', m.league, 'to', nxt, 'pts', pts));
        if res = 'promoted' then
          perform private.post_activity(m.user_id, 'league', nxt, null);
        end if;
      end if;
      m.league := nxt;
      update public.league_members set league = nxt, settled_through = w where user_id = m.user_id;
      w := w + 7;
    end loop;
  end loop;
end;
$$;

create or replace function public.league_status()
returns table (league text, week_start date, week_pts integer, stay integer, up integer, last_result text)
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  t uuid := private.my_team();
  ws date;
  m public.league_members%rowtype;
  rule jsonb;
begin
  if t is null then raise exception 'Not in a team'; end if;
  perform private.ensure_league(uid);
  perform private.settle_leagues(t);
  select * into m from public.league_members where user_id = uid;
  ws := private.week_start(private.user_day(uid));
  select league_rules -> m.league into rule from public.teams where id = t;
  return query select m.league, ws, private.week_habit_pts(uid, ws),
    (rule ->> 'stay')::integer, (rule ->> 'up')::integer,
    (select lw.result from public.league_weeks lw where lw.user_id = uid order by lw.week_start desc limit 1);
end;
$$;

-- Everyone in my league this week, most points first.
create or replace function public.league_board()
returns table (user_id uuid, username text, display_name text, avatar_url text, accent text, show_frame boolean,
               league text, week_pts integer)
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  t uuid := private.my_team();
  my_league text;
  r record;
begin
  if t is null then raise exception 'Not in a team'; end if;
  for r in select id from public.profiles where team_id = t and onboarded and not disabled loop
    perform private.ensure_league(r.id);
  end loop;
  perform private.settle_leagues(t);
  select lm.league into my_league from public.league_members lm where lm.user_id = uid;
  return query
    select p.id, p.username, p.display_name, p.avatar_url, p.accent, p.show_frame, lm.league,
           private.week_habit_pts(p.id, private.week_start(private.user_day(p.id)))
      from public.profiles p join public.league_members lm on lm.user_id = p.id
     where p.team_id = t and p.onboarded and not p.disabled and lm.league = my_league
     order by 8 desc, p.username;
end;
$$;

create or replace function public.admin_set_league_rules(p_rules jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare l text; prev integer := -1; s integer; u integer;
begin
  if not private.is_admin() then raise exception 'Admins only'; end if;
  foreach l in array array['bronze', 'silver', 'gold', 'platinum', 'diamond'] loop
    if p_rules -> l is null then raise exception 'Missing %', l; end if;
    s := (p_rules -> l ->> 'stay')::integer;
    u := (p_rules -> l ->> 'up')::integer;
    if (l = 'bronze') <> (s is null) or (l = 'diamond') <> (u is null) then
      raise exception 'Bronze has no drop line and Diamond has no move-up line';
    end if;
    if s is not null and u is not null and s >= u then
      raise exception '%: the drop line must be below the move-up line', l;
    end if;
    if s is not null and s < 0 or u is not null and u < 0 then raise exception 'Use positive numbers'; end if;
  end loop;
  update public.teams set league_rules = p_rules where id = private.my_team();
end;
$$;

-- =========================================================================
-- Hourly: close yesterday and settle leagues
-- =========================================================================

do $$
begin
  if exists (select 1 from cron.job where jobname = 'ascend-close-days') then
    perform cron.unschedule('ascend-close-days');
  end if;
  perform cron.schedule('ascend-close-days', '7 * * * *', 'select private.close_days()');
end $$;

-- Re-score the days that can still be edited, then close yesterday for everyone.
do $$
declare r record;
begin
  for r in select ds.user_id, ds.day from public.daily_scores ds
             join public.settings s on s.user_id = ds.user_id
            where ds.day >= private.day_key(now(), s.timezone) - 1 loop
    perform private.score_day(r.user_id, r.day);
  end loop;
  perform private.close_days();
end $$;
