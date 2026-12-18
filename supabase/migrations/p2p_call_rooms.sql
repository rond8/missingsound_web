-- ------------------------------------------------------------
-- Missing Sound — move 1-on-1 live sessions from Daily.co to a
-- 100% free peer-to-peer WebRTC room.
--
-- Audio/video now flows directly between the two participants and
-- signaling uses a Supabase Realtime Broadcast channel named
-- `call-room-<room_name>`. No third-party video API, Edge Function,
-- API key, or credit card is required.
--
-- Safe to run more than once.
-- ------------------------------------------------------------

create extension if not exists pgcrypto;

-- This file only upgrades an EXISTING 1-on-1 installation. A brand-new
-- project must run supabase/migrations/artist_video_calls.sql first.
do $$
begin
  if to_regclass('public.artist_call_slots') is null then
    raise exception 'public.artist_call_slots does not exist. Run supabase/migrations/artist_video_calls.sql first; it creates the call tables and already includes the peer-to-peer room changes.';
  end if;
end $$;

-- 1. Private room UUID used as the signaling channel id.
alter table public.artist_call_slots
  add column if not exists room_name uuid;

-- 2. Purge the old Daily.co columns.
alter table public.artist_call_slots
  drop column if exists daily_room_url,
  drop column if exists daily_room_name;

-- 3. Give every already-booked session a room so it can still be joined.
update public.artist_call_slots
set room_name = gen_random_uuid()
where status = 'booked'
  and room_name is null;

create unique index if not exists artist_call_slots_room_name_idx
  on public.artist_call_slots (room_name)
  where room_name is not null;

-- 4. Remove the old admin-only signature that required a Daily URL.
drop function if exists public.confirm_call_booking(uuid, text, text);

-- 5. Admin verifies Maya, then Postgres assigns the room UUID.
create or replace function public.confirm_call_booking(p_slot_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_slot public.artist_call_slots%rowtype;
  v_room uuid;
begin
  if auth.uid() is null then
    raise exception 'You must be signed in.';
  end if;
  if not public.is_admin() then
    raise exception 'Only admins can verify Maya payments and prepare rooms.';
  end if;

  select * into v_slot
  from public.artist_call_slots
  where id = p_slot_id
  for update;

  if not found then
    raise exception 'Session slot not found.';
  end if;

  if v_slot.status = 'booked' and v_slot.room_name is not null then
    return jsonb_build_object(
      'slot_id', p_slot_id,
      'status', 'booked',
      'room_name', v_slot.room_name,
      'already_confirmed', true
    );
  end if;

  if v_slot.status not in ('verifying', 'booked') then
    raise exception 'This session is not awaiting payment verification.';
  end if;
  if v_slot.fan_id is null then
    raise exception 'This session has no fan reservation.';
  end if;

  v_room := coalesce(v_slot.room_name, gen_random_uuid());

  update public.artist_call_slots
  set status = 'booked',
      hold_expires_at = null,
      room_name = v_room
  where id = p_slot_id;

  perform public._notify_call_user(
    v_slot.fan_id,
    'Maya verified — session confirmed',
    'Your Maya payment for “' || v_slot.session_title || '” was verified. '
      || 'The Join button opens 5 minutes before the start time. This session is live-only and never recorded.'
  );
  perform public._notify_call_user(
    v_slot.artist_id,
    'Session booked and paid',
    'Your 1-on-1 “' || v_slot.session_title || '” is confirmed. '
      || 'You will receive ₱' || to_char(v_slot.artist_net_php, 'FM999999990.00')
      || ' net after the 10% Missing Sound fee when the session completes.'
  );

  return jsonb_build_object(
    'slot_id', p_slot_id,
    'status', 'booked',
    'room_name', v_room,
    'already_confirmed', false
  );
end;
$$;

revoke all on function public.confirm_call_booking(uuid) from public;
grant execute on function public.confirm_call_booking(uuid) to authenticated;

-- Optional cleanup: delete the old Edge Function once the new build is
-- deployed. Run this in the Supabase CLI, not in the SQL Editor:
--
--   supabase functions delete create-call-room
