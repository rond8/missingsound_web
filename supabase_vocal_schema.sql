-- ============================================================
-- Missing Sound — Vocal Lessons & Interactive Practice
-- Run this in Supabase: Database > SQL Editor.
-- Safe to re-run: uses "if not exists", "or replace" and
-- "on conflict ... do update" where possible.
-- ============================================================

create extension if not exists pgcrypto;

-- ------------------------------------------------------------
-- 1. Profile columns: vocal range, voice type, streak & badges
-- ------------------------------------------------------------
alter table public.profiles add column if not exists vocal_range_low integer;
alter table public.profiles add column if not exists vocal_range_high integer;
alter table public.profiles add column if not exists voice_type text;
alter table public.profiles add column if not exists vocal_streak integer not null default 0;
alter table public.profiles add column if not exists last_vocal_practice date;
alter table public.profiles add column if not exists vocal_badges text[] not null default '{}';

-- ------------------------------------------------------------
-- 2. vocal_lessons: playable exercises + optional custom lessons
--    Sequences are semitone offsets from base_midi. The client
--    auto-transposes them into the singer's saved range.
-- ------------------------------------------------------------
create table if not exists public.vocal_lessons (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  title text not null,
  category text not null check (
    category in ('Daily Warm-Ups', 'Pitch Control', 'Breath & Sustain', 'Range Extension')
  ),
  description text,
  level text not null default 'Beginner',
  bpm integer not null default 80,
  note_duration numeric(5, 2) not null default 0.55,
  base_midi integer not null default 60,
  sequence jsonb not null default '[]'::jsonb,
  rounds integer not null default 2,
  focus text,
  tips text,
  accent text not null default '#FF4D4D',
  sort_order integer not null default 100,
  is_active boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Keep re-runs from older installs in sync.
alter table public.vocal_lessons add column if not exists focus text;
alter table public.vocal_lessons add column if not exists tips text;
alter table public.vocal_lessons add column if not exists accent text not null default '#FF4D4D';
alter table public.vocal_lessons add column if not exists sort_order integer not null default 100;
alter table public.vocal_lessons add column if not exists is_active boolean not null default true;

create index if not exists vocal_lessons_category_idx
  on public.vocal_lessons (category, sort_order);

alter table public.vocal_lessons enable row level security;

drop policy if exists "vocal_lessons_select_authenticated" on public.vocal_lessons;
create policy "vocal_lessons_select_authenticated" on public.vocal_lessons
  for select using (auth.role() = 'authenticated');

drop policy if exists "vocal_lessons_insert_admin" on public.vocal_lessons;
create policy "vocal_lessons_insert_admin" on public.vocal_lessons
  for insert with check (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'admin'
    )
  );

drop policy if exists "vocal_lessons_update_admin" on public.vocal_lessons;
create policy "vocal_lessons_update_admin" on public.vocal_lessons
  for update using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'admin'
    )
  ) with check (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'admin'
    )
  );

drop policy if exists "vocal_lessons_delete_admin" on public.vocal_lessons;
create policy "vocal_lessons_delete_admin" on public.vocal_lessons
  for delete using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'admin'
    )
  );

-- ------------------------------------------------------------
-- 3. vocal_practice_logs: one row per completed lesson take
-- ------------------------------------------------------------
create table if not exists public.vocal_practice_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  lesson_id uuid references public.vocal_lessons(id) on delete set null,
  lesson_slug text,
  lesson_title text not null,
  category text,
  accuracy numeric(5, 2) not null default 0 check (accuracy >= 0 and accuracy <= 100),
  duration_seconds integer not null default 0 check (duration_seconds >= 0),
  notes_hit integer not null default 0,
  notes_total integer not null default 0,
  pitch_data jsonb,
  created_at timestamptz not null default now()
);

create index if not exists vocal_practice_logs_user_created_idx
  on public.vocal_practice_logs (user_id, created_at desc);

alter table public.vocal_practice_logs enable row level security;

drop policy if exists "vocal_logs_select_own" on public.vocal_practice_logs;
create policy "vocal_logs_select_own" on public.vocal_practice_logs
  for select using (auth.uid() = user_id);

drop policy if exists "vocal_logs_insert_own" on public.vocal_practice_logs;
create policy "vocal_logs_insert_own" on public.vocal_practice_logs
  for insert with check (auth.uid() = user_id);

drop policy if exists "vocal_logs_update_own" on public.vocal_practice_logs;
create policy "vocal_logs_update_own" on public.vocal_practice_logs
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "vocal_logs_delete_own" on public.vocal_practice_logs;
create policy "vocal_logs_delete_own" on public.vocal_practice_logs
  for delete using (auth.uid() = user_id);

-- ------------------------------------------------------------
-- 4. Seed the built-in lessons.
--    The React app also ships these locally, so it works even
--    before this SQL is run. These rows let you edit / add
--    lessons from Supabase without a client release.
-- ------------------------------------------------------------
insert into public.vocal_lessons
  (slug, title, category, description, level, bpm, note_duration, base_midi, sequence, rounds, focus, tips, accent, sort_order)
