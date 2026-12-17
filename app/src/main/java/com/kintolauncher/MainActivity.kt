package com.kintolauncher

import android.app.Activity
import android.content.Intent
import android.os.Build
import android.graphics.drawable.ColorDrawable
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import android.os.Bundle
import android.view.WindowManager
import android.webkit.WebView

/**
 * KinSys shell: a thin Android HOME launcher whose only job is to host the
 * exact AI Studio web build (bundled in assets/www) in a transparent
 * WebView over the user's live wallpaper, and to expose real device data
 * to it through the KintoNative bridge. No launcher UI lives in native
 * code — every screen, animation and menu is the web app's own.
 *
 * The bundle is served through WebViewAssetLoader under a local https
 * origin: Chromium refuses to execute ES module scripts from file://
 * URLs, which left the 1.1.0 build on a blank page.
 */
class MainActivity : Activity() {

    companion object {
        const val OPEN_SETTINGS = "com.kintolauncher.OPEN_SETTINGS"
        private const val HOME_URL =
            "https://appassets.androidplatform.net/assets/www/index.html"
    }

    private var settingsPending = false
    private var pageLoaded = false
    private lateinit var webView: WebView
    private var bridge: KintoNativeBridge? = null
    private var arcPrefsListener:
        android.content.SharedPreferences.OnSharedPreferenceChangeListener? = null

    private val packageChanges = object : android.content.BroadcastReceiver() {
        override fun onReceive(context: android.content.Context, intent: Intent) {
            signal("kinsys-packages")
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        // Render over the user's live Android wallpaper.
        window.addFlags(WindowManager.LayoutParams.FLAG_SHOW_WALLPAPER)
        androidx.core.view.WindowCompat.setDecorFitsSystemWindows(window, false)
        window.setBackgroundDrawable(ColorDrawable(0x00000000))
        if (Build.VERSION.SDK_INT >= 33) {
            onBackInvokedDispatcher.registerOnBackInvokedCallback(
                android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT
            ) { signal("kinsys-back") }
        }
        settingsPending = intent.action == OPEN_SETTINGS
        webView = createMainWebView()
        val changes = android.content.IntentFilter().apply {
            addAction(Intent.ACTION_PACKAGE_ADDED)
            addAction(Intent.ACTION_PACKAGE_REMOVED)
            addAction(Intent.ACTION_PACKAGE_CHANGED)
            addDataScheme("package")
        }
        androidx.core.content.ContextCompat.registerReceiver(
            this, packageChanges, changes, androidx.core.content.ContextCompat.RECEIVER_NOT_EXPORTED
        )

        // Claim the edge-tab strip inside the launcher too: without
        // gesture-exclusion rects, an edge swipe meant for the tab is
        // eaten by the system Back gesture (the back-arrow failure).
        webView.post { applyMainGestureExclusion() }
        // Keep the exclusion strip in step with Edge & Feel changes.
        val listener =
            android.content.SharedPreferences.OnSharedPreferenceChangeListener { _, _ ->
                webView.post { applyMainGestureExclusion() }
            }
        arcPrefsListener = listener
        KintoArcOverlayService.handlePrefs(this)
            .registerOnSharedPreferenceChangeListener(listener)

        setContentView(webView)
        webView.loadUrl(HOME_URL)
    }

    /**
     * Builds the launcher's WebView. Factored out so a dead Chromium
     * renderer can be replaced wholesale (see onRenderProcessGone).
     */
    private fun createMainWebView(): WebView {
        pageLoaded = false
        val web = WebView(this)
        // Fully transparent so the wallpaper shows through the web glass.
        web.setBackgroundColor(0x00000000)
        // The home screen must be READY when the user comes back to
        // it: ask Chromium to treat this renderer as important and to
        // keep that importance while the launcher is in the
        // background, so the renderer (and the painted home page)
        // survives instead of dying and reloading to a white screen.
        try {
            web.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false)
        } catch (t: Throwable) {
            // Older WebView builds: not fatal.
        }

        web.configureLauncher()
        // WebView ignores content padding on some releases. Size its parent instead.
        val content = findViewById<android.view.View>(android.R.id.content)
        ViewCompat.setOnApplyWindowInsetsListener(content) { view, insets ->
            val safe = insets.getInsets(WindowInsetsCompat.Type.systemBars() or
                WindowInsetsCompat.Type.displayCutout() or WindowInsetsCompat.Type.ime())
            view.setPadding(safe.left, safe.top, safe.right, safe.bottom)
            WindowInsetsCompat.CONSUMED
        }
        web.addOnLayoutChangeListener { _, _, _, _, _, _, _, _, _ -> applyMainGestureExclusion() }

        web.addJavascriptInterface(
            KintoNativeBridge(this) { js ->
                web.post { if (web === webView) web.evaluateJavascript(js, null) }
            }.also { bridge?.stopSensors(); bridge = it },
            "KintoNative"
        )

        // Real Shizuku state changes get pushed into the page.
        KintoShizuku.attach()
        KintoShizuku.pushJs = { js ->
            webView.post { webView.evaluateJavascript(js, null) }
        }

        web.webViewClient = object : LauncherPage(applicationContext) {
            override fun onPageFinished(view: WebView, url: String) {
                if (view !== webView) return
                pageLoaded = true
                if (settingsPending) {
                    settingsPending = false
                    signal("kinsys-settings")
                }
            }

            override fun onRenderProcessGone(
                view: WebView,
                detail: android.webkit.RenderProcessGoneDetail
            ): Boolean {
                // The Chromium renderer process died (typically memory
                // pressure while a heavy app was in front). Unhandled,
                // Android kills the whole app with it — the user sees
                // Samsung's "closed because this app has a bug" dialog.
                // Handled: swap in a fresh WebView and reload home.
                try {
                    (view.parent as? android.view.ViewGroup)?.removeView(view)
                    view.destroy()
                } catch (t: Throwable) {
                }
                val fresh = createMainWebView()
                webView = fresh
                setContentView(fresh)
                fresh.post { applyMainGestureExclusion() }
                fresh.loadUrl(HOME_URL)
                return true
            }
        }
        return web
    }

