package com.kintolauncher

import android.content.Context
import android.net.Uri
import android.webkit.*
import androidx.webkit.WebViewAssetLoader
import java.io.ByteArrayInputStream

/** Every WebView with device privileges is restricted to our bundled document.
 * The optional weather fetch is data only. No external documents or frames. */
internal open class LauncherPage(context: Context) : WebViewClient() {
    private val loader = WebViewAssetLoader.Builder()
        .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(context))
        .build()

    private fun local(uri: Uri) = uri.scheme == "https" &&
        uri.authority == WebViewAssetLoader.DEFAULT_DOMAIN

    override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) =
        !request.isForMainFrame || !local(request.url) || request.url.path != "/assets/www/index.html"

    private fun blocked() = WebResourceResponse("text/plain", "UTF-8", 403, "Forbidden",
        emptyMap(), ByteArrayInputStream(ByteArray(0)))

    override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
        val uri = request.url
        if (!local(uri)) {
            if (!request.isForMainFrame && uri.scheme == "https" &&
                uri.authority == "api.open-meteo.com" && uri.path == "/v1/forecast") return null
            return blocked()
        }
        val path = uri.path ?: return blocked()
        if (".." in path.split('/') || '\\' in path) return blocked()
        val resource = when {
            path.startsWith("/assets/www/") -> uri
            path.startsWith("/src/assets/") || path.startsWith("/assets/") ->
                uri.buildUpon().path("/assets/www$path").build()
            else -> return blocked()
        }
        if (request.isForMainFrame && path != "/assets/www/index.html") return blocked()
        val response = loader.shouldInterceptRequest(resource) ?: return blocked()
        if (path.endsWith(".js")) response.mimeType = "text/javascript"
        if (path.endsWith(".woff2")) response.mimeType = "font/woff2"
        response.responseHeaders = mapOf("Content-Security-Policy" to
            "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; " +
            "img-src 'self' data: blob:; media-src 'self' blob:; worker-src 'self' blob:; " +
            "connect-src 'self' https://api.open-meteo.com; frame-src 'none'; object-src 'none'; " +
            "base-uri 'none'; form-action 'none'")
        return response
    }
}

internal fun WebView.configureLauncher() {
    with(settings) {
        javaScriptEnabled = true
        domStorageEnabled = true
        mediaPlaybackRequiresUserGesture = false
        allowFileAccess = false
        allowContentAccess = false
        mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
        useWideViewPort = true
    }
}
