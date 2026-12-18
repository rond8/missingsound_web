-- ============================================================
-- Missing Sound — score songs out of 100 (was 1–5 stars)
-- Run once in Supabase → SQL Editor (safe to re-run).
--
-- Changes the rating column to a whole number from 1 to 100,
-- rebuilds the public average view at one decimal place, and
-- recreates the batch-stats RPC that depends on it.
-- ============================================================

-- ------------------------------------------------------------
-- 1. Drop dependants before changing the column type.
--    (The view and the RPC both read `rating`.)
-- ------------------------------------------------------------
drop function if exists public.song_rating_stats_for_tracks(text[]);
drop view if exists public.song_rating_stats;

-- ------------------------------------------------------------
-- 2. Detect the old 1.0–5.0 rule, retype the column to a whole
--    number, and only then convert old scores (5 stars → 100,
--    4 → 80, …). Doing the conversion first would overflow the
--    old numeric(2,1) column. A re-run skips the conversion
--    because the old constraint is gone.
-- ------------------------------------------------------------
do $$
declare
  was_five_point_scale boolean;
  existing record;
begin
  select exists (
    select 1
    from pg_constraint
    where conrelid = 'public.song_ratings'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%rating%'
      and pg_get_constraintdef(oid) ilike '%5.0%'
  ) into was_five_point_scale;

  -- Remove any check that mentions rating, whatever it was named.
  for existing in
    select conname
    from pg_constraint
    where conrelid = 'public.song_ratings'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%rating%'
  loop
    execute format(
      'alter table public.song_ratings drop constraint %I',
      existing.conname
    );
  end loop;

  alter table public.song_ratings
    alter column rating type numeric(3,0) using round(rating)::numeric(3,0);

  if was_five_point_scale then
    update public.song_ratings
    set rating = least(100, greatest(1, round(rating * 20)));
  end if;
end $$;

alter table public.song_ratings
  add constraint song_ratings_rating_range
  check (rating >= 1 and rating <= 100);

comment on column public.song_ratings.rating is
  'Member score for the track, a whole number from 1 to 100.';

-- ------------------------------------------------------------
-- 3. Public stats view: one row per track, average to 1 dp.
-- ------------------------------------------------------------
create or replace view public.song_rating_stats
with (security_invoker = true) as
select
  spotify_track_id,
  track_name,
  artist_name,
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
  album_image_url,
  spotify_url;

comment on view public.song_rating_stats is
  'Community average score (out of 100) and count per track.';

-- ------------------------------------------------------------
-- 4. Grants + batch RPC used by the search tab.
-- ------------------------------------------------------------
grant select on public.song_rating_stats to anon, authenticated;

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
