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

## Software update · Arc test channel from 1.8.0

Install the first updater build over the existing **KinSys Arc Test** app. Keep the app installed to retain local data. In **Kinto Settings → Software update**, check manually or leave automatic checks enabled. The launcher checks the public GitHub feed at most every 12 hours on resume. A dot on the settings button indicates an available build. Select Download, grant install access to KinSys Arc Test if Android asks, return and select Install update. Confirm in Android. A cancelled install remains available for retry while cached.

Only the Arc test variant includes the installer permission and file provider. The home bridge accepts commands only. A worker reads [arc.json](https://raw.githubusercontent.com/dmwintercsp/kinsys-launcher/kinsys-updates/arc.json) over HTTPS and derives the download path from the numeric version. A staged APK must match byte count, SHA-256, application ID, name, strictly newer version code, installed signer and pinned test certificate. The GitHub metadata is public and unsigned. The app authenticates the APK separately. Ordinary debug, side-by-side and release packages are outside this channel.

### Publish a new signed test build

1. On `kinsys-webview`, increment both the three-part version name and code. Build with the original private Arc signing key available to Gradle. Run `gradle -ParcTest=true assembleDebug testDebugUnitTest` and the web checks above. A freshly generated debug key cannot update installed copies.
2. With Android SDK build-tools on PATH, run the following from the source checkout. Use a new worktree or reuse a clean, up-to-date one. Each version has its own immutable folder.

```sh
git fetch origin kinsys-updates
git worktree add --detach ../arc-channel origin/kinsys-updates
python3 scripts/stage_arc_update.py app/build/outputs/apk/debug/app-debug.apk ../arc-channel "Release notes"
git -C ../arc-channel add arc.json
version=$(python3 -c 'import json; print(json.load(open("../arc-channel/arc.json"))["versionName"])')
git -C ../arc-channel add -f "builds/$version/"
git -C ../arc-channel diff --cached --stat
```

3. Review the diff. Commit the metadata and APK together in that worktree and push its HEAD to `refs/heads/kinsys-updates` without force. If the publishing tool has upload limits, pass `--chunk-bytes 750000` to the script before staging. The app joins numbered parts in order and verifies the entire file.
4. Fetch the raw feed and download its files from the same branch. Confirm the reconstructed SHA-256 and certificate. Check from the previous version on a phone. Publishing a source commit alone does not distribute a build. Never commit a keystore, credentials or signing configuration.

## Solicitation Shield and AURA Smart Slice · 1.9.0

With Android notification access and **Notification brief** enabled, open AURA or **Kinto Settings → Kinto Intelligence** to select Free or Pro preview. Free filters explicit campaign and promotional patterns and marks likely outreach with **Pro Shield Would Block**. Pro also filters semantic matches. Rules run locally. The existing Gemini Nano bridge supplies additional intent classification when available. These features have no cloud endpoint or account requirement.

- Filtering happens before the 12-item brief limit. By default the original Android notifications remain intact. The counter opens a log of up to 30 recent blocks. It counts retained entries, including historical blocks from prior modes.
- The log in RoutineMemory retains a deduplication fingerprint, app package and label, timestamp and classification reason. Bodies appear only while available from the active listener. Allowing an app removes its entries and bypasses both filters for the **entire package**. Remove exceptions in Kinto Intelligence. This is independent of hiding an app from routine suggestions.
- In **Kinto Settings → Arc → Slices**, choose an inner slice and select **✨ AURA Smart Slice**. The default second slot already uses it. Both Android surfaces use the current brief to choose an action. A normal release copies a labeled numeric code, opens a specific active notification or opens AURA. Long holds keep their configured secondary action.
- Code detection uses the original title and body. It recognizes 4–8 digits with a code or PIN cue, preserves leading zeros, ignores OTPs older than 15 minutes and ignores pickup PINs older than 24 hours. These are selection limits, not validity guarantees. Android controls clipboard access and retention. The launcher sets the sensitive clip flag. Model text cannot supply codes, URLs or intents.
- Check both surfaces after granting and revoking access. Try dismissing a notification before release and cancelling a drag. Verify Nano support on the target device separately from rule-based screening.

## Intelligence Core · 1.10.0

The listener reconciles its in-memory index with Android on connection, when the launcher or Brief becomes active and every minute while active. Each live Android key has a revision and an activity intent when provided. Kinto skips its own notifications, ongoing events, group summaries and entries with no readable text. The diagnostics count starts after those exclusions. Android controls which notifications and text the listener can see.

Local rules run immediately across the entire index. The Brief shows up to 12 items after filtering and ranking. Recent calls, security alerts, codes and time-sensitive events take precedence over passive updates. AURA excludes device status from orbital actions. Suggestions can influence ranking while automatic anchors follow the configured app order. Explicit pins are unchanged.

- Nano reviews eligible items asynchronously. A later semantic decision can move a visible item into the Pro log. Unreadable responses leave the original text in place. **Kinto Settings → Kinto Intelligence → Notification diagnostics** shows current counts including failures and pending reviews.
- Opening a notification checks its revision and leaves it visible until the app or Android removes it, or you hide it. If the intent is unavailable the Brief and orb try the source app. Arc can fall back to the Brief.
- The Shield log coalesces updates while a notification is active. **Allow sender** is available for supported messaging alerts and applies to a conversation, including group chats. The stored fingerprint uses the package and a shortcut ID or normalized title. Identical titles in one app can share an exception. Remove exceptions under Kinto Intelligence.
- **Dismiss clear promotions in Android** defaults off. With the Brief and notification access enabled, Kinto can dismiss fresh clearable offers that also have an opt-out footer while the Home or overlay WebView is running. The setting only applies to posts after activation and within 60 seconds of posting. Codes, protected alerts, allowed sources and model-only decisions are excluded. Dismissal affects Android's shade and cannot be undone in Kinto.

## Kinto 1.12.0

- The four inner pins open apps. Outer AURA targets preview the alert title and a specific action. The Brief, drawer, orb and Smart Slice use the notification key and revision. The listener keeps app-supplied pending intents in memory. It admits named navigation activities from the posting app, and exposes only their labels and indexes. Local rules and Nano can select from those choices. The main notification link remains available. Android accepting a request does not confirm the destination inside the app.
- The Brief offers Reply for supported free-form reply actions. Text goes to the original app only when you press Send. Open Why to see the classification and action source. No cloud model, contact-list grant or accessibility automation is involved.
- **Kinto Intelligence → Dismiss clear promotions in Android** applies to fresh, clearable posts with an offer and opt-out footer. **Also clear recognizable offers** extends this to recognizable sales, fundraising and carrier offers without a footer. In Pro it adds selected engagement reminders. Both controls default off. Leave Notification brief and Android notification access on. The Android listener handles dismissal with the web UI closed. Notifications may appear or sound before dismissal. Only the system controls shade ordering. Message text and codes stay out of the retained log. Allowing a sender uses the conversation or email display name within its app. Matching names can share exceptions. It cannot restore a dismissed notification.
- Drawer search includes visible Brief items, selected People, media controls, Wi-Fi and Bluetooth. Hold an app for published shortcuts and pins. Shortcut access depends on the Home role. At 600 CSS pixels the list expands to two columns. To enable sliding inward from the alphabet to an app, turn on **App drawer → Release to launch**.
- Build the separate **Kinto Preview** package with `-PkintoPreview=true assembleDebug`. Sign it privately with the Preview key before distribution. Stage it with `scripts/stage_arc_update.py --preview` against the update checkout. The isolated `preview/arc.json` channel checks the Preview package, certificate and installed signer. The original Arc package and feed retain their own signer. Settings, permissions and saves are separate. Disable the old Arc overlay before enabling Preview's handle.

## Kinto Preview 1.13.0 · Design with AURA

Open **Kinto Settings → Arc → ✦ Design**. Try “Social media, gaming and AI”, inspect the apps and positions, then refine with “Replace Social with Music”. Arrows move slices. You can save the current layout or a preview by name. Only **Apply layout** changes your active Arc. **Restore previous layout** swaps back the last applied Arc layout. Up to 12 named layouts and the restore point stay in local WebView storage.

- The existing React fan is shared between Home and the overlay. Release on a new group to open its first app, or hold and slide to a specific app. The existing dwell time and gesture geometry still apply. The primary fan holds seven positions. A new group uses free space first, then can displace an existing ring or app shortcut. Check the “Was” labels before applying. System navigation, Smart Slice and privileged actions are protected from automatic replacement.
- Designed remembers an ordered package list. Adaptive sorts within a group by local launches. Contextual promotes likely next apps and can suggest a saved layout in the designer. Switching layouts requires your input. App groups use installed packages, Android categories, labels and Kinto Intelligence exclusions. A missing group or app routes to All Apps. With learning off, launch history and predictions are ignored.
- Explicit requests use local rules. For ambiguous requests, the existing on-device Nano bridge can propose a list of known categories when ready. Unsupported output and timeouts fall back to rules. Generated commands and arbitrary package names are rejected. Dictation requires microphone access and an available on-device recognizer on Android 12 or later. The mic fills the editable prompt. No cloud speech or model fallback is used.
- To update from Kinto Preview 1.12.0, use **Kinto Settings → Software update** in the Preview app. Keep the installed app and its data.

## Kinto Preview 1.13.1 · One Arc layout

If Arc differs on Home and in another app, check **Kinto Settings → Arc**. When another Kinto build is installed, expand the notice to check which build owns Home and open Android's overlay controls. Use **Kinto Preview** as Home and disable **Appear on top** for **KinSys Arc Test**. Each installation has its own data and overlay permission. The notice detects installed builds and reports this app's own grant. It cannot tell whether a different app is currently drawing or change that app's permissions.

Home, the detached overlay fan and its handles use the same configuration reader. Home rechecks the saved layout on resume. The overlay refreshes on reattachment and synchronously checks for changes before the first gesture event. The ordinary storage listener still handles live changes and explicit pins from the overlay drawer.

## Kinto Preview 1.13.2 · Arc brightness

Curved and vertical brightness controls use the full slider range on Home and over apps. The bottom of the track requests Android's minimum manual brightness (1 on the 1–255 scale), displayed as 0%. The brightness-only arc uses the same endpoints for rendering and touch. As before, adjusting brightness requires Modify system settings and selects manual brightness.

## Kinto Preview 1.13.3 · Sudoku selection

Tap the active keypad digit again after placing it to clear the key, cell and highlights together. A matching filled tile also releases the selection. Neither action changes the answer or undo history. Digit locks still support consecutive placements. In Cell First, selecting an empty tile still lets you enter the highlighted digit or toggle a pencil mark. Use Erase to remove an answer, or enable double-tap or hold to erase.

## Kinto Preview 1.14.0 · Nano review and Shield diagnostics

- **Kinto Settings → Kinto Intelligence → Test Gemini Nano** runs the same bounded label prompt and parser as notification reviews, with a neutral diagnostic and no personal alerts. A pass retries skipped reviews. Unreadable or empty answers leave that revision on local rules. Other reviews continue. Repeated runtime errors retain exponential backoff. **Retry failed reviews** resets the delay.
- **Shield diagnostics** shows up to 30 recent distinct entries after exceptions. Detected is the size of the combined log. Filtered from Brief requires a Brief log entry. Android can remove a promotion before Home sees it. Dismissed from Android requires a matching listener removal callback. Dismissal failed covers failed requests and missing confirmation after eight seconds. Counts can overlap and roll off as new entries arrive. AURA’s Shield log shows the individual results.
- **Test Shield** requires Notification brief, notification access and Android dismissal. The test requests posting permission on Android 13+ when needed, then posts one silent, uniquely tagged notification. Leave it alone. The listener checks the current dismissal rules, verifies the live key, time and clearability, and requests cancellation. The interface checks the captured test against the Brief filter separately. Passing requires both the Brief match and the listener cancellation callback. Swiping it away or timing out cannot pass. The test never enters the feed, counters, history or Nano queue.
- All classification stays on device. Nano alone cannot clear the shade. Android can briefly show an alert before the listener receives it.
