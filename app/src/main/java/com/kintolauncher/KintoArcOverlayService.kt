package com.kintolauncher

import android.app.AppOpsManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.content.res.Configuration
import android.graphics.PixelFormat
import android.graphics.Rect
import android.net.Uri
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.provider.Settings
import android.view.Gravity
import android.view.MotionEvent
import android.view.WindowManager
import android.view.WindowManager.LayoutParams
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebView

/** Android owns the windows and touch stream. Both the handle and fan
 * are the same bundled React components used on the launcher. */
class KintoArcOverlayService : Service() {
    private val wm by lazy { getSystemService(WindowManager::class.java) }
    private val ops by lazy { getSystemService(AppOpsManager::class.java) }
    private val main = Handler(Looper.getMainLooper())
    private val handles = mutableMapOf<String, WebView>()
    private var fan: WebView? = null
    private var pageReady = false
    private var expanded = false
    private var panelPending = false
    private var bridge: KintoNativeBridge? = null
    private var drag: Drag? = null
    private var generation = 0
    private val density get() = resources.displayMetrics.density
    // A screen-off can suspend WebView before it can deliver animationend.
    // Never resume an in-flight gesture or stale overlay over the unlock screen.
    private lateinit var pause: OverlayPause
    private var asleep = false
    private val screenOff = object : android.content.BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            asleep = intent.action == Intent.ACTION_SCREEN_OFF
            syncHandles()
        }
    }
    private val packageChanges = object : android.content.BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            fan?.evaluateJavascript("window.dispatchEvent(new Event('kinsys-packages'))", null)
        }
    }
    private val refresh = Runnable { syncHandles() }
    private val prefsListener = SharedPreferences.OnSharedPreferenceChangeListener { _, _ ->
        main.removeCallbacks(refresh)
        main.post(refresh)
    }
    private val permissionListener = AppOpsManager.OnOpChangedListener { _, pkg ->
        if (pkg == packageName) main.post {
            if (!Settings.canDrawOverlays(this)) stopSelf()
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        if (!Settings.canDrawOverlays(this)) {
            stopSelf()
            return
        }
        val channel = NotificationChannel("arc_handle", "Kinto edge controls",
            NotificationManager.IMPORTANCE_LOW)
        getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
        val manage = Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:$packageName"))
        val notification = Notification.Builder(this, channel.id)
            .setSmallIcon(R.drawable.ic_launcher_foreground)
            .setContentTitle("${applicationInfo.loadLabel(packageManager)} over other apps")
            .setContentText("Tap to manage the edge handle permission.")
            .setContentIntent(PendingIntent.getActivity(this, 0, manage, PendingIntent.FLAG_IMMUTABLE))
            .setOngoing(true)
            .setShowWhen(false)
            .build()
        startForeground(147, notification)
        pause = OverlayPause(this) { syncHandles() }
        instance = this
        androidx.core.content.ContextCompat.registerReceiver(this, screenOff,
            android.content.IntentFilter(Intent.ACTION_SCREEN_OFF).apply {
                addAction(Intent.ACTION_USER_PRESENT)
                addAction(Intent.ACTION_SCREEN_ON)
            },
            androidx.core.content.ContextCompat.RECEIVER_NOT_EXPORTED)
        androidx.core.content.ContextCompat.registerReceiver(this, packageChanges,
            android.content.IntentFilter().apply {
                addAction(Intent.ACTION_PACKAGE_ADDED)
                addAction(Intent.ACTION_PACKAGE_REMOVED)
                addAction(Intent.ACTION_PACKAGE_CHANGED)
                addDataScheme("package")
            }, androidx.core.content.ContextCompat.RECEIVER_NOT_EXPORTED)
        KintoShizuku.attach()
        ops.startWatchingMode(AppOpsManager.OPSTR_SYSTEM_ALERT_WINDOW, packageName, permissionListener)
        handlePrefs(this).registerOnSharedPreferenceChangeListener(prefsListener)
        syncHandles()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int =
        if (instance === this) START_STICKY else START_NOT_STICKY

    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        // Fold/unfold and rotation change the bounds of both windows.
        if (expanded) discardFan()
        syncHandles()
    }

    override fun onDestroy() {
        if (instance === this) {
            pause.close()
            unregisterReceiver(screenOff)
            unregisterReceiver(packageChanges)
            instance = null
        }
        ops.stopWatchingMode(permissionListener)
        handlePrefs(this).unregisterOnSharedPreferenceChangeListener(prefsListener)
        main.removeCallbacksAndMessages(null)
        discardFan()
        handles.values.forEach { dispose(it) }
        handles.clear()
        super.onDestroy()
    }

    private fun detach(web: WebView) {
        if (web.parent != null) runCatching { wm.removeViewImmediate(web) }
    }

    private fun dispose(web: WebView) {
        detach(web)
        web.destroy()
    }

    private fun handleParams(side: String): LayoutParams {
        val prefs = handlePrefs(this)
        val panel = side.startsWith("panel-")
        val length = if (panel) 44 else prefs.getInt(KEY_LENGTH, 120).coerceIn(36, 220)
        val arcY = prefs.getInt(KEY_VERTICAL, 60).coerceIn(18, 84)
        val vertical = if (panel) panelY(arcY) else arcY
        val screenH = resources.displayMetrics.heightPixels
        val h = ((length + 28) * density).toInt()
        return LayoutParams(((if (panel) 26 else 44) * density).toInt(), h, LayoutParams.TYPE_APPLICATION_OVERLAY,
            LayoutParams.FLAG_NOT_FOCUSABLE, PixelFormat.TRANSLUCENT).apply {
            gravity = (if (side.endsWith("left")) Gravity.LEFT else Gravity.RIGHT) or Gravity.TOP
            y = (screenH * vertical / 100 - h / 2).coerceIn(0, (screenH - h).coerceAtLeast(0))
        }
    }

    private fun syncHandles() {
        if (instance !== this) return
        if (!Settings.canDrawOverlays(this)) {
            stopSelf()
            return
        }
        val prefs = handlePrefs(this)
        val arc = prefs.getBoolean("arcEnabled", true)
        val panel = prefs.getBoolean("panelEnabled", false)
        val active = !launcherForeground && !requestVisible && !asleep && (arc || panel)
        pause.observe(active)
        if (!active || pause.paused()) {
            if (expanded) discardFan()
            drag = null
            handles.values.forEach { detach(it) }
            return
        }
        if (expanded) return
        val arcSides = when (prefs.getString(KEY_SIDE, "right")) {
            "both" -> listOf("left", "right")
            "left" -> listOf("left")
            else -> listOf("right")
        }
        val sides = if (arc) arcSides.toMutableList() else mutableListOf()
        if (panel) sides.add("panel-" + prefs.getString("panelSide", "left"))
        for (side in handles.keys - sides.toSet()) handles.remove(side)?.let { dispose(it) }
        for (side in sides) {
            val web = handles.getOrPut(side) { createSurface(side) }
            web.alpha = 1f
            if (web.parent == null) {
                web.evaluateJavascript("window.dispatchEvent(new Event('kinsys-arc-sync'))", null)
            }
            try {
                if (web.parent == null) wm.addView(web, handleParams(side))
                else wm.updateViewLayout(web, handleParams(side))
            } catch (e: RuntimeException) {
                android.util.Log.w("Arc", "Cannot attach edge handle", e)
                stopSelf()
                return
            }
        }
        // Load offscreen so an initial swipe does not have to wait for Vite.
        if (fan == null) fan = createSurface(null)
        else if (pageReady) fan?.evaluateJavascript("window.dispatchEvent(new Event('kinsys-arc-sync'))", null)
    }

    private fun createSurface(side: String?): WebView {
        val web = WebView(applicationContext)
        web.setBackgroundColor(0x00000000)
        web.configureLauncher()
        if (side == null) {
            web.addJavascriptInterface(KintoNativeBridge(this) { js ->
                main.post { if (fan === web) web.evaluateJavascript(js, null) }
            }.also { bridge = it }, "KintoNative")
            web.setOnKeyListener { _, key, event ->
                if (key != android.view.KeyEvent.KEYCODE_BACK) false
                else {
                    if (event.action == android.view.KeyEvent.ACTION_UP)
                        web.evaluateJavascript("window.dispatchEvent(new Event('kinsys-back',{cancelable:true}))", null)
                    true
                }
            }
        } else {
            web.addOnLayoutChangeListener { v, _, _, _, _, _, _, _, _ ->
                val half = minOf(v.height / 2, (100 * density).toInt())
                v.systemGestureExclusionRects = listOf(
                    Rect(0, v.height / 2 - half, v.width, v.height / 2 + half))
            }
            web.setOnTouchListener { _, event -> handleTouch(side, event); true }
        }
        web.webViewClient = object : LauncherPage(applicationContext) {
            override fun onPageFinished(view: WebView, url: String) {
                if (fan === view) {
                    pageReady = true
                    beginWhenReady()
                }
            }

            override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                if (view === fan) discardFan()
                else if (side != null && handles[side] === view) {
                    handles.remove(side)
                    dispose(view)
                    if (drag?.side == side) discardFan()
                }
                main.post(refresh)
                return true
            }
        }
        val surface = if (side == null) "arc" else "handle&edge=$side"
        web.loadUrl("https://appassets.androidplatform.net/assets/www/index.html?surface=$surface")
        return web
    }

    private class Drag(val side: String, val startX: Float, val startY: Float) {
        var x = startX
        var y = startY
        var sent = false
        var tap = true
    }

    // The narrow tab stays attached and owns the pointer until UP/CANCEL.
    // Removing it as soon as the fan opens would cancel the Android gesture.
    private fun handleTouch(side: String, event: MotionEvent) {
        if (event.actionMasked == MotionEvent.ACTION_DOWN) {
            if (!expanded && drag == null) {
                if (fan == null) fan = createSurface(null)
                drag = Drag(side, event.rawX, event.rawY)
            }
            return
        }
        val d = drag ?: return
        if (d.side != side) return
        d.x = event.rawX
        d.y = event.rawY
        if (kotlin.math.abs(d.x - d.startX) >= 8 * density ||
            kotlin.math.abs(d.y - d.startY) >= 8 * density ||
            event.eventTime - event.downTime > android.view.ViewConfiguration.getTapTimeout() + 180) d.tap = false
        if (side.startsWith("panel-")) {
            when (event.actionMasked) {
                MotionEvent.ACTION_UP -> {
                    drag = null
                    val inward = (d.x - d.startX) * if (side.endsWith("left")) 1 else -1
                    if (d.tap || (inward >= 12 * density && inward > kotlin.math.abs(d.y - d.startY) * .55f))
                        expand(panel = true)
                }
                MotionEvent.ACTION_CANCEL, MotionEvent.ACTION_POINTER_DOWN -> drag = null
            }
            return
        }
        when (event.actionMasked) {
            MotionEvent.ACTION_MOVE -> {
                val inward = if (side == "left") d.x - d.startX else d.startX - d.x
                // Same threshold and direction as evaluateEdgeInwardSwipe.
                if (!expanded && inward >= 18 * density && inward >= kotlin.math.abs(d.y - d.startY) * .55f) {
                    expand()
                } else if (d.sent) sendPoint(d, "move")
            }
            MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL, MotionEvent.ACTION_POINTER_DOWN -> {
                drag = null
                if (d.sent) sendPoint(d, if (event.actionMasked == MotionEvent.ACTION_UP) "up" else "cancel")
                else if (expanded) collapse() // No late opening from a cold page load.
            }
        }
    }

    private fun expand(panel: Boolean = false) {
        val web = fan ?: return
        val params = LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT,
            LayoutParams.TYPE_APPLICATION_OVERLAY, LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            PixelFormat.TRANSLUCENT)
        // A momentary swipe must not dismiss an underlying app's keyboard.
        if (!panel) params.flags = params.flags or LayoutParams.FLAG_NOT_FOCUSABLE
        params.softInputMode = if (panel) LayoutParams.SOFT_INPUT_ADJUST_RESIZE
            else LayoutParams.SOFT_INPUT_ADJUST_NOTHING
        try {
            wm.addView(web, params)
        } catch (e: RuntimeException) {
            android.util.Log.w("Arc", "Cannot attach menu", e)
            return
        }
        panelPending = panel
        expanded = true
        generation++
        handles.values.forEach { it.alpha = 0f }
        val token = generation
        if (panel) main.postDelayed({
            if (generation == token && panelPending) collapse()
        }, 3000)
        web.post { if (web === fan) beginWhenReady() }
    }

    fun focusMenu() {
        val web = fan ?: return
        if (!expanded || !web.isAttachedToWindow) return
        val params = web.layoutParams as LayoutParams
        if (params.flags and LayoutParams.FLAG_NOT_FOCUSABLE == 0) return
        params.flags = params.flags and LayoutParams.FLAG_NOT_FOCUSABLE.inv()
        params.softInputMode = LayoutParams.SOFT_INPUT_ADJUST_RESIZE
        runCatching { wm.updateViewLayout(web, params) }.onFailure { collapse() }
    }

    private fun beginWhenReady() {
        val web = fan ?: return
        if (!expanded || !pageReady || !web.isAttachedToWindow) return
        if (panelPending) {
            panelPending = false
            val token = generation
            web.evaluateJavascript("window.dispatchEvent(new Event('kinsys-edge-panel',{cancelable:true}))") {
                if (generation == token && it != "false") collapse()
            }
            return
        }
        val d = drag ?: return
        if (d.sent) return
        if (web.width == 0 || web.height == 0) {
            web.postOnAnimation { if (web === fan && drag === d) beginWhenReady() }
            return
        }
        d.sent = true
        sendPoint(d, "start")
    }

    private fun sendPoint(d: Drag, phase: String) {
        val web = fan ?: return
        val location = IntArray(2)
        web.getLocationOnScreen(location)
        val detail = "{phase:'$phase',edge:'${d.side}'," +
            "startX:${(d.startX-location[0])/density},startY:${(d.startY-location[1])/density}," +
            "x:${(d.x-location[0])/density},y:${(d.y-location[1])/density}}"
        // Detached WebViews can miss storage events. Refresh in the same JS
        // turn before hit testing starts. No extra round trip during a drag.
        val refreshLayout = if (phase == "start")
            "window.dispatchEvent(new Event('kinsys-arc-sync'));" else ""
        val js = refreshLayout + "window.dispatchEvent(new CustomEvent('kinsys-arc-pointer',{cancelable:true,detail:$detail}))"
        val token = generation
        web.evaluateJavascript(js) { unhandled ->
            if (unhandled != "false" && expanded && token == generation) collapse()
        }
    }

    fun collapse() {
        if (!expanded) return
        generation++
        expanded = false
        panelPending = false
        bridge?.stopSensors()
        drag = null
        fan?.let { detach(it) }
        syncHandles()
    }

    private fun discardFan() {
        generation++
        expanded = false
        panelPending = false
        bridge?.stopSensors()
        drag = null
        pageReady = false
        fan?.let { dispose(it) }
        fan = null
        bridge = null
    }

    companion object {
        const val PREFS = "kinsys_arc_handle"
        const val KEY_SIDE = "side"
        const val KEY_LENGTH = "lengthPx"
        const val KEY_THICKNESS = "thicknessPx"
        const val KEY_VERTICAL = "verticalPct"
        const val KEY_OPACITY = "opacityPct"
        const val KEY_ACCENT = "accent"

        @Volatile private var instance: KintoArcOverlayService? = null
        private var launcherForeground = false
        private var requestVisible = false

        fun panelY(arcY: Int) = if (arcY < 50) 77 else 23

        fun launched(pkg: String, at: Long) {
            instance?.pause?.launched(pkg, at)
        }

        fun setRequestVisible(visible: Boolean) {
            requestVisible = visible
            instance?.syncHandles()
        }

        fun handlePrefs(context: Context): SharedPreferences =
            context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

        fun start(context: Context) {
            val intent = Intent(context, KintoArcOverlayService::class.java)
            if (!Settings.canDrawOverlays(context)) {
                if (instance != null) context.stopService(intent)
                return
            }
            if (instance != null) return
            try {
                context.startForegroundService(intent)
            } catch (e: RuntimeException) {
                android.util.Log.w("Arc", "Retrying on next launcher resume", e)
            }
        }

        fun setLauncherForeground(foreground: Boolean) {
            if (foreground) instance?.pause?.home()
            launcherForeground = foreground
            instance?.syncHandles()
        }
    }
}
