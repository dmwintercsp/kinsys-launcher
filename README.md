# KinSys Launcher

Android runs the AI Studio React app, including Aura, Sudoku and Arc. The same Vite entry point serves the cover screen, the unfolded screen and the optional overlay. Edit the UI under `src/`. Gradle installs the locked npm dependencies, builds the Android bundle, and synchronizes it into `app/src/main/assets/www/` before packaging. Generated assets stay out of Git.

## Build

Use JDK 17, Gradle 8.11.1, Android SDK 35, Node 22.12+ or 24, and npm. Set `ANDROID_HOME` or configure the SDK in Android Studio.

- Run `gradle assembleDebug` for the usual `com.kintolauncher` package.
- Run `gradle -PsideBySide=true assembleDebug` for **KinSys Test** (`com.kintolauncher.kinsys.test`). It keeps its own settings and Sudoku saves.
- Install `app/build/outputs/apk/debug/app-debug.apk`. Select the desired launcher in Android's default Home app settings.
- Run `gradle testDebugUnitTest`, `npm run lint`, and `node --import tsx --test src/utils/*.test.ts` to check the integration.
- For desktop preview, run `npm ci` and `npm run dev`. The historical desktop Kotlin export is outside the Android build. Use Gradle here for the React APK.

If available, the build reads the existing signing configuration from `../keystore/keystore.properties`. Otherwise debug builds use the local Android debug key and release builds remain unsigned. Android requires the same signer for updates. Keep signing keys and passwords outside Git.

## Android bridge

Home sets the wallpaper window flag. The local HTTPS asset origin serves the transparent web UI and bundled fonts. Only the optional weather fetch can reach Open-Meteo from the page. The browser preview retains its wallpaper choices. Android controls the actual wallpaper on the phone.

| KintoNative method | Behavior |
| --- | --- |
| getInstalledApps() | Returns JSON launcher packages, labels and available OS categories. React keeps its built-in Sudoku entry. |
| launchApp(pkg) | Opens the package's launcher intent and reports success. |
| setBrightness(value) | Accepts 0–1. Requires Modify system settings and switches to manual brightness when applied. |
| setVolume(value) | Accepts 0–1 and changes the music stream. |
| getMediaState() | Reads active sessions with notification access. Without readable track metadata, the home media slot stays hidden. |

Notification access also lets the existing Aura listener read notifications. Overlay, microphone, location, device admin and Shizuku permissions serve separate optional features. Grant only those you want.

On a physical device, check wallpaper motion, hinge transitions, edge gestures, app launches, brightness, volume and a playing media session. The JVM tests exercise Android plumbing separately from browser rendering.

## Kinto Intelligence (1.7.0)

Build the Arc test package with `gradle -ParcTest=true assembleDebug`. Open Kinto Settings → Kinto Intelligence to pause learning, see the current reasons for suggestions, exclude an app, clear learning history or check Gemini Nano.

- Learning starts enabled. Successful launches through Kinto contribute a package name, timestamp and media playback flag. The app keeps up to 480 launches in its private Android no-backup directory and prunes entries older than 28 days on refresh. Clearing history leaves pins and exclusions intact. Android Usage access is separate and does not populate this history.
- Local ranking uses time of day, weekday versus weekend, media playback and repeated app sequences within 15 minutes. A sequence needs two observations. Other suggestions require three launches across two or more days. AURA preserves explicit pins and fills automatic slots after favorites. Arc opens the same brief over other apps.
- AURA can show up to 12 active notifications with Notification access. Gemini Nano can summarize and prioritize alerts when available. The listener shares analysis in process memory and rejects results for superseded revisions. Hiding an item affects the brief only.
- App search and suggested next actions work without Gemini Nano. Free-form questions use the on-device model. Closing the brief ends the conversation. Model output cannot execute launcher actions.
