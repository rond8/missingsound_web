# Artist Boost & Season Creator Rewards — Setup

## 1. Run the database migration

Open **Supabase → Database → SQL Editor** and run:

```
supabase_artist_boost_schema.sql
```

The script is safe to re-run. It creates:

- `seasons` — one active season, Season 1 defaults to `100,000` points / `₱2,500.00`.
- `artists` — creator mirror keyed by `profiles.id` (the app had no `artists` table).
  Existing profiles are backfilled and a trigger keeps new/updated profiles in sync.
- `artist_point_boosts` — one row per completed rewarded ad.
- `creator_payout_requests` — Maya/GCash payout requests.

It also creates the secured RPCs:

| RPC | Purpose |
| --- | --- |
| `boost_artist_with_ad(target_artist_id)` | Adds `+10` Support Points and enforces 5 boosts/listener/Manila-day. |
| `request_creator_payout(...)` | Only on the 23rd (Asia/Manila), min `₱50.00`, Maya/GCash. |
| `artist_rewards(target_artist_id)` | Season points, public share estimate, and self-only balance. |
| `season_overview()` | Community total for the progress header. |
| `my_daily_boost_count()` | Remaining daily boosts for the signed-in listener. |
| `update_artist_tip_details(...)` | Artist-editable direct tip QR/number. |

## 2. AdMob rewarded ad

The rewarded ad unit is already configured in `src/lib/adMob.js`:

```
ca-app-pub-3066204861051598/9026641415
```

`showRewardedForBoost(onRewarded)`:

- registers `RewardAdPluginEvents.Rewarded`,
- calls the supplied callback (which runs `supabase.rpc('boost_artist_with_ad', ...)`)
  **only inside the Rewarded event**,
- waits for the RPC to finish before closing the flow,
- rejects if the user closes the ad early or the ad fails.

Use test ads while developing by temporarily setting `isTesting: true` where the
rewarded ad is prepared. On web the helper is a no-op, so the UI reports that
rewarded ads are only available in the Android app.

## 3. Where the UI lives

- **Season progress + rules modal** — `src/components/SeasonProgress.jsx`,
  shown on the Leaderboard.
- **Artist support controls** — `src/pages/UserProfile.jsx`:
  `Watch Ad (+10 Support Points)`, remaining boosts, Copy Support Link,
  Direct Fan Tip modal.
- **Creator Rewards (self-view)** — `src/pages/CreatorRewards.jsx`,
  route `/creator-rewards`, linked from the Profile screen.

## 4. Finalizing a season (admin only)

At the bottom of `supabase_artist_boost_schema.sql` there is a commented
transaction that:

1. verifies the active season reached `target_points`,
2. pays qualifying artists (`season_points >= 100`) proportionally,
3. marks the season finalized/inactive,
4. resets season points,
5. opens Season 2.

Run it **only** when the season is actually complete. Until then, every artist
sees `₱0.00` in Creator Rewards — there are no live peso-per-ad increments.

## 5. Processing payouts

Payout requests are stored in `creator_payout_requests` with `status = 'pending'`.
After paying through Maya/GCash, mark the request paid and record a reference:

```sql
update public.creator_payout_requests
set status = 'paid', reference_no = 'MAYA-123456789'
where id = '<request-uuid>';
```

If a request is rejected, the helper SQL at the bottom of the migration refunds
the held balance.

## 6. Support links (share a specific artist)

`Copy Support Link` and the profile share button use
`src/lib/appLinks.js`:

- With `VITE_PUBLIC_APP_URL` (or a real web origin such as the Vercel
  deployment) links are `https://<base>/profile/<artist-id>`.
- Without a public origin, Android links are an intent wrapper:
  `intent://profile/<artist-id>#Intent;scheme=missingsound;package=com.rdosio.missingsound;S.browser_fallback_url=<Play Store>;end`.
  Tapping it opens the artist inside the installed app; if the app is not
  installed, the browser falls back to the Play Store listing.
- The Android intent filters live in
  `android/app/src/main/AndroidManifest.xml` (custom scheme plus the verified
  `https` App Link host).
- `src/components/DeepLinkHandler.jsx` converts the incoming link to
  `/profile/<id>` and remembers it so login, signup, onboarding, and the
  tutorial can resume at the artist after authentication.

See `VERCEL_SETUP.md` for deploying the web app and completing Android App
Links verification (`public/.well-known/assetlinks.json`).

## Compliance notes

- Rewarded ads award **in-app, non-transferable Support Points only** — never cash.
- The artist screen is labeled **Creator Rewards** (never Wallet / E-Money).
- No live peso-per-ad amounts are displayed.
- Payout requests are limited to the **23rd of the month in Asia/Manila** and are
  processed within **3 business days** via **Maya or GCash**.
