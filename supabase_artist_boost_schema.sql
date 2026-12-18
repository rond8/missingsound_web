-- ============================================================
-- Missing Sound — Ad-Supported Artist Boost & Season Creator Rewards
-- Run once in Supabase: Database > SQL Editor.
-- Safe to re-run (uses if not exists / or replace where possible).
--
-- Compliance notes:
--   * Rewarded ads award ONLY non-transferable in-app Support Points.
--   * A completed rewarded ad = +10 Support Points.
--   * Each listener can earn at most 5 ad boosts per day (50 pts/day).
--   * The screen is called "Creator Rewards", never Wallet / E-Money.
--   * rewards_balance_php stays 0.00 until a season reaches its target
--     and an admin finalizes it with the script at the bottom of this file.
-- ============================================================

create extension if not exists pgcrypto;

-- ------------------------------------------------------------
-- seasons: one active season at a time.
-- Season 1 default: 100,000 points unlocks the ₱2,500 Creator Pool.
-- ------------------------------------------------------------
create table if not exists public.seasons (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'Season 1',
  target_points integer not null default 100000,
  pool_amount_php numeric(10,2) not null default 2500.00,
  is_active boolean not null default true,
  finalized_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.seasons add column if not exists finalized_at timestamptz;

-- Only one season may be active at a time.
create unique index if not exists seasons_single_active_idx
  on public.seasons (is_active)
  where is_active = true;

insert into public.seasons (name, target_points, pool_amount_php, is_active)
select 'Season 1', 100000, 2500.00, true
where not exists (select 1 from public.seasons where is_active = true);

alter table public.seasons enable row level security;

drop policy if exists "seasons_select_authenticated" on public.seasons;
create policy "seasons_select_authenticated" on public.seasons
  for select using (auth.role() = 'authenticated');

-- ------------------------------------------------------------
-- artists: creator profiles used by the boost + rewards system.
--
-- The app already stores every user/musician in public.profiles
-- (profiles.id = auth.users.id). There was no public.artists table,
-- so this migration creates one and mirrors every profile into it.
-- artists.id intentionally equals profiles.id so existing profile
-- links (/profile/:id) can be used as target_artist_id directly.
-- ------------------------------------------------------------
create table if not exists public.artists (
  id uuid primary key references public.profiles(id) on delete cascade,
  user_id uuid not null unique references auth.users(id) on delete cascade,
  name text not null,
  avatar_url text,
  season_points bigint not null default 0,
  rewards_balance_php numeric(10,2) not null default 0.00,
  direct_tip_qr_url text,
  direct_tip_number text,
  created_at timestamptz not null default now()
);

alter table public.artists add column if not exists name text;
alter table public.artists add column if not exists avatar_url text;
alter table public.artists add column if not exists season_points bigint not null default 0;
alter table public.artists add column if not exists rewards_balance_php numeric(10,2) not null default 0.00;
alter table public.artists add column if not exists direct_tip_qr_url text;
alter table public.artists add column if not exists direct_tip_number text;

-- Backfill creators from existing profiles.
insert into public.artists (id, user_id, name, avatar_url)
select p.id, p.id, p.name, p.avatar_url
from public.profiles p
on conflict (id) do update
  set name = excluded.name,
      avatar_url = excluded.avatar_url,
      user_id = excluded.user_id;

alter table public.artists enable row level security;

drop policy if exists "artists_select_authenticated" on public.artists;
create policy "artists_select_authenticated" on public.artists
  for select using (user_id = auth.uid());

-- No insert/update/delete policy for normal users:
-- season_points and rewards_balance_php may only change through the
-- security-definer RPCs below (or the admin finalization script).

-- Keep the artists mirror in sync with profile edits and new signups.
create or replace function public.sync_artist_from_profile()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.artists (id, user_id, name, avatar_url)
  values (new.id, new.id, new.name, new.avatar_url)
  on conflict (id) do update
    set user_id = excluded.user_id,
        name = excluded.name,
        avatar_url = excluded.avatar_url;
  return new;
end;
$$;

drop trigger if exists profiles_sync_artist on public.profiles;
create trigger profiles_sync_artist
after insert or update of name, avatar_url on public.profiles
for each row execute function public.sync_artist_from_profile();

-- ------------------------------------------------------------
-- artist_point_boosts: one row per completed rewarded ad.
-- Inserts happen ONLY through boost_artist_with_ad().
-- ------------------------------------------------------------
create table if not exists public.artist_point_boosts (
  id uuid primary key default gen_random_uuid(),
  fan_id uuid not null references auth.users(id) on delete cascade,
  artist_id uuid not null references public.artists(id) on delete cascade,
  season_id uuid not null references public.seasons(id) on delete cascade,
  points_added integer not null default 10,
  created_at timestamptz not null default now()
);

create index if not exists artist_point_boosts_fan_day_idx
  on public.artist_point_boosts (fan_id, created_at);
create index if not exists artist_point_boosts_artist_season_idx
  on public.artist_point_boosts (artist_id, season_id);

alter table public.artist_point_boosts enable row level security;

drop policy if exists "artist_point_boosts_select_authenticated" on public.artist_point_boosts;
create policy "artist_point_boosts_select_authenticated" on public.artist_point_boosts
  for select using (
    fan_id = auth.uid()
    or artist_id in (select a.id from public.artists a where a.user_id = auth.uid())
  );

-- No insert/update/delete policy: writes are RPC-only.

-- ------------------------------------------------------------
-- creator_payout_requests: artist-initiated cashout requests.
-- Only the owning artist can read their own requests.
-- ------------------------------------------------------------
create table if not exists public.creator_payout_requests (
  id uuid primary key default gen_random_uuid(),
  artist_id uuid not null references public.artists(id) on delete cascade,
  amount_php numeric(10,2) not null check (amount_php >= 50.00),
  payout_method text not null check (payout_method in ('Maya', 'GCash')),
  account_name text not null,
  account_number text not null,
  status text not null default 'pending',
  reference_no text,
  created_at timestamptz not null default now()
);

create index if not exists creator_payout_requests_artist_idx
  on public.creator_payout_requests (artist_id, created_at desc);

alter table public.creator_payout_requests enable row level security;

drop policy if exists "creator_payout_requests_select_own" on public.creator_payout_requests;
create policy "creator_payout_requests_select_own" on public.creator_payout_requests
  for select using (
    artist_id in (select a.id from public.artists a where a.user_id = auth.uid())
  );

-- No insert/update/delete policy: writes are RPC-only.

-- ------------------------------------------------------------
-- season_overview(): totals for the progress header.
-- ------------------------------------------------------------
create or replace function public.season_overview()
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with active_season as (
    select * from public.seasons where is_active = true order by created_at desc limit 1
  )
  select jsonb_build_object(
    'season_id', s.id,
    'season_name', s.name,
    'target_points', s.target_points,
    'pool_amount_php', s.pool_amount_php,
    'is_active', s.is_active,
    'total_community_points', coalesce((select sum(a.season_points) from public.artists a), 0),
    'boost_points', 10,
    'daily_boost_limit', 5
  )
  from active_season s;
$$;

-- ------------------------------------------------------------
-- artist_rewards(): self-view + public season numbers for one artist.
-- Pass null to read the signed-in user's own artist row.
-- ------------------------------------------------------------
create or replace function public.artist_rewards(target_artist_id uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_artist_id uuid := coalesce(target_artist_id, auth.uid());
  v_artist public.artists%rowtype;
  v_season public.seasons%rowtype;
  v_total bigint := 0;
  v_share numeric := 0;
begin
  select * into v_artist from public.artists where id = v_artist_id;
  if not found then
    return jsonb_build_object('found', false);
  end if;

  select * into v_season from public.seasons where is_active = true order by created_at desc limit 1;

  select coalesce(sum(season_points), 0) into v_total from public.artists;
  if v_total > 0 then
    v_share := round((v_artist.season_points::numeric / v_total::numeric) * 100, 2);
  end if;

  return jsonb_build_object(
    'found', true,
    'artist_id', v_artist.id,
    'artist_name', v_artist.name,
    'season_points', v_artist.season_points,
    'is_self', v_artist.user_id = auth.uid(),
    -- Only the owner sees their unlocked balance.
    'rewards_balance_php',
      case when v_artist.user_id = auth.uid() then v_artist.rewards_balance_php else 0 end,
    'qualified', v_artist.season_points >= 100,
    'estimated_share_pct', v_share,
    'estimated_share_php',
      case
        when v_total > 0 and v_artist.season_points >= 100 and v_season.id is not null
          then round((v_artist.season_points::numeric / v_total::numeric) * v_season.pool_amount_php, 2)
        else 0
      end,
    'direct_tip_qr_url', v_artist.direct_tip_qr_url,
    'direct_tip_number', v_artist.direct_tip_number,
    'season_id', v_season.id,
    'season_name', v_season.name,
    'target_points', v_season.target_points,
    'pool_amount_php', v_season.pool_amount_php,
    'total_community_points', v_total,
    'is_active', coalesce(v_season.is_active, false)
  );
end;
$$;

-- ------------------------------------------------------------
-- my_daily_boost_count(): boosts the caller has used today (Manila).
-- ------------------------------------------------------------
create or replace function public.my_daily_boost_count()
returns integer
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select count(*)::integer
  from public.artist_point_boosts
  where fan_id = auth.uid()
    and (created_at at time zone 'Asia/Manila')::date
        = (now() at time zone 'Asia/Manila')::date;
$$;

-- ------------------------------------------------------------
-- boost_artist_with_ad(): the ONLY way to add Support Points.
-- Enforces 5 ad boosts per listener per Manila day.
-- ------------------------------------------------------------
create or replace function public.boost_artist_with_ad(target_artist_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_fan uuid := auth.uid();
  v_season public.seasons%rowtype;
  v_daily_count integer := 0;
  v_remaining integer := 0;
begin
  if v_fan is null then
    raise exception 'You must be signed in to boost an artist.';
  end if;

  if target_artist_id is null then
    raise exception 'Artist not found.';
  end if;

  if target_artist_id = v_fan then
    raise exception 'You cannot boost your own artist profile.';
  end if;

  if not exists (select 1 from public.artists where id = target_artist_id) then
    raise exception 'Artist not found.';
  end if;

  select * into v_season
  from public.seasons
  where is_active = true
  order by created_at desc
  limit 1;

  if not found then
    raise exception 'There is no active season right now.';
  end if;

  select count(*) into v_daily_count
  from public.artist_point_boosts
  where fan_id = v_fan
    and (created_at at time zone 'Asia/Manila')::date
        = (now() at time zone 'Asia/Manila')::date;

  if v_daily_count >= 5 then
    raise exception 'Daily limit reached. You can use 5 ad boosts per day.';
  end if;

  insert into public.artist_point_boosts (fan_id, artist_id, season_id, points_added)
  values (v_fan, target_artist_id, v_season.id, 10);

  update public.artists
  set season_points = season_points + 10
  where id = target_artist_id;

  v_remaining := greatest(0, 5 - (v_daily_count + 1));

  return jsonb_build_object(
    'success', true,
    'points_added', 10,
    'remaining_today', v_remaining,
    'artist_id', target_artist_id,
    'season_id', v_season.id
  );
end;
$$;

-- ------------------------------------------------------------
-- update_artist_tip_details(): artist-editable direct tip info.
-- Season points / balances are never editable here.
-- ------------------------------------------------------------
create or replace function public.update_artist_tip_details(
  p_qr_url text,
  p_number text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_artist_id uuid := auth.uid();
begin
  if v_artist_id is null then
    raise exception 'You must be signed in.';
  end if;

  update public.artists
  set direct_tip_qr_url = nullif(trim(p_qr_url), ''),
      direct_tip_number = nullif(trim(p_number), '')
  where user_id = v_artist_id;

  if not found then
    raise exception 'Artist profile not found.';
  end if;

  return jsonb_build_object('success', true);
end;
$$;

-- ------------------------------------------------------------
-- request_creator_payout(): payouts only on the 23rd (Asia/Manila).
-- Balance is only funded by the admin season finalization script.
-- ------------------------------------------------------------
create or replace function public.request_creator_payout(
  p_amount_php numeric,
  p_payout_method text,
  p_account_name text,
  p_account_number text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_artist public.artists%rowtype;
  v_day integer := extract(day from (now() at time zone 'Asia/Manila'))::integer;
begin
  if auth.uid() is null then
    raise exception 'You must be signed in.';
  end if;

  if v_day <> 23 then
    raise exception 'Payout requests are only open on the 23rd of each month (Philippine Time).';
  end if;

  select * into v_artist
  from public.artists
  where user_id = auth.uid();

  if not found then
    raise exception 'Artist profile not found.';
  end if;

  if p_amount_php is null or p_amount_php < 50.00 then
    raise exception 'The minimum payout is ₱50.00.';
  end if;

  if p_payout_method not in ('Maya', 'GCash') then
    raise exception 'Payout method must be Maya or GCash.';
  end if;

  if coalesce(trim(p_account_name), '') = ''
     or coalesce(trim(p_account_number), '') = '' then
    raise exception 'Account name and mobile number are required.';
  end if;

  if v_artist.rewards_balance_php < p_amount_php then
    raise exception 'Payout amount exceeds your unlocked Creator Rewards balance.';
  end if;

  update public.artists
  set rewards_balance_php = rewards_balance_php - p_amount_php
  where id = v_artist.id;

  insert into public.creator_payout_requests (
    artist_id, amount_php, payout_method, account_name, account_number
  ) values (
    v_artist.id, p_amount_php, p_payout_method,
    trim(p_account_name), trim(p_account_number)
  );

  return jsonb_build_object(
    'success', true,
    'message', 'Payout request submitted. Processed via Maya/GCash within 3 business days.'
  );
end;
$$;

-- ------------------------------------------------------------
-- Permissions: only signed-in users may call these RPCs.
-- ------------------------------------------------------------
revoke all on function public.season_overview() from public;
revoke all on function public.artist_rewards(uuid) from public;
revoke all on function public.my_daily_boost_count() from public;
revoke all on function public.boost_artist_with_ad(uuid) from public;
revoke all on function public.update_artist_tip_details(text, text) from public;
revoke all on function public.request_creator_payout(numeric, text, text, text) from public;

grant execute on function public.season_overview() to authenticated;
grant execute on function public.artist_rewards(uuid) to authenticated;
grant execute on function public.my_daily_boost_count() to authenticated;
grant execute on function public.boost_artist_with_ad(uuid) to authenticated;
grant execute on function public.update_artist_tip_details(text, text) to authenticated;
grant execute on function public.request_creator_payout(numeric, text, text, text) to authenticated;


-- ============================================================
-- ADMIN SEASON FINALIZATION — RUN MANUALLY, DO NOT RUN ON EVERY MIGRATION
-- ============================================================
-- Run the block below only when the active season has reached its goal
-- (Season 1 = 100,000 combined Support Points). It:
--   1. verifies the target is met,
--   2. pays qualifying artists (season_points >= 100) proportionally,
--   3. marks the season finalized and inactive,
--   4. resets per-season points and opens Season 2.
--
-- The balance math is locked by design: artists only see ₱0.00 until
-- this script runs. There are no live peso-per-ad increments.
--
-- begin;
--
-- do $$
-- declare
--   v_season public.seasons%rowtype;
--   v_total bigint;
-- begin
--   select * into v_season
--   from public.seasons
--   where is_active = true
--   order by created_at desc
--   limit 1
--   for update;
--
--   if not found then
--     raise exception 'No active season to finalize.';
--   end if;
--
--   select coalesce(sum(season_points), 0) into v_total from public.artists;
--
--   if v_total < v_season.target_points then
--     raise exception 'Season goal not met: % of % Support Points.',
--       v_total, v_season.target_points;
--   end if;
--
--   -- Lock #2: only artists with at least 100 season points qualify.
--   update public.artists a
--   set rewards_balance_php = rewards_balance_php
--     + round((a.season_points::numeric / v_total::numeric) * v_season.pool_amount_php, 2)
--   where a.season_points >= 100;
--
--   update public.seasons
--   set is_active = false,
--       finalized_at = now()
--   where id = v_season.id;
--
--   update public.artists set season_points = 0;
--
--   insert into public.seasons (name, target_points, pool_amount_php, is_active)
--   values ('Season 2', 100000, 2500.00, true);
-- end $$;
--
-- commit;


-- ============================================================
-- ADMIN PAYOUT PROCESSING HELPERS (optional, service role only)
-- ============================================================
-- After a request is paid via Maya/GCash, record it:
--
-- update public.creator_payout_requests
-- set status = 'paid', reference_no = 'MAYA-123456789'
-- where id = '<request-uuid>';
--
-- Reject a request and refund the held balance:
--
-- with rejected as (
--   update public.creator_payout_requests
--   set status = 'rejected'
--   where id = '<request-uuid>' and status = 'pending'
--   returning artist_id, amount_php
-- )
-- update public.artists a
-- set rewards_balance_php = a.rewards_balance_php + r.amount_php
-- from rejected r
-- where a.id = r.artist_id;
