-- ============================================================
-- Missing Sound — top rated albums & artists
-- Run once in Supabase → SQL Editor (safe to re-run).
--
-- Run this AFTER song_album_artist_stats.sql.
--
-- Adds two public, read-only leaderboard RPCs built from the same
-- scores as the track chart:
--   song_top_rated_albums(limit_count)
--   song_top_rated_artists(limit_count)
--
-- Albums are grouped by the exact (artist, album) pair, so two
-- different "Greatest Hits" never merge. Blank album names are
-- skipped. Ties break by rating count, then name.
-- ============================================================

-- ------------------------------------------------------------
-- 1. Top rated albums
-- ------------------------------------------------------------
drop function if exists public.song_top_rated_albums(int);

create function public.song_top_rated_albums(limit_count int default 10)
returns table (
  artist_name text,
  album_name text,
  album_image_url text,
  average_rating numeric(4,1),
  total_ratings int,
  last_rated_at timestamptz
)
language sql
stable
security invoker
set search_path = public
as $$
  select
    r.artist_name,
    r.album_name,
    (array_agg(r.album_image_url order by r.updated_at desc)
      filter (where nullif(btrim(r.album_image_url), '') is not null))[1] as album_image_url,
    round(avg(r.rating), 1)::numeric(4,1) as average_rating,
    count(*)::int as total_ratings,
    max(r.updated_at) as last_rated_at
  from public.song_ratings r
  where nullif(btrim(r.artist_name), '') is not null
    and nullif(btrim(r.album_name), '') is not null
  group by r.artist_name, r.album_name
  order by average_rating desc, total_ratings desc, r.artist_name asc, r.album_name asc
  limit greatest(1, least(coalesce(limit_count, 10), 50));
$$;

comment on function public.song_top_rated_albums(int) is
  'Top community-rated albums (out of 100), grouped by artist + album.';

grant execute on function public.song_top_rated_albums(int) to anon, authenticated;

-- ------------------------------------------------------------
-- 2. Top rated artists
-- ------------------------------------------------------------
drop function if exists public.song_top_rated_artists(int);

create function public.song_top_rated_artists(limit_count int default 10)
returns table (
  artist_name text,
  average_rating numeric(4,1),
  total_ratings int,
  last_rated_at timestamptz
)
language sql
stable
security invoker
set search_path = public
as $$
  select
    r.artist_name,
    round(avg(r.rating), 1)::numeric(4,1) as average_rating,
    count(*)::int as total_ratings,
    max(r.updated_at) as last_rated_at
  from public.song_ratings r
  where nullif(btrim(r.artist_name), '') is not null
  group by r.artist_name
  order by average_rating desc, total_ratings desc, r.artist_name asc
  limit greatest(1, least(coalesce(limit_count, 10), 50));
$$;

comment on function public.song_top_rated_artists(int) is
  'Top community-rated artists (out of 100).';

grant execute on function public.song_top_rated_artists(int) to anon, authenticated;
