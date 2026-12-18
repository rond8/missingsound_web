# Supabase setup for Missing Sound

You said you have a Supabase account but no project yet — here's the full
path from zero to a working multi-user app.

## 1. Create the project

1. Go to [supabase.com/dashboard](https://supabase.com/dashboard) and click
   **New project**.
2. Pick an organization, name it (e.g. `missing-sound`), set a database
   password (save it somewhere — you likely won't need it again for this
   app, but Supabase asks), pick a region close to you, and create it.
3. Wait 1-2 minutes for provisioning.

## 2. Run the database schema

1. In your project, open **SQL Editor** (left sidebar).
2. Click **New query**.
3. Paste the entire contents of `supabase/schema.sql` (in this project)
   and click **Run**.
4. This creates all tables (`profiles`, `swipes`, `matches`, `messages`,
   `gigs`, `gig_applications`, `notifications`), row-level security
   policies, the triggers that turn mutual likes into matches and fire
   notifications automatically, and a public `avatars` storage bucket
   (with policies) for profile photo uploads. It also enables Realtime
   on `matches`, `messages`, and `notifications`.

You can re-run this script safely any time — including after pulling an
app update that changed `schema.sql` — since it drops and recreates
policies/triggers rather than erroring on them, and uses `add column if
not exists` for new columns.

If your project already exists and you only want the community map
places used by **Map → ＋ Add place**, run
`supabase_map_places_schema.sql` once instead. It creates
`public.map_places` with row-level security so signed-in users can add
their own busking spots/studios and remove them later.

## 2b. Enable “This Cover” cover bounties

Run `supabase/migrations/cover_bounties.sql` once in the **SQL Editor**.
It is safe to re-run and creates:

- `cover_bounties`, `bounty_submissions`, `creator_payouts`, and
  `cover_payout_requests` with row-level security
- the `bounty-media` public storage bucket and owner-only upload policies
- all escrow/submission/payout RPCs, including the 48-hour
  `process_due_bounty_submissions()` auto-approval sweep
- Realtime on the bounty tables

Maya is the active money rail for now. Set the account in `.env` (or
edit `src/lib/bounties.js`) and restart Vite:

```
VITE_MS_MAYA_NAME=Missing Sound
VITE_MS_MAYA_NUMBER=09473200690
```

GCash escrow is hidden until a real GCash account is added; the
`VITE_MS_GCASH_*` variables and `PAYMENT_ACCOUNTS.GCash` entry are kept
for later.

Admins verify payments and payout requests from **This Cover → My
Campaigns → Admin tools**. Admin access comes from
`profiles.role = 'admin'`; set it in the Table Editor or with:

```sql
update public.profiles set role = 'admin' where id = '<your-user-id>';
```

Money rules: sponsors pay exactly `payout_per_cover × slots` (no
surcharge). When a cover is approved, Missing Sound deducts a 10% fee and
credits the creator's net take-home. Creator withdrawals are **Maya-only
for now** (minimum ₱50). The split is persisted on `bounty_submissions`
as `gross_payout_php`, `platform_fee_php`, and
`net_creator_payout_php`.

For hands-off auto-approval, enable the `pg_cron` block at the bottom of
the migration (optional). The app also calls the sweep whenever the
This Cover page loads.

## 2c. Enable “1-on-1 Live” artist video sessions

Run `supabase/migrations/artist_video_calls.sql` once in the **SQL
Editor**. It is safe to re-run and creates:

- `artist_call_slots`, `artist_payout_profiles`, `artist_call_earnings`,
  `artist_call_payout_requests`, and `artist_call_reports` with RLS
- every slot/reservation/payout/report RPC, including
  `release_expired_call_holds()` and `settle_due_call_slots()`
- Realtime on the call slot and payout tables

Sessions are **live-only** and **Maya-only**: the fan pays the exact slot
price, the artist withdraws the net after the 10% fee, and rooms are
limited to 2 participants with recording disabled.

### Free peer-to-peer rooms (no API key)

1-on-1 sessions use the browser's own WebRTC stack. When an admin verifies
the Maya payment, `confirm_call_booking` assigns a private `room_name`
UUID. Both participants open the same Supabase Realtime Broadcast channel
(`call-room-<room_name>`) to exchange the offer, answer, and ICE
candidates; after that, audio and video flow directly between their
devices.

- Free public STUN servers are used for NAT traversal
  (`stun.l.google.com:19302` and `stun1.l.google.com:19302`).
- No Daily.co account, Edge Function, API key, or credit card is needed.
- Nothing is recorded or stored on a server.
- Only the artist and fan on the booking can join.

> STUN works on most home and mobile networks. A small number of strict
> carrier-grade NATs need a TURN relay; no free TURN server is bundled, so
> those calls may fail until you add one (for example, a self-hosted
> `coturn` server).

If this project already ran the older Daily.co version, run
`supabase/migrations/p2p_call_rooms.sql` in the **SQL Editor** once. It
adds `room_name`, removes the old `daily_room_*` columns, and replaces
`confirm_call_booking`. Then delete the old Edge Function with the
Supabase CLI:

```bash
supabase functions delete create-call-room
```

To test: publish a slot as an artist, book it from another account with a
Maya reference, then open **1-on-1 Live → Admin** and click **Verify Maya
& Prepare Room**. The fan and artist both get a notification and the Join
button unlocks 5 minutes before the start time. Join from two browsers (or
two devices) to confirm the peer connection.

### JamMeet audio rooms

**JamMeet** (`/jammeet`) is a free audio room for 2–5 musicians. It needs no
SQL, API key, or extra configuration:

- **Jam now** auto-matches you into a random room. It looks for a room with
  1–4 other musicians on a shared Realtime Presence channel
  (`jammeet-lobby`); if nobody is around it opens a room that others can
  find. Two rooms opened at the same time merge into the older one.
- Rooms seat at most 5. The newest arrival is the one who steps out if a
  room fills up, and is re-matched automatically.
- Every musician opens one peer connection to every other musician
  (`jam-room-<id>`, full mesh). Audio flows directly between devices.
- **Private room** and invite links are still available; private rooms are
  skipped by random matching.
- the microphone opens with browser voice processing disabled (music mode),
  and the **Voice mode** toggle re-enables it for talking;
- the visualizer rings are drawn locally with the Web Audio API;
- nothing is recorded or stored.

Supabase Realtime Broadcast **and Presence** are enabled by default on new
projects. If you disabled Realtime, re-enable it under **Database →
Replication** / **Realtime** in the Supabase dashboard.

### Optional Maya QR

Add the HTTPS URL of your Maya QR image so fans can scan it at checkout:

```
VITE_MS_MAYA_QR_URL=https://your-image-host/maya-qr.png
```

Leave it blank to show the Maya number only.

## 3. Turn off email confirmation (recommended for testing)

By default Supabase requires users to click a confirmation link before
they can sign in. For quickly testing matching with a couple of test
accounts, it's easier to turn this off:

1. Go to **Authentication → Providers → Email**.
2. Turn off **Confirm email**.
3. Save.

(You can turn this back on later before letting real users sign up, or
configure a custom SMTP provider so confirmation emails actually send.)

## 4. Get your API keys

1. Go to **Project Settings → API**.
2. Copy the **Project URL** and the **anon public** key.

## 5. Add them to the app

In the project root, copy `.env.example` to `.env`:

```bash
cp .env.example .env
```

Then fill in the two values:

```
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
```

Restart the dev server after editing `.env` (Vite only reads it on
startup):

```bash
npm run dev
```

## 6. Try it with two accounts

Matching needs two real users. Easiest way to test locally:

1. Sign up with `you+test1@example.com` in one browser tab.
2. Sign up with `you+test2@example.com` in an incognito/private tab (or a
   different browser).
3. Complete onboarding for both.
4. On account 1, like account 2's profile in Discover.
5. On account 2, like account 1's profile back.
6. That mutual like should create a match instantly (via the database
   trigger) — check the Matches tab and Notifications bell on both
   accounts.

## Notes

- Row-level security is on for every table — users can only see their
  own swipes/applications/notifications, and only messages that belong
  to a match they're part of. Matches and notifications are only ever
  created by the trigger functions (`security definer`), never inserted
  directly by the client.
- If something isn't showing up as expected, the **Table Editor** and
  **Logs → Postgres Logs** in the Supabase dashboard are the fastest way
  to see what's actually in the database and whether a policy is
  blocking a query.