values
  (
    'five-tone-major-scale',
    '5-Tone Major Scale',
    'Daily Warm-Ups',
    'A gentle 1-2-3-4-5-4-3-2-1 pattern to wake up clean onsets and steady pitch.',
    'Beginner', 90, 0.50, 60,
    '[0,2,4,5,7,5,4,2,0]'::jsonb, 2,
    'Clean onsets',
    'Use a relaxed "ah". Keep the jaw loose and let each note start without a scoop.',
    '#FF4D4D', 10
  ),
  (
    'lip-trill-sirens',
    'Lip Trill Sirens',
    'Daily Warm-Ups',
    'Rolling lip trills through a five-note siren. Great for releasing jaw and tongue tension.',
    'Beginner', 76, 0.65, 57,
    '[0,4,7,12,7,4,0]'::jsonb, 2,
    'Breath support',
    'Keep the trill bubbling gently. If it stalls, use a little more steady air, not more throat.',
    '#FF7A7A', 20
  ),
  (
    'descending-cool-down',
    'Descending Cool-Down',
    'Daily Warm-Ups',
    'A slow descending scale that settles the voice after a long practice or performance.',
    'Beginner', 80, 0.55, 64,
    '[12,11,9,7,5,4,2,0]'::jsonb, 2,
    'Smooth releases',
    'Let the air taper naturally. Do not press the last note. Float it.',
    '#EF4444', 30
  ),
  (
    'interval-jumps-thirds-fifths',
    'Interval Jumps: 3rds & 5ths',
    'Pitch Control',
    'Leap between thirds and fifths, then return home. Trains reliable pitch placement.',
    'Intermediate', 84, 0.55, 60,
    '[0,4,0,7,0,4,7,12,7,4,0]'::jsonb, 2,
    'Interval accuracy',
    'Hear the interval in your head before you sing it. Aim for the centre of the target bar.',
    '#FF7A7A', 40
  ),
  (
    'agility-runs',
    'Agility & Runs',
    'Pitch Control',
    'A fast up-and-down run through the major scale. Builds independence between notes.',
    'Advanced', 120, 0.30, 60,
    '[0,2,4,5,7,9,11,12,11,9,7,5,4,2,0]'::jsonb, 2,
    'Agility',
    'Start slow with the guide tones on. Speed only comes after every note is clean.',
    '#E11D48', 50
  ),
  (
    'sustained-note-stability',
    'Sustained Note Stability',
    'Breath & Sustain',
    'Hold each note for over a second and keep the pitch dead centre without wobble.',
    'Beginner', 60, 1.15, 60,
    '[0,0,7,7,5,5,4,4]'::jsonb, 1,
    'Steady pitch',
    'Keep the ribcage open and imagine the note travelling on a smooth stream of air.',
    '#EF4444', 60
  ),
  (
    'breath-pulse-holds',
    'Breath Pulse Holds',
    'Breath & Sustain',
    'Three repeated notes per pitch, then move up. Teaches steady support without squeezing.',
    'Intermediate', 66, 0.90, 57,
    '[0,0,0,4,4,4,7,7,7]'::jsonb, 1,
    'Breath control',
    'Keep the shoulders down. The belly moves, the throat stays free.',
    '#DC2626', 70
  ),
  (
    'octave-slide',
    'Octave Slide',
    'Range Extension',
    'Slide cleanly between the root and its octave, then land back home.',
    'Intermediate', 72, 0.80, 60,
    '[0,12,0,12,0,12]'::jsonb, 2,
    'Register transition',
    'Do not flip or shout the top note. Let the larynx stay relaxed as you slide.',
    '#F43F5E', 80
  ),
  (
    'wide-leap-builder',
    'Wide Leap Builder',
    'Range Extension',
    'A bold leap up a fifth, then an octave, then higher. Expand carefully with guide tones.',
    'Advanced', 70, 0.70, 57,
    '[0,7,12,19,12,7,0]'::jsonb, 2,
    'Range confidence',
    'Stop if anything pinches. Range grows through relaxation, not force.',
    '#FF4D4D', 90
  )
on conflict (slug) do update set
  title = excluded.title,
  category = excluded.category,
  description = excluded.description,
  level = excluded.level,
  bpm = excluded.bpm,
  note_duration = excluded.note_duration,
  base_midi = excluded.base_midi,
  sequence = excluded.sequence,
  rounds = excluded.rounds,
  focus = excluded.focus,
  tips = excluded.tips,
  accent = excluded.accent,
  sort_order = excluded.sort_order,
  is_active = true,
  updated_at = now();

-- ------------------------------------------------------------
-- 5. Optional helper view for lesson best scores / popular lessons.
--    Safe to drop and recreate.
-- ------------------------------------------------------------
create or replace view public.vocal_lesson_bests as
select
  l.id as lesson_id,
  l.slug,
  l.title,
  l.category,
  count(g.id) as attempts,
  coalesce(max(g.accuracy), 0) as best_accuracy,
  coalesce(round(avg(g.accuracy), 1), 0) as avg_accuracy
from public.vocal_lessons l
left join public.vocal_practice_logs g on g.lesson_id = l.id
group by l.id, l.slug, l.title, l.category;

-- Views inherit RLS from their base tables in PostgreSQL 15+ when created
-- with security_invoker. Enable that where supported so users only see
-- their own practice rows through the view. Wrapped in a guard so the whole
-- migration still succeeds on older Postgres versions.
do $$
begin
  execute 'alter view public.vocal_lesson_bests set (security_invoker = true)';
exception when others then
  raise notice 'Skipping security_invoker (not supported on this Postgres version): %', sqlerrm;
end $$;
