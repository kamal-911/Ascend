-- Ascend Phase 6, part 2: gems, the daily mystery chest, and daily quests.
-- Run once in the Supabase SQL Editor after 0006. Safe to run again.

-- =========================================================================
-- Rewards plumbing
-- =========================================================================

alter table public.bonus_points drop constraint if exists bonus_points_source_check;
alter table public.bonus_points add constraint bonus_points_source_check
  check (source in ('challenge', 'rival', 'chest', 'quest'));

alter table public.activity drop constraint if exists activity_kind_check;
alter table public.activity add constraint activity_kind_check
  check (kind in ('medal', 'level', 'season', 'challenge', 'rival', 'league', 'chest'));

-- Gems from habits start counting the day this file is first run.
insert into public.app_config (key, value) values ('gems_since', current_date::text) on conflict do nothing;

-- Gem income and spending other than the 1-per-10-habit-points stream.
create table if not exists public.gem_ledger (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  amount     integer not null,
  source     text not null check (source in ('chest', 'quest', 'shop', 'admin')),
  ref        text not null,
  created_at timestamptz not null default now(),
  unique (user_id, source, ref)
);
alter table public.gem_ledger enable row level security;
drop policy if exists "own gems" on public.gem_ledger;
create policy "own gems" on public.gem_ledger for select using (user_id = auth.uid());

-- Cosmetics a person owns (the shop fills this later; legendary chests already can).
create table if not exists public.user_items (
  user_id    uuid not null references auth.users(id) on delete cascade,
  item_key   text not null,
  source     text not null check (source in ('chest', 'shop', 'admin')),
  created_at timestamptz not null default now(),
  primary key (user_id, item_key)
);
alter table public.user_items enable row level security;
drop policy if exists "team items" on public.user_items;
create policy "team items" on public.user_items for select
  using (exists (select 1 from public.profiles p where p.id = user_id and p.team_id = private.my_team()));

create or replace function private.gems(uid uuid)
returns integer language sql stable security definer set search_path = '' as $$
  select (coalesce((select sum(amount) from public.gem_ledger where user_id = uid), 0)
        + coalesce((select sum(greatest(total - bonus_pts, 0) / 10) from public.daily_scores
                     where user_id = uid
                       and day >= (select value::date from public.app_config where key = 'gems_since')), 0))::integer
$$;

create or replace function public.my_gems()
returns integer language sql stable security definer set search_path = '' as $$
  select private.gems(auth.uid())
$$;

create or replace function private.give_gems(uid uuid, amt integer, src text, r text)
returns void language sql security definer set search_path = '' as $$
  insert into public.gem_ledger (user_id, amount, source, ref) values (uid, amt, src, r) on conflict do nothing
$$;

