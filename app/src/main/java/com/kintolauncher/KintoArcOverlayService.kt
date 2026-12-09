package com.kintolauncher

import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.graphics.PixelFormat
import android.graphics.Rect
import android.os.Build
import android.os.IBinder
import android.provider.Settings
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.webkit.WebViewAssetLoader

/**
 * The always-on-top Arc — Michael's requirement: the Arc must be
 * reachable over ANY app, like Sensu and Samsung Edge Panel, not only
 * inside the launcher.
 *
 * The tab is HIS tab: a small overlay WebView running the same web
 * bundle in ?surface=handle mode, which renders the launcher's own
 * EdgeHandleVisual from his real stored settings — identical because
 * it is the same code, not a native recreation (Michael's standing
 * architecture rule). The web layer also mirrors the handle geometry
 * (side, length, vertical position) into SharedPreferences so this
 * service can size and place the tab window. The tab window CLAIMS
 * its strip of the screen edge via system gesture-exclusion rects —
 * without that, Android's Back gesture eats the opening swipe (the
 * back arrow he saw) before the tab ever sees the touch. While the
 * launcher itself is in the foreground the overlay tab hides: the
 * launcher's own handle takes over there, so there is never a
 * double tab at home.
 *
 * Tapping or pulling the handle expands a full-screen overlay window
 * hosting the SAME web bundle in pie-only mode (?surface=arc) —
 * Michael's design renders identically; nothing is redrawn natively.
 * When the pie closes, the web layer calls closeArcOverlay() and the
 * window collapses back to the handle.
 *
 * Needs the draw-over-apps grant (onboarding offers it). Without the
 * grant the service simply does not start.
 */
class KintoArcOverlayService : Service() {

    /** The tab window's geometry, mirrored from the web config. (The
     *  tab's look itself is rendered by the web surface.) */
    data class HandleConfig(
        val side: String,
        val lengthDp: Int,
        val verticalPct: Int
    )

    private var windowManager: WindowManager? = null
    private var handleWebView: WebView? = null
    private var webView: WebView? = null
    private var handleAttached = false
    private var webAttached = false
    private var pageReady = false

