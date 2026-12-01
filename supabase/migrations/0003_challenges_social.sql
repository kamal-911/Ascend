-- Ascend phase 3: challenges, rivals, seasons, team feed, reactions, alerts, daily quotes.
-- Run once in the Supabase SQL Editor after 0002.

-- =========================================================================
-- Tables
-- =========================================================================

-- Rewards from challenges and rivals, added to a day's points (never doubled).
create table public.bonus_points (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  day        date not null,
  amount     integer not null check (amount between 0 and 1000),
  source     text not null check (source in ('challenge', 'rival')),
  ref        uuid not null,
  created_at timestamptz not null default now(),
  unique (user_id, source, ref)
);

alter table public.daily_scores add column bonus_pts integer not null default 0;

create table public.challenges (
  id           uuid primary key default gen_random_uuid(),
  team_id      uuid not null references public.teams(id) on delete cascade,
  kind         text not null check (kind in ('individual', 'unison', 'duo')),
  title        text not null check (char_length(title) between 2 and 60),
  description  text check (char_length(description) <= 300),
  metric       text not null check (metric in ('points', 'deep_work_hours', 'deep_work_days', 'gym_checkins',
                 'fajr_on_time', 'prayers_on_time', 'jamaat_prayers', 'perfect_days',
                 'sleep_on_time_days', 'diet_days')),
  target       numeric check (target > 0),
  reward       integer not null default 0 check (reward between 0 and 1000),
  start_day    date not null,
  end_day      date not null,
  status       text not null default 'active' check (status in ('active', 'done', 'cancelled')),
  created_by   uuid references auth.users(id) on delete set null,
  created_at   timestamptz not null default now(),
  finalized_at timestamptz,
  check (end_day >= start_day and end_day - start_day <= 62),
  check (kind = 'duo' or target is not null)
);

-- Duo pairs, drawn at random when a duo challenge is created.
create table public.challenge_members (
  challenge_id uuid not null references public.challenges(id) on delete cascade,
  user_id      uuid not null references auth.users(id) on delete cascade,
  pair_no      integer not null,
  primary key (challenge_id, user_id)
);

create table public.challenge_results (
  challenge_id uuid not null references public.challenges(id) on delete cascade,
  user_id      uuid not null references auth.users(id) on delete cascade,
  value        numeric not null,
  won          boolean not null,
  primary key (challenge_id, user_id)
);

create table public.rivalries (
  id          uuid primary key default gen_random_uuid(),
  team_id     uuid not null references public.teams(id) on delete cascade,
  week_start  date not null,
  challenger  uuid not null references auth.users(id) on delete cascade,
  opponent    uuid not null references auth.users(id) on delete cascade,
  status      text not null default 'pending' check (status in ('pending', 'active', 'declined', 'cancelled', 'done')),
  winner      uuid references auth.users(id) on delete set null,
  challenger_pts integer,
  opponent_pts   integer,
  created_at  timestamptz not null default now(),
  check (challenger <> opponent)
);
create index on public.rivalries (team_id, week_start);

create table public.season_results (
  team_id uuid not null references public.teams(id) on delete cascade,
  month   date not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  rank    integer not null check (rank between 1 and 3),
  points  integer not null,
  primary key (team_id, month, user_id)
);
create table public.seasons_done (
  team_id uuid not null references public.teams(id) on delete cascade,
  month   date not null,
  primary key (team_id, month)
);