-- Bonus points keyed by text refs (chest days, quest days).
create or replace function private.give_bonus_text(uid uuid, d date, amt integer, src text, r text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.give_bonus(uid, d, amt, src, md5(src || ':' || r)::uuid);
end;
$$;

-- =========================================================================
-- Rings: Salah 5/5, deep work target, asleep on time, gym (Sunday rest counts)
-- =========================================================================

create or replace function private.rings_closed(uid uuid, d date)
returns integer language sql stable security definer set search_path = '' as $$
  select coalesce((
    select (f.salah in ('met', 'pause'))::int + (f.deep_work = 'met')::int
         + (f.sleep = 'met')::int + (f.gym in ('met', 'rest'))::int
      from public.day_flags f where f.user_id = uid and f.day = d), 0)
    + case when extract(dow from d) = 0
                and not exists (select 1 from public.day_flags f where f.user_id = uid and f.day = d)
           then 1 else 0 end
$$;

-- =========================================================================
-- Daily chest
-- =========================================================================

create table if not exists public.chests (
  id        uuid primary key default gen_random_uuid(),
  user_id   uuid not null references auth.users(id) on delete cascade,
  day       date not null,
  rarity    text not null check (rarity in ('common', 'uncommon', 'rare', 'epic', 'legendary')),
  kind      text not null check (kind in ('points', 'gems', 'freeze', 'item')),
  amount    integer,
  item_key  text,
  opened_at timestamptz not null default now(),
  unique (user_id, day)
);
alter table public.chests enable row level security;
drop policy if exists "own chests" on public.chests;
create policy "own chests" on public.chests for select using (user_id = auth.uid());

-- Chests opened since the last Rare or better.
create or replace function private.chest_pity(uid uuid)
returns integer language sql stable security definer set search_path = '' as $$
  select count(*)::integer from public.chests c
   where c.user_id = uid
     and c.opened_at > coalesce((select max(opened_at) from public.chests
                                  where user_id = uid and rarity in ('rare', 'epic', 'legendary')), '-infinity')
$$;

create or replace function private.chest_row(uid uuid)
returns table (rings_closed integer, unlocked boolean, opened boolean, pity integer,
               rarity text, reward_kind text, amount integer, item_name text)
language sql stable security definer set search_path = '' as $$
  with d as (select private.user_day(uid) as day)
  select private.rings_closed(uid, d.day), private.rings_closed(uid, d.day) >= 2, c.id is not null,
         private.chest_pity(uid), c.rarity, c.kind, c.amount,
         case c.item_key when 'aurora_frame' then 'Aurora Frame (legendary)' else c.item_key end
    from d left join public.chests c on c.user_id = uid and c.day = d.day
$$;

create or replace function public.chest_status()
returns table (rings_closed integer, unlocked boolean, opened boolean, pity integer,
               rarity text, reward_kind text, amount integer, item_name text)
language sql stable security definer set search_path = '' as $$
  select * from private.chest_row(auth.uid())
$$;

-- Roll on the server. 55% common, 25% uncommon, 12% rare, 7.5% epic, 0.5% legendary.
-- Every 10th chest without a Rare or better is at least Rare.
create or replace function public.open_chest()
returns table (rings_closed integer, unlocked boolean, opened boolean, pity integer,
               rarity text, reward_kind text, amount integer, item_name text)
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  d date;
  roll numeric;
  rar text; k text; amt integer; item text;
  cid uuid := gen_random_uuid();
  frz integer;
begin
  if private.my_team() is null then raise exception 'Not in a team'; end if;
  d := private.user_day(uid);
  perform pg_advisory_xact_lock(hashtext('chest:' || uid::text));
  if exists (select 1 from public.chests c where c.user_id = uid and c.day = d) then
    raise exception 'Already opened today';
  end if;
  if private.rings_closed(uid, d) < 2 then raise exception 'Close 2 rings first'; end if;

  roll := random() * 100;
  if private.chest_pity(uid) >= 9 then roll := 20 * random(); end if;  -- forces rare or better
  if    roll < 0.5  then rar := 'legendary';
  elsif roll < 8    then rar := 'epic';
  elsif roll < 20   then rar := 'rare';
  elsif roll < 45   then rar := 'uncommon';
  else                   rar := 'common';
  end if;

  select available into frz from public.freeze_wallet where user_id = uid;
  case rar
    when 'common'    then k := 'points'; amt := 3 + floor(random() * 4)::integer;
    when 'uncommon'  then k := 'points'; amt := 10;
    when 'rare'      then k := 'gems';   amt := 40;
    when 'epic'      then
      if coalesce(frz, 0) < 3 and random() < 0.5 then k := 'freeze'; amt := 1;
      else k := 'points'; amt := 25; end if;
    else                  k := 'item';   item := 'aurora_frame';
      if exists (select 1 from public.user_items where user_id = uid and item_key = item) then
        k := 'gems'; amt := 500; item := null;   -- already owned: a big gem payout instead
      end if;
  end case;

  insert into public.chests (id, user_id, day, rarity, kind, amount, item_key) values (cid, uid, d, rar, k, amt, item);
  if k = 'points' then perform private.give_bonus(uid, d, amt, 'chest', cid);
  elsif k = 'gems' then perform private.give_gems(uid, amt, 'chest', cid::text);
  elsif k = 'freeze' then
    insert into public.freeze_wallet (user_id) values (uid) on conflict do nothing;
    update public.freeze_wallet set available = least(available + 1, 3) where user_id = uid;
  else insert into public.user_items (user_id, item_key, source) values (uid, item, 'chest') on conflict do nothing;
  end if;
  if rar = 'legendary' then perform private.post_activity(uid, 'chest', rar, null); end if;

  return query select * from private.chest_row(uid);
end;
$$;

-- =========================================================================
-- Daily quests
-- =========================================================================

create table if not exists public.quest_pool (
  key     text primary key,
  tier    text not null check (tier in ('easy', 'medium', 'hard')),
  title   text not null,
  icon    text not null,
  metric  text not null,
  goal    integer not null check (goal > 0),
  men     boolean not null default false,   -- jamaat quests go to men only
  prayer  boolean not null default false,   -- skipped on excused days
  href    text not null,
  active  boolean not null default true
);
alter table public.quest_pool enable row level security;
drop policy if exists "read quests" on public.quest_pool;
create policy "read quests" on public.quest_pool for select using (auth.uid() is not null);

insert into public.quest_pool (key, tier, title, icon, metric, goal, men, prayer, href) values
  ('fajr_on_time',     'easy',   'Pray Fajr on time',                     '🌅', 'fajr_ok',        1,   false, true,  '/track/prayers'),
  ('isha_on_time',     'easy',   'Pray Isha on time',                     '🌙', 'isha_ok',        1,   false, true,  '/track/prayers'),
  ('prayers_3',        'easy',   '3 prayers on time',                     '🕌', 'prayers_ok',     3,   false, true,  '/track/prayers'),
  ('maghrib_jamaat',   'easy',   'Pray Maghrib with jamaat',              '🤝', 'maghrib_jamaat', 1,   true,  true,  '/track/prayers'),
  ('meals_3',          'easy',   'Log 3 meals',                           '🥗', 'meals',          3,   false, false, '/track/diet'),
  ('dw_30',            'easy',   '30 min of deep work',                   '🎯', 'dw_min',         30,  false, false, '/track/deep-work'),
  ('dw_start_10',      'easy',   'Start deep work before 10 AM',          '☀️', 'dw_before_10',   1,   false, false, '/track/deep-work'),
  ('gym_in',           'easy',   'Check in at the gym',                   '🏋️', 'gym',            1,   false, false, '/track/gym'),
  ('prayers_4',        'medium', '4 prayers on time',                     '🕌', 'prayers_ok',     4,   false, true,  '/track/prayers'),
  ('jamaat_3',         'medium', '3 prayers with jamaat',                 '🤝', 'jamaat',         3,   true,  true,  '/track/prayers'),
  ('dw_session_90',    'medium', 'One 90-minute deep work session',       '🎯', 'dw_session',     90,  false, false, '/track/deep-work'),
  ('dw_120',           'medium', '2 h of deep work',                      '⏳', 'dw_min',         120, false, false, '/track/deep-work'),
  ('gym_early',        'medium', 'Gym check-in before 9:30 PM',           '🏋️', 'gym_before_2130', 1,  false, false, '/track/gym'),
  ('diet_on_goal',     'medium', 'Eat on your calorie goal',              '🥗', 'diet_goal',      1,   false, false, '/track/diet'),
  ('rings_2',          'medium', 'Close 2 rings',                         '⭕', 'rings',          2,   false, false, '/'),
  ('all5_on_time',     'hard',   'All 5 prayers on time',                 '🕌', 'prayers_ok',     5,   false, true,  '/track/prayers'),
  ('jamaat_5',         'hard',   'All 5 prayers with jamaat',             '🤝', 'jamaat',         5,   true,  true,  '/track/prayers'),
  ('dw_before_3pm',    'hard',   '2 h deep work before 3 PM',             '⏱️', 'dw_before_15',   120, false, false, '/track/deep-work'),
  ('dw_240',           'hard',   '4 h of deep work',                      '🔥', 'dw_min',         240, false, false, '/track/deep-work'),
  ('rings_4',          'hard',   'Close all 4 rings',                     '💍', 'rings',          4,   false, false, '/'),
  ('kcal_5pct',        'hard',   'Calories within 5% of target',          '🎯', 'kcal_5pct',      1,   false, false, '/track/diet')
on conflict (key) do update set tier = excluded.tier, title = excluded.title, icon = excluded.icon,
  metric = excluded.metric, goal = excluded.goal, men = excluded.men, prayer = excluded.prayer, href = excluded.href;

create table if not exists public.quest_days (
  user_id   uuid not null references auth.users(id) on delete cascade,
  day       date not null,
  slot      integer not null check (slot between 1 and 3),
  quest_key text not null references public.quest_pool(key),
  done_at   timestamptz,
  primary key (user_id, day, slot)
);
alter table public.quest_days enable row level security;
drop policy if exists "own quests" on public.quest_days;
create policy "own quests" on public.quest_days for select using (user_id = auth.uid());

create or replace function private.local_ts(d date, t time, tz text)
returns timestamptz language sql immutable as $$
  select (d::timestamp + t + case when t < '08:00' then interval '1 day' else interval '0' end) at time zone tz
$$;

create or replace function private.quest_progress(uid uuid, d date, m text)
returns integer language plpgsql stable security definer set search_path = '' as $$
declare
  s public.settings%rowtype;
  tz text;
  v integer := 0;
  kcal numeric; meals integer;
begin
  select * into s from public.settings where user_id = uid;
  tz := coalesce(s.timezone, 'Asia/Karachi');
  case m
    when 'fajr_ok' then select count(*) into v from public.prayer_logs where user_id = uid and day = d and prayer = 'fajr' and status in ('on_time', 'jamaat');
    when 'isha_ok' then select count(*) into v from public.prayer_logs where user_id = uid and day = d and prayer = 'isha' and status in ('on_time', 'jamaat');
    when 'maghrib_jamaat' then select count(*) into v from public.prayer_logs where user_id = uid and day = d and prayer = 'maghrib' and status = 'jamaat';
    when 'prayers_ok' then select count(*) into v from public.prayer_logs where user_id = uid and day = d and status in ('on_time', 'jamaat');
    when 'jamaat' then select count(*) into v from public.prayer_logs where user_id = uid and day = d and status = 'jamaat';
    when 'meals' then select count(distinct meal) into v from public.meal_logs where user_id = uid and day = d;
    when 'dw_min' then
      select coalesce(sum(minutes), 0) into v from public.deep_work_sessions
       where user_id = uid and day = d and (source = 'manual' or ended_at is not null);
    when 'dw_session' then
      select coalesce(max(minutes), 0) into v from public.deep_work_sessions
       where user_id = uid and day = d and (source = 'manual' or ended_at is not null);
    when 'dw_before_10' then
      select count(*) into v from public.deep_work_sessions
       where user_id = uid and day = d and coalesce(started_at, created_at) < private.local_ts(d, '10:00', tz);
    when 'dw_before_15' then
      select coalesce(sum(minutes), 0) into v from public.deep_work_sessions
       where user_id = uid and day = d and (source = 'manual' or ended_at is not null)
         and coalesce(ended_at, created_at) <= private.local_ts(d, '15:00', tz);
    when 'gym' then select count(*) into v from public.gym_checkins where user_id = uid and day = d;
    when 'gym_before_2130' then
      select count(*) into v from public.gym_checkins where user_id = uid and day = d and checked_at < private.local_ts(d, '21:30', tz);
    when 'rings' then v := private.rings_closed(uid, d);
    when 'diet_goal' then select (diet_pts > 0)::int into v from public.daily_scores where user_id = uid and day = d;
    when 'kcal_5pct' then
      select count(distinct meal), coalesce(sum(kcal), 0) into meals, kcal from public.meal_logs where user_id = uid and day = d;
      v := (meals >= 3 and s.calorie_target is not null and abs(kcal - s.calorie_target) <= s.calorie_target * 0.05)::int;
    else v := 0;
  end case;
  return coalesce(v, 0);
end;
$$;

-- Pick (or keep) today's three quests: one per tier, stable for the day, different per person.
create or replace function private.assign_quests(uid uuid, d date)
returns void language plpgsql security definer set search_path = '' as $$
declare
  male boolean := (select gender = 'male' from public.profiles where id = uid);
  excused boolean := exists (select 1 from public.prayer_logs where user_id = uid and day = d and status = 'excused');
  t text; i integer := 0; cur text; pick text;
begin
  foreach t in array array['easy', 'medium', 'hard'] loop
    i := i + 1;
    select q.quest_key into cur from public.quest_days q where q.user_id = uid and q.day = d and q.slot = i;
    -- keep an assigned quest unless it became a prayer quest on an excused day
    if cur is not null and not (excused and (select prayer from public.quest_pool where key = cur)) then
      continue;
    end if;
    select p.key into pick from public.quest_pool p
     where p.tier = t and p.active
       and (not p.men or coalesce(male, false))
       and (not excused or not p.prayer)
       and not (p.metric in ('gym', 'gym_before_2130') and extract(dow from d) = 0)
     order by md5(uid::text || d::text || p.key) limit 1;
    continue when pick is null;
    insert into public.quest_days (user_id, day, slot, quest_key) values (uid, d, i, pick)
    on conflict (user_id, day, slot) do update set quest_key = excluded.quest_key, done_at = null
      where public.quest_days.done_at is null;
  end loop;
end;
$$;

-- Today's quests with progress; pays 10 gems per quest and +15 points for all three, once.
create or replace function public.my_quests()
returns table (slot integer, tier text, key text, title text, icon text, progress integer, goal integer, done boolean, href text)
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  d date;
  r record;
  p integer;
  n_done integer := 0; n integer := 0;
begin
  if private.my_team() is null then raise exception 'Not in a team'; end if;
  d := private.user_day(uid);
  perform private.assign_quests(uid, d);
  for r in select q.slot as s, q.done_at, p2.* from public.quest_days q join public.quest_pool p2 on p2.key = q.quest_key
            where q.user_id = uid and q.day = d order by q.slot loop
    n := n + 1;
    p := private.quest_progress(uid, d, r.metric);
    if r.done_at is null and p >= r.goal then
      update public.quest_days set done_at = now() where user_id = uid and day = d and quest_days.slot = r.s;
      perform private.give_gems(uid, 10, 'quest', d::text || ':' || r.s);
      r.done_at := now();
    end if;
    if r.done_at is not null then n_done := n_done + 1; end if;
    return query select r.s, r.tier, r.key, r.title, r.icon, least(p, r.goal), r.goal, r.done_at is not null, r.href;
  end loop;
  if n = 3 and n_done = 3 then
    perform private.give_bonus_text(uid, d, 15, 'quest', uid::text || ':' || d::text);
  end if;
end;
$$;

-- Admins add or switch off quests.
create or replace function public.admin_upsert_quest(p_key text, p_tier text, p_title text, p_icon text,
                                                     p_metric text, p_goal integer, p_men boolean, p_prayer boolean,
                                                     p_href text, p_active boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Admins only'; end if;
  if p_metric not in ('fajr_ok', 'isha_ok', 'maghrib_jamaat', 'prayers_ok', 'jamaat', 'meals', 'dw_min', 'dw_session',
                      'dw_before_10', 'dw_before_15', 'gym', 'gym_before_2130', 'rings', 'diet_goal', 'kcal_5pct') then
    raise exception 'Unknown measure';
  end if;
  insert into public.quest_pool (key, tier, title, icon, metric, goal, men, prayer, href, active)
  values (p_key, p_tier, p_title, p_icon, p_metric, p_goal, p_men, p_prayer, p_href, p_active)
  on conflict (key) do update set tier = excluded.tier, title = excluded.title, icon = excluded.icon,
    metric = excluded.metric, goal = excluded.goal, men = excluded.men, prayer = excluded.prayer,
    href = excluded.href, active = excluded.active;
end;
$$;
