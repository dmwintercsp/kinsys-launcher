import type { LauncherConfig } from '../../types/launcher';
import { getArcSkinConfig, resolveArcSkinSurface } from '../arcSkins';
import { getVaneStyleMeta, getVaneThemeMeta, getVaneThemePalette } from '../vaneThemes';
import { WALLPAPERS } from '../../data/apps';
import type { AndroidProjectFile } from '../androidProjectZip';

export function buildGradleAndManifestFiles(config: LauncherConfig): AndroidProjectFile[] {
  const wp = WALLPAPERS.find((w) => w.id === config.wallpaperId) ?? WALLPAPERS[0];
  const skin = getArcSkinConfig(config.arcSkin);
  const themeMeta = getVaneThemeMeta(config.theme);
  const styleMeta = getVaneStyleMeta(config.edgeControlStyle);
  const palette = getVaneThemePalette(config.theme, wp);
  const surface = resolveArcSkinSurface(skin, palette);

  return [
    {
      id: 'readme',
      filename: 'README.md',
      path: 'README.md',
      summary: 'Android Studio import and APK build instructions for the full Kinto Launcher project.',
      content: `# Kinto Launcher — Full Native Android Studio Project (Kotlin + Jetpack Compose)

Pre-configured from your active Kinto Studio look:
- **Arc Skin:** ${skin.name} (\`${skin.id}\`)
- **Arc Layout:** ${styleMeta.label} (\`${config.edgeControlStyle}\`)
- **Color Palette:** ${themeMeta.label} (\`${config.theme}\`)
- **Min / Target SDK:** Android 10 (API 29) → Android 15 (API 35)

## What Is Included
- **All 15 Arc Skins** (Glass, Star-Dust, Monolith, Faceted Aperture, Tactical Wheel, Chrono Dial, Pip-Boy CRT, Sheikah Slate, Night City Net, N7 Omni-Tool, **Tactical Uplink**, **Frostbite HUD**, **Los Santos Wheel**, Spatial Glass, Discord Blurple) with distinct geometry, borders, textures, and slider track styles
- **Both Spatial Layouts:** **Kinetic Orbit** (radial fan) and **Curved Spine** (vertical bezel stack)
- **All 17 Decoupled Color Palettes** with live in-app **Look & Aura Settings** sheet persisted via \`SharedPreferences\`
- **Tactical Uplink (CoD: MW2 2009) Craft:** Olive-black satellite grid, parabolic orbital arcs, \`SAT-UPLINK // KH-11\` telemetry, live \`1px\` phosphor green oscilloscope waveform (idle sonar blip + 50ms radio-chatter spike bursts), and static calibrated rangefinder tracks with \`1px\` degree ticks
- **Kinto AURA Orb Home Screen:** Animated opalescent particle orb tinted to your active theme, tap for ambient brief, press-and-hold to bloom 4 orbital pinned app anchors
- **Real Android Hardware & Apps:** Launches your real installed apps (\`PackageManager\`), auto-populated Recents sub-ring, real Flashlight (\`CameraManager\`), real Brightness (\`Settings.System\`), real Media Volume (\`AudioManager\`), searchable A–Z App Drawer, and built-in playable **Sudoku**

## Option A: Build the APK With Only Your Phone (No Computer Needed — Free)

This project includes a ready-to-run GitHub Actions workflow (\`.github/workflows/build-apk.yml\`) that compiles \`app-debug.apk\` in the cloud for free:

1. **Create a Free GitHub Repo**
   - In Chrome on your phone, open [github.com/new](https://github.com/new), name it \`kinto-launcher\`, check **Add a README file**, and tap **Create repository**.
2. **Upload the ZIP via GitHub Codespaces (in your phone browser)**
   - Tap **Code → Codespaces → Create codespace on main**.
   - Upload \`kinto-android-starter.zip\` into the file explorer, open the terminal, and run:
     \`\`\`bash
     unzip -o kinto-android-starter.zip && cp -r kinto-android-starter/. . && rm -rf kinto-android-starter kinto-android-starter.zip && git add -A && git commit -m "Kinto Launcher" && git push
     \`\`\`
3. **Download & Install the APK**
   - Open your repo's **Actions** tab → tap **Build Kinto APK** (~2–3 min) → download the **kinto-launcher-debug-apk** artifact → unzip and tap \`app-debug.apk\` to install!

## Option B: Build in Android Studio (PC / Mac)

1. **Unzip & Open in Android Studio**
   - Extract \`kinto-android-starter.zip\` and open the \`kinto-android-starter\` folder in **Android Studio** (Ladybug 2024.2+ or Meerkat).
   - Wait for Gradle 8.11.1 to finish syncing.
2. **Build the APK**
   - In Android Studio: **Build → Build Bundle(s) / APK(s) → Build APK(s)** (or plug in your phone with USB Debugging and click **Run ▶**).
   - Output APK: \`app/build/outputs/apk/debug/app-debug.apk\`
3. **Install & Set as Home Launcher**
   - Install \`app-debug.apk\` on your Android phone.
   - Press Home (or go to *Settings → Apps → Default apps → Home app*) and select **Kinto**.
   - Swipe inward or tap the edge handle to bloom **Arc**, or tap the top-right **Customize** icon to switch Skins, Layouts, and Color Palettes live on your device.
`,
    },
    {
      id: 'settings-gradle',
      filename: 'settings.gradle.kts',
      path: 'settings.gradle.kts',
      summary: 'Root Gradle settings declaring Google & MavenCentral repositories and the :app module.',
      content: `pluginManagement {
    repositories {
        google {
            content {
                includeGroupByRegex("com\\\\.android.*")
                includeGroupByRegex("com\\\\.google.*")
                includeGroupByRegex("androidx.*")
            }
        }
        mavenCentral()
        gradlePluginPortal()
    }
}

dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}

rootProject.name = "KintoLauncher"
include(":app")
`,
    },
    {
      id: 'root-gradle',
      filename: 'build.gradle.kts (Root)',
      path: 'build.gradle.kts',
      summary: 'Root Gradle file pinning AGP 8.8.2, Kotlin 2.1.10, and Compose Compiler 2.1.10.',
      content: `plugins {
    id("com.android.application") version "8.8.2" apply false
    id("org.jetbrains.kotlin.android") version "2.1.10" apply false
    id("org.jetbrains.kotlin.plugin.compose") version "2.1.10" apply false
}
`,
    },
    {
      id: 'gradle-properties',
      filename: 'gradle.properties',
      path: 'gradle.properties',
      summary: 'AndroidX, Kotlin code style, and Gradle JVM memory configuration.',
      content: `org.gradle.jvmargs=-Xmx2048m -Dfile.encoding=UTF-8
android.useAndroidX=true
kotlin.code.style=official
android.nonTransitiveRClass=true
`,
    },
    {
      id: 'gradle-wrapper',
      filename: 'gradle-wrapper.properties',
      path: 'gradle/wrapper/gradle-wrapper.properties',
      summary: 'Pins Gradle 8.11.1 for clean zero-config Android Studio import.',
      content: `distributionBase=GRADLE_USER_HOME
distributionPath=wrapper/dists
distributionUrl=https\\://services.gradle.org/distributions/gradle-8.11.1-bin.zip
networkTimeout=10000
validateDistributionUrl=true
zipStoreBase=GRADLE_USER_HOME
zipStorePath=wrapper/dists
`,
    },
    {
      id: 'app-gradle',
      filename: 'app/build.gradle.kts',
      path: 'app/build.gradle.kts',
      summary: 'App module Gradle build config (API 29–35, Compose BOM 2025.02.00, Material 3, Icons Extended, Coroutines).',
      content: `plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

android {
    namespace = "com.kintolauncher"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.kintolauncher"
        minSdk = 29
        targetSdk = 35
        versionCode = 1
        versionName = "1.0.0"
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    buildFeatures {
        compose = true
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    val composeBom = platform("androidx.compose:compose-bom:2025.02.00")
    implementation(composeBom)
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.activity:activity-compose:1.10.1")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.8.7")
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.ui:ui-graphics")
    implementation("androidx.compose.ui:ui-tooling-preview")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.material:material-icons-extended")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")
    debugImplementation("androidx.compose.ui:ui-tooling")
}
`,
    },
    {
      id: 'proguard',
      filename: 'proguard-rules.pro',
      path: 'app/proguard-rules.pro',
      summary: 'R8 keep rules for Kinto Launcher models.',
      content: `# Kinto Launcher R8 rules
-keep class com.kintolauncher.model.** { *; }
`,
    },
    {
      id: 'manifest',
      filename: 'AndroidManifest.xml',
      path: 'app/src/main/AndroidManifest.xml',
      summary: 'Registers Kinto as a real CATEGORY_HOME launcher with Android 11+ <queries> app discovery and brightness permission.',
      content: `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:tools="http://schemas.android.com/tools">

    <uses-permission
        android:name="android.permission.WRITE_SETTINGS"
        tools:ignore="ProtectedPermissions" />
    <uses-permission android:name="android.permission.VIBRATE" />

    <queries>
        <intent>
            <action android:name="android.intent.action.MAIN" />
            <category android:name="android.intent.category.LAUNCHER" />
        </intent>
    </queries>

    <application
        android:allowBackup="true"
        android:icon="@mipmap/ic_launcher"
        android:roundIcon="@mipmap/ic_launcher_round"
        android:label="@string/app_name"
        android:supportsRtl="true"
        android:theme="@style/Theme.KintoLauncher">

        <activity
            android:name=".MainActivity"
            android:exported="true"
            android:launchMode="singleTask"
            android:clearTaskOnLaunch="true"
            android:stateNotNeeded="true"
            android:excludeFromRecents="true"
            android:windowSoftInputMode="adjustResize">

            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.HOME" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>
    </application>
</manifest>
`,
    },
    {
      id: 'themes-xml',
      filename: 'themes.xml',
      path: 'app/src/main/res/values/themes.xml',
      summary: 'Wallpaper-transparent window theme so your real Android wallpaper shines through Kinto.',
      content: `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <style name="Theme.KintoLauncher" parent="android:Theme.Material.NoActionBar">
        <item name="android:windowShowWallpaper">true</item>
        <item name="android:windowBackground">@android:color/transparent</item>
        <item name="android:statusBarColor">@android:color/transparent</item>
        <item name="android:navigationBarColor">@android:color/transparent</item>
        <item name="android:enforceNavigationBarContrast">false</item>
    </style>
</resources>
`,
    },
    {
      id: 'strings-xml',
      filename: 'strings.xml',
      path: 'app/src/main/res/values/strings.xml',
      summary: 'App name string resource.',
      content: `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <string name="app_name">Kinto</string>
</resources>
`,
    },
    {
      id: 'icon-bg',
      filename: 'ic_launcher_background.xml',
      path: 'app/src/main/res/drawable/ic_launcher_background.xml',
      summary: 'Adaptive launcher icon background.',
      content: `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">
    <path
        android:fillColor="#0E120C"
        android:pathData="M0,0h108v108h-108z" />
</vector>
`,
    },
    {
      id: 'icon-fg',
      filename: 'ic_launcher_foreground.xml',
      path: 'app/src/main/res/drawable/ic_launcher_foreground.xml',
      summary: 'Adaptive launcher icon vector featuring Kinto Arc.',
      content: `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">
    <path
        android:pathData="M68,26 A28,28 0 0,0 68,82"
        android:strokeWidth="6"
        android:strokeColor="${surface.primaryColor}"
        android:strokeLineCap="round" />
    <path
        android:pathData="M68,40 A14,14 0 0,0 68,68"
        android:strokeWidth="4"
        android:strokeColor="#E8E8DC"
        android:strokeLineCap="round" />
</vector>
`,
    },
    {
      id: 'mipmap-icon',
      filename: 'ic_launcher.xml',
      path: 'app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml',
      summary: 'Adaptive launcher icon manifest.',
      content: `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@drawable/ic_launcher_background" />
    <foreground android:drawable="@drawable/ic_launcher_foreground" />
</adaptive-icon>
`,
    },
    {
      id: 'mipmap-icon-round',
      filename: 'ic_launcher_round.xml',
      path: 'app/src/main/res/mipmap-anydpi-v26/ic_launcher_round.xml',
      summary: 'Round adaptive launcher icon manifest.',
      content: `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@drawable/ic_launcher_background" />
    <foreground android:drawable="@drawable/ic_launcher_foreground" />
</adaptive-icon>
`,
    },
    {
      id: 'github-apk-workflow',
      filename: 'build-apk.yml',
      path: '.github/workflows/build-apk.yml',
      summary: 'Free GitHub Actions cloud builder that compiles app-debug.apk with zero computer required.',
      content: `name: Build Kinto APK

on:
  push:
    branches: [ main, master ]
  workflow_dispatch:

jobs:
  build-apk:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout Kinto Launcher source
        uses: actions/checkout@v4

      - name: Set up JDK 17
        uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: '17'

      - name: Set up Gradle 8.11.1
        uses: gradle/actions/setup-gradle@v4
        with:
          gradle-version: '8.11.1'

      - name: Build Debug APK
        run: gradle assembleDebug --no-daemon --stacktrace

      - name: Upload Kinto Launcher APK
        uses: actions/upload-artifact@v4
        with:
          name: kinto-launcher-debug-apk
          path: app/build/outputs/apk/debug/app-debug.apk
          retention-days: 30
`,
    },
  ];
}
