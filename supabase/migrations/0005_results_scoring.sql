-- Ascend: points for results, not for logging.
-- Run once in the Supabase SQL Editor after 0004.
--
-- * Weight: 20 points once a week when you move toward your goal (no points for logging).
-- * Diet: 25 points a day when calories match your goal (no points for logging).
-- * Sleep: the 5 points for logging are gone; on time and 7-9 hours still score.
-- Past days keep their points; today and yesterday are re-scored.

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
  prev_kg      numeric;
  is_perfect   boolean;
  base         integer;
  bonus        integer;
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

  -- Sleep: 15 asleep by the target time, +10 for 7-9 hours. Logging alone earns nothing.
  select * into sl from public.sleep_logs where user_id = uid and day = d;
  if found then
    deadline := (d::timestamp + coalesce(s.sleep_by, '00:00'::time)
                 + case when coalesce(s.sleep_by, '00:00'::time) < '08:00'::time
                        then interval '1 day' else interval '0' end) at time zone tz;
    sl_ok  := sl.bed_at <= deadline;
    sl_pts := case when sl_ok then 15 else 0 end
            + case when sl.wake_at - sl.bed_at between interval '7 hours' and interval '9 hours'
                   then 10 else 0 end;
  end if;

  -- Gym: 30 for a check-in.
  if exists (select 1 from public.gym_checkins where user_id = uid and day = d) then
    gym_pts := 30;
  end if;

  -- Diet: 25 when the day's calories match the goal. Needs 3+ meals logged,
  -- so an empty log can't count as "under target". Logging alone earns nothing.
  --   lose: at or under target · gain: at or over target · maintain: within 10%.
  select count(distinct meal), coalesce(sum(kcal), 0) into meals, kcal_sum
  from public.meal_logs where user_id = uid and day = d;
  if meals >= 3 and s.calorie_target is not null and s.goal is not null then
    if (s.goal = 'lose'     and kcal_sum <= s.calorie_target)
    or (s.goal = 'gain'     and kcal_sum >= s.calorie_target)
    or (s.goal = 'maintain' and abs(kcal_sum - s.calorie_target) <= s.calorie_target * 0.1) then
      diet_pts := 25;
    end if;
  end if;

  -- Weight: 20, once a week, when the week's first weigh-in moves toward the goal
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
      wt_pts := 20;
    end if;
  end if;

  -- Perfect Day: all 5 prayers ok, gym (Sunday is a rest day), asleep on time, deep work target.
  is_perfect := prayers_ok = 5
            and (gym_pts > 0 or extract(dow from d) = 0)
            and sl_ok
            and dw_met;

  base := round(pp)::integer + dw_pts + sl_pts + gym_pts + diet_pts + wt_pts;

  -- Challenge and rival rewards land on a day as bonus points (never doubled).
  select coalesce(sum(amount), 0) into bonus from public.bonus_points where user_id = uid and day = d;

  insert into public.daily_scores as t
    (user_id, team_id, day, prayer_pts, deep_work_pts, sleep_pts, gym_pts, diet_pts, weight_pts,
     perfect, bonus_pts, total, updated_at)
  values
    (uid, v_team, d, round(pp)::integer, dw_pts, sl_pts, gym_pts, diet_pts, wt_pts,
     is_perfect, bonus, base * case when is_perfect then 2 else 1 end + bonus, now())
  on conflict (user_id, day) do update set
    team_id = excluded.team_id, prayer_pts = excluded.prayer_pts,
    deep_work_pts = excluded.deep_work_pts, sleep_pts = excluded.sleep_pts,
    gym_pts = excluded.gym_pts, diet_pts = excluded.diet_pts, weight_pts = excluded.weight_pts,
    perfect = excluded.perfect, bonus_pts = excluded.bonus_pts, total = excluded.total, updated_at = now();
end;
$$;

-- A weigh-in changes the points of other weigh-ins in its week and the next one.
create or replace function private.weight_rescore()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := coalesce(new.user_id, old.user_id);
  d   date := least(coalesce(new.day, old.day), coalesce(old.day, new.day));
  r   record;
begin
  for r in select day from public.weight_logs
            where user_id = uid
              and day >= private.week_start(d)
              and day <  private.week_start(d) + 21 loop
    perform private.score_day(uid, r.day);
  end loop;
  return null;
end;
$$;

drop trigger if exists weight_rescore on public.weight_logs;
create trigger weight_rescore after insert or update or delete on public.weight_logs
  for each row execute function private.weight_rescore();

-- Sleep streak: "met" now means asleep on time (15+ points).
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
    case when new.sleep_pts >= 15 then 'met' else 'miss' end,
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

-- Re-score the days that can still be edited.
do $$
declare r record;
begin
  for r in select ds.user_id, ds.day from public.daily_scores ds
             join public.settings s on s.user_id = ds.user_id
            where ds.day >= private.day_key(now(), s.timezone) - 1 loop
    perform private.score_day(r.user_id, r.day);
  end loop;
end $$;
