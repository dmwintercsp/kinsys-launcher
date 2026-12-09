# Kinto Launcher — Full Native Android Studio Project (Kotlin + Jetpack Compose)

Pre-configured from your active Kinto Studio look:
- **Arc Skin:** Sheikah Slate (`sheikah`)
- **Arc Layout:** Kinetic Orbit (`orbit`)
- **Color Palette:** Sheikah Slate (`sheikah`)
- **Min / Target SDK:** Android 10 (API 29) → Android 15 (API 35)

## What Is Included
- **All 15 Arc Skins** (Glass, Star-Dust, Monolith, Faceted Aperture, Tactical Wheel, Chrono Dial, Pip-Boy CRT, Sheikah Slate, Night City Net, N7 Omni-Tool, **Tactical Uplink**, **Frostbite HUD**, **Los Santos Wheel**, Spatial Glass, Discord Blurple) with distinct geometry, borders, textures, and slider track styles
- **Both Spatial Layouts:** **Kinetic Orbit** (radial fan) and **Curved Spine** (vertical bezel stack)
- **All 17 Decoupled Color Palettes** with live in-app **Look & Aura Settings** sheet persisted via `SharedPreferences`
- **Tactical Uplink (CoD: MW2 2009) Craft:** Olive-black satellite grid, parabolic orbital arcs, `SAT-UPLINK // KH-11` telemetry, live `1px` phosphor green oscilloscope waveform (idle sonar blip + 50ms radio-chatter spike bursts), and static calibrated rangefinder tracks with `1px` degree ticks
- **Kinto AURA Orb Home Screen:** Animated opalescent particle orb tinted to your active theme, tap for ambient brief, press-and-hold to bloom 4 orbital pinned app anchors
- **Real Android Hardware & Apps:** Launches your real installed apps (`PackageManager`), auto-populated Recents sub-ring, real Flashlight (`CameraManager`), real Brightness (`Settings.System`), real Media Volume (`AudioManager`), searchable A–Z App Drawer, and built-in playable **Sudoku**

## Build & Install an APK on Your Phone (3 Steps)

1. **Unzip & Open in Android Studio**
   - Extract `kinto-android-starter.zip` and open the `kinto-android-starter` folder in **Android Studio** (Ladybug 2024.2+ or Meerkat).
   - Wait for Gradle 8.11.1 to finish syncing.
2. **Build the APK**
   - In Android Studio: **Build → Build Bundle(s) / APK(s) → Build APK(s)** (or plug in your phone with USB Debugging and click **Run ▶**).
   - Output APK: `app/build/outputs/apk/debug/app-debug.apk`
3. **Install & Set as Home Launcher**
   - Install `app-debug.apk` on your Android phone.
   - Press Home (or go to *Settings → Apps → Default apps → Home app*) and select **Kinto**.
   - Swipe inward or tap the edge handle to bloom **Arc**, or tap the top-right **Customize** icon to switch Skins, Layouts, and Color Palettes live on your device.
