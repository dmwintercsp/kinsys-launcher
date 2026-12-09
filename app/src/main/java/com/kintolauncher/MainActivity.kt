package com.kintolauncher

import android.app.Activity
import android.os.Bundle
import android.view.WindowManager
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.webkit.WebViewAssetLoader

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
        private const val HOME_URL =
            "https://appassets.androidplatform.net/assets/www/index.html"
    }

    private lateinit var webView: WebView
    private lateinit var assetLoader: WebViewAssetLoader
    private var arcPrefsListener:
        android.content.SharedPreferences.OnSharedPreferenceChangeListener? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        // Render over the user's live Android wallpaper.
        window.addFlags(WindowManager.LayoutParams.FLAG_SHOW_WALLPAPER)

        assetLoader = WebViewAssetLoader.Builder()
            .setDomain("appassets.androidplatform.net")
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        webView = createMainWebView()
        // The always-on-top Arc handle (starts only with its grant).
        KintoArcOverlayService.start(this)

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

        with(web.settings) {
            javaScriptEnabled = true
            domStorageEnabled = true
            mediaPlaybackRequiresUserGesture = false
            loadWithOverviewMode = true
            useWideViewPort = true
        }

        web.addJavascriptInterface(
            KintoNativeBridge(this) { js ->
                webView.post { webView.evaluateJavascript(js, null) }
            },
            "KintoNative"
        )

        // Real Shizuku state changes get pushed into the page.
        KintoShizuku.attach()
        KintoShizuku.pushJs = { js ->
            webView.post { webView.evaluateJavascript(js, null) }
        }

        web.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(
                view: WebView,
                request: WebResourceRequest
            ): WebResourceResponse? {
                // Bundled files under the local https origin.
                assetLoader.shouldInterceptRequest(request.url)?.let { return it }
                val path = request.url.path ?: return null
                // The web app also references some bundled files with
                // root-absolute paths (e.g. /src/assets/images/... and
                // /assets/aistudio/...). Serve those from the bundled www
                // directory instead of letting them 404.
                if (path.startsWith("/src/assets/") ||
                    (path.startsWith("/assets/") && !path.startsWith("/assets/www/"))
                ) {
                    return try {
                        WebResourceResponse(
                            mimeTypeFor(path),
                            null,
                            assets.open("www$path")
                        )
                    } catch (e: Exception) {
                        null
                    }
                }
                return null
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

    override fun onBackPressed() {
        // A home launcher stays put on Back; in-web navigation history is
        // honoured when there is any.
        if (webView.canGoBack()) {
            webView.goBack()
        }
    }

    override fun onResume() {
        super.onResume()
        // The launcher's own designed handle shows here — the overlay
        // tab steps aside so there is never a double tab at home.
        KintoArcOverlayService.setLauncherForeground(this, true)
    }

    override fun onPause() {
        KintoArcOverlayService.setLauncherForeground(this, false)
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
            web.systemGestureExclusionRects = listOf(rect)
        } catch (t: Throwable) {
            // Best-effort — the launcher still works without it.
        }
    }

    override fun onDestroy() {
        arcPrefsListener?.let {
            KintoArcOverlayService.handlePrefs(this)
                .unregisterOnSharedPreferenceChangeListener(it)
        }
        arcPrefsListener = null
        webView.destroy()
        super.onDestroy()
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
}
