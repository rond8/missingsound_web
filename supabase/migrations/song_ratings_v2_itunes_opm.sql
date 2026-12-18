-- ============================================================
-- Missing Sound — 1–100 Song Rating Upgrade (iTunes PH + OPM)
-- Run once in Supabase → SQL Editor (safe to re-run).
--
-- Upgrades `public.song_ratings` to store full iTunes metadata,
-- OPM classification, listening context tags, and 140-char notes,
-- and creates the three leaderboard/hub SQL views:
--   1. public.artist_rating_stats
--   2. public.song_rating_stats
--   3. public.album_rating_stats
-- ============================================================

-- ------------------------------------------------------------
-- 1. Ensure `song_ratings` exists with all required columns
-- ------------------------------------------------------------
create table if not exists public.song_ratings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  track_id bigint,
  collection_id bigint,
  artist_id bigint,
  track_name text not null,
  collection_name text,
  artist_name text not null,
  primary_genre_name text,
  artwork_url text,
  track_view_url text,
  is_opm boolean not null default false,
  score int check (score >= 1 and score <= 100),
  context_tag text,
  review_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.song_ratings add column if not exists track_id bigint;
alter table public.song_ratings add column if not exists collection_id bigint;
alter table public.song_ratings add column if not exists artist_id bigint;
alter table public.song_ratings add column if not exists collection_name text;
alter table public.song_ratings add column if not exists primary_genre_name text;
alter table public.song_ratings add column if not exists artwork_url text;
alter table public.song_ratings add column if not exists track_view_url text;
alter table public.song_ratings add column if not exists is_opm boolean not null default false;
alter table public.song_ratings add column if not exists score int;
alter table public.song_ratings add column if not exists context_tag text;
alter table public.song_ratings add column if not exists review_note text;
alter table public.song_ratings add column if not exists updated_at timestamptz not null default now();

-- Backfill from legacy columns if present (`spotify_track_id`, `album_name`, `album_image_url`, `spotify_url`, `rating`)
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'song_ratings' and column_name = 'spotify_track_id'
  ) then
    -- Allow new inserts that only specify `track_id` without `spotify_track_id`
    execute 'alter table public.song_ratings alter column spotify_track_id drop not null';

    execute $sql$
      update public.song_ratings
      set track_id = substring(spotify_track_id from '^itunes:(\d+)$')::bigint
      where track_id is null
        and spotify_track_id ~ '^itunes:\d+$'
    $sql$;
  end if;

  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'song_ratings' and column_name = 'album_name'
  ) then
    execute $sql$
      update public.song_ratings
      set collection_name = album_name
      where collection_name is null and album_name is not null
    $sql$;
  end if;

  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'song_ratings' and column_name = 'album_image_url'
  ) then
    execute $sql$
      update public.song_ratings
      set artwork_url = regexp_replace(album_image_url, '/\d+x\d+bb\.', '/600x600bb.')
      where artwork_url is null and album_image_url is not null
    $sql$;
  end if;

  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'song_ratings' and column_name = 'spotify_url'
  ) then
    execute $sql$
      update public.song_ratings
      set track_view_url = spotify_url
      where track_view_url is null and spotify_url is not null
    $sql$;
  end if;

  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'song_ratings' and column_name = 'rating'
  ) then
    execute 'alter table public.song_ratings alter column rating drop not null';
    execute $sql$
      update public.song_ratings
      set score = least(100, greatest(1, round(rating)::int))
      where score is null and rating is not null
    $sql$;
  end if;
end $$;

-- Score & review_note constraints
alter table public.song_ratings drop constraint if exists song_ratings_score_range;
alter table public.song_ratings
  add constraint song_ratings_score_range
  check (score is null or (score >= 1 and score <= 100));

alter table public.song_ratings drop constraint if exists song_ratings_review_note_len;
alter table public.song_ratings
  add constraint song_ratings_review_note_len
  check (review_note is null or char_length(review_note) <= 140);

-- Unique constraint on (user_id, track_id) so users update rather than duplicate
create unique index if not exists song_ratings_user_track_uidx
  on public.song_ratings (user_id, track_id)
  where track_id is not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.song_ratings'::regclass
      and conname = 'song_ratings_user_id_track_id_key'
  ) and not exists (
    select 1 from public.song_ratings where track_id is null
  ) then
    alter table public.song_ratings
      add constraint song_ratings_user_id_track_id_key unique (user_id, track_id);
  end if;
exception when others then
  -- Partial unique index above still enforces uniqueness when legacy null track_ids exist.
  null;
end $$;

create index if not exists song_ratings_track_id_idx on public.song_ratings (track_id);
create index if not exists song_ratings_artist_id_idx on public.song_ratings (artist_id);
create index if not exists song_ratings_collection_id_idx on public.song_ratings (collection_id);
create index if not exists song_ratings_is_opm_idx on public.song_ratings (is_opm) where is_opm = true;
create index if not exists song_ratings_user_idx on public.song_ratings (user_id);

-- ------------------------------------------------------------
-- 2. OPM Auto-Detection & Metadata Sync Trigger
--    Sets is_opm = true if:
--      - primary_genre_name contains OPM, Pinoy, Tagalog, or Original Pilipino Music
--      - artist_name matches a verified Filipino artist on Missing Sound (`profiles.is_verified = true`)
--      - or caller already flagged is_opm = true (e.g. PH search + toggle pill)
-- ------------------------------------------------------------
create or replace function public.song_ratings_before_write()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  genre_lower text := lower(coalesce(new.primary_genre_name, ''));
  is_verified_artist boolean := false;
