-- Ascend: phone push notifications, recaps, and gyms without approval.
-- Run once in the Supabase SQL Editor after 0003.

-- =========================================================================
-- Gyms no longer need admin approval
-- =========================================================================

update public.gyms set approved = true where not approved;
alter table public.gyms alter column approved set default true;

create or replace function private.gym_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.approved := true;
  new.created_by := coalesce(new.created_by, auth.uid());
  return new;
end;
$$;

-- =========================================================================
-- Push notifications
-- =========================================================================

-- One row per phone/browser that allowed notifications.
create table public.push_subscriptions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  endpoint   text not null unique,
  p256dh     text not null,
  auth       text not null,
  created_at timestamptz not null default now()
);

-- Which alert types each person wants. A missing key means "on".
alter table public.settings add column push_prefs jsonb not null default '{}';

-- What was already sent (so nothing is sent twice). Server only.
create table public.push_log (
  user_id uuid not null references auth.users(id) on delete cascade,
  key     text not null,
  sent_at timestamptz not null default now(),
  primary key (user_id, key)
);

-- The app's push signing keys, created automatically on first use. Server only.
create table public.app_config (
  key   text primary key,
  value text not null
);

alter table public.notifications add column pushed_at timestamptz;
alter table public.activity add column pushed_at timestamptz;
-- Don't push anything that happened before today.
update public.notifications set pushed_at = now() where pushed_at is null;
update public.activity set pushed_at = now() where pushed_at is null;

alter table public.push_subscriptions enable row level security;
alter table public.push_log           enable row level security;
alter table public.app_config         enable row level security;

create policy own_all on public.push_subscriptions for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

revoke all on public.push_subscriptions, public.push_log, public.app_config from anon, authenticated;
grant select, insert, delete on public.push_subscriptions to authenticated;
grant all on public.push_subscriptions, public.push_log, public.app_config to service_role;

-- =========================================================================
-- Every minute, ask the app to send what's due.
-- Needs the pg_cron and pg_net extensions (both free on Supabase).
-- If your app address changes, run this block again with the new address.
-- =========================================================================

create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron with schema pg_catalog;

select cron.schedule(
  'ascend-push',
  '* * * * *',
  $job$ select net.http_post(
          url := 'https://ascend-sigma-red.vercel.app/api/push/tick',
          body := '{}'::jsonb,
          timeout_milliseconds := 25000) $job$
);
