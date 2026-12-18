-- ============================================================
-- Missing Sound — song search & community ratings
-- Run once in Supabase → SQL Editor (safe to re-run).
--
-- NOTE: this file creates the original 1–5 star column.
-- Run song_ratings_scale_100.sql afterwards to move to the
-- 1–100 score scale the app now uses.
--
-- Every authenticated member gets exactly one rating per
-- track. Submitting again upserts the same row, which is why the
-- unique constraint on (spotify_track_id, user_id) matters.
-- ============================================================

-- ------------------------------------------------------------
-- 1. Ratings table
-- ------------------------------------------------------------
create table if not exists public.song_ratings (
  id uuid primary key default gen_random_uuid(),
  spotify_track_id text not null,
  track_name text not null,
  artist_name text not null,
  album_image_url text,
  spotify_url text,
  user_id uuid not null references auth.users(id) on delete cascade,
  rating numeric(2,1) not null check (rating >= 1.0 and rating <= 5.0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint song_ratings_track_user_key unique (spotify_track_id, user_id)
);

create index if not exists song_ratings_track_idx
  on public.song_ratings (spotify_track_id);

create index if not exists song_ratings_user_idx
  on public.song_ratings (user_id);

create index if not exists song_ratings_updated_idx
  on public.song_ratings (updated_at desc);

-- Keep updated_at honest when a member changes their score.
create or replace function public.song_ratings_touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists song_ratings_touch on public.song_ratings;
create trigger song_ratings_touch
  before update on public.song_ratings
  for each row
  execute function public.song_ratings_touch_updated_at();

-- ------------------------------------------------------------
-- 2. Public stats view
--    One row per track with the rounded average and count.
--    Grouping by the display columns keeps the latest track
--    metadata with the aggregate (Spotify keeps these stable).
-- ------------------------------------------------------------
create or replace view public.song_rating_stats
with (security_invoker = true) as
select
  spotify_track_id,
  track_name,
  artist_name,
  album_image_url,
  spotify_url,
  round(avg(rating), 1)::numeric(2,1) as average_rating,
  count(*)::int as total_ratings,
  max(updated_at) as last_rated_at
from public.song_ratings
group by
  spotify_track_id,
  track_name,
  artist_name,
  album_image_url,
  spotify_url;

comment on view public.song_rating_stats is
  'Community star-rating averages and counts per Spotify track.';

-- ------------------------------------------------------------
-- 3. Row Level Security
--    Everyone can read scores; only the owner can write theirs.
-- ------------------------------------------------------------
alter table public.song_ratings enable row level security;

drop policy if exists "Song ratings are public" on public.song_ratings;
create policy "Song ratings are public"
  on public.song_ratings
  for select
  to anon, authenticated
  using (true);

drop policy if exists "Members insert their own rating" on public.song_ratings;
create policy "Members insert their own rating"
  on public.song_ratings
  for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Members update their own rating" on public.song_ratings;
create policy "Members update their own rating"
  on public.song_ratings
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Members delete their own rating" on public.song_ratings;
create policy "Members delete their own rating"
  on public.song_ratings
  for delete
  to authenticated
  using (auth.uid() = user_id);

-- ------------------------------------------------------------
-- 4. Grants (RLS still applies; these just let PostgREST reach
--    the objects for the anonymous and signed-in roles).
-- ------------------------------------------------------------
grant select on public.song_ratings to anon, authenticated;
grant insert, update, delete on public.song_ratings to authenticated;
grant select on public.song_rating_stats to anon, authenticated;

-- ------------------------------------------------------------
-- 5. Convenience RPC: stats for a batch of track ids.
--    Used by the search tab so one request covers all results.
-- ------------------------------------------------------------
create or replace function public.song_rating_stats_for_tracks(track_ids text[])
returns setof public.song_rating_stats
language sql
stable
security invoker
set search_path = public
as $$
  select *
  from public.song_rating_stats
  where spotify_track_id = any(track_ids);
$$;

grant execute on function public.song_rating_stats_for_tracks(text[]) to anon, authenticated;