begin
  if new.artwork_url is not null then
    new.artwork_url := regexp_replace(new.artwork_url, '/\d+x\d+bb\.', '/600x600bb.');
  end if;

  if tg_op = 'UPDATE' then
    if new.score is distinct from old.score then
      new.updated_at := now();
    end if;
  end if;

  if genre_lower like '%opm%'
     or genre_lower like '%pinoy%'
     or genre_lower like '%tagalog%'
     or genre_lower like '%original pilipino music%' then
    new.is_opm := true;
  elsif coalesce(new.is_opm, false) = false and nullif(btrim(new.artist_name), '') is not null then
    select exists (
      select 1
      from public.profiles p
      where p.is_verified = true
        and lower(btrim(p.name)) = lower(btrim(new.artist_name))
    ) into is_verified_artist;

    if is_verified_artist then
      new.is_opm := true;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists song_ratings_before_write_trg on public.song_ratings;
create trigger song_ratings_before_write_trg
  before insert or update on public.song_ratings
  for each row
  execute function public.song_ratings_before_write();

-- ------------------------------------------------------------
-- 3. Drop dependent RPCs/views before recreating views
-- ------------------------------------------------------------
drop function if exists public.song_rating_stats_for_tracks(text[]);
drop function if exists public.song_rating_stats_for_track_ids(bigint[]);
drop view if exists public.song_rating_stats;
drop view if exists public.artist_rating_stats;
drop view if exists public.album_rating_stats;

-- ------------------------------------------------------------
-- 4. SQL Views
-- ------------------------------------------------------------

-- 4a. artist_rating_stats
create view public.artist_rating_stats
with (security_invoker = true) as
select
  artist_id,
  (array_agg(artist_name order by created_at desc))[1] as artist_name,
  round(avg(score)::numeric, 1)::numeric(4,1) as artist_avg_score,
  count(*)::int as total_ratings,
  count(distinct track_id)::int as rated_songs_count,
  bool_or(is_opm) as is_opm
from public.song_ratings
where artist_id is not null
  and score is not null
group by artist_id;

comment on view public.artist_rating_stats is
  'Artist-level community averages (1–100), total ratings, and distinct rated song count.';

-- 4b. song_rating_stats
create view public.song_rating_stats
with (security_invoker = true) as
select
  track_id,
  artist_id,
  max(collection_id) as collection_id,
  round(avg(score)::numeric, 1)::numeric(4,1) as avg_score,
  count(*)::int as rating_count,
  bool_or(is_opm) as is_opm,
  (array_agg(track_name order by created_at desc))[1] as track_name,
  (array_agg(artist_name order by created_at desc))[1] as artist_name,
  (array_agg(collection_name order by created_at desc)
    filter (where nullif(btrim(collection_name), '') is not null))[1] as collection_name,
  (array_agg(primary_genre_name order by created_at desc)
    filter (where nullif(btrim(primary_genre_name), '') is not null))[1] as primary_genre_name,
  (array_agg(artwork_url order by created_at desc)
    filter (where nullif(btrim(artwork_url), '') is not null))[1] as artwork_url,
  (array_agg(track_view_url order by created_at desc)
    filter (where nullif(btrim(track_view_url), '') is not null))[1] as track_view_url,
  max(updated_at) as last_rated_at
from public.song_ratings
where track_id is not null
  and score is not null
group by track_id, artist_id;

comment on view public.song_rating_stats is
  'Per-track community average score (1–100), rating count, OPM flag, and iTunes metadata.';

-- 4c. album_rating_stats
create view public.album_rating_stats
with (security_invoker = true) as
select
  collection_id,
  artist_id,
  (array_agg(collection_name order by created_at desc)
    filter (where nullif(btrim(collection_name), '') is not null))[1] as collection_name,
  (array_agg(artist_name order by created_at desc))[1] as artist_name,
  (array_agg(artwork_url order by created_at desc)
    filter (where nullif(btrim(artwork_url), '') is not null))[1] as artwork_url,
  round(avg(score)::numeric, 1)::numeric(4,1) as album_avg_score,
  count(*)::int as total_ratings,
  count(distinct track_id)::int as rated_tracks_count
from public.song_ratings
where collection_id is not null
  and score is not null
group by collection_id, artist_id;

comment on view public.album_rating_stats is
  'Album-level community averages (1–100), total ratings, and distinct rated track count.';

-- ------------------------------------------------------------
-- 5. RLS & Grants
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

grant select on public.song_ratings to anon, authenticated;
grant insert, update, delete on public.song_ratings to authenticated;
grant select on public.artist_rating_stats to anon, authenticated;
grant select on public.song_rating_stats to anon, authenticated;
grant select on public.album_rating_stats to anon, authenticated;

-- Batch RPC for track_ids (bigint[])
create or replace function public.song_rating_stats_for_track_ids(p_track_ids bigint[])
returns setof public.song_rating_stats
language sql
stable
security invoker
set search_path = public
as $$
  select *
  from public.song_rating_stats
  where track_id = any(p_track_ids);
$$;

grant execute on function public.song_rating_stats_for_track_ids(bigint[]) to anon, authenticated;
