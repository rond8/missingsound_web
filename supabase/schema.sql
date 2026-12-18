-- ============================================================
-- Bandmate database schema for Supabase
-- Run this once in your project's SQL Editor (Database > SQL Editor).
-- Safe to re-run: uses "if not exists" / "or replace" where possible.
-- ============================================================

-- Required for gen_random_uuid()
create extension if not exists pgcrypto;

-- ------------------------------------------------------------
-- profiles: one row per signed-up user (id = auth.users.id)
-- ------------------------------------------------------------
create table if not exists public.profiles (
  id uuid references auth.users(id) on delete cascade primary key,
  name text not null,
  location text not null,
  latitude float8,
  longitude float8,
  experience text,
  instruments text[] not null default '{}',
  genres text[] not null default '{}',
  looking_for text,
  bio text,
  avatar_url text,
  swatch text default '#C1443C',
  birthday text,
  coins integer default 0,
  recommend_points integer default 0,
  last_reward_at timestamptz,
  has_seen_tutorial boolean default false,
  is_verified boolean default false,
  role text default 'user',
  created_at timestamptz not null default now()
);

-- Added for photo uploads — safe to run even if the column already exists,
-- so re-running this whole script after upgrading is fine.
alter table public.profiles add column if not exists avatar_url text;
alter table public.profiles add column if not exists coins integer default 0;
alter table public.profiles add column if not exists recommend_points integer default 0;
alter table public.profiles add column if not exists latitude float8;
alter table public.profiles add column if not exists longitude float8;
alter table public.profiles add column if not exists last_reward_at timestamptz;
alter table public.profiles add column if not exists has_seen_tutorial boolean default false;
alter table public.profiles add column if not exists is_verified boolean default false;
alter table public.profiles add column if not exists role text default 'user';
alter table public.profiles add column if not exists account_type text default 'Band Member';
alter table public.profiles add column if not exists birthday text;
alter table public.profiles add column if not exists spotify_url text;
alter table public.profiles add column if not exists facebook_url text;
alter table public.profiles add column if not exists instagram_url text;
alter table public.profiles add column if not exists youtube_url text;
alter table public.profiles add column if not exists soundcloud_url text;
alter table public.profiles add column if not exists services jsonb default '[]';
alter table public.profiles add column if not exists catalog jsonb default '[]';
alter table public.profiles add column if not exists open_for_clients boolean default false;

alter table public.profiles enable row level security;

drop policy if exists "profiles_select_authenticated" on public.profiles;
create policy "profiles_select_authenticated" on public.profiles
  for select using (auth.role() = 'authenticated');

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
  for insert with check (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update using (auth.uid() = id);

-- ------------------------------------------------------------
-- swipes: one row per (swiper, swipee) like/pass decision
-- ------------------------------------------------------------
create table if not exists public.swipes (
  id uuid primary key default gen_random_uuid(),
  swiper_id uuid not null references public.profiles(id) on delete cascade,
  swipee_id uuid not null references public.profiles(id) on delete cascade,
  direction text not null check (direction in ('liked', 'passed')),
  created_at timestamptz not null default now(),
  unique (swiper_id, swipee_id)
);

alter table public.swipes enable row level security;

drop policy if exists "swipes_select_own" on public.swipes;
create policy "swipes_select_own" on public.swipes
  for select using (auth.uid() = swiper_id);

drop policy if exists "swipes_insert_own" on public.swipes;
create policy "swipes_insert_own" on public.swipes
  for insert with check (auth.uid() = swiper_id);

-- ------------------------------------------------------------
-- matches: created automatically when two swipes are mutual "liked"
-- ------------------------------------------------------------
create table if not exists public.matches (
  id uuid primary key default gen_random_uuid(),
  user_a uuid not null references public.profiles(id) on delete cascade,
  user_b uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_a, user_b)
);

alter table public.matches enable row level security;

drop policy if exists "matches_select_member" on public.matches;
create policy "matches_select_member" on public.matches
  for select using (auth.uid() = user_a or auth.uid() = user_b);

drop policy if exists "matches_delete_member" on public.matches;
create policy "matches_delete_member" on public.matches
  for delete using (auth.uid() = user_a or auth.uid() = user_b);
-- No insert policy for regular users: matches are only created by the
-- security-definer trigger function below.

-- ------------------------------------------------------------
-- messages: chat messages within a match
-- ------------------------------------------------------------
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  text text not null,
  audio_url text,
  audio_path text,
  audio_duration integer,
  created_at timestamptz not null default now()
);

alter table public.messages add column if not exists audio_url text;
alter table public.messages add column if not exists audio_path text;
alter table public.messages add column if not exists audio_duration integer;

-- Private voice-note storage. Object paths are match_id/user_id/filename.
insert into storage.buckets (id, name, public)
  values ('chat-voice', 'chat-voice', false)
  on conflict (id) do nothing;

drop policy if exists "chat_voice_select_match_member" on storage.objects;
create policy "chat_voice_select_match_member" on storage.objects
  for select using (
    bucket_id = 'chat-voice'
    and exists (
      select 1 from public.matches m
      where m.id::text = (storage.foldername(name))[1]
        and (m.user_a = auth.uid() or m.user_b = auth.uid())
    )
  );

drop policy if exists "chat_voice_insert_match_member" on storage.objects;
create policy "chat_voice_insert_match_member" on storage.objects
  for insert with check (
    bucket_id = 'chat-voice'
    and (storage.foldername(name))[2] = auth.uid()::text
    and exists (
      select 1 from public.matches m
      where m.id::text = (storage.foldername(name))[1]
        and (m.user_a = auth.uid() or m.user_b = auth.uid())
    )
  );

drop policy if exists "chat_voice_delete_own" on storage.objects;
create policy "chat_voice_delete_own" on storage.objects
  for delete using (
    bucket_id = 'chat-voice'
    and (storage.foldername(name))[2] = auth.uid()::text
  );

alter table public.messages enable row level security;

drop policy if exists "messages_select_member" on public.messages;
create policy "messages_select_member" on public.messages
  for select using (
    exists (
      select 1 from public.matches m
      where m.id = messages.match_id
        and (m.user_a = auth.uid() or m.user_b = auth.uid())
    )
  );

drop policy if exists "messages_insert_member" on public.messages;
create policy "messages_insert_member" on public.messages
  for insert with check (
    auth.uid() = sender_id
    and audio_url is null
    and (audio_path is null or audio_path like match_id::text || '/' || auth.uid()::text || '/%')
    and exists (
      select 1 from public.matches m
      where m.id = messages.match_id
        and (m.user_a = auth.uid() or m.user_b = auth.uid())
    )
  );

