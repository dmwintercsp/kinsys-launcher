package com.kintolauncher

import android.app.Activity
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.media.AudioManager
import android.media.MediaMetadata
import android.media.session.MediaSessionManager
import android.media.session.PlaybackState
import android.net.Uri
import android.provider.Settings
import android.webkit.JavascriptInterface
import org.json.JSONArray
import org.json.JSONObject

/**
 * The KintoNative bridge: real Android data for the web launcher's
 * existing React state hooks.
 *
 *  - getInstalledApps()  -> JSON [{ packageName, label }] for every app
 *                           with a launcher entry on the device.
 *  - launchApp(pkg)      -> launches the real app; false if it can't.
 *  - setBrightness(val)  -> val is a 0..1 fraction of the system range.
 *  - setVolume(val)      -> val is a 0..1 fraction of the music stream.
 *  - getMediaState()     -> JSON snapshot of the active media session.
 */
class KintoNativeBridge(
    private val context: Context,
    private val evaluateJs: (String) -> Unit = {}
) {

    /** The hosting Activity when there is one (MainActivity); the Arc
     *  overlay's bridge is hosted by a Service instead. */
    private val activity: Activity? get() = context as? Activity

    @JavascriptInterface
    fun getUpdateState(): String = (context as? MainActivity)?.let { KintoUpdates.state(it) } ?: "{}"

    @JavascriptInterface
    fun updateAction(action: String) {
        (context as? MainActivity)?.let { KintoUpdates.action(it, action) }
    }

    private val mainHandler = android.os.Handler(android.os.Looper.getMainLooper())

    @Volatile internal var homeInsets = androidx.core.graphics.Insets.NONE

    @JavascriptInterface
    fun getHomeInsets(): String = homeInsets.let { "[${it.top},${it.right},${it.bottom},${it.left}]" }

    @JavascriptInterface
    fun getInstalledApps(): String {
        val pm = context.packageManager
        val intent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
        val resolved = pm.queryIntentActivities(intent, 0)
        val seen = HashSet<String>()
        val apps = JSONArray()
        for (info in resolved) {
            val pkg = info.activityInfo.packageName
            if (pkg == context.packageName || !seen.add(pkg)) continue
            val entry = JSONObject()
            entry.put("packageName", pkg)
            entry.put("label", runCatching { info.loadLabel(pm).toString() }.getOrDefault(pkg))
            // Android's own per-app category (1.4.0): the drawer's
            // categories come from the OS now, not keyword guessing.
            try {
                val categoryName = when (
                    info.activityInfo.applicationInfo.category
                ) {
                    android.content.pm.ApplicationInfo.CATEGORY_GAME -> "game"
                    android.content.pm.ApplicationInfo.CATEGORY_SOCIAL -> "social"
                    android.content.pm.ApplicationInfo.CATEGORY_PRODUCTIVITY -> "productivity"
                    android.content.pm.ApplicationInfo.CATEGORY_AUDIO -> "music_and_audio"
                    android.content.pm.ApplicationInfo.CATEGORY_VIDEO -> "video_and_streaming"
                    android.content.pm.ApplicationInfo.CATEGORY_IMAGE -> "image"
                    android.content.pm.ApplicationInfo.CATEGORY_NEWS -> "news"
                    android.content.pm.ApplicationInfo.CATEGORY_MAPS -> "maps"
                    android.content.pm.ApplicationInfo.CATEGORY_ACCESSIBILITY -> "accessibility"
                    else -> null
                }
                if (categoryName != null) entry.put("category", categoryName)
            } catch (e: Exception) {
                // Category unreadable for this app — web falls back.
            }
            apps.put(entry)
        }
        return apps.toString()
    }

    @JavascriptInterface
    fun launchApp(packageName: String): Boolean {
        val intent = context.packageManager.getLaunchIntentForPackage(packageName)
            ?: return false
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        val at = System.currentTimeMillis()
        return try {
            context.startActivity(intent)
            mainHandler.post { KintoArcOverlayService.launched(packageName, at) }
            true
        } catch (e: Exception) {
            false
        }
    }

    private val compass by lazy { EdgeCompass(context, evaluateJs) }
    private var dictation:ArcDictation? = null
    fun stopSensors() {
        compass.enable(false)
        dictation?.stop()
    }
    @JavascriptInterface fun arcVoice(start:Boolean) {
        val host=activity ?: return
        mainHandler.post {
            if (!start) dictation?.stop()
            else {
                val input=dictation ?: ArcDictation(host,evaluateJs).also { dictation=it }
                input.start()
            }
        }
    }
    @JavascriptInterface fun edgeCompass(on: Boolean) { mainHandler.post { compass.enable(on) } }
    @JavascriptInterface fun edgePeople(): String = EdgePeople.list(context)
    @JavascriptInterface fun edgePerson(id: String, mode: String): Boolean = EdgePeople.action(context, id, mode)
    @JavascriptInterface fun pickEdgePerson() {
        mainHandler.post { KintoRequestActivity.open(context, KintoRequestActivity.PICK) }
    }

    @JavascriptInterface fun edgeReadText(): String = runCatching {
        val clip = context.getSystemService(android.content.ClipboardManager::class.java).primaryClip
        clip?.getItemAt(0)?.text?.toString().orEmpty()
    }.getOrDefault("")

    @JavascriptInterface fun edgeCopyText(text: String): Boolean = runCatching {
        context.getSystemService(android.content.ClipboardManager::class.java)
            .setPrimaryClip(android.content.ClipData.newPlainText("Kinto", text))
        true
    }.getOrDefault(false)

    @JavascriptInterface fun edgeRecentPackages(): String = runCatching {
        if (!isUsageAccessGranted()) return "[]"
        val now = System.currentTimeMillis()
        val stats = context.getSystemService(android.app.usage.UsageStatsManager::class.java)
        val pkgs = stats.queryAndAggregateUsageStats(now - 86400000L * 7, now).values
            .filter { it.lastTimeUsed > 0 && it.packageName != context.packageName }
            .sortedByDescending { it.lastTimeUsed }.take(40).map { it.packageName }
        JSONArray(pkgs).toString()
    }.getOrDefault("[]")

    @JavascriptInterface fun screenshotHelp() {
        mainHandler.post {
            android.widget.Toast.makeText(context, "Press Power and Volume down together for a screenshot.",
                android.widget.Toast.LENGTH_SHORT).show()
        }
    }

    @JavascriptInterface fun showLauncher() {
        openSystemIntent { Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK) }
    }

    @JavascriptInterface fun showLauncherSettings() {
        openSystemIntent {
            Intent(context, MainActivity::class.java).setAction(MainActivity.OPEN_SETTINGS)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
    }

    private var lastBrightnessPrompt = -5000L

    @JavascriptInterface
    fun setBrightness(value: Double): Boolean {
        if (!value.isFinite()) return false
        if (!Settings.System.canWrite(context)) {
            // A drag generates many samples. Open the permission page once.
            val now = android.os.SystemClock.elapsedRealtime()
            if (now - lastBrightnessPrompt >= 5000L) {
                lastBrightnessPrompt = now
                openManageWriteSettings()
            }
            return false
        }
        val resolver = context.contentResolver
        return runCatching {
            Settings.System.putInt(resolver, Settings.System.SCREEN_BRIGHTNESS_MODE,
                Settings.System.SCREEN_BRIGHTNESS_MODE_MANUAL) &&
            Settings.System.putInt(resolver, Settings.System.SCREEN_BRIGHTNESS,
                Math.round(value.coerceIn(0.0, 1.0) * 255).toInt().coerceIn(1, 255))
        }.getOrDefault(false)
    }

    @JavascriptInterface
    fun setVolume(value: Double): Boolean {
        if (!value.isFinite()) return false
        return runCatching {
            val audio = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
            val stream = AudioManager.STREAM_MUSIC
            if (audio.isVolumeFixed) return false
            val index = Math.round(value.coerceIn(0.0, 1.0) * audio.getStreamMaxVolume(stream))
            audio.setStreamVolume(stream, index.toInt(), 0)
            true
        }.getOrDefault(false)
    }

    @JavascriptInterface
    fun getMediaState(): String {
        val result = JSONObject()
        result.put("available", false)
        result.put("playing", false)
        try {
            val manager =
                context.getSystemService(Context.MEDIA_SESSION_SERVICE) as MediaSessionManager
            val listener = ComponentName(context, KintoNotificationListener::class.java)
            val controllers = manager.getActiveSessions(listener)
            val active = controllers.firstOrNull {
                it.playbackState?.state == PlaybackState.STATE_PLAYING
            } ?: controllers.firstOrNull()
            if (active != null) {
                result.put(
                    "playing",
                    active.playbackState?.state == PlaybackState.STATE_PLAYING
                )
                result.put(
                    "positionSec",
                    ((active.playbackState?.let { state ->
                        val elapsed = (android.os.SystemClock.elapsedRealtime() -
                            state.lastPositionUpdateTime).coerceAtLeast(0L)
                        if (state.position >= 0 && state.state == PlaybackState.STATE_PLAYING &&
                            state.lastPositionUpdateTime > 0)
                            state.position + (elapsed * state.playbackSpeed).toLong()
                        else state.position
                    } ?: 0L).coerceAtLeast(0L) / 1000L).toInt()
                )
                val metadata = active.metadata
                if (metadata != null) {
                    result.put("available", true)
                    result.put(
                        "title",
                        metadata.getString(MediaMetadata.METADATA_KEY_TITLE)
                            ?: metadata.getString(MediaMetadata.METADATA_KEY_DISPLAY_TITLE) ?: ""
                    )
                    result.put(
                        "artist",
                        metadata.getString(MediaMetadata.METADATA_KEY_ARTIST)
                            ?: metadata.getString(MediaMetadata.METADATA_KEY_ALBUM_ARTIST)
                            ?: ""
                    )
                    result.put(
                        "album",
                        metadata.getString(MediaMetadata.METADATA_KEY_ALBUM) ?: ""
                    )
                    result.put(
                        "durationSec",
                        (metadata.getLong(MediaMetadata.METADATA_KEY_DURATION) / 1000L).toInt()
                    )
                }
            }
        } catch (e: SecurityException) {
            // Notification access not granted yet, so media sessions are not
            // readable. React hides the media slot until a session is available.
            result.put("permissionRequired", true)
        } catch (e: Exception) {
            // Any other failure: report unavailable rather than crash the bridge.
        }
        return result.toString()
    }

    /**
     * Snapshot of the real device state so the web layer can show the
     * truth instead of its simulated defaults. Keys whose values cannot
     * be read are omitted; the web side only applies what is present.
     */
    @JavascriptInterface
    fun getSystemState(): String {
        val state = JSONObject()
        try {
            val brightness = Settings.System.getInt(
                context.contentResolver,
                Settings.System.SCREEN_BRIGHTNESS
            )
            // Zero on Arc means Android's minimum setting, not screen off.
            state.put("brightness", if (brightness <= 1) 0.0 else brightness.coerceAtMost(255) / 255.0)
        } catch (e: Exception) {
        }
        try {
            val audio = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
            val max = audio.getStreamMaxVolume(AudioManager.STREAM_MUSIC)
            if (max > 0) {
                state.put(
                    "volume",
                    audio.getStreamVolume(AudioManager.STREAM_MUSIC).toDouble() / max
                )
            }
        } catch (e: Exception) {
        }
        state.put("flashlightOn", torchOn)
        try {
            val notifications =
                context.getSystemService(Context.NOTIFICATION_SERVICE) as android.app.NotificationManager
            state.put(
                "dndEnabled",
                notifications.currentInterruptionFilter !=
                    android.app.NotificationManager.INTERRUPTION_FILTER_ALL
            )
        } catch (e: Exception) {
        }
        try {
            state.put(
                "autoRotateEnabled",
                Settings.System.getInt(
                    context.contentResolver,
                    Settings.System.ACCELEROMETER_ROTATION,
                    0
                ) == 1
            )
        } catch (e: Exception) {
        }
        try {
            @Suppress("DEPRECATION")
            val wifi = context.applicationContext
                .getSystemService(Context.WIFI_SERVICE) as android.net.wifi.WifiManager
            @Suppress("DEPRECATION")
            state.put("wifiEnabled", wifi.isWifiEnabled)
        } catch (e: Exception) {
        }
        try {
            @Suppress("DEPRECATION")
            state.put(
                "bluetoothEnabled",
                android.bluetooth.BluetoothAdapter.getDefaultAdapter()?.isEnabled == true
            )
        } catch (e: Exception) {
        }
        try {
            val mobileData = Settings.Global.getInt(context.contentResolver, "mobile_data", -1)
            if (mobileData >= 0) state.put("mobileDataEnabled", mobileData == 1)
        } catch (e: Exception) {
        }
        try {
            val nightMask = context.resources.configuration.uiMode and
                android.content.res.Configuration.UI_MODE_NIGHT_MASK
            state.put(
                "darkThemeEnabled",
                nightMask == android.content.res.Configuration.UI_MODE_NIGHT_YES
            )
        } catch (e: Exception) {
        }
        try {
            val power = context.getSystemService(Context.POWER_SERVICE) as android.os.PowerManager
            state.put("batterySaverEnabled", power.isPowerSaveMode)
        } catch (e: Exception) {
        }
        try {
            val battery = context.getSystemService(Context.BATTERY_SERVICE) as android.os.BatteryManager
            state.put(
                "batteryLevel",
                battery.getIntProperty(android.os.BatteryManager.BATTERY_PROPERTY_CAPACITY)
            )
            state.put("batteryCharging", battery.isCharging)
        } catch (e: Exception) {
        }
        return state.toString()
    }

    @JavascriptInterface
    fun setFlashlight(on: Boolean) {
        try {
            val cameraManager =
                context.getSystemService(Context.CAMERA_SERVICE) as android.hardware.camera2.CameraManager
            val cameraId = cameraManager.cameraIdList.firstOrNull { id ->
                cameraManager.getCameraCharacteristics(id)
                    .get(android.hardware.camera2.CameraCharacteristics.FLASH_INFO_AVAILABLE) == true
            } ?: return
            cameraManager.setTorchMode(cameraId, on)
            torchOn = on
        } catch (e: Exception) {
            // No flash unit, or the camera is busy — nothing to apply.
        }
    }

    /**
     * Returns false when the DND policy-access grant had to be opened
     * instead of applying the change.
     */
    @JavascriptInterface
    fun setDnd(on: Boolean): Boolean {
        val notifications =
            context.getSystemService(Context.NOTIFICATION_SERVICE) as android.app.NotificationManager
        if (!notifications.isNotificationPolicyAccessGranted) {
            openSystemIntent {
                Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            return false
        }
        notifications.setInterruptionFilter(
            if (on) {
                android.app.NotificationManager.INTERRUPTION_FILTER_PRIORITY
            } else {
                android.app.NotificationManager.INTERRUPTION_FILTER_ALL
            }
        )
        return true
    }

    /**
     * Returns false when the system-settings write grant had to be
     * opened instead of applying the change.
     */
    @JavascriptInterface
    fun setAutoRotate(on: Boolean): Boolean {
        if (!Settings.System.canWrite(context)) {
            openManageWriteSettings()
            return false
        }
        Settings.System.putInt(
            context.contentResolver,
            Settings.System.ACCELEROMETER_ROTATION,
            if (on) 1 else 0
        )
        return true
    }

    @JavascriptInterface
    fun mediaCommand(cmd: String) {
        val keyCode = when (cmd) {
            "play" -> android.view.KeyEvent.KEYCODE_MEDIA_PLAY
            "pause" -> android.view.KeyEvent.KEYCODE_MEDIA_PAUSE
            "next" -> android.view.KeyEvent.KEYCODE_MEDIA_NEXT
            "previous" -> android.view.KeyEvent.KEYCODE_MEDIA_PREVIOUS
            else -> android.view.KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE
        }
        try {
            val audio = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
            audio.dispatchMediaKeyEvent(
                android.view.KeyEvent(android.view.KeyEvent.ACTION_DOWN, keyCode)
            )
            audio.dispatchMediaKeyEvent(
                android.view.KeyEvent(android.view.KeyEvent.ACTION_UP, keyCode)
            )
        } catch (e: Exception) {
            // No media route available.
        }
    }

    @JavascriptInterface
    fun lockScreen(): Boolean {
        if (ArcLockService.lock()) return true
        mainHandler.post {
            val message = if (ArcLockService.available) "Android could not lock the screen."
                else "To lock from Arc, enable Arc Lock in Accessibility → Installed apps. It only locks the screen."
            android.widget.Toast.makeText(context, message, android.widget.Toast.LENGTH_LONG).show()
            if (!ArcLockService.available) openGrant("arc-lock")
        }
        return false
    }

    /**
     * Opens the genuine system panel/settings page for the controls
     * Android does not let an app toggle directly.
     */
    @JavascriptInterface
    fun openPanel(kind: String) {
        val intent = when (kind) {
            "internet" -> Intent(Settings.Panel.ACTION_INTERNET_CONNECTIVITY)
            "bluetooth" -> Intent(Settings.ACTION_BLUETOOTH_SETTINGS)
            "dark-theme" -> Intent("android.settings.DARK_THEME_SETTINGS")
            "battery-saver" -> Intent(Settings.ACTION_BATTERY_SAVER_SETTINGS)
            else -> Intent(Settings.ACTION_SETTINGS)
        }.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        openSystemIntent { intent }
    }

    @JavascriptInterface
    fun closeBackgroundApps(): Boolean {
        return try {
            val activityManager =
                context.getSystemService(Context.ACTIVITY_SERVICE) as android.app.ActivityManager
            val ownPackage = context.packageName
            for (app in context.packageManager.getInstalledApplications(0)) {
                if (app.packageName != ownPackage) {
                    activityManager.killBackgroundProcesses(app.packageName)
                }
            }
            true
        } catch (e: Exception) {
            false
        }
    }

    // ------------------------------------------------------------------
    // On-device AI (Gemini Nano via ML Kit GenAI / AICore)
    // ------------------------------------------------------------------

    @JavascriptInterface fun readRoutine(): String = RoutineMemory.read(context)
    private fun unlocked() = !context.getSystemService(android.app.KeyguardManager::class.java).isDeviceLocked

    @JavascriptInterface fun openAlertLink(id:String, revision:Long, index:Int):Boolean =
        isNotificationAccessGranted() && unlocked() && KintoNotificationListener.openLink(id,context,revision,index)

    @JavascriptInterface fun sendAlertReply(id:String, revision:Long, text:String):Boolean =
        isNotificationAccessGranted() && unlocked() && KintoNotificationListener.reply(id,revision,context,text)

    @Volatile private var testQueued = false
    @JavascriptInterface fun shieldTestStatus():String =
        if (testQueued) """{"stage":"starting","message":"Starting test…"}""" else ShieldTest.status
    @JavascriptInterface fun startShieldTest():Boolean {
        val host = activity ?: return false
        if (!unlocked()) return false
        testQueued = true
        val queued = mainHandler.post {
            try {
                if (!host.isDestroyed && !host.isFinishing) ShieldTest.start(host)
            } finally { testQueued = false }
        }
        if (!queued) testQueued = false
        return queued
    }

    @JavascriptInterface fun shadeHistory():String = NativeShield.history(context)

    @JavascriptInterface fun drawerSearchAction(kind:String):Boolean = runCatching {
        val intent = when (kind) {
            "wifi" -> Intent(Settings.ACTION_WIFI_SETTINGS)
            "bluetooth" -> Intent(Settings.ACTION_BLUETOOTH_SETTINGS)
            else -> return false
        }
        context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        true
    }.getOrDefault(false)

    @JavascriptInterface fun appShortcuts(pkg:String):String = runCatching {
        val launcher = context.getSystemService(android.content.pm.LauncherApps::class.java)
        if (!unlocked() || !launcher.hasShortcutHostPermission()) return "[]"
        val query = android.content.pm.LauncherApps.ShortcutQuery().setPackage(pkg)
            .setQueryFlags(android.content.pm.LauncherApps.ShortcutQuery.FLAG_MATCH_DYNAMIC or
                android.content.pm.LauncherApps.ShortcutQuery.FLAG_MATCH_MANIFEST)
        val result = JSONArray()
        launcher.getShortcuts(query,android.os.Process.myUserHandle()).orEmpty()
            .filter { it.isEnabled && !it.shortLabel.isNullOrBlank() }.sortedBy { it.rank }.take(5)
            .forEach { result.put(JSONObject().put("id",it.id).put("label",it.shortLabel.toString())) }
        result.toString()
    }.getOrDefault("[]")

    @JavascriptInterface fun launchShortcut(pkg:String, id:String):Boolean = runCatching {
        if (!unlocked()) return false
        val launcher = context.getSystemService(android.content.pm.LauncherApps::class.java)
        launcher.startShortcut(pkg,id,null,null,android.os.Process.myUserHandle())
        true
    }.getOrDefault(false)

    @JavascriptInterface fun writeRoutine(json: String) = RoutineMemory.save(context, json)

    @JavascriptInterface fun checkModel() {
        KintoAiEngine.checkAsync { state ->
            evaluateJs("window.dispatchEvent(new CustomEvent('kinsys-ai-status',{detail:'$state'}))")
        }
    }

    /** JSON: { status: available|downloadable|downloading|unavailable, downloading: bool } */
    @JavascriptInterface
    fun getAiStatus(): String {
        val result = JSONObject()
        val status = try {
            kotlinx.coroutines.runBlocking { KintoAiEngine.status() }
        } catch (e: Exception) {
            "unavailable"
        }
        result.put("status", status)
        result.put("downloading", KintoAiEngine.downloadInFlight)
        return result.toString()
    }

    /** Starts the one-time on-device model download (no-op if already running). */
    @JavascriptInterface
    fun aiDownload() {
        KintoAiEngine.startDownload { }
    }

    /**
     * Async generation: returns immediately and delivers the result by
     * calling window.__kintoAiResolve(requestId, payloadJson) in the page,
     * so the web UI never blocks on the model.
     */
    @JavascriptInterface
    fun aiGenerate(requestId: String, prompt: String) {
        KintoAiEngine.generateAsync(prompt) { outcome ->
            val payload = JSONObject()
            outcome.fold(
                onSuccess = { text ->
                    payload.put("ok", true)
                    payload.put("text", text)
                },
                onFailure = { error ->
                    payload.put("ok", false)
                    payload.put("error", error.message ?: "On-device AI failed.")
                }
            )
            val js = "window.__kintoAiResolve && window.__kintoAiResolve(" +
                JSONObject.quote(requestId) + ", " + JSONObject.quote(payload.toString()) + ")"
            evaluateJs(js)
        }
    }

    // ------------------------------------------------------------------
    // Launcher role + permission grants (onboarding)
    // ------------------------------------------------------------------

    @JavascriptInterface
    fun isDefaultHome(): Boolean {
        return try {
            val intent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)
            val resolved = context.packageManager.resolveActivity(
                intent,
                android.content.pm.PackageManager.MATCH_DEFAULT_ONLY
            )
            resolved?.activityInfo?.packageName == context.packageName
        } catch (e: Exception) {
            false
        }
    }

    /** Report installation and Home role separately. An installed sibling is
     * not proof that it holds overlay permission or has a running service. */
    @JavascriptInterface
    fun getArcSetup(): String {
        val pm = context.packageManager
        val own = context.packageName
        val home = runCatching {
            pm.resolveActivity(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME),
                android.content.pm.PackageManager.MATCH_DEFAULT_ONLY)?.activityInfo?.packageName
        }.getOrNull()
        val others = JSONArray()
        for (id in listOf("com.kintolauncher.kinsys.arc", "com.kintolauncher.kinsys.preview",
                "com.kintolauncher.kinsys.test", "com.kintolauncher")) {
            if (id == own) continue
            val app = runCatching { pm.getApplicationInfo(id, 0) }.getOrNull() ?: continue
            if (app.enabled) others.put(app.loadLabel(pm).toString())
        }
        val homeName = if (home == null || home == "android") null else runCatching {
            pm.getApplicationInfo(home, 0).loadLabel(pm).toString()
        }.getOrNull()
        return JSONObject()
            .put("current", context.applicationInfo.loadLabel(pm).toString())
            .put("home", homeName.orEmpty())
            .put("isHome", home == own)
            .put("overlay", Settings.canDrawOverlays(context))
            .put("others", others).toString()
    }

    /** Asks Android to make Kinto the default home app (system dialog). */
    @JavascriptInterface
    fun requestDefaultHome() {
        mainHandler.post {
            try {
                var launched = false
                if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.Q) {
                    val roleManager =
                        context.getSystemService(Context.ROLE_SERVICE) as? android.app.role.RoleManager
                    if (roleManager != null &&
                        roleManager.isRoleAvailable(android.app.role.RoleManager.ROLE_HOME) &&
                        !roleManager.isRoleHeld(android.app.role.RoleManager.ROLE_HOME)
                    ) {
                        val intent =
                            roleManager.createRequestRoleIntent(android.app.role.RoleManager.ROLE_HOME)
                        val act = activity
                        if (act != null) {
                            // startActivityForResult: several OEM builds
                            // silently drop the role dialog otherwise.
                            act.startActivityForResult(intent, REQUEST_CODE_HOME_ROLE)
                        } else {
                            context.startActivity(
                                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                            )
                        }
                        launched = true
                    }
                }
                if (!launched) {
                    context.startActivity(
                        Intent(Settings.ACTION_HOME_SETTINGS)
                            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    )
                }
            } catch (e: Exception) {
                try {
                    context.startActivity(
                        Intent(Settings.ACTION_HOME_SETTINGS)
                            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    )
                } catch (ignored: Exception) {
                }
            }
        }
    }

    /** JSON snapshot of every grant onboarding cares about. */
    @JavascriptInterface
    fun getGrantStatus(): String {
        val result = JSONObject()
        result.put("writeSettings", Settings.System.canWrite(context))
        try {
            val notifications =
                context.getSystemService(Context.NOTIFICATION_SERVICE) as android.app.NotificationManager
            result.put("dndAccess", notifications.isNotificationPolicyAccessGranted)
        } catch (e: Exception) {
            result.put("dndAccess", false)
        }
        result.put("notificationAccess", isNotificationAccessGranted())
        result.put("listenerConnected", KintoNotificationListener.connected)
        result.put("usageAccess", isUsageAccessGranted())
        try {
            val policy =
                context.getSystemService(Context.DEVICE_POLICY_SERVICE) as android.app.admin.DevicePolicyManager
            result.put(
                "deviceAdmin",
                policy.isAdminActive(ComponentName(context, KintoDeviceAdminReceiver::class.java))
            )
        } catch (e: Exception) {
            result.put("deviceAdmin", false)
        }
        result.put("arcLock", ArcLockService.available)
        result.put("defaultHome", isDefaultHome())
        result.put("overlay", Settings.canDrawOverlays(context))
        result.put(
            "audioCapture",
            context.checkSelfPermission(android.Manifest.permission.RECORD_AUDIO) ==
                android.content.pm.PackageManager.PERMISSION_GRANTED
        )
        result.put(
            "location",
            context.checkSelfPermission(android.Manifest.permission.ACCESS_COARSE_LOCATION) ==
                android.content.pm.PackageManager.PERMISSION_GRANTED
        )
        return result.toString()
    }

    /** Opens the system screen for one grant: write-settings | dnd | notifications | usage | arc-lock | home. */
    @JavascriptInterface
    fun openGrant(kind: String) {
        when (kind) {
            "overlay-list" -> openSystemIntent {
                Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            "overlay" -> openSystemIntent {
                Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION)
                    .setData(Uri.parse("package:" + context.packageName))
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            "audio" -> requestRuntimePermission(android.Manifest.permission.RECORD_AUDIO)
            "location" -> requestRuntimePermission(
                android.Manifest.permission.ACCESS_COARSE_LOCATION
            )
            "home" -> requestDefaultHome()
            "write-settings" -> openManageWriteSettings()
            "dnd" -> openSystemIntent {
                Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            "notifications" -> openNotificationAccessSettings()
            "usage" -> openSystemIntent {
                Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            "arc-lock" -> openSystemIntent {
                Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            "security" -> openSystemIntent {
                Intent(Settings.ACTION_SECURITY_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
        }
    }

    /**
     * Opens Kinto's own notification-access page directly (Android 11+),
     * so there is no list to hunt through; falls back to the full list
     * on builds that do not support the detail screen.
     */
    private fun openNotificationAccessSettings() {
        mainHandler.post {
            val detailIntent = Intent("android.settings.NOTIFICATION_LISTENER_DETAIL_SETTINGS")
                .putExtra(
                    "android.provider.extra.NOTIFICATION_LISTENER_COMPONENT_NAME",
                    ComponentName(context, KintoNotificationListener::class.java)
                        .flattenToString()
                )
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            try {
                context.startActivity(detailIntent)
            } catch (e: Exception) {
                try {
                    context.startActivity(
                        Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)
                            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    )
                } catch (ignored: Exception) {
                }
            }
        }
    }

    private fun isNotificationAccessGranted(): Boolean {
        return try {
            val enabled = Settings.Secure.getString(
                context.contentResolver,
                "enabled_notification_listeners"
            ) ?: return false
            enabled.split(":").any { entry ->
                ComponentName.unflattenFromString(entry)?.packageName == context.packageName
            }
        } catch (e: Exception) {
            false
        }
    }

    private fun isUsageAccessGranted(): Boolean {
        return try {
            val appOps =
                context.getSystemService(Context.APP_OPS_SERVICE) as android.app.AppOpsManager
            val mode = appOps.unsafeCheckOpNoThrow(
                android.app.AppOpsManager.OPSTR_GET_USAGE_STATS,
                android.os.Process.myUid(),
                context.packageName
            )
            mode == android.app.AppOpsManager.MODE_ALLOWED
        } catch (e: Exception) {
            false
        }
    }

    init {
        if (context is MainActivity || context is KintoArcOverlayService) KintoNotificationListener.observe(this)
    }

    internal fun notificationsChanged() {
        evaluateJs("window.dispatchEvent(new Event('kinsys-notifications'))")
    }

    // The code stays out of the clipboard preview, toast and history log.
    @JavascriptInterface fun copySmartCode(id: String, revision: Long, code: String): Boolean {
        if (!code.matches(Regex("[0-9]{4,8}")) || !isNotificationAccessGranted() ||
            !KintoNotificationListener.current(id, revision)) return false
        return runCatching {
            val clip = android.content.ClipData.newPlainText("Kinto", code)
            clip.description.extras = android.os.PersistableBundle().apply {
                putBoolean("android.content.extra.IS_SENSITIVE", true)
            }
            context.getSystemService(android.content.ClipboardManager::class.java).setPrimaryClip(clip)
            mainHandler.post { android.widget.Toast.makeText(context, "Code copied", android.widget.Toast.LENGTH_SHORT).show() }
            true
        }.getOrDefault(false)
    }

    @JavascriptInterface fun openSmartNotification(id: String, revision: Long): Boolean =
        isNotificationAccessGranted() && KintoNotificationListener.openIntent(id, context, revision)

    @JavascriptInterface fun refreshNotifications() {
        if (isNotificationAccessGranted()) KintoNotificationListener.refresh()
    }

    @JavascriptInterface fun updateBrief(id: String, revision: Long, value: String) =
        KintoNotificationListener.updateBrief(id, revision, value)

    /** JSON array of recent notifications captured by the listener. */
    @JavascriptInterface
    fun getRecentNotifications(): String =
        if (isNotificationAccessGranted() && KintoNotificationListener.connected)
            KintoNotificationListener.recentAsJson() else "[]"

    /**
     * Opens the exact conversation/event a captured notification came
     * from, via its retained PendingIntent. False when it is gone —
     * the web layer can display the alert in the Brief.
     */
    @JavascriptInterface
    fun openNotification(id: String): Boolean =
        KintoNotificationListener.openIntent(id, context)

    /**
     * Last-known coarse location for the weather lookup, as
     * { lat, lon }; {} when no fix is available or permission is missing.
     */
    @JavascriptInterface
    fun getCoarseLocation(): String {
        val result = JSONObject()
        try {
            if (context.checkSelfPermission(
                    android.Manifest.permission.ACCESS_COARSE_LOCATION
                ) == android.content.pm.PackageManager.PERMISSION_GRANTED
            ) {
                val manager =
                    context.getSystemService(Context.LOCATION_SERVICE) as android.location.LocationManager
                val location =
                    try {
                        manager.getLastKnownLocation(android.location.LocationManager.NETWORK_PROVIDER)
                    } catch (e: Exception) {
                        null
                    } ?: try {
                        manager.getLastKnownLocation(android.location.LocationManager.GPS_PROVIDER)
                    } catch (e: Exception) {
                        null
                    } ?: try {
                        manager.getLastKnownLocation(android.location.LocationManager.PASSIVE_PROVIDER)
                    } catch (e: Exception) {
                        null
                    }
                if (location != null) {
                    result.put("lat", location.latitude)
                    result.put("lon", location.longitude)
                }
            }
        } catch (e: Exception) {
            // No location available — weather stays absent, honestly.
        }
        return result.toString()
    }

    // ------------------------------------------------------------------
    // Shizuku (real detection + privileged toggles)
    // ------------------------------------------------------------------

    /** JSON: { installed, binderAlive, permissionGranted, ready } */
    @JavascriptInterface
    fun getShizukuStatus(): String {
        KintoShizuku.attach()
        return KintoShizuku.statusJson(context)
    }

    @JavascriptInterface
    fun requestShizukuPermission() {
        KintoShizuku.attach()
        KintoShizuku.requestPermission()
    }

    /** Opens the Shizuku app (or its store listing when absent). */
    @JavascriptInterface
    fun openShizukuApp(): Boolean = KintoShizuku.openApp(context)

    /** Silently sets a privileged toggle through Shizuku. */
    @JavascriptInterface
    fun shizukuSetToggle(actionId: String, on: Boolean): Boolean =
        KintoShizuku.setToggle(actionId, on)

    // ------------------------------------------------------------------
    // Audio capture (visualizer) + Arc overlay
    // ------------------------------------------------------------------

    @JavascriptInterface
    fun setAudioCaptureEnabled(on: Boolean) {
        KintoAudioCapture.setEnabled(context, on, evaluateJs)
    }

    /** Shows the always-on-top Arc handle (no-op without the grant). */
    @JavascriptInterface
    fun startArcOverlay() {
        KintoArcOverlayService.start(context)
    }

    /**
     * Stores the user's REAL edge-tab settings (Edge & Feel + theme
     * accent) for the native overlay tab. The service listens for the
     * preference change and redraws the tab from them.
     */
    @JavascriptInterface
    fun setArcHandleConfig(json: String) {
        try {
            val o = JSONObject(json)
            fun packages(key: String): Set<String> {
                val array = o.optJSONArray(key) ?: return emptySet()
                return (0 until array.length()).mapNotNull { array.optString(it).takeIf(String::isNotBlank) }.toSet()
            }
            KintoArcOverlayService.handlePrefs(context).edit()
                .putBoolean("arcEnabled", o.optBoolean("arcEnabled", true))
                .putBoolean("panelEnabled", o.optBoolean("panelEnabled", false))
                .putString("panelSide", if (o.optString("panelSide") == "right") "right" else "left")
                .putBoolean("hideGames", o.optBoolean("hideGames", true))
                .putBoolean("hideMedia", o.optBoolean("hideMedia", false))
                .putStringSet("gamePackages", packages("gamePackages"))
                .putStringSet("excludedPackages", packages("excludedPackages"))
                .putString(KintoArcOverlayService.KEY_SIDE, o.optString("side", "right"))
                .putInt(KintoArcOverlayService.KEY_LENGTH, o.optInt("lengthPx", 120))
                .putInt(KintoArcOverlayService.KEY_THICKNESS, o.optInt("thicknessPx", 6))
                .putInt(KintoArcOverlayService.KEY_VERTICAL, o.optInt("verticalPct", 60))
                .putInt(KintoArcOverlayService.KEY_OPACITY, o.optInt("opacityPct", 82))
                .putString(KintoArcOverlayService.KEY_ACCENT, o.optString("accent", "#A78BFA"))
                .apply()
        } catch (e: Exception) {
            // Malformed config — the tab keeps its last settings.
        }
    }

    @JavascriptInterface fun focusArcMenu() {
        val service = context as? KintoArcOverlayService ?: return
        mainHandler.post { service.focusMenu() }
    }

    /** Collapses the expanded Arc overlay back to its handle. */
    @JavascriptInterface
    fun closeArcOverlay() {
        val service = context as? KintoArcOverlayService ?: return
        mainHandler.post { service.collapse() }
    }

    private fun requestRuntimePermission(permission: String) {
        val act = activity ?: return
        mainHandler.post {
            if (!act.isFinishing && !act.isDestroyed) {
                act.requestPermissions(arrayOf(permission), REQUEST_CODE_RUNTIME)
            }
        }
    }

    private fun openManageWriteSettings() {
        openSystemIntent {
            Intent(Settings.ACTION_MANAGE_WRITE_SETTINGS)
                .setData(Uri.parse("package:" + context.packageName))
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
    }

    private fun openSystemIntent(build: () -> Intent) {
        mainHandler.post {
            try {
                context.startActivity(build())
            } catch (e: Exception) {
                // Settings surface unavailable on this device.
            }
        }
    }

    private companion object {
        const val REQUEST_CODE_HOME_ROLE = 4211
        const val REQUEST_CODE_RUNTIME = 4212

        @Volatile
        var torchOn: Boolean = false
    }
}