    private var prefsListener: SharedPreferences.OnSharedPreferenceChangeListener? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        instance = this
        if (!Settings.canDrawOverlays(this)) {
            stopSelf()
            return
        }
        windowManager = getSystemService(Context.WINDOW_SERVICE) as WindowManager
        KintoShizuku.attach()
        // Live-refresh the tab whenever the web layer pushes new
        // handle settings (Edge & Feel changes, theme changes).
        val listener = SharedPreferences.OnSharedPreferenceChangeListener { _, _ ->
            refreshHandle()
        }
        prefsListener = listener
        handlePrefs(this).registerOnSharedPreferenceChangeListener(listener)
        showHandle()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_COLLAPSE) collapse()
        return START_STICKY
    }

    override fun onDestroy() {
        prefsListener?.let {
            handlePrefs(this).unregisterOnSharedPreferenceChangeListener(it)
        }
        prefsListener = null
        detachAll()
        instance = null
        super.onDestroy()
    }

    // ------------------------------------------------------------------
    // Handle — drawn from the user's real settings
    // ------------------------------------------------------------------

    private fun readConfig(): HandleConfig {
        val prefs = handlePrefs(this)
        return HandleConfig(
            side = prefs.getString(KEY_SIDE, "right") ?: "right",
            lengthDp = prefs.getInt(KEY_LENGTH, 120).coerceIn(36, 220),
            verticalPct = prefs.getInt(KEY_VERTICAL, 60).coerceIn(18, 84)
        )
    }

    private fun handleParams(): WindowManager.LayoutParams {
        val cfg = readConfig()
        val density = resources.displayMetrics.density
        val screenH = resources.displayMetrics.heightPixels
        val widthPx = (44 * density).toInt()
        val heightPx = ((cfg.lengthDp + 28) * density).toInt()
        // verticalPct names the tab's CENTRE: centre the window on it.
        val centerY = screenH * cfg.verticalPct / 100f
        val topY = (centerY - heightPx / 2f).toInt()
            .coerceIn(0, (screenH - heightPx).coerceAtLeast(0))
        return WindowManager.LayoutParams(
            widthPx,
            heightPx,
            overlayType(),
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = (if (cfg.side == "left") Gravity.START else Gravity.END) or Gravity.TOP
            x = 0
            y = topY
        }
    }

    /** Re-applies the current settings to the tab (no-op while the pie is up). */
    fun refreshHandle() {
        if (webAttached) return
        val wm = windowManager ?: return
        val web = handleWebView
        if (handleAttached && web != null) {
            try {
                wm.updateViewLayout(web, handleParams())
            } catch (t: Throwable) {
            }
            try {
                web.onResume()
            } catch (t: Throwable) {
            }
            web.reload()
        } else {
            showHandle()
        }
    }

    private fun showHandle() {
        val wm = windowManager ?: return
        if (handleAttached || webAttached) return
        if (launcherForeground) return // the launcher's own handle shows there
        val web = handleWebView ?: createHandleWebView().also { handleWebView = it }
        try {
            wm.addView(web, handleParams())
            handleAttached = true
            // Claim this strip of the edge: without gesture-exclusion
            // rects, Android's Back gesture consumes edge swipes
            // before the tab sees them (the back-arrow failure).
            web.post {
                web.systemGestureExclusionRects =
                    listOf(Rect(0, 0, web.width, web.height))
            }
        } catch (t: Throwable) {
            stopSelf()
        }
    }

    private fun hideHandle() {
        val wm = windowManager ?: return
        if (handleAttached) {
            handleWebView?.let {
                try {
                    wm.removeView(it)
                } catch (t: Throwable) {
                }
            }
            handleAttached = false
        }
    }

    /**
     * The tab window: a small WebView running the SAME bundle in
     * ?surface=handle mode — it renders the launcher's own designed
     * edge handle (EdgeHandleVisual) from the user's real stored
     * settings. Nothing about the tab is recreated natively.
     */
    private fun createHandleWebView(): WebView {
        val appContext = applicationContext
        val assetLoader = WebViewAssetLoader.Builder()
            .setDomain("appassets.androidplatform.net")
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(appContext))
            .build()
        val web = WebView(appContext)
        web.setBackgroundColor(0x00000000)
        with(web.settings) {
            javaScriptEnabled = true
            domStorageEnabled = true
            mediaPlaybackRequiresUserGesture = false
        }
        web.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(
                view: WebView,
                request: WebResourceRequest
            ): WebResourceResponse? {
                assetLoader.shouldInterceptRequest(request.url)?.let { return it }
                val path = request.url.path ?: return null
                if (path.startsWith("/src/assets/") ||
                    (path.startsWith("/assets/") && !path.startsWith("/assets/www/"))
                ) {
                    return try {
                        WebResourceResponse(
                            mimeTypeFor(path),
                            null,
                            appContext.assets.open("www$path")
                        )
                    } catch (e: Exception) {
                        null
                    }
                }
                return null
            }

            override fun onPageFinished(view: WebView, url: String) {
                // The tab is a static picture once painted — freeze
                // its page so it stops competing for memory with the
                // launcher itself. refreshHandle() resumes it before
                // reloading on a settings change.
                try {
                    view.onPause()
                } catch (t: Throwable) {
                }
            }

            override fun onRenderProcessGone(
                view: WebView,
                detail: android.webkit.RenderProcessGoneDetail
            ): Boolean {
                try {
                    view.destroy()
                } catch (t: Throwable) {
                }
                if (handleAttached) {
                    try {
                        windowManager?.removeView(view)
                    } catch (t: Throwable) {
                    }
                    handleAttached = false
                }
                if (handleWebView === view) handleWebView = null
                showHandle()
                return true
            }
        }
        // The tab itself needs no touches — the service watches for a
        // tap or a pull toward the screen centre and expands the Arc.
        val density = resources.displayMetrics.density
        var downX = 0f
        var downAt = 0L
        var opened = false
        web.setOnTouchListener { v, event ->
            val side = readConfig().side
            when (event.action) {
                MotionEvent.ACTION_DOWN -> {
                    downX = event.rawX
                    downAt = System.currentTimeMillis()
                    opened = false
                    true
                }
                MotionEvent.ACTION_MOVE -> {
                    val pulled = if (side == "left") {
                        event.rawX - downX
                    } else {
                        downX - event.rawX
                    }
                    if (!opened && pulled > 36f * density) {
                        opened = true
                        expand()
                    }
                    true
                }
                MotionEvent.ACTION_UP -> {
                    if (!opened && System.currentTimeMillis() - downAt < 350) expand()
                    v.performClick()
                    true
                }
                else -> true
            }
        }
        web.loadUrl("https://appassets.androidplatform.net/assets/www/index.html?surface=handle")
        return web
    }

    // ------------------------------------------------------------------
    // Expanded pie window
    // ------------------------------------------------------------------

    private fun expand() {
        val wm = windowManager ?: return
        if (webAttached) {
            requestOpen()
            return
        }
        val web = webView ?: createWebView().also { webView = it }
        val params = WindowManager.LayoutParams(
            WindowManager.LayoutParams.MATCH_PARENT,
            WindowManager.LayoutParams.MATCH_PARENT,
            overlayType(),
            WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or
                WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
            PixelFormat.TRANSLUCENT
        )
        try {
            wm.addView(web, params)
            webAttached = true
            hideHandle()
            // Claim the edge strip around the tab's height in the pie
            // window too, so pie gestures near the edge don't fall
            // into the system Back gesture. (Android honours up to
            // 200dp of exclusion height per edge — this stays inside.)
            web.post { applyWebGestureExclusion(web) }
            requestOpen()
        } catch (t: Throwable) {
            // Window refused — stay on the handle.
        }
    }

    private fun applyWebGestureExclusion(web: WebView) {
        try {
            val cfg = readConfig()
            val density = resources.displayMetrics.density
            val screenW = resources.displayMetrics.widthPixels
            val screenH = resources.displayMetrics.heightPixels
            val lengthPx = cfg.lengthDp * density
            val centerY = (screenH - lengthPx) * cfg.verticalPct / 100f + lengthPx / 2f
            val halfH = minOf(100f * density, lengthPx / 2f + 44f * density)
            val stripW = (56 * density).toInt()
            val rect = if (cfg.side == "left") {
                Rect(0, (centerY - halfH).toInt(), stripW, (centerY + halfH).toInt())
            } else {
                Rect(screenW - stripW, (centerY - halfH).toInt(), screenW, (centerY + halfH).toInt())
            }
            web.systemGestureExclusionRects = listOf(rect)
        } catch (t: Throwable) {
            // Exclusion is best-effort; the pie still works without it.
        }
    }

    fun collapse() {
        val wm = windowManager ?: return
        if (webAttached) {
            webView?.let {
                try {
                    wm.removeView(it)
                } catch (t: Throwable) {
                }
            }
            webAttached = false
        }
        showHandle()
    }

    private fun requestOpen() {
        val web = webView ?: return
        val js = "window.__kintoArcOpenRequested = true;" +
            "if (window.__kintoArcSetOpen) window.__kintoArcSetOpen(true);"
        if (pageReady) {
            web.post { web.evaluateJavascript(js, null) }
        }
        // When the page is still loading, onPageFinished replays the
        // __kintoArcOpenRequested flag (the web app checks it on mount).
    }

    private fun createWebView(): WebView {
        val appContext = applicationContext
        val assetLoader = WebViewAssetLoader.Builder()
            .setDomain("appassets.androidplatform.net")
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(appContext))
            .build()
        val web = WebView(appContext)
        web.setBackgroundColor(0x00000000)
        with(web.settings) {
            javaScriptEnabled = true
            domStorageEnabled = true
            mediaPlaybackRequiresUserGesture = false
            loadWithOverviewMode = true
            useWideViewPort = true
        }
        web.addJavascriptInterface(
            KintoNativeBridge(this) { js ->
                web.post { web.evaluateJavascript(js, null) }
            },
            "KintoNative"
        )
        KintoShizuku.pushJs = { js -> web.post { web.evaluateJavascript(js, null) } }
        web.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(
                view: WebView,
                request: WebResourceRequest
            ): WebResourceResponse? {
                assetLoader.shouldInterceptRequest(request.url)?.let { return it }
                val path = request.url.path ?: return null
                if (path.startsWith("/src/assets/") ||
                    (path.startsWith("/assets/") && !path.startsWith("/assets/www/"))
                ) {
                    return try {
                        WebResourceResponse(
                            mimeTypeFor(path),
                            null,
                            appContext.assets.open("www$path")
                        )
                    } catch (e: Exception) {
                        null
                    }
                }
                return null
            }

            override fun onPageFinished(view: WebView, url: String) {
                pageReady = true
                requestOpen()
            }

            override fun onRenderProcessGone(
                view: WebView,
                detail: android.webkit.RenderProcessGoneDetail
            ): Boolean {
                // Renderer died (memory pressure). Unhandled, the app
                // dies with it. Drop the dead window; the tab returns
                // and the next pull rebuilds the pie.
                try {
                    view.destroy()
                } catch (t: Throwable) {
                }
                if (webAttached) {
                    try {
                        windowManager?.removeView(view)
                    } catch (t: Throwable) {
                    }
                    webAttached = false
                }
                if (webView === view) webView = null
                pageReady = false
                showHandle()
                return true
            }
        }
        web.loadUrl("https://appassets.androidplatform.net/assets/www/index.html?surface=arc")
        return web
    }

    private fun detachAll() {
        val wm = windowManager
        if (wm != null) {
            if (webAttached) {
                webView?.let {
                    try {
                        wm.removeView(it)
                    } catch (t: Throwable) {
                    }
                }
                webAttached = false
            }
            if (handleAttached) {
                handleWebView?.let {
                    try {
                        wm.removeView(it)
                    } catch (t: Throwable) {
                    }
                }
                handleAttached = false
            }
        }
        webView?.destroy()
        webView = null
        handleWebView?.destroy()
        handleWebView = null
    }

    private fun overlayType(): Int =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
        } else {
            @Suppress("DEPRECATION")
            WindowManager.LayoutParams.TYPE_PHONE
        }

    private fun mimeTypeFor(path: String): String = when {
        path.endsWith(".jpg", true) || path.endsWith(".jpeg", true) -> "image/jpeg"
        path.endsWith(".png", true) -> "image/png"
        path.endsWith(".gif", true) -> "image/gif"
        path.endsWith(".svg", true) -> "image/svg+xml"
        path.endsWith(".mp4", true) -> "video/mp4"
        path.endsWith(".webm", true) -> "video/webm"
        path.endsWith(".js", true) -> "text/javascript"
        path.endsWith(".css", true) -> "text/css"
        path.endsWith(".html", true) -> "text/html"
        else -> "application/octet-stream"
    }

    companion object {
        private const val ACTION_COLLAPSE = "com.kintolauncher.ARC_COLLAPSE"

        const val PREFS = "kinsys_arc_handle"
        const val KEY_SIDE = "side"
        const val KEY_LENGTH = "lengthPx"
        const val KEY_THICKNESS = "thicknessPx"
        const val KEY_VERTICAL = "verticalPct"
        const val KEY_OPACITY = "opacityPct"
        const val KEY_ACCENT = "accent"

        @Volatile
        private var instance: KintoArcOverlayService? = null

        /** True while the launcher activity is in the foreground. */
        @Volatile
        var launcherForeground: Boolean = false
            private set

        fun handlePrefs(context: Context): SharedPreferences =
            context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

        /** Starts the overlay service when the grant exists. */
        fun start(context: Context) {
            if (!Settings.canDrawOverlays(context)) return
            try {
                context.startService(Intent(context, KintoArcOverlayService::class.java))
            } catch (t: Throwable) {
                // Service start refused (background limits) — retried on
                // the next launcher foreground.
            }
        }

        /**
         * Called by MainActivity on resume/pause: while the launcher
         * is foreground its own designed handle shows, so the overlay
         * tab steps aside; everywhere else the tab is present.
         */
        fun setLauncherForeground(context: Context, foreground: Boolean) {
            launcherForeground = foreground
            val live = instance ?: return
            if (foreground) {
                live.hideHandle()
            } else {
                live.showHandle()
            }
        }

        /** Collapses the expanded pie window back to the handle. */
        fun collapseFromBridge(context: Context) {
            val live = instance
            if (live != null) {
                live.collapse()
            } else {
                try {
                    context.startService(
                        Intent(context, KintoArcOverlayService::class.java)
                            .setAction(ACTION_COLLAPSE)
                    )
                } catch (t: Throwable) {
                }
            }
        }
    }
}
