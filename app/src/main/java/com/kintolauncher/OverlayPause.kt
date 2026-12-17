package com.kintolauncher

import android.app.AppOpsManager
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.pm.ApplicationInfo
import android.os.Handler
import android.os.HandlerThread
import android.os.Looper
import android.os.Process

/** Only the last foreground package is kept in memory. Never inspect window contents. */
internal class OverlayPause(private val context: Context, private val changed: () -> Unit) {
    private val prefs = KintoArcOverlayService.handlePrefs(context)
    private val main = Handler(Looper.getMainLooper())
    private val thread = HandlerThread("KintoForeground", Process.THREAD_PRIORITY_BACKGROUND).apply { start() }
    private val worker = Handler(thread.looper)
    private val usage = context.getSystemService(UsageStatsManager::class.java)
    private val ops = context.getSystemService(AppOpsManager::class.java)
    private var running = false
    @Volatile private var generation = 0
    private var foreground: String? = null
    private var lastLaunch = 0L
    private var knownApp: String? = null
    private var info: ApplicationInfo? = null

    fun paused(): Boolean {
        val pkg = foreground ?: return false
        if (pkg == context.packageName) return false
        if (prefs.getStringSet("excludedPackages", emptySet())?.contains(pkg) == true) return true
        if (prefs.getBoolean("hideGames", true) && prefs.getStringSet("gamePackages", emptySet())?.contains(pkg) == true) return true
        if (pkg != knownApp) {
            knownApp = pkg
            info = runCatching { context.packageManager.getApplicationInfo(pkg, 0) }.getOrNull()
        }
        val app = info ?: return false
        @Suppress("DEPRECATION")
        val game = app.category == ApplicationInfo.CATEGORY_GAME || app.flags and ApplicationInfo.FLAG_IS_GAME != 0
        return (prefs.getBoolean("hideGames", true) && game) ||
            (prefs.getBoolean("hideMedia", false) && app.category == ApplicationInfo.CATEGORY_VIDEO)
    }

    fun launched(pkg: String, at: Long) {
        lastLaunch = at
        foreground = pkg
        changed()
    }

    fun home() {
        foreground = null
        lastLaunch = 0
    }

    fun observe(active: Boolean) {
        val needed = active && (prefs.getBoolean("hideGames", true) || prefs.getBoolean("hideMedia", false) ||
            !prefs.getStringSet("excludedPackages", emptySet()).isNullOrEmpty())
        if (needed == running) return
        running = needed
        val token = ++generation
        worker.removeCallbacksAndMessages(null)
        if (!needed) return
        var since = System.currentTimeMillis() - 60_000L
        val poll = object : Runnable {
            override fun run() {
                if (token != generation) return
                val now = System.currentTimeMillis()
                val allowed = runCatching {
                    ops.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(),
                        context.packageName) == AppOpsManager.MODE_ALLOWED
                }.getOrDefault(false)
                if (allowed) runCatching {
                    val stream = usage.queryEvents(since.coerceIn(now - 60_000L, now), now + 1) ?: return@runCatching
                    since = now - 1500 // overlap for late events
                    val (pkg, time) = latestApp(stream) ?: return@runCatching
                    main.post {
                        if (token != generation || time < lastLaunch) return@post
                        lastLaunch = time
                        if (foreground != pkg) {
                            foreground = pkg
                            changed()
                        }
                    }
                }
                if (token == generation) worker.postDelayed(this, if (allowed) 650L else 5000L)
            }
        }
        worker.post(poll)
    }

    companion object {
        fun latestApp(stream: UsageEvents): Pair<String, Long>? {
            val event = UsageEvents.Event()
            var pkg: String? = null
            var time = 0L
            while (stream.hasNextEvent()) {
                stream.getNextEvent(event)
                if (event.eventType == UsageEvents.Event.ACTIVITY_RESUMED && event.timeStamp >= time &&
                    event.packageName != null && event.packageName != "com.android.systemui" && event.packageName != "android") {
                    pkg = event.packageName
                    time = event.timeStamp
                }
            }
            return pkg?.let { it to time }
        }
    }

    fun close() {
        generation++
        worker.removeCallbacksAndMessages(null)
        main.removeCallbacksAndMessages(null)
        thread.quitSafely()
    }
}
