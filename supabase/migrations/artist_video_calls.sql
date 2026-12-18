-- ============================================================
-- Missing Sound — 1-on-1 Artist Video Calls ("Live Acoustic /
-- Music Session").
--
-- Run once in Supabase -> SQL Editor (safe to re-run).
--
-- Flow:
--   artist creates an open slot (server computes the 10% fee)
--   -> fan reserves it for 15 minutes and submits a Maya reference
--   -> admin verifies the Maya payment and assigns a private room UUID
--   -> both participants join from 5 minutes before the start time
--   -> completing the session credits the artist's net pay
--   -> no-shows are cancelled for a manual Maya refund.
--
-- Calls are live-only and peer-to-peer: audio/video travels directly
-- between the two participants over WebRTC, with signaling over
-- Supabase Realtime Broadcast (`call-room-<room_name>`). Nothing is
-- recorded. All money/slot writes happen in SECURITY DEFINER RPCs;
-- clients only get read access through RLS.
-- ============================================================

create extension if not exists pgcrypto;

-- ------------------------------------------------------------
-- Shared helpers (also exists in cover_bounties.sql)
-- ------------------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role = 'admin'
  );
$$;

-- Notification helper: silently skips users without a profile row so a
-- missing profile can never roll back a money/slot transaction.
create or replace function public._notify_call_user(
  p_user_id uuid,
  p_title text,
  p_body text
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if p_user_id is null then
    return;
  end if;
  if not exists (select 1 from public.profiles where id = p_user_id) then
    return;
  end if;
  insert into public.notifications (user_id, type, title, body, link)
  values (p_user_id, 'live_session', p_title, p_body, '/live-sessions');
end;
$$;

-- ------------------------------------------------------------
-- artist_call_slots: one bookable 1-on-1 session per row.
-- Only 'open' rows are publicly browseable. Once a fan reserves,
-- the row is visible only to the artist, that fan, and admins.
-- ------------------------------------------------------------
create table if not exists public.artist_call_slots (
  id uuid primary key default gen_random_uuid(),
  artist_id uuid not null references auth.users(id) on delete cascade,
  fan_id uuid references auth.users(id) on delete set null,
  session_title text not null
    check (char_length(trim(session_title)) between 1 and 140),
  starts_at timestamptz not null,
  duration_minutes integer not null default 5
    check (duration_minutes in (5, 10, 15)),
  gross_price_php numeric(10,2) not null check (gross_price_php >= 50),
  platform_fee_php numeric(10,2) not null check (platform_fee_php >= 0),
  artist_net_php numeric(10,2) not null check (artist_net_php >= 0),
  status text not null default 'open'
    check (status in ('open', 'verifying', 'booked', 'completed', 'cancelled')),
  hold_expires_at timestamptz,
  maya_reference_number text,
  fan_maya_sender_name text,
  room_name uuid,
  artist_joined_at timestamptz,
  fan_joined_at timestamptz,
  created_at timestamptz not null default now()
);

-- Compliance / lifecycle columns added after the initial release.
alter table public.artist_call_slots
  add column if not exists room_name uuid;
-- Daily.co has been removed. Rooms are now peer-to-peer WebRTC and are
-- identified by the private room_name UUID above.
alter table public.artist_call_slots
  drop column if exists daily_room_url,
  drop column if exists daily_room_name;
alter table public.artist_call_slots
  add column if not exists fan_safety_ack_at timestamptz;
alter table public.artist_call_slots
  add column if not exists artist_safety_ack_at timestamptz;
alter table public.artist_call_slots
  add column if not exists completed_at timestamptz;
alter table public.artist_call_slots
  add column if not exists cancelled_reason text;
alter table public.artist_call_slots
  add column if not exists room_locked_at timestamptz;

create index if not exists artist_call_slots_open_idx
  on public.artist_call_slots (starts_at)
  where status = 'open';
create index if not exists artist_call_slots_artist_idx
  on public.artist_call_slots (artist_id, starts_at desc);
create index if not exists artist_call_slots_fan_idx
  on public.artist_call_slots (fan_id, starts_at desc)
  where fan_id is not null;
create index if not exists artist_call_slots_hold_idx
  on public.artist_call_slots (hold_expires_at)
  where status = 'verifying';
create index if not exists artist_call_slots_due_idx
  on public.artist_call_slots (starts_at)
  where status = 'booked';
create unique index if not exists artist_call_slots_room_name_idx
  on public.artist_call_slots (room_name)
  where room_name is not null;

-- ------------------------------------------------------------
-- artist_payout_profiles: Maya-only artist payout details.
-- ------------------------------------------------------------
create table if not exists public.artist_payout_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  payout_method text not null default 'Maya'
    check (payout_method = 'Maya'),
  maya_number text not null,
  maya_account_name text not null,
  updated_at timestamptz not null default now()
);

