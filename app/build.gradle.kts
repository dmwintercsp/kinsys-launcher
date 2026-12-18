import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// Permanent signing keystore, kept in the workspace so the cert survives
// environment rebuilds (debug certs kept rotating and blocking updates).
val kinsysKeystoreProps = Properties().apply {
    val f = rootProject.file("../keystore/keystore.properties")
    if (f.exists()) load(f.inputStream())
}

android {
    val preview = providers.gradleProperty("kintoPreview").orNull == "true"
    namespace = "com.kintolauncher"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.kintolauncher"
        minSdk = 29
        targetSdk = 35
        manifestPlaceholders["launcherLabel"] = "@string/app_name"
        versionCode = 25
        versionName = "1.13.0"
    }

    if (preview || providers.gradleProperty("arcTest").orNull == "true") {
        sourceSets.getByName("debug").manifest.srcFile("src/arcTest/AndroidManifest.xml")
        sourceSets.getByName("debug").res.srcDir("src/arcTest/res")
    }

    signingConfigs {
        create("permanent") {
            if (kinsysKeystoreProps.getProperty("storeFile") != null) {
                storeFile = rootProject.file("../" + kinsysKeystoreProps.getProperty("storeFile"))
                storePassword = kinsysKeystoreProps.getProperty("storePassword")
                keyAlias = kinsysKeystoreProps.getProperty("keyAlias")
                keyPassword = kinsysKeystoreProps.getProperty("keyPassword")
            }
        }
    }
    buildTypes {
        release {
            isMinifyEnabled = false
            if (kinsysKeystoreProps.containsKey("storeFile")) signingConfig = signingConfigs.getByName("permanent")
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
        debug {
            if (preview || providers.gradleProperty("arcTest").orNull == "true") {
                applicationIdSuffix = if (preview) ".kinsys.preview" else ".kinsys.arc"
                manifestPlaceholders["launcherLabel"] = if (preview) "Kinto Preview" else "KinSys Arc Test"
            } else if (providers.gradleProperty("sideBySide").orNull == "true") {
                applicationIdSuffix = ".kinsys.test"
                manifestPlaceholders["launcherLabel"] = "KinSys Test"
            }
            if (kinsysKeystoreProps.containsKey("storeFile")) signingConfig = signingConfigs.getByName("permanent")
        }
    }


    kotlin {
        compilerOptions {
            // ML Kit GenAI beta5 ships Kotlin 2.4 metadata; this project's
            // compiler is 2.1 — allow reading the newer metadata.
            freeCompilerArgs.add("-Xskip-metadata-version-check")
        }
    }

    testOptions.unitTests.isIncludeAndroidResources = true

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.robolectric:robolectric:4.14.1")
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.webkit:webkit:1.12.0")
    implementation("com.google.mlkit:genai-prompt:1.0.0-beta5")
    implementation("dev.rikka.shizuku:api:13.1.5")
    implementation("dev.rikka.shizuku:provider:13.1.5")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.8.7")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")
}

// Package the same Vite entry point used by AI Studio. Sync removes stale hashed files.
val npm = if (System.getProperty("os.name").startsWith("Windows")) "npm.cmd" else "npm"
val installWebDependencies by tasks.registering(Exec::class) {
    workingDir(rootDir)
    commandLine(npm, "ci", "--no-audit", "--no-fund")
    inputs.files(rootProject.files("package.json", "package-lock.json"))
    outputs.file(rootProject.file("node_modules/.package-lock.json"))
    outputs.upToDateWhen { rootProject.file("node_modules/vite").isDirectory }
}
val buildLauncherWeb by tasks.registering(Exec::class) {
    dependsOn(installWebDependencies)
    workingDir(rootDir)
    commandLine(npm, "run", "build", "--", "--mode", "android")
    inputs.files(rootProject.fileTree("src"), rootProject.fileTree("public"),
        rootProject.files("index.html", "vite.config.ts", "package.json", "package-lock.json", "tsconfig.json"))
    outputs.dir(rootProject.file("dist-android"))
}
val bundleLauncherWeb by tasks.registering(Sync::class) {
    dependsOn(buildLauncherWeb)
    from(rootProject.file("dist-android"))
    // Reference recordings and screenshots from the export are never used at runtime.
    exclude("assets/aistudio/**")
    into(file("src/main/assets/www"))
}
tasks.named("preBuild") { dependsOn(bundleLauncherWeb) }
