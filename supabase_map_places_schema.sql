-- ============================================================
-- Community map places: busking spots + studios
-- Run this once in Supabase → SQL Editor if your project was
-- created before this feature, or re-run the full
-- supabase/schema.sql (it contains this block too).
-- ============================================================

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

-- Everyone signed in can browse the map.
drop policy if exists "map_places_select_authenticated" on public.map_places;
create policy "map_places_select_authenticated" on public.map_places
  for select using (auth.role() = 'authenticated');

-- Users can add their own listings (ownership is enforced).
drop policy if exists "map_places_insert_own" on public.map_places;
create policy "map_places_insert_own" on public.map_places
  for insert with check (auth.uid() = created_by);

-- Owners (and admins) can edit.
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

-- Owners can remove their listing; admins can moderate any listing.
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
