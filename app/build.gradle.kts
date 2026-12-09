import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

// Permanent signing keystore, kept in the workspace so the cert survives
// environment rebuilds (debug certs kept rotating and blocking updates).
val kinsysKeystoreProps = Properties().apply {
    val f = rootProject.file("../keystore/keystore.properties")
    if (f.exists()) load(f.inputStream())
}

android {
    namespace = "com.kintolauncher"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.kintolauncher"
        minSdk = 29
        targetSdk = 35
        versionCode = 12
        versionName = "1.4.5"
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
            signingConfig = signingConfigs.getByName("permanent")
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
        debug {
            signingConfig = signingConfigs.getByName("permanent")
        }
    }

    buildFeatures {
        compose = true
    }
    kotlin {
        compilerOptions {
            // ML Kit GenAI beta5 ships Kotlin 2.4 metadata; this project's
            // compiler is 2.1 — allow reading the newer metadata.
            freeCompilerArgs.add("-Xskip-metadata-version-check")
        }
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
    implementation("androidx.webkit:webkit:1.12.0")
    implementation("com.google.mlkit:genai-prompt:1.0.0-beta5")
    implementation("dev.rikka.shizuku:api:13.1.5")
    implementation("dev.rikka.shizuku:provider:13.1.5")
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