-- Team feed: medals, level-ups, season badges, challenge wins, rival wins. Never any log data.
create table public.activity (
  id         bigint generated always as identity primary key,
  team_id    uuid not null references public.teams(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  kind       text not null check (kind in ('medal', 'level', 'season', 'challenge', 'rival')),
  ref        text,
  tier       integer,
  created_at timestamptz not null default now()
);
create index on public.activity (team_id, id desc);

create table public.reactions (
  activity_id bigint not null references public.activity(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade default auth.uid(),
  emoji       text not null check (emoji in ('🔥', '👏', '💪', '🤲', '⭐')),
  created_at  timestamptz not null default now(),
  primary key (activity_id, user_id, emoji)
);

-- In-app alerts. The app turns kind + data into text.
create table public.notifications (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references auth.users(id) on delete cascade,
  kind       text not null,
  data       jsonb not null default '{}',
  created_at timestamptz not null default now(),
  read_at    timestamptz
);
create index on public.notifications (user_id, id desc);

create table public.quotes (
  id         integer generated always as identity primary key,
  team_id    uuid references public.teams(id) on delete cascade,  -- null = built-in, shared by all teams
  kind       text not null check (kind in ('quran', 'hadith', 'general')),
  text       text not null check (char_length(text) between 5 and 500),
  reference  text not null check (char_length(reference) between 2 and 120),
  active     boolean not null default true,
  created_at timestamptz not null default now()
);

-- =========================================================================
-- Helpers
-- =========================================================================

create or replace function private.week_start(d date)
returns date language sql immutable as $$
  select d - (extract(isodow from d)::integer - 1)
$$;

create or replace function private.team_members(t uuid)
returns setof uuid language sql stable security definer set search_path = '' as $$
  select id from public.profiles where team_id = t and not disabled and onboarded
$$;

create or replace function private.notify(uid uuid, k text, d jsonb)
returns void language sql security definer set search_path = '' as $$
  insert into public.notifications (user_id, kind, data) values (uid, k, d)
$$;

create or replace function private.who(uid uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', id, 'username', username, 'display_name', display_name,
                            'avatar_url', avatar_url, 'accent', accent, 'show_frame', show_frame)
    from public.profiles where id = uid
$$;

create or replace function private.post_activity(uid uuid, k text, r text, t integer)
returns void language plpgsql security definer set search_path = '' as $$
declare tm uuid;
begin
  select team_id into tm from public.profiles where id = uid;
  if tm is null then return; end if;
  if k in ('medal', 'level') and exists (
       select 1 from public.activity a
        where a.user_id = uid and a.kind = k and a.ref is not distinct from r and a.tier is not distinct from t) then
    return;
  end if;
  insert into public.activity (team_id, user_id, kind, ref, tier) values (tm, uid, k, r, t);
end;
$$;

-- Give bonus points once per (user, source, ref) and rescore that day.
create or replace function private.give_bonus(uid uuid, d date, amt integer, src text, r uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if amt <= 0 then return; end if;
  insert into public.bonus_points (user_id, day, amount, source, ref)
  values (uid, d, amt, src, r) on conflict do nothing;
  if found then perform private.score_day(uid, d); end if;
end;
$$;

-- A user's value for a challenge metric over a date range.
create or replace function private.metric_value(uid uuid, m text, d1 date, d2 date)
returns numeric language plpgsql stable security definer set search_path = '' as $$
declare v numeric;
begin
  case m
    when 'points' then
      select coalesce(sum(total - bonus_pts), 0) into v from public.daily_scores
       where user_id = uid and day between d1 and d2;
    when 'deep_work_hours' then
      select round(coalesce(sum(minutes), 0) / 60.0, 1) into v from public.deep_work_sessions
       where user_id = uid and day between d1 and d2 and (source = 'manual' or ended_at is not null);
    when 'deep_work_days' then
      select count(*) into v from public.day_flags where user_id = uid and day between d1 and d2 and deep_work = 'met';
    when 'gym_checkins' then
      select count(*) into v from public.gym_checkins where user_id = uid and day between d1 and d2;
    when 'fajr_on_time' then
      select count(*) into v from public.prayer_logs
       where user_id = uid and day between d1 and d2 and prayer = 'fajr' and status in ('on_time', 'jamaat', 'excused');
    when 'prayers_on_time' then
      select count(*) into v from public.prayer_logs
       where user_id = uid and day between d1 and d2 and status in ('on_time', 'jamaat', 'excused');
    when 'jamaat_prayers' then
      select count(*) into v from public.prayer_logs
       where user_id = uid and day between d1 and d2 and status = 'jamaat';
    when 'perfect_days' then
      select count(*) into v from public.daily_scores where user_id = uid and day between d1 and d2 and perfect;
    when 'sleep_on_time_days' then
      select count(*) into v from public.day_flags where user_id = uid and day between d1 and d2 and sleep = 'met';
    when 'diet_days' then
      select count(*) into v from public.day_flags where user_id = uid and day between d1 and d2 and diet = 'met';
    else v := 0;
  end case;
  return coalesce(v, 0);
end;
$$;

-- =========================================================================
-- Finalizing (runs lazily whenever someone opens Compete; safe to repeat)
-- Results lock once the last day can no longer be edited (2 days after it).
-- =========================================================================

create or replace function private.finalize_challenges(t uuid, today date)
returns void language plpgsql security definer set search_path = '' as $$
declare
  c public.challenges;
  u uuid;
  v numeric;
  total numeric;
  best numeric;
  ok boolean;
  n integer;
begin
  for c in select * from public.challenges
            where team_id = t and status = 'active' and end_day + 2 <= today
            for update skip locked loop
    if c.kind = 'individual' then
      for u in select private.team_members(t) loop
        v := private.metric_value(u, c.metric, c.start_day, c.end_day);
        insert into public.challenge_results values (c.id, u, v, v >= c.target) on conflict do nothing;
      end loop;
    elsif c.kind = 'unison' then
      total := 0;
      for u in select private.team_members(t) loop
        v := private.metric_value(u, c.metric, c.start_day, c.end_day);
        total := total + v;
        insert into public.challenge_results values (c.id, u, v, false) on conflict do nothing;
      end loop;
      if total >= c.target then
        update public.challenge_results set won = true where challenge_id = c.id;
      end if;
    else -- duo: best average per pair wins
      for u in select user_id from public.challenge_members where challenge_id = c.id loop
        insert into public.challenge_results
        values (c.id, u, private.metric_value(u, c.metric, c.start_day, c.end_day), false) on conflict do nothing;
      end loop;
      select max(a) into best from (
        select avg(r.value) a from public.challenge_results r
          join public.challenge_members m on m.challenge_id = r.challenge_id and m.user_id = r.user_id
         where r.challenge_id = c.id group by m.pair_no) x;
      if best > 0 then
        update public.challenge_results r set won = true
         from public.challenge_members m
         where r.challenge_id = c.id and m.challenge_id = c.id and m.user_id = r.user_id
           and m.pair_no in (
             select m2.pair_no from public.challenge_results r2
               join public.challenge_members m2 on m2.challenge_id = r2.challenge_id and m2.user_id = r2.user_id
              where r2.challenge_id = c.id group by m2.pair_no having avg(r2.value) = best);
      end if;
    end if;

    update public.challenges set status = 'done', finalized_at = now() where id = c.id;

    for u, ok in select user_id, won from public.challenge_results where challenge_id = c.id loop
      perform private.notify(u, 'challenge_result',
        jsonb_build_object('challenge_id', c.id, 'title', c.title, 'won', ok, 'reward', c.reward));
      if ok then
        perform private.give_bonus(u, c.end_day, c.reward, 'challenge', c.id);
        perform private.post_activity(u, 'challenge', c.title, null);
        if c.kind = 'unison' then
          select count(*) into n from public.challenge_results r join public.challenges ch on ch.id = r.challenge_id
           where r.user_id = u and r.won and ch.kind = 'unison';
          perform private.award(u, 'unison_hero', private.tier_for(n, array[5, 20, 50]), n);
        end if;
      end if;
    end loop;
  end loop;
end;
$$;

create or replace function private.finalize_rivals(t uuid, today date)
returns void language plpgsql security definer set search_path = '' as $$
declare
  r public.rivalries;
  a integer; b integer; w uuid; l uuid; n integer;
begin
  -- Invites nobody answered expire when their week ends.
  update public.rivalries set status = 'cancelled'
   where team_id = t and status = 'pending' and week_start + 6 < today;

  for r in select * from public.rivalries
            where team_id = t and status = 'active' and week_start + 6 + 2 <= today
            for update skip locked loop
    a := private.metric_value(r.challenger, 'points', r.week_start, r.week_start + 6);
    b := private.metric_value(r.opponent, 'points', r.week_start, r.week_start + 6);
    w := case when a > b then r.challenger when b > a then r.opponent end;
    l := case when a > b then r.opponent when b > a then r.challenger end;
    update public.rivalries set status = 'done', winner = w, challenger_pts = a, opponent_pts = b where id = r.id;
    perform private.notify(r.challenger, 'rival_result',
      jsonb_build_object('rival_id', r.id, 'opponent', private.who(r.opponent), 'won', w = r.challenger, 'tie', w is null, 'me', a, 'them', b));
    perform private.notify(r.opponent, 'rival_result',
      jsonb_build_object('rival_id', r.id, 'opponent', private.who(r.challenger), 'won', w = r.opponent, 'tie', w is null, 'me', b, 'them', a));
    if w is not null then
      perform private.give_bonus(w, r.week_start + 6, 50, 'rival', r.id);
      perform private.post_activity(w, 'rival', (select username from public.profiles where id = l), null);
      select count(*) into n from public.rivalries where winner = w and status = 'done';
      perform private.award(w, 'rival_slayer', private.tier_for(n, array[5, 15, 40]), n);
    end if;
  end loop;
end;
$$;

create or replace function private.finalize_seasons(t uuid, today date)
returns void language plpgsql security definer set search_path = '' as $$
declare
  m date;
  first_month date;
  r record;
  c integer; f integer;
begin
  select date_trunc('month', created_at)::date into first_month from public.teams where id = t;
  m := first_month;
  while (m + interval '1 month')::date - 1 + 2 <= today loop
    if not exists (select 1 from public.seasons_done where team_id = t and month = m) then
      insert into public.seasons_done values (t, m);
      for r in
        select * from (
          select ds.user_id, sum(ds.total)::integer pts, (rank() over (order by sum(ds.total) desc))::integer rk
            from public.daily_scores ds
           where ds.user_id in (select private.team_members(t))
             and ds.day between m and (m + interval '1 month')::date - 1
           group by ds.user_id having sum(ds.total) > 0) x
         where rk <= 3
      loop
        insert into public.season_results values (t, m, r.user_id, r.rk, r.pts);
        perform private.post_activity(r.user_id, 'season', to_char(m, 'YYYY-MM'), r.rk);
        perform private.notify(r.user_id, 'season', jsonb_build_object('month', m, 'rank', r.rk));
        select count(*), count(*) filter (where rank = 1) into c, f
          from public.season_results where user_id = r.user_id;
        perform private.award(r.user_id, 'season_podium',
          case when f >= 3 then 3 when c >= 3 then 2 else 1 end, c);
      end loop;
    end if;
    m := (m + interval '1 month')::date;
  end loop;
end;
$$;

create or replace function private.finalize_all(t uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare today date := public.current_day();
begin
  if t is null then return; end if;
  perform private.finalize_challenges(t, today);
  perform private.finalize_rivals(t, today);
  perform private.finalize_seasons(t, today);
end;
$$;

-- =========================================================================
-- Feed triggers
-- =========================================================================

create or replace function private.medal_activity()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' or new.tier > old.tier then
    perform private.post_activity(new.user_id, 'medal', new.key, new.tier);
  end if;
  return null;
end;
$$;
create trigger medal_activity after insert or update of tier on public.medals
  for each row execute function private.medal_activity();

create or replace function private.level_activity()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  now_xp integer := private.xp(new.user_id);
  old_xp integer := now_xp - (new.total - case when tg_op = 'UPDATE' then old.total else 0 end);
  lvl_new integer; lvl_old integer;
begin
  if old_xp = now_xp then return null; end if;
  select coalesce(max(n), 1) into lvl_new from generate_series(1, 50) n where 100 * n * (n - 1) <= now_xp;
  select coalesce(max(n), 1) into lvl_old from generate_series(1, 50) n where 100 * n * (n - 1) <= old_xp;
  if lvl_new > lvl_old then
    perform private.post_activity(new.user_id, 'level', null, lvl_new);
  end if;
  return null;
end;
$$;
create trigger level_activity after insert or update of total on public.daily_scores
  for each row execute function private.level_activity();

create or replace function private.reaction_notify()
returns trigger language plpgsql security definer set search_path = '' as $$
declare a public.activity;
begin
  select * into a from public.activity where id = new.activity_id;
  if a.user_id <> new.user_id then
    perform private.notify(a.user_id, 'reaction', jsonb_build_object(
      'from', private.who(new.user_id), 'emoji', new.emoji,
      'activity', jsonb_build_object('id', a.id, 'kind', a.kind, 'ref', a.ref, 'tier', a.tier)));
  end if;
  return null;
end;
$$;
create trigger reaction_notify after insert on public.reactions
  for each row execute function private.reaction_notify();

-- =========================================================================
-- RPCs: challenges
-- =========================================================================

create or replace function public.admin_create_challenge(
  p_kind text, p_title text, p_description text, p_metric text,
  p_target numeric, p_reward integer, p_start date, p_end date)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  t uuid := private.my_team();
  cid uuid;
  u uuid;
  i integer := 0;
  n integer;
begin
  if not private.is_admin() then raise exception 'Admins only'; end if;
  if p_start < public.current_day() - 31 then raise exception 'Start date is too far in the past'; end if;
  if p_end < public.current_day() then raise exception 'End date has already passed'; end if;
  select count(*) into n from private.team_members(t);
  if p_kind = 'duo' and n < 4 then raise exception 'Duo challenges need at least 4 members'; end if;

  insert into public.challenges (team_id, kind, title, description, metric, target, reward, start_day, end_day, created_by)
  values (t, p_kind, trim(p_title), nullif(trim(coalesce(p_description, '')), ''), p_metric,
          case when p_kind = 'duo' then null else p_target end, coalesce(p_reward, 0), p_start, p_end, auth.uid())
  returning id into cid;

  if p_kind = 'duo' then
    -- Random pairs; with an odd count the last person joins the last pair.
    for u in select m from private.team_members(t) m order by random() loop
      insert into public.challenge_members values (cid, u, least(i / 2, n / 2 - 1));
      i := i + 1;
    end loop;
  end if;

  for u in select private.team_members(t) loop
    perform private.notify(u, 'challenge_new', jsonb_build_object('challenge_id', cid, 'title', trim(p_title), 'kind', p_kind));
  end loop;
  return cid;
end;
$$;

create or replace function public.admin_cancel_challenge(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Admins only'; end if;
  update public.challenges set status = 'cancelled'
   where id = p_id and team_id = private.my_team() and status = 'active';
  if not found then raise exception 'Challenge not found or already finished'; end if;
end;
$$;

-- Everything the Compete screen needs. Coworkers see completion and ranks, never values.
create or replace function public.challenges_overview()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  t uuid := private.my_team();
  today date;
  c public.challenges;
  out jsonb := '[]';
  item jsonb;
  members jsonb;
  pairs jsonb;
  my_v numeric;
  team_v numeric;
  my_pair integer;
begin
  if t is null then raise exception 'Not in a team'; end if;
  perform private.finalize_all(t);
  today := public.current_day();

  for c in select * from public.challenges
            where team_id = t and (status = 'active' or (status = 'done' and end_day >= today - 21))
            order by status, end_day loop
    item := jsonb_build_object('id', c.id, 'kind', c.kind, 'title', c.title, 'description', c.description,
      'metric', c.metric, 'target', c.target, 'reward', c.reward, 'start_day', c.start_day, 'end_day', c.end_day,
      'status', c.status, 'started', c.start_day <= today);

    if c.status = 'done' then
      select value into my_v from public.challenge_results where challenge_id = c.id and user_id = me;
      item := item || jsonb_build_object('my_value', my_v,
        'my_won', (select won from public.challenge_results where challenge_id = c.id and user_id = me),
        'winners', (select coalesce(jsonb_agg(private.who(user_id)), '[]') from public.challenge_results
                     where challenge_id = c.id and won));
      if c.kind = 'unison' then
        item := item || jsonb_build_object('team_value',
          (select sum(value) from public.challenge_results where challenge_id = c.id));
      end if;
    else
      my_v := case when c.kind = 'duo' and not exists (
                     select 1 from public.challenge_members where challenge_id = c.id and user_id = me)
                   then null else private.metric_value(me, c.metric, c.start_day, least(c.end_day, today)) end;
      item := item || jsonb_build_object('my_value', my_v);

      if c.kind = 'individual' then
        select coalesce(jsonb_agg(private.who(u) || jsonb_build_object(
                 'done', private.metric_value(u, c.metric, c.start_day, least(c.end_day, today)) >= c.target)), '[]')
          into members from private.team_members(t) u;
        item := item || jsonb_build_object('members', members);
      elsif c.kind = 'unison' then
        select coalesce(sum(private.metric_value(u, c.metric, c.start_day, least(c.end_day, today))), 0)
          into team_v from private.team_members(t) u;
        item := item || jsonb_build_object('team_value', team_v,
          'contributors', (select count(*) from private.team_members(t)));
      else
        select pair_no into my_pair from public.challenge_members where challenge_id = c.id and user_id = me;
        select coalesce(jsonb_agg(jsonb_build_object('pair_no', pair_no, 'rank', rk, 'mine', pair_no = my_pair,
                 'members', mem, 'avg', case when pair_no = my_pair then a end) order by rk), '[]')
          into pairs
          from (select m.pair_no,
                       avg(private.metric_value(m.user_id, c.metric, c.start_day, least(c.end_day, today))) a,
                       rank() over (order by avg(private.metric_value(m.user_id, c.metric, c.start_day, least(c.end_day, today))) desc) rk,
                       jsonb_agg(private.who(m.user_id)) mem
                  from public.challenge_members m where m.challenge_id = c.id group by m.pair_no) x;
        item := item || jsonb_build_object('pairs', pairs);
      end if;
    end if;
    out := out || jsonb_build_array(item);
  end loop;
  return out;
end;
$$;

-- =========================================================================
-- RPCs: rivals (unlock at level 5; weekly points head-to-head, winner +50)
-- =========================================================================

create or replace function public.rival_invite(p_opponent uuid, p_next_week boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  t uuid := private.my_team();
  ws date := private.week_start(public.current_day()) + case when p_next_week then 7 else 0 end;
  rid uuid;
begin
  if t is null then raise exception 'Not in a team'; end if;
  if private.level(me) < 5 then raise exception 'Rivals unlock at level 5'; end if;
  if p_opponent not in (select private.team_members(t)) or p_opponent = me then
    raise exception 'Pick a teammate';
  end if;
  if exists (select 1 from public.rivalries where week_start = ws and status = 'active'
              and me in (challenger, opponent)) then
    raise exception 'You already have a rival that week';
  end if;
  if exists (select 1 from public.rivalries where week_start = ws and status = 'active'
              and p_opponent in (challenger, opponent)) then
    raise exception 'They already have a rival that week';
  end if;
  if exists (select 1 from public.rivalries where week_start = ws and status = 'pending'
              and challenger = me) then
    raise exception 'You already sent an invite for that week. Cancel it first.';
  end if;
  insert into public.rivalries (team_id, week_start, challenger, opponent)
  values (t, ws, me, p_opponent) returning id into rid;
  perform private.notify(p_opponent, 'rival_invite',
    jsonb_build_object('rival_id', rid, 'from', private.who(me), 'week_start', ws));
  return rid;
end;
$$;

create or replace function public.rival_respond(p_id uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare r public.rivalries;
begin
  select * into r from public.rivalries where id = p_id and opponent = auth.uid() and status = 'pending' for update;
  if not found then raise exception 'Invite not found'; end if;
  if p_accept then
    if exists (select 1 from public.rivalries where week_start = r.week_start and status = 'active'
                and (r.challenger in (challenger, opponent) or r.opponent in (challenger, opponent))) then
      raise exception 'One of you already has a rival that week';
    end if;
    update public.rivalries set status = 'active' where id = p_id;
    -- Other open invites to or from either of you for that week lapse.
    update public.rivalries set status = 'cancelled'
     where week_start = r.week_start and status = 'pending' and id <> p_id
       and (challenger in (r.challenger, r.opponent) or opponent in (r.challenger, r.opponent));
  else
    update public.rivalries set status = 'declined' where id = p_id;
  end if;
  perform private.notify(r.challenger, case when p_accept then 'rival_accepted' else 'rival_declined' end,
    jsonb_build_object('rival_id', r.id, 'from', private.who(r.opponent), 'week_start', r.week_start));
end;
$$;

create or replace function public.rival_cancel(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.rivalries set status = 'cancelled'
   where id = p_id and challenger = auth.uid() and status = 'pending';
  if not found then raise exception 'Invite not found'; end if;
end;
$$;

create or replace function public.rivals_overview()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  t uuid := private.my_team();
begin
  if t is null then raise exception 'Not in a team'; end if;
  perform private.finalize_all(t);
  return jsonb_build_object(
    'level', private.level(me),
    'this_week', private.week_start(public.current_day()),
    'wins', (select count(*) from public.rivalries where winner = me and status = 'done'),
    'rivalries', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', r.id, 'week_start', r.week_start, 'status', r.status,
        'incoming', r.opponent = me,
        'them', private.who(case when r.challenger = me then r.opponent else r.challenger end),
        'my_pts', case when r.status = 'done' then case when r.challenger = me then r.challenger_pts else r.opponent_pts end
                       else private.metric_value(me, 'points', r.week_start, r.week_start + 6)::integer end,
        'their_pts', case when r.status = 'done' then case when r.challenger = me then r.opponent_pts else r.challenger_pts end
                       else private.metric_value(case when r.challenger = me then r.opponent else r.challenger end,
                                                 'points', r.week_start, r.week_start + 6)::integer end,
        'won', r.winner = me, 'tie', r.status = 'done' and r.winner is null
      ) order by r.week_start desc, r.created_at desc), '[]')
      from (select * from public.rivalries
             where me in (challenger, opponent)
               and (status in ('pending', 'active') or (status = 'done' and week_start >= public.current_day() - 63))
             order by week_start desc limit 12) r));
end;
$$;

-- =========================================================================
-- RPCs: feed, alerts, quotes, seasons
-- =========================================================================

create or replace function public.team_feed(p_before bigint default null)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x order by (x->>'id')::bigint desc), '[]') from (
    select jsonb_build_object(
      'id', a.id, 'kind', a.kind, 'ref', a.ref, 'tier', a.tier, 'created_at', a.created_at,
      'user', private.who(a.user_id),
      'reactions', (select coalesce(jsonb_object_agg(emoji, cnt), '{}') from (
          select emoji, count(*) cnt from public.reactions where activity_id = a.id group by emoji) r),
      'mine', (select coalesce(jsonb_agg(emoji), '[]') from public.reactions where activity_id = a.id and user_id = auth.uid())
    ) x
    from public.activity a
    where a.team_id = private.my_team() and (p_before is null or a.id < p_before)
    order by a.id desc limit 30) s
$$;

create or replace function public.mark_notifications_read()
returns void language sql security definer set search_path = '' as $$
  update public.notifications set read_at = now() where user_id = auth.uid() and read_at is null
$$;

-- Same quote for everyone in the team each day.
create or replace function public.daily_quote()
returns table (kind text, text text, reference text)
language sql stable security definer set search_path = '' as $$
  with q as (
    select q.kind, q.text, q.reference, row_number() over (order by q.id) - 1 rn, count(*) over () n
      from public.quotes q
     where q.active and (q.team_id is null or q.team_id = private.my_team()))
  select kind, text, reference from q
   where rn = ((public.current_day() - date '2026-01-01') % n + n) % n
$$;

-- =========================================================================
-- Security
-- =========================================================================

alter table public.bonus_points      enable row level security;
alter table public.challenges        enable row level security;
alter table public.challenge_members enable row level security;
alter table public.challenge_results enable row level security;  -- read only through challenges_overview
alter table public.rivalries         enable row level security;  -- read only through rivals_overview
alter table public.season_results    enable row level security;
alter table public.seasons_done      enable row level security;
alter table public.activity          enable row level security;
alter table public.reactions         enable row level security;
alter table public.notifications     enable row level security;
alter table public.quotes            enable row level security;

create policy own_read on public.bonus_points for select using (user_id = auth.uid());
create policy team_read on public.challenges for select using (team_id = private.my_team());
create policy team_read on public.challenge_members for select
  using (exists (select 1 from public.challenges c where c.id = challenge_id and c.team_id = private.my_team()));
create policy team_read on public.season_results for select using (team_id = private.my_team());
create policy team_read on public.activity for select using (team_id = private.my_team());
create policy team_read on public.reactions for select
  using (exists (select 1 from public.activity a where a.id = activity_id and a.team_id = private.my_team()));
create policy own_insert on public.reactions for insert
  with check (user_id = auth.uid()
              and exists (select 1 from public.activity a where a.id = activity_id and a.team_id = private.my_team()));
create policy own_delete on public.reactions for delete using (user_id = auth.uid());
create policy own_read on public.notifications for select using (user_id = auth.uid());
create policy own_update on public.notifications for update using (user_id = auth.uid());
create policy read_quotes on public.quotes for select
  using (team_id is null or team_id = private.my_team());
create policy admin_insert on public.quotes for insert with check (private.is_admin() and team_id = private.my_team());
create policy admin_update on public.quotes for update using (private.is_admin() and team_id = private.my_team());
create policy admin_delete on public.quotes for delete using (private.is_admin() and team_id = private.my_team());

revoke all on public.bonus_points, public.challenges, public.challenge_members, public.challenge_results,
  public.rivalries, public.season_results, public.seasons_done, public.activity, public.reactions,
  public.notifications, public.quotes from anon, authenticated;
grant select on public.bonus_points, public.challenges, public.challenge_members, public.season_results,
  public.activity, public.reactions, public.notifications, public.quotes to authenticated;
grant insert, delete on public.reactions to authenticated;
grant update (read_at) on public.notifications to authenticated;
grant insert (team_id, kind, text, reference), update (active), delete on public.quotes to authenticated;

revoke all on all functions in schema private from public, anon, authenticated;
grant execute on function private.my_team(), private.is_admin(), private.can_edit_day(date),
  private.user_tz(uuid), private.day_key(timestamptz, text) to authenticated;
revoke execute on function public.admin_create_challenge(text, text, text, text, numeric, integer, date, date),
  public.admin_cancel_challenge(uuid), public.challenges_overview(), public.rival_invite(uuid, boolean),
  public.rival_respond(uuid, boolean), public.rival_cancel(uuid), public.rivals_overview(),
  public.team_feed(bigint), public.mark_notifications_read(), public.daily_quote() from public, anon;
grant execute on function public.admin_create_challenge(text, text, text, text, numeric, integer, date, date),
  public.admin_cancel_challenge(uuid), public.challenges_overview(), public.rival_invite(uuid, boolean),
  public.rival_respond(uuid, boolean), public.rival_cancel(uuid), public.rivals_overview(),
  public.team_feed(bigint), public.mark_notifications_read(), public.daily_quote() to authenticated;
-- =========================================================================
-- Points engine: same as before, plus bonus points from challenges and rivals.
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

-- =========================================================================
-- Built-in quotes (admins can add more for their own team)
-- =========================================================================

insert into public.quotes (kind, text, reference) values
('quran', 'So verily, with hardship comes ease. Verily, with hardship comes ease.', 'Quran 94:5-6'),
('hadith', 'The most beloved deeds to Allah are those done regularly, even if they are few.', 'Sahih al-Bukhari 6464'),
('general', 'You do not rise to the level of your goals. You fall to the level of your systems.', 'James Clear, Atomic Habits'),
('quran', 'Allah does not burden a soul beyond that it can bear.', 'Quran 2:286'),
('hadith', 'Actions are judged by intentions, and every person will get what they intended.', 'Sahih al-Bukhari 1'),
('general', 'Every action you take is a vote for the type of person you wish to become.', 'James Clear, Atomic Habits'),
('quran', 'Indeed, Allah will not change the condition of a people until they change what is in themselves.', 'Quran 13:11'),
('hadith', 'The strong believer is better and more beloved to Allah than the weak believer, while there is good in both.', 'Sahih Muslim 2664'),
('general', 'The impediment to action advances action. What stands in the way becomes the way.', 'Marcus Aurelius, Meditations 5.20'),
('quran', 'O you who have believed, seek help through patience and prayer. Indeed, Allah is with the patient.', 'Quran 2:153'),
('hadith', 'There are two blessings which many people lose: health and free time.', 'Sahih al-Bukhari 6412'),
('general', 'Waste no more time arguing about what a good man should be. Be one.', 'Marcus Aurelius, Meditations 10.16'),
('quran', 'And that there is not for man except that for which he strives.', 'Quran 53:39'),
('hadith', 'Take advantage of five before five: your youth before your old age, your health before your sickness, your wealth before your poverty, your free time before your busyness, and your life before your death.', 'Al-Mustadrak al-Hakim 7846'),
('general', 'First say to yourself what you would be; and then do what you have to do.', 'Epictetus, Discourses 3.23'),
('quran', 'And those who strive for Us, We will surely guide them to Our ways.', 'Quran 29:69'),
('hadith', 'Whoever prays Fajr is under the protection of Allah.', 'Sahih Muslim 657'),
('general', 'Well begun is half done.', 'Aristotle'),
('quran', 'So do not weaken and do not grieve, and you will be superior if you are believers.', 'Quran 3:139'),
('hadith', 'Prayer in congregation is twenty-seven times better than prayer offered alone.', 'Sahih al-Bukhari 645'),
('general', 'We are what we repeatedly do. Excellence, then, is not an act, but a habit.', 'Will Durant, The Story of Philosophy'),
('quran', 'My Lord, increase me in knowledge.', 'Quran 20:114'),
('hadith', 'O Allah, bless my nation in their early mornings.', 'Sunan Abi Dawud 2606'),
('general', 'Motivation is what gets you started. Habit is what keeps you going.', 'Jim Ryun'),
('quran', 'And whoever relies upon Allah, then He is sufficient for him.', 'Quran 65:3'),
('hadith', 'The son of Adam does not fill any vessel worse than his stomach.', 'Jami at-Tirmidhi 2380'),
('general', 'If you want to go fast, go alone. If you want to go far, go together.', 'African proverb'),
('quran', 'By time, indeed mankind is in loss, except for those who have believed and done righteous deeds and advised each other to truth and advised each other to patience.', 'Quran 103:1-3'),
('hadith', 'Tie your camel, and then rely upon Allah.', 'Jami at-Tirmidhi 2517'),
('general', 'Success is the sum of small efforts, repeated day in and day out.', 'Robert Collier'),
('quran', 'And it is He who has made the night for you as clothing and sleep a means for rest, and has made the day a resurrection.', 'Quran 25:47'),
('hadith', 'The Prophet disliked sleeping before the Isha prayer and talking after it.', 'Sahih al-Bukhari 568'),
('general', 'The best time to plant a tree was 20 years ago. The second best time is now.', 'Chinese proverb'),
('quran', 'Do not despair of the mercy of Allah.', 'Quran 39:53'),
('hadith', 'None of you truly believes until he loves for his brother what he loves for himself.', 'Sahih al-Bukhari 13'),
('general', 'Who you are, what you think, feel, and do, what you love, is the sum of what you focus on.', 'Winifred Gallagher, Rapt'),
('quran', 'Eat and drink, but be not excessive.', 'Quran 7:31'),
('hadith', 'The religion is easy. So do not overburden yourselves, but be moderate, do what is near to perfection, and receive the good tidings.', 'Sahih al-Bukhari 39'),
('quran', 'And when the prayer has been concluded, disperse within the land and seek from the bounty of Allah, and remember Allah often that you may succeed.', 'Quran 62:10'),
('hadith', 'Whoever treads a path seeking knowledge, Allah will make easy for him the path to Paradise.', 'Sahih Muslim 2699'),
('quran', 'And be patient. Indeed, Allah is with the patient.', 'Quran 8:46'),
('hadith', 'Smiling in the face of your brother is charity.', 'Jami at-Tirmidhi 1956'),
('quran', 'And seek help through patience and prayer, and indeed it is difficult except for the humbly submissive.', 'Quran 2:45'),
('hadith', 'The best of you are those who learn the Quran and teach it.', 'Sahih al-Bukhari 5027'),
('quran', 'Establish prayer at the decline of the sun until the darkness of the night, and the recitation at dawn. Indeed, the recitation at dawn is ever witnessed.', 'Quran 17:78'),
('quran', 'And made your sleep a means for rest.', 'Quran 78:9'),
('quran', 'Indeed, Allah loves those who rely upon Him.', 'Quran 3:159');