-- ------------------------------------------------------------
-- gigs: band/gig postings
-- ------------------------------------------------------------
create table if not exists public.gigs (
  id uuid primary key default gen_random_uuid(),
  posted_by uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  instrument_needed text not null,
  genres text[] not null default '{}',
  location text not null,
  commitment text,
  description text not null,
  boost_expires_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.gigs add column if not exists boost_expires_at timestamptz;

alter table public.gigs enable row level security;

drop policy if exists "gigs_select_authenticated" on public.gigs;
create policy "gigs_select_authenticated" on public.gigs
  for select using (auth.role() = 'authenticated');

drop policy if exists "gigs_insert_own" on public.gigs;
create policy "gigs_insert_own" on public.gigs
  for insert with check (auth.uid() = posted_by);

drop policy if exists "gigs_update_own" on public.gigs;
create policy "gigs_update_own" on public.gigs
  for update using (auth.uid() = posted_by);

drop policy if exists "gigs_delete_own" on public.gigs;
create policy "gigs_delete_own" on public.gigs
  for delete using (auth.uid() = posted_by);

-- ------------------------------------------------------------
-- gear_listings: buy / sell / trade instruments & music gear.
-- Photos reuse the public 'samples' bucket (own-folder insert policy).
-- Safety is by design: meet-ups only, no in-app payments.
-- ------------------------------------------------------------
create table if not exists public.gear_listings (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  category text not null default 'Guitar',
  condition text not null default 'Used - good',
  listing_type text not null default 'sell', -- 'sell' | 'trade' | 'either'
  price numeric,
  trade_for text,
  location text,
  description text,
  photo_url text,
  is_sold boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.gear_listings enable row level security;

drop policy if exists "gear_select_authenticated" on public.gear_listings;
create policy "gear_select_authenticated" on public.gear_listings
  for select using (auth.role() = 'authenticated');

drop policy if exists "gear_insert_own" on public.gear_listings;
create policy "gear_insert_own" on public.gear_listings
  for insert with check (auth.uid() = seller_id);

drop policy if exists "gear_update_own" on public.gear_listings;
create policy "gear_update_own" on public.gear_listings
  for update using (auth.uid() = seller_id);

drop policy if exists "gear_delete_own" on public.gear_listings;
create policy "gear_delete_own" on public.gear_listings
  for delete using (auth.uid() = seller_id);

-- ------------------------------------------------------------
-- Producer beats marketplace: upload instrumentals, set
-- lease / exclusive prices, buyers preview + express interest.
-- Audio + cover live in the public 'samples' bucket.
-- ------------------------------------------------------------
create table if not exists public.producer_beats (
  id uuid primary key default gen_random_uuid(),
  producer_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  genre text,
  bpm integer,
  mood text,
  price_lease numeric,
  price_exclusive numeric,
  audio_url text,
  cover_url text,
  is_sold boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.producer_beats enable row level security;

drop policy if exists "beats_select_authenticated" on public.producer_beats;
create policy "beats_select_authenticated" on public.producer_beats
  for select using (auth.role() = 'authenticated');

drop policy if exists "beats_insert_own" on public.producer_beats;
create policy "beats_insert_own" on public.producer_beats
  for insert with check (auth.uid() = producer_id);

drop policy if exists "beats_update_own" on public.producer_beats;
create policy "beats_update_own" on public.producer_beats
  for update using (auth.uid() = producer_id);

drop policy if exists "beats_delete_own" on public.producer_beats;
create policy "beats_delete_own" on public.producer_beats
  for delete using (auth.uid() = producer_id);

-- ------------------------------------------------------------
-- Songwriter split sheets: track co-writing splits per song.
-- Exported as text for PRO registration / paperwork.
-- ------------------------------------------------------------
create table if not exists public.song_splits (
  id uuid primary key default gen_random_uuid(),
  songwriter_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  genre text,
  splits jsonb not null default '[]'::jsonb, -- [{user_id, name, role, percent}]
  agreed_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

alter table public.song_splits enable row level security;

drop policy if exists "splits_select_own" on public.song_splits;
create policy "splits_select_own" on public.song_splits
  for select using (auth.uid() = songwriter_id);

drop policy if exists "splits_insert_own" on public.song_splits;
create policy "splits_insert_own" on public.song_splits
  for insert with check (auth.uid() = songwriter_id);

drop policy if exists "splits_update_own" on public.song_splits;
create policy "splits_update_own" on public.song_splits
  for update using (auth.uid() = songwriter_id);

drop policy if exists "splits_delete_own" on public.song_splits;
create policy "splits_delete_own" on public.song_splits
  for delete using (auth.uid() = songwriter_id);

-- ------------------------------------------------------------
-- Tutorials: read / watch guides for musicians, producers,
-- songwriters. Links can point to external articles/videos or
-- in-app content. Added by admin via Supabase dashboard.
-- ------------------------------------------------------------
create table if not exists public.tutorials (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  type text not null default 'video', -- 'video' | 'article' | 'pdf'
  url text not null,
  category text,
  description text,
  thumbnail_url text,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.tutorials enable row level security;

drop policy if exists "tutorials_select_authenticated" on public.tutorials;
create policy "tutorials_select_authenticated" on public.tutorials
  for select using (auth.role() = 'authenticated');

drop policy if exists "tutorials_insert_admin" on public.tutorials;
create policy "tutorials_insert_admin" on public.tutorials
  for insert with check (
    exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
  );

drop policy if exists "tutorials_update_admin" on public.tutorials;
create policy "tutorials_update_admin" on public.tutorials
  for update using (
    exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
  );

drop policy if exists "tutorials_delete_admin" on public.tutorials;
create policy "tutorials_delete_admin" on public.tutorials
  for delete using (
    exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
  );

-- ------------------------------------------------------------
-- gig_applications: a user applying to a gig posting
-- ------------------------------------------------------------
create table if not exists public.gig_applications (
  id uuid primary key default gen_random_uuid(),
  gig_id uuid not null references public.gigs(id) on delete cascade,
  applicant_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (gig_id, applicant_id)
);

alter table public.gig_applications enable row level security;

drop policy if exists "applications_select_own" on public.gig_applications;
create policy "applications_select_own" on public.gig_applications
  for select using (auth.uid() = applicant_id);

drop policy if exists "applications_select_gig_owner" on public.gig_applications;
create policy "applications_select_gig_owner" on public.gig_applications
  for select using (
    exists (
      select 1 from public.gigs g
      where g.id = gig_applications.gig_id and g.posted_by = auth.uid()
    )
  );

drop policy if exists "applications_insert_own" on public.gig_applications;
create policy "applications_insert_own" on public.gig_applications
  for insert with check (auth.uid() = applicant_id);

-- ------------------------------------------------------------
-- notifications: match / message / application alerts per user
-- ------------------------------------------------------------
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  type text not null,
  title text not null,
  body text,
  link text,
  read boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.notifications enable row level security;

drop policy if exists "notifications_select_own" on public.notifications;
create policy "notifications_select_own" on public.notifications
  for select using (auth.uid() = user_id);

drop policy if exists "notifications_update_own" on public.notifications;
create policy "notifications_update_own" on public.notifications
  for update using (auth.uid() = user_id);

drop policy if exists "notifications_insert_authenticated" on public.notifications;
create policy "notifications_insert_authenticated" on public.notifications
  for insert with check (auth.role() = 'authenticated');

-- ============================================================
-- Trigger: mutual "liked" swipes create a match + notify both users
-- ============================================================
create or replace function public.handle_new_swipe()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  reciprocal_exists boolean;
  a uuid;
  b uuid;
  new_match_id uuid;
  swiper_name text;
  swipee_name text;
begin
  if new.direction = 'liked' then
    select exists (
      select 1 from public.swipes
      where swiper_id = new.swipee_id
        and swipee_id = new.swiper_id
        and direction = 'liked'
    ) into reciprocal_exists;

    if reciprocal_exists then
      if new.swiper_id < new.swipee_id then
        a := new.swiper_id; b := new.swipee_id;
      else
        a := new.swipee_id; b := new.swiper_id;
      end if;

      insert into public.matches (user_a, user_b)
        values (a, b)
        on conflict (user_a, user_b) do nothing
        returning id into new_match_id;

      if new_match_id is null then
        select id into new_match_id from public.matches where user_a = a and user_b = b;
      end if;

      select name into swiper_name from public.profiles where id = new.swiper_id;
      select name into swipee_name from public.profiles where id = new.swipee_id;

      insert into public.notifications (user_id, type, title, body, link)
        values (
          new.swiper_id, 'match',
          'It''s a match with ' || coalesce(swipee_name, 'a musician') || '!',
          'Say hello and set something up.',
          '/chat/' || new_match_id
        );

      insert into public.notifications (user_id, type, title, body, link)
        values (
          new.swipee_id, 'match',
          'It''s a match with ' || coalesce(swiper_name, 'a musician') || '!',
          'Say hello and set something up.',
          '/chat/' || new_match_id
        );
    else
      -- Only notify of a single "like" if a match doesn't exist yet
      select name into swiper_name from public.profiles where id = new.swiper_id;

      insert into public.notifications (user_id, type, title, body, link)
        values (
          new.swipee_id, 'like_swipe',
          coalesce(swiper_name, 'Someone') || ' liked your profile!',
          'Swipe back to see if it''s a match.',
          '/discover'
        );
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists on_swipe_insert on public.swipes;
create trigger on_swipe_insert
  after insert on public.swipes
  for each row execute function public.handle_new_swipe();

-- ============================================================
-- Trigger: new message notifies the other match member
-- ============================================================
create or replace function public.handle_new_message()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  match_row record;
  recipient uuid;
  sender_name text;
begin
  select * into match_row from public.matches where id = new.match_id;

  if match_row.user_a = new.sender_id then
    recipient := match_row.user_b;
  else
    recipient := match_row.user_a;
  end if;

  select name into sender_name from public.profiles where id = new.sender_id;

  insert into public.notifications (user_id, type, title, body, link)
    values (
      recipient, 'message',
      coalesce(sender_name, 'New message'),
      coalesce(nullif(new.text, ''), '🎤 Voice message'),
      '/chat/' || new.match_id
    );

  return new;
end;
$$;

drop trigger if exists on_message_insert on public.messages;
create trigger on_message_insert
  after insert on public.messages
  for each row execute function public.handle_new_message();

-- ============================================================
-- Trigger: like on sample notifies the author
-- ============================================================
create or replace function public.handle_new_sample_like()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  sample_row record;
  liker_name text;
  is_match boolean;
begin
  select * into sample_row from public.samples where id = new.sample_id;
  select name into liker_name from public.profiles where id = new.user_id;

  -- Check if they are matched
  select exists (
    select 1 from public.matches
    where (user_a = new.user_id and user_b = sample_row.user_id)
       or (user_a = sample_row.user_id and user_b = new.user_id)
  ) into is_match;

  if sample_row.user_id <> new.user_id then
    -- Award 5 recommend points to the author (atomic increment, SQL only)
    update public.profiles
      set recommend_points = coalesce(recommend_points, 0) + 5
      where id = sample_row.user_id;

    insert into public.notifications (user_id, type, title, body, link)
      values (
        sample_row.user_id, 'like',
        case when is_match then '❤️ Match ' else '' end || coalesce(liker_name, 'Someone') || ' liked your sound',
        sample_row.name,
        '/feed'
      );
  end if;

  return new;
end;
$$;

drop trigger if exists on_sample_like_insert on public.sample_likes;
create trigger on_sample_like_insert
  after insert on public.sample_likes
  for each row execute function public.handle_new_sample_like();

-- ============================================================
-- Trigger: new follower notifies the following user
-- ============================================================
create or replace function public.handle_new_follow()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  follower_name text;
begin
  select name into follower_name from public.profiles where id = new.follower_id;

  insert into public.notifications (user_id, type, title, body, link)
    values (
      new.following_id, 'follow',
      coalesce(follower_name, 'Someone') || ' followed you',
      'Check out their profile!',
      '/profile/' || new.follower_id
    );

  return new;
end;
$$;

drop trigger if exists on_follow_insert on public.follows;
create trigger on_follow_insert
  after insert on public.follows
  for each row execute function public.handle_new_follow();

-- ============================================================
-- Trigger: new gig application notifies the gig owner
-- ============================================================
create or replace function public.handle_new_application()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  gig_row record;
  applicant_name text;
begin
  select * into gig_row from public.gigs where id = new.gig_id;
  select name into applicant_name from public.profiles where id = new.applicant_id;

  if gig_row.posted_by is not null and gig_row.posted_by <> new.applicant_id then
    insert into public.notifications (user_id, type, title, body, link)
      values (
        gig_row.posted_by, 'application',
        coalesce(applicant_name, 'Someone') || ' applied to your gig',
        gig_row.title,
        '/gigs/' || new.gig_id
      );
  end if;

  return new;
end;
$$;

drop trigger if exists on_application_insert on public.gig_applications;
create trigger on_application_insert
  after insert on public.gig_applications
  for each row execute function public.handle_new_application();

-- ============================================================
-- Storage: profile photo uploads
-- Creates a public "avatars" bucket where each user may only
-- write inside their own uid-prefixed folder (avatars/<uid>/...),
-- but anyone can read (so photos render in the app for other users).
-- ============================================================
insert into storage.buckets (id, name, public)
  values ('avatars', 'avatars', true)
  on conflict (id) do nothing;

drop policy if exists "avatars_public_read" on storage.objects;
create policy "avatars_public_read" on storage.objects
  for select using (bucket_id = 'avatars');

drop policy if exists "avatars_insert_own" on storage.objects;
create policy "avatars_insert_own" on storage.objects
  for insert with check (
    bucket_id = 'avatars'
    and auth.role() = 'authenticated'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "avatars_update_own" on storage.objects;
create policy "avatars_update_own" on storage.objects
  for update using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "avatars_delete_own" on storage.objects;
create policy "avatars_delete_own" on storage.objects
  for delete using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- ============================================================
-- Realtime: add tables to the supabase_realtime publication so
-- the app receives live INSERT events for matches, messages, and
-- notifications. Safe to re-run - errors if already added are ignored.
-- ============================================================
do $$
begin
  alter publication supabase_realtime add table public.matches;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.messages;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.notifications;
exception when duplicate_object then null;
end $$;

-- ------------------------------------------------------------
-- samples: audio or text posts uploaded by users
-- ------------------------------------------------------------
create table if not exists public.samples (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text, -- used as Title
  caption text,
  content text, -- used for text-only posts
  category text default 'Instrument',
  url text, -- nullable for text-only posts
  type text, -- mime type
  post_format text default 'audio', -- 'audio' or 'text'
  created_at timestamptz not null default now()
);

-- ------------------------------------------------------------
-- follows: user follows musician
-- ------------------------------------------------------------
create table if not exists public.follows (
  follower_id uuid not null references public.profiles(id) on delete cascade,
  following_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, following_id)
);

alter table public.follows enable row level security;

drop policy if exists "follows_select_authenticated" on public.follows;
create policy "follows_select_authenticated" on public.follows
  for select using (auth.role() = 'authenticated');

drop policy if exists "follows_insert_own" on public.follows;
create policy "follows_insert_own" on public.follows
  for insert with check (auth.uid() = follower_id);

drop policy if exists "follows_delete_own" on public.follows;
create policy "follows_delete_own" on public.follows
  for delete using (auth.uid() = follower_id);

alter table public.samples enable row level security;

drop policy if exists "samples_select_authenticated" on public.samples;
create policy "samples_select_authenticated" on public.samples
  for select using (auth.role() = 'authenticated');

drop policy if exists "samples_insert_own" on public.samples;
create policy "samples_insert_own" on public.samples
  for insert with check (auth.uid() = user_id);

drop policy if exists "samples_delete_own" on public.samples;
create policy "samples_delete_own" on public.samples
  for delete using (auth.uid() = user_id);

-- ------------------------------------------------------------
-- sample_likes: likes on audio samples
-- ------------------------------------------------------------
create table if not exists public.sample_likes (
  id uuid primary key default gen_random_uuid(),
  sample_id uuid not null references public.samples(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (sample_id, user_id)
);

alter table public.sample_likes enable row level security;

drop policy if exists "likes_select_authenticated" on public.sample_likes;
create policy "likes_select_authenticated" on public.sample_likes
  for select using (auth.role() = 'authenticated');

drop policy if exists "likes_insert_own" on public.sample_likes;
create policy "likes_insert_own" on public.sample_likes
  for insert with check (auth.uid() = user_id);

drop policy if exists "likes_delete_own" on public.sample_likes;
create policy "likes_delete_own" on public.sample_likes
  for delete using (auth.uid() = user_id);

-- ------------------------------------------------------------
-- sample_comments: comments on audio samples
-- ------------------------------------------------------------
create table if not exists public.sample_comments (
  id uuid primary key default gen_random_uuid(),
  sample_id uuid not null references public.samples(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  parent_id uuid references public.sample_comments(id) on delete cascade,
  text text not null,
  created_at timestamptz not null default now()
);

-- Ensure parent_id exists for older schemas
alter table public.sample_comments add column if not exists parent_id uuid references public.sample_comments(id) on delete cascade;

-- Ensure all profile columns exist for older projects
alter table public.profiles add column if not exists avatar_url text;
alter table public.profiles add column if not exists coins integer default 0;
alter table public.profiles add column if not exists recommend_points integer default 0;
alter table public.profiles add column if not exists latitude float8;
alter table public.profiles add column if not exists longitude float8;
alter table public.profiles add column if not exists last_reward_at timestamptz;
alter table public.profiles add column if not exists has_seen_tutorial boolean default false;
alter table public.profiles add column if not exists birthday text;
alter table public.profiles add column if not exists services jsonb default '[]';
alter table public.profiles add column if not exists catalog jsonb default '[]';
alter table public.profiles add column if not exists open_for_clients boolean default false;
alter table public.profiles add column if not exists referral_code text unique;
alter table public.profiles add column if not exists referred_by uuid references public.profiles(id);
alter table public.profiles add column if not exists practice_days text[] default '{}';
alter table public.profiles add column if not exists gcash_number text default '';

-- ------------------------------------------------------------
-- gig_reviews: post-gig ratings between poster and applicants
-- ------------------------------------------------------------
create table if not exists public.gig_reviews (
  id uuid primary key default gen_random_uuid(),
  gig_id uuid not null references public.gigs(id) on delete cascade,
  reviewer_id uuid not null references public.profiles(id) on delete cascade,
  reviewee_id uuid not null references public.profiles(id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  comment text default '',
  created_at timestamptz not null default now(),
  unique (gig_id, reviewer_id, reviewee_id)
);

alter table public.gig_reviews enable row level security;

drop policy if exists "reviews_select_authenticated" on public.gig_reviews;
create policy "reviews_select_authenticated" on public.gig_reviews
  for select using (auth.role() = 'authenticated');

drop policy if exists "reviews_insert_own" on public.gig_reviews;
create policy "reviews_insert_own" on public.gig_reviews
  for insert with check (auth.uid() = reviewer_id);

drop policy if exists "reviews_delete_own" on public.gig_reviews;
create policy "reviews_delete_own" on public.gig_reviews
  for delete using (auth.uid() = reviewer_id);

-- ------------------------------------------------------------
-- gig_rsvps: "I'm going" headcount for gigs/events
-- ------------------------------------------------------------
create table if not exists public.gig_rsvps (
  id uuid primary key default gen_random_uuid(),
  gig_id uuid not null references public.gigs(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (gig_id, user_id)
);

alter table public.gig_rsvps enable row level security;

drop policy if exists "rsvps_select_authenticated" on public.gig_rsvps;
create policy "rsvps_select_authenticated" on public.gig_rsvps
  for select using (auth.role() = 'authenticated');

drop policy if exists "rsvps_insert_own" on public.gig_rsvps;
create policy "rsvps_insert_own" on public.gig_rsvps
  for insert with check (auth.uid() = user_id);

drop policy if exists "rsvps_delete_own" on public.gig_rsvps;
create policy "rsvps_delete_own" on public.gig_rsvps
  for delete using (auth.uid() = user_id);

-- ------------------------------------------------------------
-- band_setlists: shared song lists per band
-- ------------------------------------------------------------
create table if not exists public.band_setlists (
  id uuid primary key default gen_random_uuid(),
  band_id uuid not null references public.bands(id) on delete cascade,
  title text not null,
  artist text default '',
  song_key text default '',
  notes text default '',
  position integer default 0,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

alter table public.band_setlists enable row level security;

drop policy if exists "setlists_select_authenticated" on public.band_setlists;
create policy "setlists_select_authenticated" on public.band_setlists
  for select using (auth.role() = 'authenticated');

drop policy if exists "setlists_insert_authenticated" on public.band_setlists;
create policy "setlists_insert_authenticated" on public.band_setlists
  for insert with check (auth.role() = 'authenticated');

drop policy if exists "setlists_delete_authenticated" on public.band_setlists;
create policy "setlists_delete_authenticated" on public.band_setlists
  for delete using (auth.role() = 'authenticated');

-- ------------------------------------------------------------
-- band_availability: per-member free/busy days (YYYY-MM-DD)
-- ------------------------------------------------------------
create table if not exists public.band_availability (
  id uuid primary key default gen_random_uuid(),
  band_id uuid not null references public.bands(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  day text not null,
  status text not null default 'free' check (status in ('free', 'busy')),
  unique (band_id, user_id, day)
);

alter table public.band_availability enable row level security;

drop policy if exists "availability_select_authenticated" on public.band_availability;
create policy "availability_select_authenticated" on public.band_availability
  for select using (auth.role() = 'authenticated');

drop policy if exists "availability_upsert_own" on public.band_availability;
create policy "availability_upsert_own" on public.band_availability
  for insert with check (auth.uid() = user_id);

drop policy if exists "availability_update_own" on public.band_availability;
create policy "availability_update_own" on public.band_availability
  for update using (auth.uid() = user_id);

drop policy if exists "availability_delete_own" on public.band_availability;
create policy "availability_delete_own" on public.band_availability
  for delete using (auth.uid() = user_id);

-- ------------------------------------------------------------
-- stories: 24h photo/video clips, one row per story
-- ------------------------------------------------------------
create table if not exists public.stories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  url text not null,
  type text default 'image',
  caption text default '',
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours')
);
create index if not exists stories_user_idx on public.stories (user_id);
create index if not exists stories_expires_idx on public.stories (expires_at);

alter table public.stories enable row level security;

drop policy if exists "stories_select_authenticated" on public.stories;
create policy "stories_select_authenticated" on public.stories
  for select using (auth.role() = 'authenticated');

drop policy if exists "stories_insert_own" on public.stories;
create policy "stories_insert_own" on public.stories
  for insert with check (auth.uid() = user_id);

drop policy if exists "stories_delete_own" on public.stories;
create policy "stories_delete_own" on public.stories
  for delete using (auth.uid() = user_id);

alter table public.sample_comments enable row level security;

drop policy if exists "comments_select_authenticated" on public.sample_comments;
create policy "comments_select_authenticated" on public.sample_comments
  for select using (auth.role() = 'authenticated');

drop policy if exists "comments_insert_own" on public.sample_comments;
create policy "comments_insert_own" on public.sample_comments
  for insert with check (auth.uid() = user_id);

drop policy if exists "comments_delete_own" on public.sample_comments;
create policy "comments_delete_own" on public.sample_comments
  for delete using (auth.uid() = user_id);

-- ------------------------------------------------------------
-- blocks: one row per user blocking another
-- ------------------------------------------------------------
create table if not exists public.blocks (
  id uuid primary key default gen_random_uuid(),
  blocker_id uuid not null references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (blocker_id, blocked_id)
);

alter table public.blocks enable row level security;

drop policy if exists "blocks_select_own" on public.blocks;
create policy "blocks_select_own" on public.blocks
  for select using (auth.uid() = blocker_id);

drop policy if exists "blocks_insert_own" on public.blocks;
create policy "blocks_insert_own" on public.blocks
  for insert with check (auth.uid() = blocker_id);

drop policy if exists "blocks_delete_own" on public.blocks;
create policy "blocks_delete_own" on public.blocks
  for delete using (auth.uid() = blocker_id);

-- ------------------------------------------------------------
-- comment_likes: likes on sample comments
-- ------------------------------------------------------------
create table if not exists public.comment_likes (
  id uuid primary key default gen_random_uuid(),
  comment_id uuid not null references public.sample_comments(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (comment_id, user_id)
);

alter table public.comment_likes enable row level security;

drop policy if exists "comment_likes_select_authenticated" on public.comment_likes;
create policy "comment_likes_select_authenticated" on public.comment_likes
  for select using (auth.role() = 'authenticated');

drop policy if exists "comment_likes_insert_own" on public.comment_likes;
create policy "comment_likes_insert_own" on public.comment_likes
  for insert with check (auth.uid() = user_id);

drop policy if exists "comment_likes_delete_own" on public.comment_likes;
create policy "comment_likes_delete_own" on public.comment_likes
  for delete using (auth.uid() = user_id);

-- ------------------------------------------------------------
-- billboard: featured artists/ads
-- ------------------------------------------------------------
create table if not exists public.billboard (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  image_url text not null,
  link text,
  created_at timestamptz not null default now()
);

alter table public.billboard enable row level security;

drop policy if exists "billboard_select_authenticated" on public.billboard;
create policy "billboard_select_authenticated" on public.billboard
  for select using (auth.role() = 'authenticated');

drop policy if exists "billboard_insert_own" on public.billboard;
create policy "billboard_insert_own" on public.billboard
  for insert with check (auth.uid() = user_id);

-- Realtime publication for billboard table
do $$
begin
  alter publication supabase_realtime add table public.billboard;
exception when duplicate_object then null;
end $$;

-- ------------------------------------------------------------
-- community_messages: global chat messages for everyone
-- ------------------------------------------------------------
create table if not exists public.community_messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles(id) on delete cascade,
  text text not null,
  reply_to uuid references public.community_messages(id),
  mentions uuid[] not null default '{}',
  created_at timestamptz not null default now()
);

alter table public.community_messages enable row level security;

drop policy if exists "community_messages_select_authenticated" on public.community_messages;
create policy "community_messages_select_authenticated" on public.community_messages
  for select using (auth.role() = 'authenticated');

drop policy if exists "community_messages_insert_own" on public.community_messages;
create policy "community_messages_insert_own" on public.community_messages
  for insert with check (auth.uid() = sender_id);

-- Realtime for community chat
do $$
begin
  alter publication supabase_realtime add table public.community_messages;
exception when duplicate_object then null;
end $$;

-- ------------------------------------------------------------
-- direct_messages: 1-on-1 private chats between users
-- ------------------------------------------------------------
create table if not exists public.direct_messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  text text not null,
  read boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.direct_messages enable row level security;

drop policy if exists "direct_messages_select_own" on public.direct_messages;
create policy "direct_messages_select_own" on public.direct_messages
  for select using (auth.uid() = sender_id or auth.uid() = recipient_id);

drop policy if exists "direct_messages_insert_own" on public.direct_messages;
create policy "direct_messages_insert_own" on public.direct_messages
  for insert with check (auth.uid() = sender_id);

drop policy if exists "direct_messages_update_own" on public.direct_messages;
create policy "direct_messages_update_own" on public.direct_messages
  for update using (auth.uid() = recipient_id);

-- Realtime for direct messages
do $$
begin
  alter publication supabase_realtime add table public.direct_messages;
exception when duplicate_object then null;
end $$;

-- Index for direct message conversations
create index if not exists direct_messages_conv_idx on public.direct_messages(sender_id, recipient_id, created_at);

-- ------------------------------------------------------------
-- admin_invitations: special invites sent by admin
-- ------------------------------------------------------------
create table if not exists public.admin_invitations (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null references public.profiles(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  message text not null,
  status text not null default 'pending',
  created_at timestamptz not null default now()
);

alter table public.admin_invitations enable row level security;

drop policy if exists "invites_select_authenticated" on public.admin_invitations;
create policy "invites_select_authenticated" on public.admin_invitations
  for select using (auth.role() = 'authenticated');

drop policy if exists "invites_insert_authenticated" on public.admin_invitations;
create policy "invites_insert_authenticated" on public.admin_invitations
  for insert with check (auth.role() = 'authenticated');

drop policy if exists "invites_update_authenticated" on public.admin_invitations;
create policy "invites_update_authenticated" on public.admin_invitations
  for update using (auth.role() = 'authenticated');

-- ------------------------------------------------------------
-- bands & band_members
-- ------------------------------------------------------------
create table if not exists public.bands (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  bio text,
  genre text default 'Rock',
  location text,
  image_url text,
  status text default 'Looking for Members',
  created_at timestamptz not null default now()
);

alter table public.bands enable row level security;

drop policy if exists "bands_select_authenticated" on public.bands;
create policy "bands_select_authenticated" on public.bands
  for select using (auth.role() = 'authenticated');

drop policy if exists "bands_insert_authenticated" on public.bands;
create policy "bands_insert_authenticated" on public.bands
  for insert with check (auth.role() = 'authenticated');

drop policy if exists "bands_update_authenticated" on public.bands;
create policy "bands_update_authenticated" on public.bands
  for update using (auth.role() = 'authenticated');

drop policy if exists "bands_delete_authenticated" on public.bands;
create policy "bands_delete_authenticated" on public.bands
  for delete using (auth.role() = 'authenticated');

alter table public.bands add column if not exists status text default 'Looking for Members';

create table if not exists public.band_members (
  id uuid primary key default gen_random_uuid(),
  band_id uuid not null references public.bands(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'Member',
  status text not null default 'active', -- 'active' or 'pending'
  joined_at timestamptz not null default now(),
  unique(band_id, user_id)
);

alter table public.band_members enable row level security;

drop policy if exists "band_members_select_authenticated" on public.band_members;
create policy "band_members_select_authenticated" on public.band_members
  for select using (auth.role() = 'authenticated');

drop policy if exists "band_members_insert_authenticated" on public.band_members;
create policy "band_members_insert_authenticated" on public.band_members
  for insert with check (auth.role() = 'authenticated');

drop policy if exists "band_members_update_authenticated" on public.band_members;
create policy "band_members_update_authenticated" on public.band_members
  for update using (auth.role() = 'authenticated');

drop policy if exists "band_members_delete_authenticated" on public.band_members;
create policy "band_members_delete_authenticated" on public.band_members
  for delete using (auth.role() = 'authenticated');

-- ------------------------------------------------------------
-- Storage: audio sample uploads
-- ------------------------------------------------------------
insert into storage.buckets (id, name, public)
  values ('samples', 'samples', true)
  on conflict (id) do nothing;

drop policy if exists "samples_public_read" on storage.objects;
create policy "samples_public_read" on storage.objects
  for select using (bucket_id = 'samples');

drop policy if exists "samples_insert_own" on storage.objects;
create policy "samples_insert_own" on storage.objects
  for insert with check (
    bucket_id = 'samples'
    and auth.role() = 'authenticated'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "samples_delete_own" on storage.objects;
create policy "samples_delete_own" on storage.objects
  for delete using (
    bucket_id = 'samples'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- ------------------------------------------------------------
-- message_reactions: emoji reactions on match chat messages
-- ------------------------------------------------------------
create table if not exists public.message_reactions (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.messages(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  emoji text not null,
  created_at timestamptz not null default now(),
  unique (message_id, user_id, emoji)
);

alter table public.message_reactions enable row level security;

drop policy if exists "message_reactions_select_member" on public.message_reactions;
create policy "message_reactions_select_member" on public.message_reactions
  for select using (
    exists (
      select 1 from public.messages msg
      join public.matches m on m.id = msg.match_id
      where msg.id = message_reactions.message_id
        and (m.user_a = auth.uid() or m.user_b = auth.uid())
    )
  );

drop policy if exists "message_reactions_insert_member" on public.message_reactions;
create policy "message_reactions_insert_member" on public.message_reactions
  for insert with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.messages msg
      join public.matches m on m.id = msg.match_id
      where msg.id = message_reactions.message_id
        and (m.user_a = auth.uid() or m.user_b = auth.uid())
    )
  );

drop policy if exists "message_reactions_delete_own" on public.message_reactions;
create policy "message_reactions_delete_own" on public.message_reactions
  for delete using (auth.uid() = user_id);

do $$
begin
  alter publication supabase_realtime add table public.message_reactions;
exception when duplicate_object then null;
end $$;

-- ------------------------------------------------------------
-- community_message_reactions: emoji reactions on community chat
-- ------------------------------------------------------------
create table if not exists public.community_message_reactions (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.community_messages(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  emoji text not null,
  created_at timestamptz not null default now(),
  unique (message_id, user_id, emoji)
);

alter table public.community_message_reactions enable row level security;

drop policy if exists "community_reactions_select_authenticated" on public.community_message_reactions;
create policy "community_reactions_select_authenticated" on public.community_message_reactions
  for select using (auth.role() = 'authenticated');

drop policy if exists "community_reactions_insert_own" on public.community_message_reactions;
create policy "community_reactions_insert_own" on public.community_message_reactions
  for insert with check (auth.uid() = user_id);

drop policy if exists "community_reactions_delete_own" on public.community_message_reactions;
create policy "community_reactions_delete_own" on public.community_message_reactions
  for delete using (auth.uid() = user_id);

do $$
begin
  alter publication supabase_realtime add table public.community_message_reactions;
exception when duplicate_object then null;
end $$;

-- ------------------------------------------------------------
-- band_messages: per-band group chat (members only)
-- ------------------------------------------------------------
create table if not exists public.band_messages (
  id uuid primary key default gen_random_uuid(),
  band_id uuid not null references public.bands(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  text text not null,
  created_at timestamptz not null default now()
);

alter table public.band_messages enable row level security;

drop policy if exists "band_messages_select_member" on public.band_messages;
create policy "band_messages_select_member" on public.band_messages
  for select using (
    exists (
      select 1 from public.band_members bm
      where bm.band_id = band_messages.band_id
        and bm.user_id = auth.uid()
        and bm.status = 'active'
    )
  );

drop policy if exists "band_messages_insert_member" on public.band_messages;
create policy "band_messages_insert_member" on public.band_messages
  for insert with check (
    auth.uid() = sender_id
    and exists (
      select 1 from public.band_members bm
      where bm.band_id = band_messages.band_id
        and bm.user_id = auth.uid()
        and bm.status = 'active'
    )
  );

do $$
begin
  alter publication supabase_realtime add table public.band_messages;
exception when duplicate_object then null;
end $$;

-- ------------------------------------------------------------
-- tv_slots: Missing Sound TV live stream listings.
-- Creators stream with OBS to YouTube/Twitch, then publish the
-- watch URL here so fans can watch in-app.
-- ------------------------------------------------------------
create table if not exists public.tv_slots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  description text default '',
  platform text not null default 'youtube',
  stream_url text not null,
  scheduled_at timestamptz,
  is_live boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.tv_slots enable row level security;

drop policy if exists "tv_select_authenticated" on public.tv_slots;
create policy "tv_select_authenticated" on public.tv_slots
  for select using (auth.role() = 'authenticated');

drop policy if exists "tv_insert_own" on public.tv_slots;
drop policy if exists "tv_insert_admin" on public.tv_slots;
create policy "tv_insert_admin" on public.tv_slots
  for insert with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'admin'
    )
  );

drop policy if exists "tv_update_own" on public.tv_slots;
create policy "tv_update_own" on public.tv_slots
  for update using (auth.uid() = user_id);

drop policy if exists "tv_delete_own" on public.tv_slots;
create policy "tv_delete_own" on public.tv_slots
  for delete using (auth.uid() = user_id);

do $$
begin
  alter publication supabase_realtime add table public.tv_slots;
exception when duplicate_object then null;
end $$;

-- ------------------------------------------------------------
-- Studio projects: multi-track timeline persistence.
-- projects -> project_tracks -> project_clips. Audio lives in
-- the 'stems' bucket; mixes/bounces in 'mixes'.
-- ------------------------------------------------------------
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  name text not null default 'Untitled project',
  bpm integer not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.project_tracks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  name text not null default 'Track',
  kind text not null default 'audio',
  voice text,
  volume float8 not null default 0.8,
  pan float8 not null default 0,
  muted boolean not null default false,
  solo boolean not null default false,
  fx jsonb not null default '{"eq":[0,0,0,0,0],"verb":0,"echo":0}',
  position integer not null default 0
);

create table if not exists public.project_clips (
  id uuid primary key default gen_random_uuid(),
  track_id uuid not null references public.project_tracks(id) on delete cascade,
  name text not null default 'Clip',
  storage_path text,
  start_sec float8 not null default 0,
  offset_sec float8 not null default 0,
  duration_sec float8 not null default 4,
  gain float8 not null default 1,
  loop_clip boolean not null default false,
  midi jsonb,
  created_at timestamptz not null default now()
);

-- ------------------------------------------------------------
-- song_charts: searchable chord progressions contributed by users.
-- Keep chord charts separate from lyrics so the library stores only
-- the musical arrangement information.
-- ------------------------------------------------------------
create table if not exists public.song_charts (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) between 1 and 120),
  artist text not null check (char_length(trim(artist)) between 1 and 120),
  song_key text check (song_key is null or char_length(song_key) <= 12),
  chart text not null check (char_length(trim(chart)) between 1 and 12000),
  submitted_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create unique index if not exists song_charts_title_artist_unique
  on public.song_charts (lower(title), lower(artist));
create index if not exists song_charts_title_search_idx on public.song_charts (lower(title));
create index if not exists song_charts_artist_search_idx on public.song_charts (lower(artist));

alter table public.song_charts enable row level security;

drop policy if exists "song_charts_select_authenticated" on public.song_charts;
create policy "song_charts_select_authenticated" on public.song_charts
  for select using (auth.role() = 'authenticated');

drop policy if exists "song_charts_insert_authenticated" on public.song_charts;
create policy "song_charts_insert_authenticated" on public.song_charts
  for insert with check (auth.uid() = submitted_by);

drop policy if exists "song_charts_update_own" on public.song_charts;
create policy "song_charts_update_own" on public.song_charts
  for update using (auth.uid() = submitted_by) with check (auth.uid() = submitted_by);

drop policy if exists "song_charts_delete_own" on public.song_charts;
create policy "song_charts_delete_own" on public.song_charts
  for delete using (auth.uid() = submitted_by);

-- ------------------------------------------------------------
-- song_chart_favorites: private user favorites with public-safe
-- totals for sorting the chord library by most favorited.
-- ------------------------------------------------------------
create table if not exists public.song_chart_favorites (
  user_id uuid not null references public.profiles(id) on delete cascade,
  chart_id uuid not null references public.song_charts(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, chart_id)
);
create index if not exists song_chart_favorites_chart_idx
  on public.song_chart_favorites (chart_id);
alter table public.song_chart_favorites enable row level security;

-- Return favorite counts and the current user's state without exposing voter IDs.
create or replace function public.song_chart_favorite_stats()
returns jsonb
language sql
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'chart_id', c.id,
    'favorite_count', (select count(*) from public.song_chart_favorites f where f.chart_id = c.id),
    'is_favorite', exists (
      select 1 from public.song_chart_favorites mine
      where mine.chart_id = c.id and mine.user_id = auth.uid()
    )
  )), '[]'::jsonb)
  from public.song_charts c;
$$;

create or replace function public.toggle_song_chart_favorite(p_chart_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'You must be signed in to favorite a song.'; end if;
  if not exists (select 1 from public.song_charts where id = p_chart_id) then
    raise exception 'Song chart not found.';
  end if;
  if exists (
    select 1 from public.song_chart_favorites
    where user_id = auth.uid() and chart_id = p_chart_id
  ) then
    delete from public.song_chart_favorites
    where user_id = auth.uid() and chart_id = p_chart_id;
    return false;
  end if;
  insert into public.song_chart_favorites (user_id, chart_id)
    values (auth.uid(), p_chart_id)
    on conflict (user_id, chart_id) do nothing;
  return true;
end;
$$;

revoke all on function public.song_chart_favorite_stats() from public;
revoke all on function public.toggle_song_chart_favorite(uuid) from public;
grant execute on function public.song_chart_favorite_stats() to authenticated;
grant execute on function public.toggle_song_chart_favorite(uuid) to authenticated;

-- ------------------------------------------------------------
-- Favorite artists: community nominations and one vote per user.
-- ------------------------------------------------------------
alter table public.profiles add column if not exists musical_influences text[] not null default '{}';

create table if not exists public.favorite_artists (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 100),
  artist_type text not null check (artist_type in ('Band', 'Singer', 'Musician')),
  nominated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index if not exists favorite_artists_name_type_unique
  on public.favorite_artists (artist_type, lower(name));

create table if not exists public.favorite_artist_votes (
  user_id uuid not null references public.profiles(id) on delete cascade,
  vote_date date not null default current_date,
  artist_id uuid not null references public.favorite_artists(id) on delete cascade,
  updated_at timestamptz not null default now()
);
-- Migrate the original one-vote-ever key into one vote per user per day.
alter table public.favorite_artist_votes add column if not exists vote_date date not null default current_date;
alter table public.favorite_artist_votes drop constraint if exists favorite_artist_votes_pkey;
alter table public.favorite_artist_votes add constraint favorite_artist_votes_pkey primary key (user_id, vote_date);
create index if not exists favorite_artist_votes_artist_idx on public.favorite_artist_votes (artist_id);

-- Additional artist votes can be purchased with coins (1 coin per vote).
create table if not exists public.favorite_artist_coin_votes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  artist_id uuid not null references public.favorite_artists(id) on delete cascade,
  vote_date date not null default current_date,
  created_at timestamptz not null default now()
);
create index if not exists favorite_artist_coin_votes_artist_idx
  on public.favorite_artist_coin_votes (artist_id);
alter table public.favorite_artist_coin_votes enable row level security;

alter table public.favorite_artists enable row level security;
alter table public.favorite_artist_votes enable row level security;

drop policy if exists "favorite_artists_select_authenticated" on public.favorite_artists;
create policy "favorite_artists_select_authenticated" on public.favorite_artists
  for select using (auth.role() = 'authenticated');
drop policy if exists "favorite_artists_insert_authenticated" on public.favorite_artists;
create policy "favorite_artists_insert_authenticated" on public.favorite_artists
  for insert with check (auth.uid() = nominated_by);

-- Return public totals without exposing voters' identities.
create or replace function public.favorite_artist_list()
returns jsonb
language sql
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'artists', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', a.id, 'name', a.name, 'artist_type', a.artist_type,
        'votes', (select count(*) from public.favorite_artist_votes v where v.artist_id = a.id)
          + (select count(*) from public.favorite_artist_coin_votes cv where cv.artist_id = a.id)
      ) order by (
        (select count(*) from public.favorite_artist_votes v where v.artist_id = a.id)
        + (select count(*) from public.favorite_artist_coin_votes cv where cv.artist_id = a.id)
      ) desc, lower(a.name))
      from public.favorite_artists a
    ), '[]'::jsonb),
    'myVote', (select v.artist_id from public.favorite_artist_votes v
      where v.user_id = auth.uid() and v.vote_date = current_date),
    'coinBalance', (select coalesce(p.coins, 0) from public.profiles p where p.id = auth.uid()),
    'followedVotes', coalesce((
      select jsonb_agg(jsonb_build_object(
        'user_id', followed.id,
        'name', followed.name,
        'artist_id', followed.artist_id,
        'artist_name', followed.artist_name,
        'votes', followed.vote_count
      ) order by lower(followed.name), lower(followed.artist_name))
      from (
        select p.id, p.name, a.id as artist_id, a.name as artist_name, count(*)::integer as vote_count
        from public.follows f
        join public.profiles p on p.id = f.following_id
        join (
          select user_id, artist_id from public.favorite_artist_votes where vote_date = current_date
          union all
          select user_id, artist_id from public.favorite_artist_coin_votes where vote_date = current_date
        ) daily on daily.user_id = p.id
        join public.favorite_artists a on a.id = daily.artist_id
        where f.follower_id = auth.uid()
        group by p.id, p.name, a.id, a.name
      ) followed
    ), '[]'::jsonb)
  );
$$;

create or replace function public.vote_favorite_artist(p_artist_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'You must be signed in to vote.'; end if;
  if not exists (select 1 from public.favorite_artists where id = p_artist_id) then
    raise exception 'That artist is not on the list.';
  end if;
  insert into public.favorite_artist_votes (user_id, vote_date, artist_id, updated_at)
    values (auth.uid(), current_date, p_artist_id, now())
    on conflict (user_id, vote_date) do update set artist_id = excluded.artist_id, updated_at = now();
end;
$$;

revoke all on function public.favorite_artist_list() from public;
revoke all on function public.vote_favorite_artist(uuid) from public;
grant execute on function public.favorite_artist_list() to authenticated;
grant execute on function public.vote_favorite_artist(uuid) to authenticated;

create or replace function public.buy_favorite_artist_votes(p_artist_id uuid, p_votes integer default 1)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_remaining integer;
  v_cost integer;
begin
  if v_uid is null then raise exception 'You must be signed in to use coins.'; end if;
  if p_votes is null or p_votes < 1 or p_votes > 20 then
    raise exception 'Choose between 1 and 20 coin votes.';
  end if;
  if not exists (select 1 from public.favorite_artists where id = p_artist_id) then
    raise exception 'That artist is not on the list.';
  end if;
  v_cost := p_votes;
  update public.profiles
    set coins = coalesce(coins, 0) - v_cost
    where id = v_uid and coalesce(coins, 0) >= v_cost
    returning coins into v_remaining;
  if not found then raise exception 'You need % coins to cast % extra vote(s).', v_cost, p_votes; end if;

  insert into public.favorite_artist_coin_votes (user_id, artist_id)
    select v_uid, p_artist_id from generate_series(1, p_votes);
  return jsonb_build_object('votes_added', p_votes, 'coins_spent', v_cost, 'coin_balance', v_remaining);
end;
$$;

revoke all on function public.buy_favorite_artist_votes(uuid, integer) from public;
grant execute on function public.buy_favorite_artist_votes(uuid, integer) to authenticated;

-- Admin removal records the supplied reason for the original nominator.
create or replace function public.admin_remove_favorite_artist(p_artist_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin uuid := auth.uid();
  v_role text;
  v_nominator uuid;
  v_name text;
  v_reason text := left(trim(coalesce(p_reason, '')), 300);
begin
  if v_admin is null then raise exception 'You must be signed in.'; end if;
  select role into v_role from public.profiles where id = v_admin;
  if v_role is distinct from 'admin' then raise exception 'Only admins can remove artist choices.'; end if;
  if v_reason = '' then raise exception 'A removal reason is required.'; end if;

  select nominated_by, name into v_nominator, v_name
    from public.favorite_artists where id = p_artist_id;
  if not found then raise exception 'That artist choice no longer exists.'; end if;

  delete from public.favorite_artists where id = p_artist_id;

  if v_nominator is not null then
    insert into public.notifications (user_id, type, title, body, link)
      values (
        v_nominator,
        'favorite_artist_removed',
        'Your artist nomination was removed',
        '“' || v_name || '” was removed by an admin. Reason: ' || v_reason,
        '/favorite-artists'
      );
  end if;
end;
$$;

revoke all on function public.admin_remove_favorite_artist(uuid, text) from public;
grant execute on function public.admin_remove_favorite_artist(uuid, text) to authenticated;

insert into public.song_charts (title, artist, song_key, chart)
select 'ERE', 'Juan Karlos Labajo', 'G', E'# Intro\n[Cadd9] [D] [G] [G7]\n\n# Verse\n[Cadd9] [D] [G] [G7]\n\n# Chorus\n[G] [B] [C] [Cm]'
where not exists (
  select 1 from public.song_charts
  where lower(title) = 'ere' and lower(artist) = 'juan karlos labajo'
);

insert into public.song_charts (title, artist, song_key, chart)
select 'Late Night Radio', 'Sample (original)', 'C', E'# Verse 1\n[C]Streetlights hum a [Am]lullaby\n[F]I''m still up, I [G]don''t know why\n[C]Dial turns slow through [Am]static rain\n[F]Searching for your [G]name again\n\n# Chorus\n[F]Play it one more [C]time\n[G]Let the dark go [Am]by\n[F]Every missing [C]sound\n[G]Finds me on the [C]line'
where not exists (select 1 from public.song_charts where lower(title) = 'late night radio' and lower(artist) = 'sample (original)');

insert into public.song_charts (title, artist, song_key, chart)
select 'Paper Boats', 'Sample (original)', 'G', E'# Verse\n[G]We folded dreams in [D]newspaper\n[Em]Set them down the [C]gutter stream\n[G]Every wave a [D]promise made\n[Em]Every sail a [C]half-lit dream\n\n# Chorus\n[C]Float on, float [G]on\n[D]Don''t look back at the [Em]shore\n[C]Float on, float [G]on\n[D]There''s always [C]one more [G]door'
where not exists (select 1 from public.song_charts where lower(title) = 'paper boats' and lower(artist) = 'sample (original)');

insert into public.song_charts (title, artist, song_key, chart)
select 'Slow Burn', 'Sample (original)', 'Am', E'# Intro\n[Am] [F] [C] [G]\n\n# Verse\n[Am]Matchstick heart in a [F]quiet room\n[C]Counting down to the [G]afternoon\n[Am]Nothing moves but the [F]curl of smoke\n[C]Say the words you [G]never spoke\n\n# Chorus\n[F]Let it burn [C]slow\n[G]Let it burn [Am]slow'
where not exists (select 1 from public.song_charts where lower(title) = 'slow burn' and lower(artist) = 'sample (original)');

alter table public.projects enable row level security;
alter table public.project_tracks enable row level security;
alter table public.project_clips enable row level security;

drop policy if exists "projects_owner_all" on public.projects;
create policy "projects_owner_all" on public.projects
  for all using (auth.uid() = owner_id) with check (auth.uid() = owner_id);

drop policy if exists "tracks_owner_all" on public.project_tracks;
create policy "tracks_owner_all" on public.project_tracks
  for all using (
    exists (select 1 from public.projects p where p.id = project_tracks.project_id and p.owner_id = auth.uid())
  ) with check (
    exists (select 1 from public.projects p where p.id = project_tracks.project_id and p.owner_id = auth.uid())
  );

drop policy if exists "clips_owner_all" on public.project_clips;
create policy "clips_owner_all" on public.project_clips
  for all using (
    exists (
      select 1 from public.project_tracks t
      join public.projects p on p.id = t.project_id
      where t.id = project_clips.track_id and p.owner_id = auth.uid()
    )
  ) with check (
    exists (
      select 1 from public.project_tracks t
      join public.projects p on p.id = t.project_id
      where t.id = project_clips.track_id and p.owner_id = auth.uid()
    )
  );

insert into storage.buckets (id, name, public)
  values ('stems', 'stems', true)
  on conflict (id) do nothing;

insert into storage.buckets (id, name, public)
  values ('mixes', 'mixes', true)
  on conflict (id) do nothing;

drop policy if exists "stems_owner_rw" on storage.objects;
create policy "stems_owner_rw" on storage.objects
  for all using (
    bucket_id in ('stems', 'mixes')
    and auth.role() = 'authenticated'
    and (storage.foldername(name))[1] = auth.uid()::text
  ) with check (
    bucket_id in ('stems', 'mixes')
    and auth.role() = 'authenticated'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "stems_public_read" on storage.objects;
create policy "stems_public_read" on storage.objects
  for select using (bucket_id in ('stems', 'mixes'));

-- ------------------------------------------------------------
-- jam_invites: map-based, nearby jam session invitations.
-- The RPC inserts the invite and notifies nearby Band Members.
-- ------------------------------------------------------------
create table if not exists public.jam_invites (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  message text not null default '',
  location text not null,
  latitude float8 not null check (latitude between -90 and 90),
  longitude float8 not null check (longitude between -180 and 180),
  radius_km integer not null default 10 check (radius_km between 1 and 50),
  starts_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '12 hours'),
  created_at timestamptz not null default now()
);

create index if not exists jam_invites_active_idx on public.jam_invites (starts_at desc);
alter table public.jam_invites enable row level security;

drop policy if exists "jam_invites_select_authenticated" on public.jam_invites;
create policy "jam_invites_select_authenticated" on public.jam_invites
  for select using (auth.role() = 'authenticated');

create or replace function public.create_jam_invite(
  p_title text,
  p_message text,
  p_location text,
  p_latitude float8,
  p_longitude float8,
  p_radius_km integer default 10
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_invite public.jam_invites%rowtype;
  v_notified integer := 0;
  v_account_type text;
begin
  if v_uid is null then raise exception 'You must be signed in to create a jam invite.'; end if;
  select account_type into v_account_type from public.profiles where id = v_uid;
  if coalesce(v_account_type, 'Band Member') <> 'Band Member' then
    raise exception 'Jam invites are available to Band Members.';
  end if;
  if p_latitude is null or p_latitude not between -90 and 90
     or p_longitude is null or p_longitude not between -180 and 180 then
    raise exception 'Choose a valid map location.';
  end if;
  if p_radius_km is null or p_radius_km not between 1 and 50 then
    raise exception 'Notification radius must be between 1 and 50 km.';
  end if;

  insert into public.jam_invites (host_id, title, message, location, latitude, longitude, radius_km)
  values (
    v_uid,
    left(coalesce(nullif(trim(p_title), ''), 'Open jam session'), 80),
    left(coalesce(trim(p_message), ''), 180),
    left(coalesce(nullif(trim(p_location), ''), 'Nearby map area'), 160),
    p_latitude, p_longitude, p_radius_km
  ) returning * into v_invite;

  insert into public.notifications (user_id, type, title, body, link)
  select p.id, 'jam_invite',
    'Nearby jam: ' || v_invite.title,
    coalesce(nullif(v_invite.message, ''), 'A Band Member is inviting musicians to jam') || ' · ' || v_invite.location,
    '/map?jam=' || v_invite.id
  from public.profiles p
  where p.id <> v_uid
    and coalesce(p.account_type, 'Band Member') = 'Band Member'
    and p.latitude is not null and p.longitude is not null
    and 6371 * acos(least(1::float8, greatest(-1::float8,
      cos(radians(p_latitude)) * cos(radians(p.latitude))
        * cos(radians(p.longitude) - radians(p_longitude))
        + sin(radians(p_latitude)) * sin(radians(p.latitude))
    ))) <= p_radius_km;
  get diagnostics v_notified = row_count;

  return jsonb_build_object(
    'invite', to_jsonb(v_invite),
    'notified_count', v_notified
  );
end;
$$;

revoke all on function public.create_jam_invite(text, text, text, float8, float8, integer) from public;
grant execute on function public.create_jam_invite(text, text, text, float8, float8, integer) to authenticated;

-- ============================================================
-- Events + nomination awards
-- Admins publish events and open award categories (deadline +
-- requirements). Signed-in members browse events and submit
-- nominations until a category's deadline passes.
-- ============================================================

create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) between 1 and 160),
  description text not null default '',
  event_date timestamptz not null,
  end_date timestamptz,
  venue text not null default '',
  location text not null default '',
  image_url text,
  ticket_url text,
  is_published boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Safe upgrades for projects that created the table earlier.
alter table public.events add column if not exists end_date timestamptz;
alter table public.events add column if not exists venue text not null default '';
alter table public.events add column if not exists image_url text;
alter table public.events add column if not exists ticket_url text;
alter table public.events add column if not exists is_published boolean not null default true;

create index if not exists events_date_idx on public.events (event_date);

alter table public.events enable row level security;

-- Published events are visible to everyone signed in; admins also see drafts.
drop policy if exists "events_select_published_or_admin" on public.events;
create policy "events_select_published_or_admin" on public.events
  for select using (
    is_published = true
    or exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
  );

drop policy if exists "events_insert_admin" on public.events;
create policy "events_insert_admin" on public.events
  for insert with check (
    exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
  );

drop policy if exists "events_update_admin" on public.events;
create policy "events_update_admin" on public.events
  for update using (
    exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
  )
  with check (
    exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
  );

drop policy if exists "events_delete_admin" on public.events;
create policy "events_delete_admin" on public.events
  for delete using (
    exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
  );

-- ------------------------------------------------------------
-- award_categories: admin-defined award categories with a
-- deadline and the requirements nominees must meet.
-- ------------------------------------------------------------
create table if not exists public.award_categories (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) between 1 and 160),
  description text not null default '',
  requirements text not null default '',
  deadline timestamptz not null,
  is_open boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.award_categories add column if not exists is_open boolean not null default true;

create index if not exists award_categories_deadline_idx on public.award_categories (deadline);

alter table public.award_categories enable row level security;

drop policy if exists "award_categories_select_authenticated" on public.award_categories;
create policy "award_categories_select_authenticated" on public.award_categories
  for select using (auth.role() = 'authenticated');

drop policy if exists "award_categories_insert_admin" on public.award_categories;
create policy "award_categories_insert_admin" on public.award_categories
  for insert with check (
    exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
  );

drop policy if exists "award_categories_update_admin" on public.award_categories;
create policy "award_categories_update_admin" on public.award_categories
  for update using (
    exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
  )
  with check (
    exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
  );

drop policy if exists "award_categories_delete_admin" on public.award_categories;
create policy "award_categories_delete_admin" on public.award_categories
  for delete using (
    exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
  );

-- ------------------------------------------------------------
-- award_nominations: one entry per nominee per category.
-- Members can nominate while the category is open; admins
-- moderate (pending -> approved / rejected) and can remove.
-- ------------------------------------------------------------
create table if not exists public.award_nominations (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.award_categories(id) on delete cascade,
  nominee_name text not null check (char_length(trim(nominee_name)) between 1 and 120),
  nominee_type text not null default 'Artist',
  reason text not null check (char_length(trim(reason)) between 1 and 2000),
  link text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  nominated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create unique index if not exists award_nominations_nominee_unique
  on public.award_nominations (category_id, lower(nominee_name));
create index if not exists award_nominations_category_idx
  on public.award_nominations (category_id, created_at desc);

alter table public.award_nominations enable row level security;

drop policy if exists "award_nominations_select_authenticated" on public.award_nominations;
create policy "award_nominations_select_authenticated" on public.award_nominations
  for select using (auth.role() = 'authenticated');

drop policy if exists "award_nominations_insert_open_category" on public.award_nominations;
create policy "award_nominations_insert_open_category" on public.award_nominations
  for insert with check (
    auth.uid() = nominated_by
    and status = 'pending'
    and exists (
      select 1 from public.award_categories c
      where c.id = award_nominations.category_id
        and c.is_open = true
        and c.deadline > now()
    )
  );

drop policy if exists "award_nominations_update_admin" on public.award_nominations;
create policy "award_nominations_update_admin" on public.award_nominations
  for update using (
    exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
  )
  with check (
    exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
  );

drop policy if exists "award_nominations_delete_admin_or_own" on public.award_nominations;
create policy "award_nominations_delete_admin_or_own" on public.award_nominations
  for delete using (
    (auth.uid() = nominated_by and status = 'pending')
    or exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
  );

-- ------------------------------------------------------------
-- map_places: community busking spots and studios shown on
-- the Map screen. Signed-in users can add their own listings
-- and remove them later; admins can moderate any listing.
-- ------------------------------------------------------------
create table if not exists public.map_places (
  id uuid primary key default gen_random_uuid(),
  created_by uuid references public.profiles(id) on delete set null,
  kind text not null default 'busking' check (kind in ('busking', 'studio')),
  name text not null check (char_length(trim(name)) between 1 and 120),
  area text not null default '',
  description text not null default '',
  tags text[] not null default '{}',
  hours text not null default '',
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists map_places_kind_idx
  on public.map_places (kind, created_at desc);
create index if not exists map_places_created_by_idx
  on public.map_places (created_by);

alter table public.map_places enable row level security;

drop policy if exists "map_places_select_authenticated" on public.map_places;
create policy "map_places_select_authenticated" on public.map_places
  for select using (auth.role() = 'authenticated');

drop policy if exists "map_places_insert_own" on public.map_places;
create policy "map_places_insert_own" on public.map_places
  for insert with check (auth.uid() = created_by);

drop policy if exists "map_places_update_own_or_admin" on public.map_places;
create policy "map_places_update_own_or_admin" on public.map_places
  for update using (
    auth.uid() = created_by
    or exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
  )
  with check (
    auth.uid() = created_by
    or exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
  );

drop policy if exists "map_places_delete_own_or_admin" on public.map_places;
create policy "map_places_delete_own_or_admin" on public.map_places
  for delete using (
    auth.uid() = created_by
    or exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
  );

grant select, insert, update, delete on public.map_places to authenticated;

-- Live map updates when other users add or remove a place.
do $$
begin
  alter publication supabase_realtime add table public.map_places;
exception when duplicate_object then null;
end $$;
