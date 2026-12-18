-- ============================================================
-- Missing Sound — app-open posters
-- Run once in Supabase → SQL Editor (safe to re-run).
--
-- The app shows a full-screen poster when it opens. It alternates
-- between (a) the current Rank #1 musician and (b) photos an admin
-- uploads here. If no admin poster is active, only Rank #1 shows.
-- ============================================================
create table if not exists public.app_posters (
  id uuid primary key default gen_random_uuid(),
  image_url text not null,
  title text,
  link text,
  active boolean not null default true,
  sort_order integer not null default 0,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.app_posters enable row level security;

drop policy if exists "app_posters_select_authenticated" on public.app_posters;
create policy "app_posters_select_authenticated" on public.app_posters
  for select using (auth.role() = 'authenticated');

drop policy if exists "app_posters_insert_admin" on public.app_posters;
create policy "app_posters_insert_admin" on public.app_posters
  for insert with check (
    exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
  );

drop policy if exists "app_posters_update_admin" on public.app_posters;
create policy "app_posters_update_admin" on public.app_posters
  for update using (
    exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
  );

drop policy if exists "app_posters_delete_admin" on public.app_posters;
create policy "app_posters_delete_admin" on public.app_posters
  for delete using (
    exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
  );

-- Storage bucket: public read, admin-only write.
insert into storage.buckets (id, name, public, file_size_limit)
values ('posters', 'posters', true, 10485760)
on conflict (id) do update set public = true, file_size_limit = 10485760;

drop policy if exists "posters_public_read" on storage.objects;
create policy "posters_public_read" on storage.objects
  for select using (bucket_id = 'posters');

drop policy if exists "posters_admin_write" on storage.objects;
create policy "posters_admin_write" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'posters'
    and exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
  );

drop policy if exists "posters_admin_delete" on storage.objects;
create policy "posters_admin_delete" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'posters'
    and exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
  );

-- ------------------------------------------------------------
-- v2: one table, two placements
--   'open' = full-screen poster shown when the app opens
--   'home' = featured banner carousel on the Home screen
-- ------------------------------------------------------------
alter table public.app_posters add column if not exists placement text not null default 'open';
alter table public.app_posters add column if not exists subtitle text;
alter table public.app_posters add column if not exists tag text;
alter table public.app_posters add column if not exists updated_at timestamptz not null default now();
do $$ begin
  alter table public.app_posters add constraint app_posters_placement_check check (placement in ('open','home'));
exception when duplicate_object then null; end $$;
