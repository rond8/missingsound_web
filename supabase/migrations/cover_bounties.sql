-- ============================================================
-- Missing Sound — "This Cover" sponsored cover bounties
-- Run once in Supabase → SQL Editor (safe to re-run).
--
-- Flow:
--   sponsor creates campaign (unpaid)
--   → sponsor sends GCash/Maya payment + reference (verifying)
--   → admin verifies escrow (funded)
--   → cover artists submit (pending, auto-approve after 48h)
--   → sponsor/admin approves (payout ledger credit) or rejects
--     (slot freed).
--
-- All writes that move money or slots go through SECURITY DEFINER
-- RPCs. Clients only get read access through RLS.
-- ============================================================

create extension if not exists pgcrypto;

-- ------------------------------------------------------------
-- Helpers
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
create or replace function public._notify_bounty_user(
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
  values (p_user_id, 'cover_bounty', p_title, p_body, '/cover-bounties');
end;
$$;

-- ------------------------------------------------------------
-- cover_bounties: one paid cover campaign per original song.
-- Total escrow is always server-computed:
--   creator pool = payout_per_cover_php * max_slots
--   total escrow = creator pool (sponsor pays no surcharge)
--   platform fee = 10% of each approved gross payout, deducted from
--                  the creator's take-home, not charged to the sponsor
-- ------------------------------------------------------------
create table if not exists public.cover_bounties (
  id uuid primary key default gen_random_uuid(),
  sponsor_id uuid not null references auth.users(id) on delete cascade,
  song_title text not null check (char_length(trim(song_title)) between 1 and 160),
  artist_name text not null check (char_length(trim(artist_name)) between 1 and 160),
  cover_art_url text,
  reference_audio_url text not null check (char_length(trim(reference_audio_url)) > 0),
  original_song_link text not null check (char_length(trim(original_song_link)) > 0),
  chord_chart text,
  requirements text not null default 'Min 30s cover video/audio, tag #MissingSound and link original song',
  payout_per_cover_php numeric(10,2) not null check (payout_per_cover_php >= 20),
  max_slots integer not null check (max_slots >= 1),
  filled_slots integer not null default 0 check (filled_slots >= 0),
  platform_fee_php numeric(10,2) not null check (platform_fee_php >= 0),
  total_escrow_php numeric(10,2) not null check (total_escrow_php >= 0),
  escrow_status text not null default 'unpaid'
    check (escrow_status in ('unpaid', 'verifying', 'funded', 'completed')),
  payment_method text check (payment_method in ('GCash', 'Maya')),
  payment_reference text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint cover_bounties_slots_within_max check (filled_slots <= max_slots)
);

create index if not exists cover_bounties_feed_idx
  on public.cover_bounties (escrow_status, created_at desc);
create index if not exists cover_bounties_sponsor_idx
  on public.cover_bounties (sponsor_id, created_at desc);

drop trigger if exists cover_bounties_touch_updated_at on public.cover_bounties;
create trigger cover_bounties_touch_updated_at
  before update on public.cover_bounties
  for each row execute function public.touch_updated_at();

-- Move still-unpaid campaigns to the new pricing: sponsors pay the exact
-- bounty pool and the 10% fee is taken from creator payouts. Campaigns
-- already verifying/funded keep the amount the sponsor actually sent.
update public.cover_bounties
set platform_fee_php = round(payout_per_cover_php * max_slots * 0.10, 2),
    total_escrow_php = round(payout_per_cover_php * max_slots, 2)
where escrow_status = 'unpaid';

-- ------------------------------------------------------------
-- bounty_submissions: one cover per creator per bounty.
-- A slot is claimed on submit and released on reject.
-- ------------------------------------------------------------
create table if not exists public.bounty_submissions (
  id uuid primary key default gen_random_uuid(),
  bounty_id uuid not null references public.cover_bounties(id) on delete cascade,
  creator_id uuid not null references auth.users(id) on delete cascade,
  cover_media_url text not null check (char_length(trim(cover_media_url)) > 0),
  social_post_url text,
  notes text,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected')),
  payout_amount_php numeric(10,2) not null check (payout_amount_php >= 0),
  auto_approve_at timestamptz not null default (now() + interval '48 hours'),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (bounty_id, creator_id)
);

create index if not exists bounty_submissions_bounty_idx
  on public.bounty_submissions (bounty_id, created_at desc);
create index if not exists bounty_submissions_creator_idx
  on public.bounty_submissions (creator_id, created_at desc);
create index if not exists bounty_submissions_due_idx
  on public.bounty_submissions (auto_approve_at)
  where status = 'pending';

-- Gross bounty, platform fee, and net take-home for each cover. The
-- 10% Missing Sound fee is deducted from the creator payout; the sponsor
-- only ever funds the gross pool.
alter table public.bounty_submissions
  add column if not exists gross_payout_php numeric(10,2);
alter table public.bounty_submissions
  add column if not exists platform_fee_php numeric(10,2);
alter table public.bounty_submissions
  add column if not exists net_creator_payout_php numeric(10,2);

-- Backfill any rows created before the fee split existed.
update public.bounty_submissions
set gross_payout_php = coalesce(gross_payout_php, payout_amount_php),
    platform_fee_php = coalesce(
      platform_fee_php,
      round(coalesce(gross_payout_php, payout_amount_php) * 0.10, 2)
    ),
    net_creator_payout_php = coalesce(
      net_creator_payout_php,
      greatest(
        coalesce(gross_payout_php, payout_amount_php) -
          round(coalesce(gross_payout_php, payout_amount_php) * 0.10, 2),
        0
      )
    )
where gross_payout_php is null
   or platform_fee_php is null
   or net_creator_payout_php is null;

alter table public.bounty_submissions alter column gross_payout_php set not null;
alter table public.bounty_submissions alter column platform_fee_php set not null;
alter table public.bounty_submissions alter column net_creator_payout_php set not null;

do $$
begin
  alter table public.bounty_submissions
    add constraint bounty_submissions_gross_nonneg
    check (gross_payout_php >= 0);
exception when duplicate_object then null;
end $$;

do $$
begin
  alter table public.bounty_submissions
    add constraint bounty_submissions_fee_nonneg
    check (platform_fee_php >= 0);
exception when duplicate_object then null;
end $$;

do $$
begin
  alter table public.bounty_submissions
    add constraint bounty_submissions_net_nonneg
    check (net_creator_payout_php >= 0);
exception when duplicate_object then null;
end $$;

-- ------------------------------------------------------------
-- creator_payouts: earned money ledger for approved covers.
-- amount_php is the net take-home (gross bounty minus the 10% fee).
-- Balance = sum(amount_php) - payout requests that are pending/paid.
-- submission_id is unique so a cover can only be credited once.
-- ------------------------------------------------------------
create table if not exists public.creator_payouts (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references auth.users(id) on delete cascade,
  bounty_id uuid references public.cover_bounties(id) on delete set null,
  submission_id uuid not null unique references public.bounty_submissions(id) on delete cascade,
  amount_php numeric(10,2) not null check (amount_php > 0),
  created_at timestamptz not null default now()
);

create index if not exists creator_payouts_creator_idx
  on public.creator_payouts (creator_id, created_at desc);

-- Normalize any pre-existing approved credits to the net amount so the
-- ledger matches the new 10% rule. Runs after creator_payouts exists so
-- the migration is safe on a fresh database.
update public.creator_payouts cp
set amount_php = s.net_creator_payout_php
from public.bounty_submissions s
where cp.submission_id = s.id
  and s.status = 'approved'
  and cp.amount_php is distinct from s.net_creator_payout_php;

-- ------------------------------------------------------------
-- cover_payout_requests: withdrawal requests (GCash / Maya, ₱50 min).
-- ------------------------------------------------------------
create table if not exists public.cover_payout_requests (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references auth.users(id) on delete cascade,
  amount_php numeric(10,2) not null check (amount_php >= 50),
  payout_method text not null check (payout_method in ('GCash', 'Maya')),
  account_name text not null check (char_length(trim(account_name)) > 0),
  account_number text not null check (char_length(trim(account_number)) > 0),
  status text not null default 'pending'
    check (status in ('pending', 'paid', 'rejected')),
  reference_no text,
  note text,
  processed_by uuid references auth.users(id) on delete set null,
  processed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists cover_payout_requests_creator_idx
  on public.cover_payout_requests (creator_id, created_at desc);
create index if not exists cover_payout_requests_status_idx
  on public.cover_payout_requests (status, created_at);

-- ------------------------------------------------------------
-- RLS: reads only. Every write is RPC-only.
-- ------------------------------------------------------------
alter table public.cover_bounties enable row level security;
alter table public.bounty_submissions enable row level security;
alter table public.creator_payouts enable row level security;
alter table public.cover_payout_requests enable row level security;

-- Bounties: everyone signed in can browse funded/completed campaigns.
-- Sponsors see their own at any stage. Admins see everything.
drop policy if exists "cover_bounties_select" on public.cover_bounties;
create policy "cover_bounties_select" on public.cover_bounties
  for select to authenticated using (
    escrow_status in ('funded', 'completed')
    or sponsor_id = auth.uid()
    or public.is_admin()
  );

-- Submissions: creator sees their own, sponsor sees entries for their
-- campaign, admins see everything.
drop policy if exists "bounty_submissions_select" on public.bounty_submissions;
create policy "bounty_submissions_select" on public.bounty_submissions
  for select to authenticated using (
    creator_id = auth.uid()
    or public.is_admin()
    or exists (
      select 1 from public.cover_bounties b
      where b.id = bounty_id and b.sponsor_id = auth.uid()
    )
  );

drop policy if exists "creator_payouts_select" on public.creator_payouts;
create policy "creator_payouts_select" on public.creator_payouts
  for select to authenticated using (creator_id = auth.uid() or public.is_admin());

drop policy if exists "cover_payout_requests_select" on public.cover_payout_requests;
create policy "cover_payout_requests_select" on public.cover_payout_requests
  for select to authenticated using (creator_id = auth.uid() or public.is_admin());

grant select on public.cover_bounties to authenticated;
grant select on public.bounty_submissions to authenticated;
grant select on public.creator_payouts to authenticated;
grant select on public.cover_payout_requests to authenticated;

-- ------------------------------------------------------------
-- create_cover_bounty: sponsor creates an unpaid campaign.
-- ------------------------------------------------------------
create or replace function public.create_cover_bounty(
  p_song_title text,
  p_artist_name text,
  p_cover_art_url text,
  p_reference_audio_url text,
  p_original_song_link text,
  p_chord_chart text,
  p_requirements text,
  p_payout_per_cover_php numeric,
  p_max_slots integer,
  p_payment_method text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_payout numeric(10,2);
  v_pool numeric(10,2);
  v_fee numeric(10,2);
  v_total numeric(10,2);
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'You must be signed in.';
  end if;

  if coalesce(trim(p_song_title), '') = '' then
    raise exception 'Song title is required.';
  end if;
  if coalesce(trim(p_artist_name), '') = '' then
    raise exception 'Artist name is required.';
  end if;
  if coalesce(trim(p_reference_audio_url), '') = '' then
    raise exception 'A reference audio track is required.';
  end if;
  if coalesce(trim(p_original_song_link), '') = '' then
    raise exception 'The original song link is required.';
  end if;

  v_payout := round(coalesce(p_payout_per_cover_php, 0), 2);
  if v_payout < 20 then
    raise exception 'Payout per cover must be at least ₱20.00.';
  end if;
  if p_max_slots is null or p_max_slots < 1 or p_max_slots > 1000 then
    raise exception 'Number of slots must be between 1 and 1000.';
  end if;
  if p_payment_method is not null and p_payment_method not in ('GCash', 'Maya') then
    raise exception 'Payment method must be GCash or Maya.';
  end if;

  v_pool := round(v_payout * p_max_slots, 2);
  v_fee := round(v_pool * 0.10, 2);
  -- Sponsor pays the exact creator pool; the fee comes out of creator payouts.
  v_total := v_pool;

  insert into public.cover_bounties (
    sponsor_id, song_title, artist_name, cover_art_url,
    reference_audio_url, original_song_link, chord_chart, requirements,
    payout_per_cover_php, max_slots, platform_fee_php, total_escrow_php,
    escrow_status, payment_method
  ) values (
    v_uid, trim(p_song_title), trim(p_artist_name), nullif(trim(p_cover_art_url), ''),
    trim(p_reference_audio_url), trim(p_original_song_link),
    nullif(trim(p_chord_chart), ''),
    coalesce(nullif(trim(p_requirements), ''),
      'Min 30s cover video/audio, tag #MissingSound and link original song'),
    v_payout, p_max_slots, v_fee, v_total,
    'unpaid', p_payment_method
  )
  returning id into v_id;

  return jsonb_build_object(
    'bounty_id', v_id,
    'creator_pool_php', v_pool,
    'platform_fee_php', v_fee,
    'net_per_cover_php', round(v_payout - round(v_payout * 0.10, 2), 2),
    'total_escrow_php', v_total
  );
end;
$$;

-- ------------------------------------------------------------
-- update_cover_bounty: sponsor edits details before escrow is funded.
-- ------------------------------------------------------------
create or replace function public.update_cover_bounty(
  p_bounty_id uuid,
  p_song_title text,
  p_artist_name text,
  p_cover_art_url text,
  p_reference_audio_url text,
  p_original_song_link text,
  p_chord_chart text,
  p_requirements text,
  p_payout_per_cover_php numeric,
  p_max_slots integer,
  p_payment_method text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_bounty public.cover_bounties%rowtype;
  v_payout numeric(10,2);
  v_pool numeric(10,2);
  v_fee numeric(10,2);
  v_total numeric(10,2);
begin
  if auth.uid() is null then
    raise exception 'You must be signed in.';
  end if;

  select * into v_bounty
  from public.cover_bounties
  where id = p_bounty_id
  for update;

  if not found then
    raise exception 'Bounty not found.';
  end if;
  if v_bounty.sponsor_id <> auth.uid() and not public.is_admin() then
    raise exception 'Only the sponsor can edit this bounty.';
  end if;
  if v_bounty.escrow_status not in ('unpaid', 'verifying') then
    raise exception 'Bounty details can only be edited before escrow is funded.';
  end if;

  if coalesce(trim(p_song_title), '') = '' or coalesce(trim(p_artist_name), '') = '' then
    raise exception 'Song title and artist name are required.';
  end if;
  if coalesce(trim(p_reference_audio_url), '') = '' or coalesce(trim(p_original_song_link), '') = '' then
    raise exception 'Reference audio and the original song link are required.';
  end if;
  if p_max_slots is null or p_max_slots < v_bounty.filled_slots or p_max_slots > 1000 then
    raise exception 'Slots cannot be lower than the number already claimed.';
  end if;

  v_payout := round(coalesce(p_payout_per_cover_php, 0), 2);
  if v_payout < 20 then
    raise exception 'Payout per cover must be at least ₱20.00.';
  end if;
  if p_payment_method is not null and p_payment_method not in ('GCash', 'Maya') then
    raise exception 'Payment method must be GCash or Maya.';
  end if;

  v_pool := round(v_payout * p_max_slots, 2);
  v_fee := round(v_pool * 0.10, 2);
  -- Sponsor pays the exact creator pool; the fee comes out of creator payouts.
  v_total := v_pool;

  update public.cover_bounties
  set song_title = trim(p_song_title),
      artist_name = trim(p_artist_name),
      cover_art_url = nullif(trim(p_cover_art_url), ''),
      reference_audio_url = trim(p_reference_audio_url),
      original_song_link = trim(p_original_song_link),
      chord_chart = nullif(trim(p_chord_chart), ''),
      requirements = coalesce(nullif(trim(p_requirements), ''), requirements),
      payout_per_cover_php = v_payout,
      max_slots = p_max_slots,
      platform_fee_php = v_fee,
      total_escrow_php = v_total,
      payment_method = coalesce(p_payment_method, payment_method)
  where id = p_bounty_id;

  return jsonb_build_object(
    'bounty_id', p_bounty_id,
    'creator_pool_php', v_pool,
    'platform_fee_php', v_fee,
    'net_per_cover_php', round(v_payout - round(v_payout * 0.10, 2), 2),
    'total_escrow_php', v_total
  );
end;
$$;

-- ------------------------------------------------------------
-- submit_cover_bounty_payment: sponsor records the GCash/Maya
-- reference so an admin can verify the escrow.
-- ------------------------------------------------------------
create or replace function public.submit_cover_bounty_payment(
  p_bounty_id uuid,
  p_payment_method text,
  p_payment_reference text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_bounty public.cover_bounties%rowtype;
begin
  if auth.uid() is null then
    raise exception 'You must be signed in.';
  end if;

  select * into v_bounty
  from public.cover_bounties
  where id = p_bounty_id
  for update;

  if not found then
    raise exception 'Bounty not found.';
  end if;
  if v_bounty.sponsor_id <> auth.uid() then
    raise exception 'Only the sponsor can submit payment details.';
  end if;
  if v_bounty.escrow_status not in ('unpaid', 'verifying') then
    raise exception 'Payment details can no longer be changed.';
  end if;
  if p_payment_method not in ('GCash', 'Maya') then
    raise exception 'Payment method must be GCash or Maya.';
  end if;
  if coalesce(trim(p_payment_reference), '') = '' then
    raise exception 'Enter the GCash/Maya reference number.';
  end if;

  update public.cover_bounties
  set payment_method = p_payment_method,
      payment_reference = trim(p_payment_reference),
      escrow_status = 'verifying'
  where id = p_bounty_id;

  return jsonb_build_object(
    'bounty_id', p_bounty_id,
    'escrow_status', 'verifying'
  );
end;
$$;

-- ------------------------------------------------------------
-- verify_bounty_escrow: admin marks verified payments as funded.
-- ------------------------------------------------------------
create or replace function public.verify_bounty_escrow(
  p_bounty_id uuid,
  p_approve boolean
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_bounty public.cover_bounties%rowtype;
  v_status text;
begin
  if not public.is_admin() then
    raise exception 'Only admins can verify escrow.';
  end if;

  select * into v_bounty
  from public.cover_bounties
  where id = p_bounty_id
  for update;

  if not found then
    raise exception 'Bounty not found.';
  end if;
  if v_bounty.escrow_status not in ('unpaid', 'verifying') then
    raise exception 'This bounty is not awaiting escrow verification.';
  end if;

  v_status := case when p_approve then 'funded' else 'unpaid' end;

  update public.cover_bounties
  set escrow_status = v_status
  where id = p_bounty_id;

  perform public._notify_bounty_user(
    v_bounty.sponsor_id,
    case when p_approve then 'Cover bounty funded' else 'Cover bounty payment needs attention' end,
    case
      when p_approve then 'Your escrow is verified. Cover artists can now submit to “' || v_bounty.song_title || '”.'
      else 'We could not verify your payment reference for “' || v_bounty.song_title || '”. Please update it and resubmit.'
    end
  );

  return jsonb_build_object('bounty_id', p_bounty_id, 'escrow_status', v_status);
end;
$$;

-- ------------------------------------------------------------
-- submit_cover_bounty: creator claims a slot and submits a cover.
-- ------------------------------------------------------------
create or replace function public.submit_cover_bounty(
  p_bounty_id uuid,
  p_cover_media_url text,
  p_social_post_url text default null,
  p_notes text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_bounty public.cover_bounties%rowtype;
  v_submission_id uuid;
  v_auto timestamptz;
  v_gross numeric(10,2);
  v_fee numeric(10,2);
  v_net numeric(10,2);
begin
  if v_uid is null then
    raise exception 'You must be signed in.';
  end if;

  if coalesce(trim(p_cover_media_url), '') = '' then
    raise exception 'Upload a cover file or paste your cover link.';
  end if;

  select * into v_bounty
  from public.cover_bounties
  where id = p_bounty_id
  for update;

  if not found then
    raise exception 'Bounty not found.';
  end if;
  if v_bounty.escrow_status <> 'funded' then
    raise exception 'This bounty is not accepting covers right now.';
  end if;
  if v_bounty.sponsor_id = v_uid then
    raise exception 'You cannot submit a cover to your own bounty.';
  end if;
  if v_bounty.filled_slots >= v_bounty.max_slots then
    raise exception 'All slots for this bounty are already claimed.';
  end if;
  if exists (
    select 1 from public.bounty_submissions
    where bounty_id = p_bounty_id and creator_id = v_uid
  ) then
    raise exception 'You already submitted a cover for this bounty.';
  end if;

  v_auto := now() + interval '48 hours';
  v_gross := v_bounty.payout_per_cover_php;
  v_fee := round(v_gross * 0.10, 2);
  v_net := greatest(v_gross - v_fee, 0);

  insert into public.bounty_submissions (
    bounty_id, creator_id, cover_media_url, social_post_url, notes,
    status, payout_amount_php, gross_payout_php, platform_fee_php,
    net_creator_payout_php, auto_approve_at
  ) values (
    p_bounty_id, v_uid, trim(p_cover_media_url),
    nullif(trim(p_social_post_url), ''), nullif(trim(p_notes), ''),
    'pending', v_gross, v_gross, v_fee, v_net, v_auto
  )
  returning id into v_submission_id;

  update public.cover_bounties
  set filled_slots = filled_slots + 1
  where id = p_bounty_id;

  perform public._notify_bounty_user(
    v_bounty.sponsor_id,
    'New cover submitted',
    'Someone submitted a cover for “' || v_bounty.song_title || '”. Review it before auto-approval.'
  );

  return jsonb_build_object(
    'submission_id', v_submission_id,
    'auto_approve_at', v_auto,
    'gross_payout_php', v_gross,
    'platform_fee_php', v_fee,
    'net_payout_php', v_net,
    'filled_slots', v_bounty.filled_slots + 1,
    'max_slots', v_bounty.max_slots
  );
end;
$$;

-- ------------------------------------------------------------
-- Internal review engine. No permission check here: callers must
-- verify the actor first. Used by the sponsor RPC and by the
-- 48-hour auto-approval processor.
-- ------------------------------------------------------------
create or replace function public._review_bounty_submission_internal(
  p_submission_id uuid,
  p_decision text,
  p_actor uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_sub public.bounty_submissions%rowtype;
  v_bounty public.cover_bounties%rowtype;
  v_remaining_pending integer;
  v_gross numeric(10,2);
  v_fee numeric(10,2);
  v_net numeric(10,2);
begin
  if p_decision not in ('approved', 'rejected') then
    raise exception 'Decision must be approved or rejected.';
  end if;

  select * into v_sub
  from public.bounty_submissions
  where id = p_submission_id
  for update;

  if not found then
    raise exception 'Submission not found.';
  end if;
  if v_sub.status <> 'pending' then
    raise exception 'This submission has already been reviewed.';
  end if;

  select * into v_bounty
  from public.cover_bounties
  where id = v_sub.bounty_id
  for update;

  if not found then
    raise exception 'Bounty not found.';
  end if;

  if p_decision = 'approved' then
    -- Lock in the split at approval time: gross bounty minus the 10%
    -- Missing Sound fee is what the creator can withdraw.
    v_gross := coalesce(
      v_sub.gross_payout_php,
      v_sub.payout_amount_php,
      v_bounty.payout_per_cover_php
    );
    v_fee := round(v_gross * 0.10, 2);
    v_net := greatest(v_gross - v_fee, 0);

    update public.bounty_submissions
    set status = 'approved',
        gross_payout_php = v_gross,
        platform_fee_php = v_fee,
        net_creator_payout_php = v_net,
        reviewed_at = now(),
        reviewed_by = p_actor
    where id = p_submission_id;

    insert into public.creator_payouts (creator_id, bounty_id, submission_id, amount_php)
    values (v_sub.creator_id, v_sub.bounty_id, v_sub.id, v_net)
    on conflict (submission_id) do nothing;

    select count(*) into v_remaining_pending
    from public.bounty_submissions
    where bounty_id = v_bounty.id and status = 'pending';

    if v_remaining_pending = 0 and v_bounty.filled_slots >= v_bounty.max_slots then
      update public.cover_bounties
      set escrow_status = 'completed'
      where id = v_bounty.id and escrow_status = 'funded';
    end if;

    perform public._notify_bounty_user(
      v_sub.creator_id,
      'Cover approved 🎉',
      'Your cover for “' || v_bounty.song_title || '” was approved. ₱' ||
        to_char(v_net, 'FM999999990.00') ||
        ' net (after the 10% Missing Sound fee) was added to your cover earnings.'
    );
  else
    update public.bounty_submissions
    set status = 'rejected',
        reviewed_at = now(),
        reviewed_by = p_actor
    where id = p_submission_id;

    update public.cover_bounties
    set filled_slots = greatest(filled_slots - 1, 0)
    where id = v_bounty.id;

    perform public._notify_bounty_user(
      v_sub.creator_id,
      'Cover not approved',
      'Your cover for “' || v_bounty.song_title || '” was not approved. The slot is open again.'
    );
  end if;

  return jsonb_build_object(
    'submission_id', p_submission_id,
    'status', p_decision,
    'bounty_id', v_bounty.id
  );
end;
$$;

-- ------------------------------------------------------------
-- review_bounty_submission: sponsor or admin approves/rejects.
-- ------------------------------------------------------------
create or replace function public.review_bounty_submission(
  p_submission_id uuid,
  p_decision text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_sub public.bounty_submissions%rowtype;
  v_sponsor uuid;
begin
  if auth.uid() is null then
    raise exception 'You must be signed in.';
  end if;

  select * into v_sub
  from public.bounty_submissions
  where id = p_submission_id;

  if not found then
    raise exception 'Submission not found.';
  end if;

  select sponsor_id into v_sponsor
  from public.cover_bounties
  where id = v_sub.bounty_id;

  if v_sponsor is distinct from auth.uid() and not public.is_admin() then
    raise exception 'Only the bounty sponsor or an admin can review this cover.';
  end if;

  return public._review_bounty_submission_internal(p_submission_id, p_decision, auth.uid());
end;
$$;

-- ------------------------------------------------------------
-- process_due_bounty_submissions: auto-approve pending covers
-- whose 48-hour window has elapsed. Call on app load and/or with
-- pg_cron (see bottom of this file).
-- ------------------------------------------------------------
create or replace function public.process_due_bounty_submissions()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_row record;
  v_count integer := 0;
begin
  for v_row in
    select id
    from public.bounty_submissions
    where status = 'pending' and auto_approve_at <= now()
    order by auto_approve_at
    for update skip locked
  loop
    begin
      perform public._review_bounty_submission_internal(v_row.id, 'approved', null);
      v_count := v_count + 1;
    exception when others then
      -- One bad row should never stop the rest.
      null;
    end;
  end loop;

  return jsonb_build_object('processed', v_count);
end;
$$;

-- ------------------------------------------------------------
-- cancel_cover_bounty: sponsor removes an unfunded campaign.
-- ------------------------------------------------------------
create or replace function public.cancel_cover_bounty(p_bounty_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_bounty public.cover_bounties%rowtype;
begin
  if auth.uid() is null then
    raise exception 'You must be signed in.';
  end if;

  select * into v_bounty
  from public.cover_bounties
  where id = p_bounty_id
  for update;

  if not found then
    raise exception 'Bounty not found.';
  end if;
  if v_bounty.sponsor_id <> auth.uid() and not public.is_admin() then
    raise exception 'Only the sponsor or an admin can cancel this bounty.';
  end if;
  if v_bounty.escrow_status not in ('unpaid', 'verifying') then
    raise exception 'Only unpaid or verifying bounties can be cancelled.';
  end if;
  if v_bounty.filled_slots > 0 then
    raise exception 'This bounty already has creators. It cannot be cancelled.';
  end if;

  delete from public.cover_bounties where id = p_bounty_id;

  return jsonb_build_object('bounty_id', p_bounty_id, 'cancelled', true);
end;
$$;

-- ------------------------------------------------------------
-- request_cover_payout: withdraw cover earnings (₱50 minimum).
-- Available = credits - (pending + paid requests).
-- ------------------------------------------------------------
create or replace function public.request_cover_payout(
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
  v_uid uuid := auth.uid();
  v_amount numeric(10,2) := round(coalesce(p_amount_php, 0), 2);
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
  -- Creator withdrawals are Maya-only for now.
  if p_payout_method is distinct from 'Maya' then
    raise exception 'Payouts are currently sent via Maya only.';
  end if;
  if coalesce(trim(p_account_name), '') = '' or coalesce(trim(p_account_number), '') = '' then
    raise exception 'Account name and mobile number are required.';
  end if;

  -- Serialize payout requests per creator so two taps can never
  -- overdraw the same available balance.
  perform pg_advisory_xact_lock(hashtext('cover_payout:' || v_uid::text));

  select coalesce(sum(amount_php), 0) into v_credited
  from public.creator_payouts
  where creator_id = v_uid;

  select coalesce(sum(amount_php), 0) into v_reserved
  from public.cover_payout_requests
  where creator_id = v_uid and status in ('pending', 'paid');

  v_available := v_credited - v_reserved;

  if v_amount > v_available then
    raise exception 'Payout amount exceeds your available cover earnings (₱%).',
      to_char(v_available, 'FM999999990.00');
  end if;

  insert into public.cover_payout_requests (
    creator_id, amount_php, payout_method, account_name, account_number
  ) values (
    v_uid, v_amount, p_payout_method, trim(p_account_name), trim(p_account_number)
  )
  returning id into v_request_id;

  return jsonb_build_object(
    'request_id', v_request_id,
    'amount_php', v_amount,
    'status', 'pending',
    'available_after_php', v_available - v_amount
  );
end;
$$;

-- ------------------------------------------------------------
-- process_cover_payout_request: admin marks a request paid/rejected.
-- ------------------------------------------------------------
create or replace function public.process_cover_payout_request(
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
  v_request public.cover_payout_requests%rowtype;
begin
  if not public.is_admin() then
    raise exception 'Only admins can process payout requests.';
  end if;
  if p_action not in ('paid', 'rejected') then
    raise exception 'Action must be paid or rejected.';
  end if;

  select * into v_request
  from public.cover_payout_requests
  where id = p_request_id
  for update;

  if not found then
    raise exception 'Payout request not found.';
  end if;
  if v_request.status <> 'pending' then
    raise exception 'This payout request has already been processed.';
  end if;

  update public.cover_payout_requests
  set status = p_action,
      reference_no = nullif(trim(p_reference_no), ''),
      note = nullif(trim(p_note), ''),
      processed_by = auth.uid(),
      processed_at = now()
  where id = p_request_id;

  perform public._notify_bounty_user(
    v_request.creator_id,
    case when p_action = 'paid' then 'Cover payout sent' else 'Cover payout request needs attention' end,
    case
      when p_action = 'paid' then 'Your ₱' || to_char(v_request.amount_php, 'FM999999990.00') ||
        ' cover payout was sent via ' || v_request.payout_method || '.'
      else 'Your cover payout request was not approved. Please check your account details and try again.'
    end
  );

  return jsonb_build_object(
    'request_id', p_request_id,
    'status', p_action
  );
end;
$$;

-- ------------------------------------------------------------
-- Storage bucket for reference audio, cover art, and cover uploads.
-- Public read; users can only write inside their own folder:
--   bounty-media/{auth.uid()}/...
-- ------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit)
values ('bounty-media', 'bounty-media', true, 52428800)
on conflict (id) do update set public = true, file_size_limit = 52428800;

drop policy if exists "bounty_media_public_read" on storage.objects;
create policy "bounty_media_public_read" on storage.objects
  for select using (bucket_id = 'bounty-media');

drop policy if exists "bounty_media_insert_own" on storage.objects;
create policy "bounty_media_insert_own" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'bounty-media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "bounty_media_update_own" on storage.objects;
create policy "bounty_media_update_own" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'bounty-media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "bounty_media_delete_own" on storage.objects;
create policy "bounty_media_delete_own" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'bounty-media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- ------------------------------------------------------------
-- Realtime: live bounty slots, submissions, and earnings.
-- ------------------------------------------------------------
do $$
begin
  alter publication supabase_realtime add table public.cover_bounties;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.bounty_submissions;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.creator_payouts;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.cover_payout_requests;
exception when duplicate_object then null;
end $$;

-- ------------------------------------------------------------
-- Permissions: expose RPCs to signed-in users, keep the internal
-- review engine private.
-- ------------------------------------------------------------
revoke all on function public.is_admin() from public;
revoke all on function public._notify_bounty_user(uuid, text, text) from public;
grant execute on function public.is_admin() to authenticated;

revoke all on function public.create_cover_bounty(text, text, text, text, text, text, text, numeric, integer, text) from public;
revoke all on function public.update_cover_bounty(uuid, text, text, text, text, text, text, text, numeric, integer, text) from public;
revoke all on function public.submit_cover_bounty_payment(uuid, text, text) from public;
revoke all on function public.verify_bounty_escrow(uuid, boolean) from public;
revoke all on function public.submit_cover_bounty(uuid, text, text, text) from public;
revoke all on function public.review_bounty_submission(uuid, text) from public;
revoke all on function public.process_due_bounty_submissions() from public;
revoke all on function public.cancel_cover_bounty(uuid) from public;
revoke all on function public.request_cover_payout(numeric, text, text, text) from public;
revoke all on function public.process_cover_payout_request(uuid, text, text, text) from public;
revoke all on function public._review_bounty_submission_internal(uuid, text, uuid) from public;

grant execute on function public.create_cover_bounty(text, text, text, text, text, text, text, numeric, integer, text) to authenticated;
grant execute on function public.update_cover_bounty(uuid, text, text, text, text, text, text, text, numeric, integer, text) to authenticated;
grant execute on function public.submit_cover_bounty_payment(uuid, text, text) to authenticated;
grant execute on function public.verify_bounty_escrow(uuid, boolean) to authenticated;
grant execute on function public.submit_cover_bounty(uuid, text, text, text) to authenticated;
grant execute on function public.review_bounty_submission(uuid, text) to authenticated;
grant execute on function public.process_due_bounty_submissions() to authenticated;
grant execute on function public.cancel_cover_bounty(uuid) to authenticated;
grant execute on function public.request_cover_payout(numeric, text, text, text) to authenticated;
grant execute on function public.process_cover_payout_request(uuid, text, text, text) to authenticated;

-- Optional: if pg_cron is enabled, auto-approve every 15 minutes even
-- when nobody opens the app. The app also calls the RPC on page load.
-- select cron.schedule(
--   'process-due-bounty-submissions',
--   '*/15 * * * *',
--   $$select public.process_due_bounty_submissions();$$
-- );
