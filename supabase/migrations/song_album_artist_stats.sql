-- ============================================================
-- Missing Sound — album & artist averages
-- Run once in Supabase → SQL Editor (safe to re-run).
--
-- Run this AFTER song_ratings_scale_100.sql.
--
-- Stores the album each score belongs to, then adds two
-- aggregate RPCs so every track can show how its album and
-- artist are scoring overall.
-- ============================================================

-- ------------------------------------------------------------
-- 1. Album metadata on each rating row
-- ------------------------------------------------------------
alter table public.song_ratings
  add column if not exists album_name text;

create index if not exists song_ratings_artist_idx
  on public.song_ratings (artist_name);

create index if not exists song_ratings_album_idx
  on public.song_ratings (artist_name, album_name);

-- Keep updated_at (and so "Recently rated") tied to score changes.
-- Backfilling album names on old scores must not reorder the charts.
create or replace function public.song_ratings_touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  if new.rating is distinct from old.rating then
    new.updated_at = now();
  end if;
  return new;
end;
$$;

-- ------------------------------------------------------------
-- 2. Drop dependants before rebuilding the view
-- ------------------------------------------------------------
drop function if exists public.song_rating_stats_for_tracks(text[]);
drop function if exists public.song_artist_stats_for(text[]);
drop function if exists public.song_album_stats_for(text[], text[]);
drop view if exists public.song_rating_stats;

-- ------------------------------------------------------------
-- 3. Per-track stats view (now carries the album name)
-- ------------------------------------------------------------
create view public.song_rating_stats
with (security_invoker = true) as
select
  spotify_track_id,
  track_name,
  artist_name,
  album_name,
  album_image_url,
  spotify_url,
  round(avg(rating), 1)::numeric(4,1) as average_rating,
  count(*)::int as total_ratings,
  max(updated_at) as last_rated_at
from public.song_ratings
group by
  spotify_track_id,
  track_name,
  artist_name,
  album_name,
  album_image_url,
  spotify_url;

comment on view public.song_rating_stats is
  'Community average score (out of 100) and count per track.';

grant select on public.song_rating_stats to anon, authenticated;

-- ------------------------------------------------------------
-- 4. Batch per-track RPC (used by the search tab)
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

-- ------------------------------------------------------------
-- 5. Artist averages
-- ------------------------------------------------------------
create or replace function public.song_artist_stats_for(artist_names text[])
returns table (
  artist_name text,
  average_rating numeric(4,1),
  total_ratings int
)
language sql
stable
security invoker
set search_path = public
as $$
  select
    r.artist_name,
    round(avg(r.rating), 1)::numeric(4,1) as average_rating,
    count(*)::int as total_ratings
  from public.song_ratings r
  where r.artist_name = any(artist_names)
  group by r.artist_name;
$$;

grant execute on function public.song_artist_stats_for(text[]) to anon, authenticated;

-- ------------------------------------------------------------
-- 6. Album averages
--    Two parallel arrays keep the (artist, album) pair exact,
--    so "Greatest Hits" by two different artists never mixes.
-- ------------------------------------------------------------
create or replace function public.song_album_stats_for(
  artist_names text[],
  album_names text[]
)
returns table (
  artist_name text,
  album_name text,
  average_rating numeric(4,1),
  total_ratings int
)
language sql
stable
security invoker
set search_path = public
as $$
  select
    r.artist_name,
    r.album_name,
    round(avg(r.rating), 1)::numeric(4,1) as average_rating,
    count(*)::int as total_ratings
  from public.song_ratings r
  join unnest(artist_names, album_names)
    as requested(artist_name, album_name)
    on r.artist_name = requested.artist_name
   and r.album_name = requested.album_name
  group by r.artist_name, r.album_name;
$$;

grant execute on function public.song_album_stats_for(text[], text[]) to anon, authenticated;