    private fun signal(event: String) {
        webView.evaluateJavascript("window.dispatchEvent(new Event('$event',{cancelable:true}))", null)
    }

    @Suppress("OVERRIDE_DEPRECATION")
    override fun onBackPressed() = signal("kinsys-back")

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        settingsPending = intent.action == OPEN_SETTINGS && !pageLoaded
        if (intent.action == Intent.ACTION_MAIN) signal("kinsys-home")
        if (intent.action == OPEN_SETTINGS && pageLoaded) signal("kinsys-settings")
    }

    override fun onResume() {
        super.onResume()
        signal("kinsys-resume")
        // The launcher's own designed handle shows here — the overlay
        // tab steps aside so there is never a double tab at home.
        KintoArcOverlayService.setLauncherForeground(true)
        KintoArcOverlayService.start(this)
    }

    override fun onPause() {
        signal("kinsys-pause")
        KintoArcOverlayService.setLauncherForeground(false)
        bridge?.stopSensors()
        super.onPause()
    }

    /**
     * Excludes the tab's strip of the screen edge from the system
     * Back gesture, using the same stored handle settings as the
     * overlay (mirrors the web handle's placement math).
     */
    private fun applyMainGestureExclusion() {
        try {
            val web = webView
            val prefs = KintoArcOverlayService.handlePrefs(this)
            val side = prefs.getString(KintoArcOverlayService.KEY_SIDE, "right") ?: "right"
            val lengthDp = prefs.getInt(KintoArcOverlayService.KEY_LENGTH, 120).coerceIn(36, 220)
            val verticalPct = prefs.getInt(KintoArcOverlayService.KEY_VERTICAL, 60).coerceIn(18, 84)
            val density = resources.displayMetrics.density
            val w = web.width
            val h = web.height
            if (w == 0 || h == 0) return
            // verticalPct names the CENTRE of the visual tab (the web
            // handle zone maps it so). Centre the exclusion strip on
            // that same point — an earlier version treated it as the
            // tab's top, leaving the tab's upper half outside the
            // strip, where the system Back gesture ate the swipe.
            val centerY = verticalPct / 100f * h
            val rectH = minOf(
                (200 * density).toInt(),
                (lengthDp * density).toInt() + (40 * density).toInt()
            )
            val top = (centerY - rectH / 2f).toInt().coerceIn(0, (h - rectH).coerceAtLeast(0))
            val stripW = (44 * density).toInt()
            val rect = if (side == "left") {
                android.graphics.Rect(0, top, stripW, top + rectH)
            } else {
                android.graphics.Rect(w - stripW, top, w, top + rectH)
            }
            val exclusions = mutableListOf<android.graphics.Rect>()
            if (prefs.getBoolean("arcEnabled", true)) {
                exclusions.add(rect)
                if (side == "both") exclusions.add(android.graphics.Rect(0, top, stripW, top + rectH))
            }
            if (prefs.getBoolean("panelEnabled", false)) {
                val y = KintoArcOverlayService.panelY(verticalPct) * h / 100
                val half = (32 * density).toInt()
                val left = if (prefs.getString("panelSide", "left") == "left") 0 else w - stripW
                exclusions.add(android.graphics.Rect(left, y - half, left + stripW, y + half))
            }
            web.systemGestureExclusionRects = exclusions
        } catch (t: Throwable) {
            // Best-effort — the launcher still works without it.
        }
    }

    override fun onDestroy() {
        arcPrefsListener?.let {
            KintoArcOverlayService.handlePrefs(this)
                .unregisterOnSharedPreferenceChangeListener(it)
        }
        unregisterReceiver(packageChanges)
        arcPrefsListener = null
        (webView.parent as? android.view.ViewGroup)?.removeView(webView)
        webView.destroy()
        bridge?.stopSensors()
        super.onDestroy()
    }

}
