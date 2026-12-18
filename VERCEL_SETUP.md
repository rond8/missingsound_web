# Deploying on Vercel

The web app is a Vite SPA with React Router, so Vercel needs two things:
the build settings and an SPA rewrite. `vercel.json` in the repo root already
adds the rewrite, which makes `/profile/<id>` load correctly on refresh.

## 1. Import the project

1. Push the repo to GitHub (the project is not a git repo yet).
2. In Vercel: **Add New → Project → Import** the repository.
3. Framework preset: **Vite**. Build command `npm run build`, output `dist`.
4. Deploy.

## 2. Environment variables

Add these in **Project → Settings → Environment Variables** (Production):

| Name | Value |
| --- | --- |
| `VITE_SUPABASE_URL` | your Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | your Supabase publishable/anon key |
| `VITE_PUBLIC_APP_URL` | `https://<your-production-domain>` |

`VITE_PUBLIC_APP_URL` is optional for the web build (the live origin is used
automatically), but set it to the canonical domain so links stay consistent if
you later add a custom domain. Never point it at a preview URL.

## 3. Finish the Android App Links

Shared artist links become `https://<domain>/profile/<artist-id>`. For the
installed Android app to open those links instead of the browser, Android must
verify the domain against `public/.well-known/assetlinks.json`.

1. **Set the domain in two places**

   - `android/gradle.properties` → `MISSINGSOUND_APP_LINK_HOST=<domain>`
     (no `https://`, no trailing slash). This feeds the manifest host.
   - `.env` → `VITE_PUBLIC_APP_URL=https://<domain>` so Android builds share
     `https` links instead of `intent://` links.

2. **Add the Play signing fingerprint**

   `public/.well-known/assetlinks.json` currently contains the local debug
   certificate (`1F:01:...:05:0B`) so debug builds can be tested.

   Get the production fingerprint from **Play Console → Test and release →
   Setup → App signing → App signing key certificate → SHA-256 certificate
   fingerprint**, then add it to the same `sha256_cert_fingerprints` array:

   ```json
   "sha256_cert_fingerprints": [
     "1F:01:C5:A4:81:47:EB:25:B1:47:04:13:53:46:F1:23:06:C1:1C:F2:C5:21:CE:F0:4A:8F:73:81:59:24:05:0B",
     "AA:BB:CC:...:99"
   ]
   ```

   If you sign release builds with your own keystore instead of Play App
   Signing, get it with:

   ```bash
   keytool -list -v -keystore <your-keystore.jks> -alias <alias>
   ```

3. **Deploy, then rebuild Android**

   ```bash
   npm run android:build
   ```

   The manifest host is compiled into the APK, so changing the domain requires
   a rebuild and a new Play release. Install the new build (internal testing is
   fine) before testing links.

4. **Verify**

   - Open `https://<domain>/.well-known/assetlinks.json` — it must return the
     JSON file, not the SPA HTML.
   - With the app installed:
     ```bash
     adb shell pm get-app-links com.rdosio.missingsound
     ```
     The domain should show `verified`. If not:
     ```bash
     adb shell pm verify-app-links --re-verify com.rdosio.missingsound
     ```
   - Tap `https://<domain>/profile/<id>` on the phone. It should open the app
     directly on that artist. If the app is not installed, the same URL opens
     the Vercel web app.

## Studio uploader page

`public/upload.html` is a standalone uploader for audio, images, and stems.
It signs in with your normal Supabase account and uploads straight to a
bucket, with a folder prefix and public/signed links.

- With the main app deployed it is at `https://<domain>/upload.html`.
- To deploy it on its own, drag `public/upload.html` onto
  [vercel.com/drop](https://vercel.com/drop) and choose it as the root page
  (or rename the file to `index.html` first). No build step is needed.
- Defaults are bucket `samples` and folder `<your-user-id>`; the Destination
  settings panel lets you change the bucket, prefix, and whether links are
  public URLs or 7-day signed URLs.
- It uses the same publishable/anon key that already ships in the web bundle.
  Your Supabase bucket RLS policies still decide what the signed-in account
  can upload, list, or delete.

## Link behavior summary

| Build | Shared link | Not installed |
| --- | --- | --- |
| Web (Vercel) | `https://<domain>/profile/<id>` | Opens web profile |
| Android with `VITE_PUBLIC_APP_URL` | `https://<domain>/profile/<id>` | Web profile (install banner is up to you) |
| Android without `VITE_PUBLIC_APP_URL` | `intent://profile/<id>...` | Play Store listing |

The custom `missingsound://profile/<id>` intent filter and the `intent://`
fallback stay in place, so previously shared links keep working. The https
filter only claims `/profile/...` and `/gigs/...` paths — other pages on the
domain keep opening in the browser (important for e.g. auth email links).
