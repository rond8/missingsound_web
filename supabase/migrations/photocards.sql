-- ============================================================
-- Missing Sound — Artist Photocards (scratch draw + binder)
-- Run once in Supabase → SQL Editor (safe to re-run).
-- The app also works offline from localStorage if these tables
-- are missing; running this syncs collections across devices.
-- ============================================================
create table if not exists public.photocard_state (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  last_free_draw date,
  bonus_draws integer not null default 0,
  bonus_earned_date date,
  bonus_earned_count integer not null default 0,
  pending_artist_id uuid,
  pending_rarity text,
  updated_at timestamptz not null default now()
);

create table if not exists public.photocard_collection (
  user_id uuid not null references public.profiles(id) on delete cascade,
  artist_id uuid not null references public.profiles(id) on delete cascade,
  best_rarity text not null default 'common'
    check (best_rarity in ('common','rare','super_rare','ultra_rare')),
  copies integer not null default 1,
  first_at timestamptz not null default now(),
  last_at timestamptz not null default now(),
  primary key (user_id, artist_id)
);

alter table public.photocard_state enable row level security;
alter table public.photocard_collection enable row level security;

drop policy if exists "photocard_state_own" on public.photocard_state;
create policy "photocard_state_own" on public.photocard_state
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "photocard_collection_own" on public.photocard_collection;
create policy "photocard_collection_own" on public.photocard_collection
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
