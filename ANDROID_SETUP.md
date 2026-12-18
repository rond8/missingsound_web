# Running Missing Sound as an Android app

This project is a React + Vite web app. [Capacitor](https://capacitorjs.com)
wraps the built web app in a native Android shell (a WebView-based app you
can install like any other Android app), which lives in the `android/`
folder. You do **not** rewrite anything in Kotlin — you keep building
features in React as usual, then re-sync into the Android project.

## One-time setup on your machine

You'll need:
- [Android Studio](https://developer.android.com/studio) installed
- Node.js (already needed for the web app)

## Every time you change the app

1. Build the web app and copy it into the Android project:

   ```bash
   npm run android:sync
   ```

   This runs `vite build` (produces `dist/`) then `cap sync android`,
   which copies `dist/` into `android/app/src/main/assets/public` and
   updates any native dependencies.

2. Open the Android project in Android Studio:

   ```bash
   npm run android:open
   ```

   This runs `npx cap open android`, which launches Android Studio with
   the `android/` folder already open (Android Studio must be installed
   and available on your system for this to work).

3. In Android Studio, pick a device (an emulator, or a physical phone
   with USB debugging enabled) and hit **Run**. First builds take a
   while as Gradle downloads dependencies.

## Live-reloading during development (optional)

Instead of rebuilding every time, you can point the Android app at your
running Vite dev server so it hot-reloads like a browser tab:

1. Find your computer's local network IP (e.g. `192.168.1.23`).
2. Start the dev server so it's reachable on the network:

   ```bash
   npm run dev -- --host
   ```

3. In `capacitor.config.ts`, temporarily add a `server.url` pointing at
   that address, then re-sync:

   ```ts
   server: {
     androidScheme: 'https',
     url: 'http://192.168.1.23:5173',
     cleartext: true
   }
   ```

   ```bash
   npx cap sync android
   ```

4. Run the app from Android Studio — it now loads live from your dev
   server. **Remove the `server.url` override before building a real
   release**, or it'll try to load your dev machine instead of the
   bundled app.

## App identity

The app ID (`com.missingsound.app`) and display name (`Missing Sound`)
are set in `capacitor.config.ts`. Changing the app ID after the Android
project already exists requires updating it in a few native files too —
easiest to do that before your first `cap add android`, or ask for help
updating it consistently.

## Notes

- Supabase auth, database, storage, and Realtime all work the same way
  inside the Android WebView as they do in a browser — no changes
  needed there.
- Browser `Notification` API push notifications (added earlier) don't
  work the same way in a native WebView; if you want real Android push
  notifications later, that needs the Capacitor Push Notifications
  plugin plus a Firebase project, which is a separate piece of work.
- The `android/` folder is a real native project — you can open and
  edit it in Android Studio directly (icons, splash screen, permissions,
  etc. via `android/app/src/main/AndroidManifest.xml` and `res/`), it's
  just not where your app's actual UI code lives.
