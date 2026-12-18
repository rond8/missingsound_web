# Vocal Lessons & Interactive Practice — Setup

This module is fully playable on first load. The six-plus built-in lessons are
bundled in `src/lib/vocal.js`; Supabase adds editable/custom lessons and
cross-device progress when configured.

## 1. Run the SQL migration

Open **Supabase → Database → SQL Editor**, paste and run:

```
supabase_vocal_schema.sql
```

It adds:

- `profiles.vocal_range_low`, `vocal_range_high`, `voice_type`
- `profiles.vocal_streak`, `last_vocal_practice`, `vocal_badges`
- `vocal_lessons` (RLS: authenticated read, admin write)
- `vocal_practice_logs` (RLS: users read/insert/update/delete their own)
- Nine seeded lessons + `vocal_lesson_bests` helper view

If the app is already open, refresh after running the SQL. The client falls back
to `localStorage` (`ms_vocal_profile`, `ms_vocal_practice_logs`) when Supabase is
offline, not configured, or the tables have not been created yet.

## 2. Environment variables

The feature uses the existing client in `src/lib/supabaseClient.js`:

```
VITE_SUPABASE_URL=...
VITE_SUPABASE_ANON_KEY=...
```

No additional npm packages are required. Pitch detection is hand-written
(YIN/autocorrelation) and the reference synth uses the native Web Audio API.

## 3. Android / Capacitor checklist

The project declares the two required permissions plus an optional microphone
feature in `android/app/src/main/AndroidManifest.xml`:

```xml
<uses-permission android:name="android.permission.RECORD_AUDIO" />
<uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />
<uses-feature android:name="android.hardware.microphone" android:required="false" />
```

The optional feature keeps installs working on devices without a mic.

Then sync the web build into Android:

```bash
npm run android:sync
# or
npx cap sync android
```

Checklist:

- [x] `RECORD_AUDIO` permission present
- [x] `MODIFY_AUDIO_SETTINGS` permission present
- [x] Optional `<uses-feature android:name="android.hardware.microphone" android:required="false" />` present
- [ ] App built over **HTTPS** on web (or `localhost` during development)
- [ ] `MainActivity` extends Capacitor's `BridgeActivity` (default) so the
      WebView permission bridge can request `RECORD_AUDIO` at runtime
- [ ] First lesson/range-finder tap triggers the Android mic permission prompt
- [ ] Test on a physical device with headphones; speaker bleed confuses pitch
- [ ] Rotate / background the app during a session and confirm the mic stops
      (the hook tears down on `visibilitychange`, `pagehide` and unmount)
- [ ] If you use a custom `MainActivity` / `WebChromeClient`, forward
      `onPermissionRequest` for `RESOURCE_AUDIO_CAPTURE` to Capacitor's bridge

### Audio constraints used by the hook

```js
navigator.mediaDevices.getUserMedia({
  audio: {
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: false
  }
})
```

`AudioContext.resume()` is called after the user gesture / mic grant. The mic
graph is `MediaStreamSource → AnalyserNode` only — it is never connected to the
speakers, which prevents feedback. The reference synth uses a separate
`AudioContext` so stopping the mic does not kill playback.

## 4. Where things live

| File | Purpose |
| --- | --- |
| `src/lib/vocal.js` | Note maths, voice classification, seeded lessons, transposition, stats, badges, localStorage |
| `src/hooks/usePitchDetector.js` | YIN pitch detection, mic lifecycle, reference-tone synth |
| `src/pages/VocalLessonsPage.jsx` | Lessons hub, categories, progress, streak, badges |
| `src/components/VocalPracticeCanvas.jsx` | Canvas pitch highway, live scoring, session controls |
| `src/components/VocalRangeFinder.jsx` | Two 5-second low/high capture + voice type |
| `src/components/LessonSummaryModal.jsx` | Accuracy grade, streak, badge unlocks |
| `supabase_vocal_schema.sql` | Tables, RLS, profile columns, seed data |

## 5. Scoring model

- The analyser runs at `fftSize = 2048`, with YIN detection throttled to roughly
  30–35 analyses/second; the canvas draws at 60fps from a pitch ref.
- A frame counts as **in tune** within ±15 cents, **close** within ±35 cents,
  and **out of tune** beyond ±60 cents (weighted 1 / 0.55 / 0.15 / 0).
- Silence during an active target note counts as a miss (after a short grace
  period), so holding one note for the whole exercise does not produce 100%.
- The final score is the weighted accuracy across all scored frames, and
  `notesHit` counts target notes whose average score is at least 0.5.

## 6. Quick test script

1. Open **Tools → Vocal Lessons**.
2. Tap **Find my range**, allow the mic, sing a low note for 5 seconds, then a
   high note for 5 seconds. Save.
3. Start **5-Tone Major Scale**. Tap **Hear melody**, then **Start singing**.
4. Confirm the target bars, glowing trail, cents meter and accuracy update.
5. Finish the lesson. The summary should show a grade, streak, and badges.
6. Reload offline / with Supabase unconfigured and confirm the range and logs
   still come from `localStorage`.