-- ------------------------------------------------------------
-- artist_call_earnings: net artist pay credited after a completed
-- session. slot_id is unique so a session can only be credited once.
-- ------------------------------------------------------------
create table if not exists public.artist_call_earnings (
  id uuid primary key default gen_random_uuid(),
  artist_id uuid not null references auth.users(id) on delete cascade,
  slot_id uuid not null unique references public.artist_call_slots(id) on delete cascade,
  amount_php numeric(10,2) not null check (amount_php > 0),
  created_at timestamptz not null default now()
);

create index if not exists artist_call_earnings_artist_idx
  on public.artist_call_earnings (artist_id, created_at desc);

-- ------------------------------------------------------------
-- artist_call_payout_requests: withdraw the net earnings via Maya.
-- Balance = earnings - (pending + paid requests).
-- ------------------------------------------------------------
create table if not exists public.artist_call_payout_requests (
  id uuid primary key default gen_random_uuid(),
  artist_id uuid not null references auth.users(id) on delete cascade,
  amount_php numeric(10,2) not null check (amount_php > 0),
  payout_method text not null default 'Maya'
    check (payout_method = 'Maya'),
  maya_number text not null,
  maya_account_name text not null,
  status text not null default 'pending'
    check (status in ('pending', 'paid', 'rejected')),
  reference_no text,
  note text,
  processed_by uuid references auth.users(id) on delete set null,
  processed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists artist_call_payout_requests_artist_idx
  on public.artist_call_payout_requests (artist_id, created_at desc);
create index if not exists artist_call_payout_requests_status_idx
  on public.artist_call_payout_requests (status, created_at);

-- ------------------------------------------------------------
-- artist_call_reports: safety reports. Kept out of the public
-- tables and visible only to the reporter and admins.
-- ------------------------------------------------------------
create table if not exists public.artist_call_reports (
  id uuid primary key default gen_random_uuid(),
  slot_id uuid not null references public.artist_call_slots(id) on delete cascade,
  reporter_id uuid not null references auth.users(id) on delete cascade,
  reason text not null check (char_length(trim(reason)) between 1 and 1000),
  created_at timestamptz not null default now()
);

create index if not exists artist_call_reports_slot_idx
  on public.artist_call_reports (slot_id, created_at desc);

-- ------------------------------------------------------------
-- RLS: reads only. Every write is RPC-only.
-- ------------------------------------------------------------
alter table public.artist_call_slots enable row level security;
alter table public.artist_payout_profiles enable row level security;
alter table public.artist_call_earnings enable row level security;
alter table public.artist_call_payout_requests enable row level security;
alter table public.artist_call_reports enable row level security;

-- Anyone signed in can browse open slots. Participants and admins can
-- see a reserved/booked/completed row. Expired holds are released by
-- public.release_expired_call_holds() before the marketplace loads.
drop policy if exists "artist_call_slots_select" on public.artist_call_slots;
create policy "artist_call_slots_select" on public.artist_call_slots
  for select to authenticated using (
    status = 'open'
    or artist_id = auth.uid()
    or fan_id = auth.uid()
    or public.is_admin()
  );

drop policy if exists "artist_payout_profiles_select" on public.artist_payout_profiles;
create policy "artist_payout_profiles_select" on public.artist_payout_profiles
  for select to authenticated using (
    user_id = auth.uid() or public.is_admin()
  );

drop policy if exists "artist_call_earnings_select" on public.artist_call_earnings;
create policy "artist_call_earnings_select" on public.artist_call_earnings
  for select to authenticated using (
    artist_id = auth.uid() or public.is_admin()
  );

drop policy if exists "artist_call_payout_requests_select" on public.artist_call_payout_requests;
create policy "artist_call_payout_requests_select" on public.artist_call_payout_requests
  for select to authenticated using (
    artist_id = auth.uid() or public.is_admin()
  );

drop policy if exists "artist_call_reports_select" on public.artist_call_reports;
create policy "artist_call_reports_select" on public.artist_call_reports
  for select to authenticated using (
    reporter_id = auth.uid() or public.is_admin()
  );

grant select on public.artist_call_slots to authenticated;
grant select on public.artist_payout_profiles to authenticated;
grant select on public.artist_call_earnings to authenticated;
grant select on public.artist_call_payout_requests to authenticated;
grant select on public.artist_call_reports to authenticated;

-- ------------------------------------------------------------
-- save_artist_payout_profile: artists save Maya payout details.
-- ------------------------------------------------------------
create or replace function public.save_artist_payout_profile(
  p_maya_number text,
  p_maya_account_name text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_number text := trim(coalesce(p_maya_number, ''));
  v_name text := trim(coalesce(p_maya_account_name, ''));
begin
  if v_uid is null then
    raise exception 'You must be signed in.';
  end if;
  if v_number = '' then
    raise exception 'Maya mobile number is required.';
  end if;
  if v_number !~ '^[0-9+\-\s()]{7,24}$' then
    raise exception 'Enter a valid Maya mobile number.';
  end if;
  if v_name = '' then
    raise exception 'Maya account name is required.';
  end if;

  insert into public.artist_payout_profiles (
    user_id, payout_method, maya_number, maya_account_name, updated_at
  ) values (
    v_uid, 'Maya', v_number, v_name, now()
  )
  on conflict (user_id) do update
  set payout_method = 'Maya',
      maya_number = excluded.maya_number,
      maya_account_name = excluded.maya_account_name,
      updated_at = now();

  return jsonb_build_object(
    'user_id', v_uid,
    'payout_method', 'Maya',
    'maya_number', v_number,
    'maya_account_name', v_name
  );
end;
$$;

-- ------------------------------------------------------------
-- create_call_slot: artist publishes a 5/10/15-minute slot.
-- The 10% fee is always server-computed from the gross price.
-- ------------------------------------------------------------
create or replace function public.create_call_slot(
  p_session_title text,
  p_starts_at timestamptz,
  p_duration_minutes integer,
  p_gross_price_php numeric
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_title text := trim(coalesce(p_session_title, ''));
  v_duration integer := coalesce(p_duration_minutes, 0);
  v_gross numeric(10,2) := round(coalesce(p_gross_price_php, 0), 2);
  v_fee numeric(10,2);
  v_net numeric(10,2);
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'You must be signed in.';
  end if;
  if v_title = '' then
    raise exception 'Session title is required.';
  end if;
  if char_length(v_title) > 140 then
    raise exception 'Session title must be 140 characters or less.';
  end if;
  if p_starts_at is null then
    raise exception 'Choose a start date and time.';
  end if;
  if p_starts_at < now() + interval '5 minutes' then
    raise exception 'Schedule the session at least 5 minutes from now.';
  end if;
  if v_duration not in (5, 10, 15) then
    raise exception 'Duration must be 5, 10, or 15 minutes.';
  end if;
  if v_gross < 50 then
    raise exception 'The minimum slot price is ₱50.00.';
  end if;
  if not exists (
    select 1 from public.artist_payout_profiles where user_id = v_uid
  ) then
    raise exception 'Add your Maya payout details before creating a session slot.';
  end if;

  v_fee := round(v_gross * 0.10, 2);
  v_net := greatest(round(v_gross - v_fee, 2), 0);

  insert into public.artist_call_slots (
    artist_id, session_title, starts_at, duration_minutes,
    gross_price_php, platform_fee_php, artist_net_php, status
  ) values (
    v_uid, v_title, p_starts_at, v_duration,
    v_gross, v_fee, v_net, 'open'
  )
  returning id into v_id;

  return jsonb_build_object(
    'slot_id', v_id,
    'gross_price_php', v_gross,
    'platform_fee_php', v_fee,
    'artist_net_php', v_net,
    'status', 'open'
  );
end;
$$;

-- ------------------------------------------------------------
-- reserve_call_slot: fan locks the slot for 15 minutes and submits
-- their Maya reference. Expired verifying holds can be re-reserved.
-- ------------------------------------------------------------
create or replace function public.reserve_call_slot(
  p_slot_id uuid,
  p_maya_reference text,
  p_sender_name text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_slot public.artist_call_slots%rowtype;
  v_reference text := trim(coalesce(p_maya_reference, ''));
  v_sender text := trim(coalesce(p_sender_name, ''));
  v_hold timestamptz := now() + interval '15 minutes';
begin
  if v_uid is null then
    raise exception 'You must be signed in.';
  end if;
  if v_reference = '' then
    raise exception 'Maya reference number is required.';
  end if;
  if v_sender = '' then
    raise exception 'The Maya sender name is required.';
  end if;

  select * into v_slot
  from public.artist_call_slots
  where id = p_slot_id
  for update;

  if not found then
    raise exception 'Session slot not found.';
  end if;
  if v_slot.artist_id = v_uid then
    raise exception 'You cannot book your own session.';
  end if;
  if v_slot.status not in ('open', 'verifying') then
    raise exception 'This slot is no longer available.';
  end if;
  if v_slot.status = 'verifying'
     and v_slot.hold_expires_at is not null
     and v_slot.hold_expires_at > now() then
    raise exception 'This slot is temporarily held by another fan. Try again in a few minutes.';
  end if;
  if v_slot.starts_at <= now() then
    raise exception 'This session has already started.';
  end if;

  update public.artist_call_slots
  set fan_id = v_uid,
      status = 'verifying',
      hold_expires_at = v_hold,
      maya_reference_number = v_reference,
      fan_maya_sender_name = v_sender,
      fan_safety_ack_at = now(),
      room_name = null,
      artist_joined_at = null,
      fan_joined_at = null,
      completed_at = null,
      cancelled_reason = null,
      room_locked_at = null
  where id = p_slot_id;

  perform public._notify_call_user(
    v_slot.artist_id,
    'New 1-on-1 session reservation',
    'A fan reserved “' || v_slot.session_title || '” and submitted a Maya reference. '
      || 'Missing Sound will confirm the payment before the room opens.'
  );

  return jsonb_build_object(
    'slot_id', p_slot_id,
    'status', 'verifying',
    'hold_expires_at', v_hold,
    'gross_price_php', v_slot.gross_price_php,
    'platform_fee_php', v_slot.platform_fee_php,
    'artist_net_php', v_slot.artist_net_php
  );
end;
$$;

-- ------------------------------------------------------------
-- confirm_call_booking: admin verifies Maya and assigns a private
-- room UUID. Signaling is peer-to-peer over Supabase Realtime, so no
-- external room service (and no room URL) is needed.
-- ------------------------------------------------------------
drop function if exists public.confirm_call_booking(uuid, text, text);

create or replace function public.confirm_call_booking(p_slot_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_slot public.artist_call_slots%rowtype;
  v_room uuid;
begin
  if auth.uid() is null then
    raise exception 'You must be signed in.';
  end if;
  if not public.is_admin() then
    raise exception 'Only admins can verify Maya payments and prepare rooms.';
  end if;

  select * into v_slot
  from public.artist_call_slots
  where id = p_slot_id
  for update;

  if not found then
    raise exception 'Session slot not found.';
  end if;

  -- Re-verifying an already booked session returns its existing room.
  if v_slot.status = 'booked' and v_slot.room_name is not null then
    return jsonb_build_object(
      'slot_id', p_slot_id,
      'status', 'booked',
      'room_name', v_slot.room_name,
      'already_confirmed', true
    );
  end if;

  if v_slot.status not in ('verifying', 'booked') then
    raise exception 'This session is not awaiting payment verification.';
  end if;
  if v_slot.fan_id is null then
    raise exception 'This session has no fan reservation.';
  end if;

  v_room := coalesce(v_slot.room_name, gen_random_uuid());

  update public.artist_call_slots
  set status = 'booked',
      hold_expires_at = null,
      room_name = v_room
  where id = p_slot_id;

  perform public._notify_call_user(
    v_slot.fan_id,
    'Maya verified — session confirmed',
    'Your Maya payment for “' || v_slot.session_title || '” was verified. '
      || 'The Join button opens 5 minutes before the start time. This session is live-only and never recorded.'
  );
  perform public._notify_call_user(
    v_slot.artist_id,
    'Session booked and paid',
    'Your 1-on-1 “' || v_slot.session_title || '” is confirmed. '
      || 'You will receive ₱' || to_char(v_slot.artist_net_php, 'FM999999990.00')
      || ' net after the 10% Missing Sound fee when the session completes.'
  );

  return jsonb_build_object(
    'slot_id', p_slot_id,
    'status', 'booked',
    'room_name', v_room,
    'already_confirmed', false
  );
end;
$$;

-- ------------------------------------------------------------
-- mark_call_joined: records the first join for each participant.
-- ------------------------------------------------------------
create or replace function public.mark_call_joined(p_slot_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_slot public.artist_call_slots%rowtype;
begin
  if v_uid is null then
    raise exception 'You must be signed in.';
  end if;

  select * into v_slot
  from public.artist_call_slots
  where id = p_slot_id
  for update;

  if not found then
    raise exception 'Session slot not found.';
  end if;
  if v_slot.artist_id <> v_uid
     and coalesce(v_slot.fan_id, '00000000-0000-0000-0000-000000000000'::uuid) <> v_uid
     and not public.is_admin() then
    raise exception 'You are not a participant in this session.';
  end if;
  if v_slot.status <> 'booked' then
    raise exception 'This room is not open.';
  end if;
  if now() < v_slot.starts_at - interval '5 minutes' then
    raise exception 'The room opens 5 minutes before the start time.';
  end if;
  if now() > v_slot.starts_at
       + make_interval(mins => v_slot.duration_minutes)
       + interval '10 minutes' then
    raise exception 'This session has already ended.';
  end if;

  update public.artist_call_slots
  set artist_joined_at = case
        when artist_id = v_uid then coalesce(artist_joined_at, now())
        else artist_joined_at
      end,
      fan_joined_at = case
        when fan_id = v_uid then coalesce(fan_joined_at, now())
        else fan_joined_at
      end,
      artist_safety_ack_at = case
        when artist_id = v_uid then coalesce(artist_safety_ack_at, now())
        else artist_safety_ack_at
      end
  where id = p_slot_id;

  return jsonb_build_object(
    'slot_id', p_slot_id,
    'artist_joined_at', (select artist_joined_at from public.artist_call_slots where id = p_slot_id),
    'fan_joined_at', (select fan_joined_at from public.artist_call_slots where id = p_slot_id)
  );
end;
$$;

-- ------------------------------------------------------------
-- complete_call_slot: finish the session and credit net pay once.
-- ------------------------------------------------------------
create or replace function public.complete_call_slot(p_slot_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_slot public.artist_call_slots%rowtype;
  v_is_admin boolean := public.is_admin();
  v_credited numeric(10,2);
begin
  if v_uid is null then
    raise exception 'You must be signed in.';
  end if;

  select * into v_slot
  from public.artist_call_slots
  where id = p_slot_id
  for update;

  if not found then
    raise exception 'Session slot not found.';
  end if;
  if v_slot.artist_id <> v_uid and v_slot.fan_id is distinct from v_uid and not v_is_admin then
    raise exception 'You are not a participant in this session.';
  end if;
  if v_slot.status = 'completed' then
    return jsonb_build_object(
      'slot_id', p_slot_id,
      'status', 'completed',
      'credited_php', 0,
      'already_completed', true
    );
  end if;
  if v_slot.status <> 'booked' then
    raise exception 'Only a booked session can be completed.';
  end if;
  if not v_is_admin then
    if v_slot.starts_at > now() then
      raise exception 'This session has not started yet.';
    end if;
    -- Only credit a session when the artist actually joined. A fan who
    -- joins an empty room must use the no-show/cancel flow instead of
    -- accidentally paying an artist who never showed up.
    if v_slot.artist_joined_at is null then
      raise exception 'The artist has not joined the room yet. If they do not join, cancel or report the no-show.';
    end if;
  end if;

  update public.artist_call_slots
  set status = 'completed',
      completed_at = now(),
      hold_expires_at = null
  where id = p_slot_id;

  insert into public.artist_call_earnings (artist_id, slot_id, amount_php)
  values (v_slot.artist_id, p_slot_id, v_slot.artist_net_php)
  on conflict (slot_id) do nothing;

  v_credited := v_slot.artist_net_php;

  perform public._notify_call_user(
    v_slot.artist_id,
    'Session completed — earnings credited',
    '₱' || to_char(v_credited, 'FM999999990.00')
      || ' net was added to your Maya payout balance for “'
      || v_slot.session_title || '”.'
  );
  perform public._notify_call_user(
    v_slot.fan_id,
    '1-on-1 session completed',
    'Thanks for supporting live music. Your session “' || v_slot.session_title
      || '” is complete. This call was live-only and was not recorded.'
  );

  return jsonb_build_object(
    'slot_id', p_slot_id,
    'status', 'completed',
    'credited_php', v_credited,
    'already_completed', false
  );
end;
$$;

-- ------------------------------------------------------------
-- cancel_call_slot: release an unpaid hold, or cancel a booking.
-- Artists can cancel their own booking. A fan can report a no-show
-- starting 10 minutes after the scheduled start. Admins can cancel any.
-- ------------------------------------------------------------
create or replace function public.cancel_call_slot(
  p_slot_id uuid,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_slot public.artist_call_slots%rowtype;
  v_reason text := nullif(trim(coalesce(p_reason, '')), '');
  v_is_admin boolean := public.is_admin();
begin
  if v_uid is null then
    raise exception 'You must be signed in.';
  end if;

  select * into v_slot
  from public.artist_call_slots
  where id = p_slot_id
  for update;

  if not found then
    raise exception 'Session slot not found.';
  end if;
  if v_slot.status in ('completed', 'cancelled') then
    raise exception 'This session is already closed.';
  end if;

  if v_slot.artist_id = v_uid and v_slot.status = 'verifying' then
    -- Artist releases an unpaid hold; the slot becomes bookable again.
    update public.artist_call_slots
    set status = 'open',
        fan_id = null,
        hold_expires_at = null,
        maya_reference_number = null,
        fan_maya_sender_name = null,
        fan_safety_ack_at = null
    where id = p_slot_id;

    perform public._notify_call_user(
      v_slot.fan_id,
      'Session hold released',
      'The artist released the unpaid hold for “' || v_slot.session_title
        || '”. If you already sent Maya, contact support with your reference number.'
    );

    return jsonb_build_object('slot_id', p_slot_id, 'status', 'open');
  end if;

  if v_slot.fan_id = v_uid and v_slot.status = 'verifying' then
    update public.artist_call_slots
    set status = 'open',
        fan_id = null,
        hold_expires_at = null,
        maya_reference_number = null,
        fan_maya_sender_name = null,
        fan_safety_ack_at = null
    where id = p_slot_id;

    perform public._notify_call_user(
      v_slot.artist_id,
      'Session hold released',
      'A fan released their unpaid hold for “' || v_slot.session_title
        || '”. The slot is open again.'
    );

    return jsonb_build_object('slot_id', p_slot_id, 'status', 'open');
  end if;

  if not v_is_admin then
    if v_slot.artist_id <> v_uid and v_slot.fan_id is distinct from v_uid then
      raise exception 'You are not a participant in this session.';
    end if;
    if v_slot.fan_id = v_uid
       and v_slot.artist_joined_at is null
       and now() < v_slot.starts_at + interval '10 minutes' then
      raise exception 'You can report an artist no-show 10 minutes after the start time.';
    end if;
  end if;

  update public.artist_call_slots
  set status = 'cancelled',
      hold_expires_at = null,
      cancelled_reason = coalesce(v_reason, 'Session cancelled.'),
      room_locked_at = now()
  where id = p_slot_id;

  perform public._notify_call_user(
    v_slot.fan_id,
    '1-on-1 session cancelled',
    'Your session “' || v_slot.session_title || '” was cancelled. '
      || 'If you paid via Maya, Missing Sound will process your refund manually.'
  );
  perform public._notify_call_user(
    v_slot.artist_id,
    '1-on-1 session cancelled',
    'The session “' || v_slot.session_title || '” was cancelled.'
  );

  return jsonb_build_object(
    'slot_id', p_slot_id,
    'status', 'cancelled',
    'reason', coalesce(v_reason, 'Session cancelled.')
  );
end;
$$;

-- ------------------------------------------------------------
-- report_call_slot: safety report + immediate room lock.
-- ------------------------------------------------------------
create or replace function public.report_call_slot(
  p_slot_id uuid,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_slot public.artist_call_slots%rowtype;
  v_reason text := trim(coalesce(p_reason, ''));
begin
  if v_uid is null then
    raise exception 'You must be signed in.';
  end if;
  if v_reason = '' then
    raise exception 'Tell us what happened so we can review it.';
  end if;
  if char_length(v_reason) > 1000 then
    raise exception 'The report is too long (max 1000 characters).';
  end if;

  select * into v_slot
  from public.artist_call_slots
  where id = p_slot_id
  for update;

  if not found then
    raise exception 'Session slot not found.';
  end if;
  if v_slot.artist_id <> v_uid and v_slot.fan_id is distinct from v_uid and not public.is_admin() then
    raise exception 'You are not a participant in this session.';
  end if;

  insert into public.artist_call_reports (slot_id, reporter_id, reason)
  values (p_slot_id, v_uid, v_reason);

  if v_slot.status in ('verifying', 'booked') then
    update public.artist_call_slots
    set status = 'cancelled',
        hold_expires_at = null,
        cancelled_reason = 'Safety report — session ended for review.',
        room_locked_at = now()
    where id = p_slot_id;
  end if;

  perform public._notify_call_user(
    v_slot.artist_id,
    'Session ended for a safety review',
    'A safety report was filed for “' || v_slot.session_title
      || '”. The room is now closed. Missing Sound will review it.'
  );
  perform public._notify_call_user(
    v_slot.fan_id,
    'Session ended for a safety review',
    'A safety report was filed for “' || v_slot.session_title
      || '”. The room is now closed. Missing Sound will review it.'
  );

  return jsonb_build_object(
    'slot_id', p_slot_id,
    'reported', true,
    'status', case when v_slot.status in ('verifying', 'booked') then 'cancelled' else v_slot.status end
  );
end;
$$;

-- ------------------------------------------------------------
-- release_expired_call_holds: free 15-minute unpaid holds.
-- ------------------------------------------------------------
create or replace function public.release_expired_call_holds()
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_row record;
  v_count integer := 0;
begin
  -- Callable by signed-in users and by a pg_cron/service sweep; it only
  -- touches rows whose 15-minute hold has already expired.
  for v_row in
    select id, fan_id
    from public.artist_call_slots
    where status = 'verifying'
      and hold_expires_at is not null
      and hold_expires_at < now()
    for update
  loop
    update public.artist_call_slots
    set status = 'open',
        fan_id = null,
        hold_expires_at = null,
        maya_reference_number = null,
        fan_maya_sender_name = null,
        fan_safety_ack_at = null
    where id = v_row.id;

    perform public._notify_call_user(
      v_row.fan_id,
      'Maya hold expired',
      'Your 15-minute hold expired before Maya was verified. The slot is open again — book it once more if you still want it.'
    );

    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$$;

-- ------------------------------------------------------------
-- settle_due_call_slots: after the scheduled end + 10 minutes,
-- credit the artist if they joined; otherwise cancel as a no-show.
-- ------------------------------------------------------------
create or replace function public.settle_due_call_slots()
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_slot public.artist_call_slots%rowtype;
  v_count integer := 0;
begin
  -- Callable by signed-in users and by a pg_cron/service sweep; it only
  -- settles sessions whose end + grace window has already passed.
  for v_slot in
    select *
    from public.artist_call_slots
    where status = 'booked'
      and starts_at + make_interval(mins => duration_minutes) + interval '10 minutes' < now()
    for update
  loop
    if v_slot.artist_joined_at is not null then
      update public.artist_call_slots
      set status = 'completed',
          completed_at = now(),
          hold_expires_at = null
      where id = v_slot.id;

      insert into public.artist_call_earnings (artist_id, slot_id, amount_php)
      values (v_slot.artist_id, v_slot.id, v_slot.artist_net_php)
      on conflict (slot_id) do nothing;

      perform public._notify_call_user(
        v_slot.artist_id,
        'Session completed — earnings credited',
        '₱' || to_char(v_slot.artist_net_php, 'FM999999990.00')
          || ' net was added to your Maya payout balance for “'
          || v_slot.session_title || '”.'
      );
      perform public._notify_call_user(
        v_slot.fan_id,
        '1-on-1 session completed',
        'Your session “' || v_slot.session_title
          || '” has ended. This call was live-only and was not recorded.'
      );
    else
      update public.artist_call_slots
      set status = 'cancelled',
          hold_expires_at = null,
          cancelled_reason = 'The artist did not join the session.',
          room_locked_at = now()
      where id = v_slot.id;

      perform public._notify_call_user(
        v_slot.fan_id,
        'Artist no-show — refund requested',
        'The artist did not join “' || v_slot.session_title
          || '”. Missing Sound will process your Maya refund manually.'
      );
      perform public._notify_call_user(
        v_slot.artist_id,
        'Session cancelled — no-show',
        '“' || v_slot.session_title
          || '” was cancelled because the room was not joined. No earnings were credited.'
      );
    end if;

    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$$;

-- ------------------------------------------------------------
-- request_call_payout: withdraw net call earnings (₱50 minimum).
-- ------------------------------------------------------------
create or replace function public.request_call_payout(
  p_amount_php numeric,
  p_maya_number text,
  p_maya_account_name text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_amount numeric(10,2) := round(coalesce(p_amount_php, 0), 2);
  v_number text := trim(coalesce(p_maya_number, ''));
  v_name text := trim(coalesce(p_maya_account_name, ''));
  v_credited numeric(10,2);
  v_reserved numeric(10,2);
  v_available numeric(10,2);
  v_request_id uuid;
begin
  if v_uid is null then
    raise exception 'You must be signed in.';
  end if;
  if v_amount < 50 then
    raise exception 'The minimum payout is ₱50.00.';
  end if;
  if v_number = '' or v_name = '' then
    raise exception 'Maya account name and mobile number are required.';
  end if;

  perform pg_advisory_xact_lock(hashtext('call_payout:' || v_uid::text));

  select coalesce(sum(amount_php), 0) into v_credited
  from public.artist_call_earnings
  where artist_id = v_uid;

  select coalesce(sum(amount_php), 0) into v_reserved
  from public.artist_call_payout_requests
  where artist_id = v_uid
    and status in ('pending', 'paid');

  v_available := v_credited - v_reserved;

  if v_amount > v_available then
    raise exception 'You can withdraw up to ₱%.', to_char(v_available, 'FM999999990.00');
  end if;

  insert into public.artist_call_payout_requests (
    artist_id, amount_php, payout_method, maya_number, maya_account_name
  ) values (
    v_uid, v_amount, 'Maya', v_number, v_name
  )
  returning id into v_request_id;

  return jsonb_build_object(
    'request_id', v_request_id,
    'amount_php', v_amount,
    'status', 'pending'
  );
end;
$$;

-- ------------------------------------------------------------
-- process_call_payout: admin marks a Maya withdrawal as paid/rejected.
-- ------------------------------------------------------------
create or replace function public.process_call_payout(
  p_request_id uuid,
  p_action text,
  p_reference_no text default null,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_request public.artist_call_payout_requests%rowtype;
  v_action text := lower(trim(coalesce(p_action, '')));
begin
  if auth.uid() is null then
    raise exception 'You must be signed in.';
  end if;
  if not public.is_admin() then
    raise exception 'Only admins can process payouts.';
  end if;
  if v_action not in ('paid', 'rejected') then
    raise exception 'Action must be paid or rejected.';
  end if;

  select * into v_request
  from public.artist_call_payout_requests
  where id = p_request_id
  for update;

  if not found then
    raise exception 'Payout request not found.';
  end if;
  if v_request.status <> 'pending' then
    raise exception 'This payout request has already been processed.';
  end if;

  update public.artist_call_payout_requests
  set status = v_action,
      reference_no = nullif(trim(p_reference_no), ''),
      note = nullif(trim(p_note), ''),
      processed_by = auth.uid(),
      processed_at = now()
  where id = p_request_id;

  perform public._notify_call_user(
    v_request.artist_id,
    case when v_action = 'paid' then 'Maya payout sent' else 'Payout request needs attention' end,
    case
      when v_action = 'paid' then 'Your ₱' || to_char(v_request.amount_php, 'FM999999990.00')
        || ' 1-on-1 earnings payout was sent via Maya.'
      else 'Your 1-on-1 payout request was not approved. Please check your Maya details and try again.'
    end
  );

  return jsonb_build_object(
    'request_id', p_request_id,
    'status', v_action
  );
end;
$$;

-- ------------------------------------------------------------
-- Realtime: live slot/reservation/join updates.
-- ------------------------------------------------------------
do $$
begin
  alter publication supabase_realtime add table public.artist_call_slots;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.artist_call_earnings;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.artist_call_payout_requests;
exception when duplicate_object then null;
end $$;

-- ------------------------------------------------------------
-- Permissions: expose the public RPCs to signed-in users only.
-- ------------------------------------------------------------
revoke all on function public.is_admin() from public;
revoke all on function public._notify_call_user(uuid, text, text) from public;
grant execute on function public.is_admin() to authenticated;

revoke all on function public.save_artist_payout_profile(text, text) from public;
revoke all on function public.create_call_slot(text, timestamptz, integer, numeric) from public;
revoke all on function public.reserve_call_slot(uuid, text, text) from public;
revoke all on function public.confirm_call_booking(uuid) from public;
revoke all on function public.mark_call_joined(uuid) from public;
revoke all on function public.complete_call_slot(uuid) from public;
revoke all on function public.cancel_call_slot(uuid, text) from public;
revoke all on function public.report_call_slot(uuid, text) from public;
revoke all on function public.release_expired_call_holds() from public;
revoke all on function public.settle_due_call_slots() from public;
revoke all on function public.request_call_payout(numeric, text, text) from public;
revoke all on function public.process_call_payout(uuid, text, text, text) from public;

grant execute on function public.save_artist_payout_profile(text, text) to authenticated;
grant execute on function public.create_call_slot(text, timestamptz, integer, numeric) to authenticated;
grant execute on function public.reserve_call_slot(uuid, text, text) to authenticated;
grant execute on function public.confirm_call_booking(uuid) to authenticated;
grant execute on function public.mark_call_joined(uuid) to authenticated;
grant execute on function public.complete_call_slot(uuid) to authenticated;
grant execute on function public.cancel_call_slot(uuid, text) to authenticated;
grant execute on function public.report_call_slot(uuid, text) to authenticated;
grant execute on function public.release_expired_call_holds() to authenticated;
grant execute on function public.settle_due_call_slots() to authenticated;
grant execute on function public.request_call_payout(numeric, text, text) to authenticated;
grant execute on function public.process_call_payout(uuid, text, text, text) to authenticated;

-- Optional: if pg_cron is enabled, settle finished sessions and release
-- expired holds even when nobody opens the app.
-- select cron.schedule(
--   'release-expired-call-holds',
--   '*/5 * * * *',
--   $$select public.release_expired_call_holds();$$
-- );
-- select cron.schedule(
--   'settle-due-call-slots',
--   '*/10 * * * *',
--   $$select public.settle_due_call_slots();$$
-- );
