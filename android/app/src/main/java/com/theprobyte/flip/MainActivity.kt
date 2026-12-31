package com.theprobyte.flip

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.graphics.Color
import android.graphics.Rect
import android.media.AudioManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.SystemClock
import android.provider.Settings
import android.view.View
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import java.io.IOException

/** Shows the bundled game full screen and gives it the few things a web page can't do. */
class MainActivity : Activity() {
    private lateinit var web: WebView
    private var waitingForPermission = false
    private val haptics by lazy { Haptics(this) }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        volumeControlStream = AudioManager.STREAM_MUSIC // the volume keys, even while it is quiet
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        if (Build.VERSION.SDK_INT >= 28) {
            window.attributes = window.attributes.apply {
                layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
            }
        }
        if (Build.VERSION.SDK_INT >= 30) window.setDecorFitsSystemWindows(false)

        web = WebView(this).apply {
            setBackgroundColor(Color.rgb(0x0f, 0x6a, 0x94))
            isVerticalScrollBarEnabled = false
            overScrollMode = WebView.OVER_SCROLL_NEVER
            isHapticFeedbackEnabled = false
            setOnLongClickListener { true }
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true // the save
            settings.allowFileAccess = false
            settings.allowContentAccess = false
            settings.textZoom = 100
            webViewClient = Game()
            addJavascriptInterface(Bridge(), "FlipNative")
            setOnApplyWindowInsetsListener { _, insets ->
                sendInsets(insets)
                insets
            }
        }
        setContentView(web)
        if (Build.VERSION.SDK_INT >= 29) {
            // Swipes that start near a side edge belong to the game, not to the back gesture. With the system
            // bars hidden Android allows this for the whole edge.
            web.addOnLayoutChangeListener { v, _, _, _, _, _, _, _, _ ->
                v.systemGestureExclusionRects = listOf(Rect(0, 0, v.width, v.height))
            }
        }
        Updater.listener = { json -> runOnUiThread { js("window.flipUpdate?.($json)") } }
        web.loadUrl("$ORIGIN/index.html")
    }

    /** Whole screen for the game. A swipe from the top or bottom edge shows the system bars for a moment. */
    private fun hideBars() {
        if (Build.VERSION.SDK_INT >= 30) {
            window.insetsController?.apply {
                systemBarsBehavior = WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                hide(WindowInsets.Type.systemBars())
            }
        } else {
            @Suppress("DEPRECATION")
            window.decorView.systemUiVisibility = View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY or
                View.SYSTEM_UI_FLAG_FULLSCREEN or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION or
                View.SYSTEM_UI_FLAG_LAYOUT_STABLE or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN or
                View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
        }
    }

    override fun onWindowFocusChanged(focused: Boolean) {
        super.onWindowFocusChanged(focused)
        if (focused) hideBars()
    }

    /** The screen's fastest rate, or 60 a second, which keeps the phone cooler. Keeps the resolution as it is. */
    private fun useScreenRate(fastest: Boolean) {
        @Suppress("DEPRECATION")
        val screen = (if (Build.VERSION.SDK_INT >= 30) display else windowManager.defaultDisplay) ?: return
        val now = screen.mode
        val modes = screen.supportedModes
            .filter { it.physicalWidth == now.physicalWidth && it.physicalHeight == now.physicalHeight }
        val best = (if (fastest) modes.maxByOrNull { it.refreshRate } else modes.filter { it.refreshRate > 59 }.minByOrNull { it.refreshRate }) ?: return
        window.attributes = window.attributes.apply { preferredDisplayModeId = best.modeId }
    }

    override fun onResume() {
        super.onResume()
        web.onResume()
        js("window.flipPause?.(false)")
        if (waitingForPermission) {
            waitingForPermission = false
            if (packageManager.canRequestPackageInstalls()) Updater.start(this)
        }
    }

    override fun onPause() {
        js("window.flipPause?.(true)")
        web.onPause()
        super.onPause()
    }

    override fun onDestroy() {
        Updater.listener = null
        web.destroy()
        super.onDestroy()
    }

    @Deprecated("Still the simplest back handling without extra libraries")
    override fun onBackPressed() {
        web.evaluateJavascript("window.flipBack?.() === true") { handled ->
            if (handled != "true") moveTaskToBack(true)
        }
    }

    private fun js(code: String) = web.evaluateJavascript(code, null)

    private fun sendInsets(insets: WindowInsets) {
        val density = resources.displayMetrics.density
        val (top, bottom) = if (Build.VERSION.SDK_INT >= 30) {
            val bars = insets.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout())
            bars.top to bars.bottom
        } else {
            @Suppress("DEPRECATION")
            insets.systemWindowInsetTop to insets.systemWindowInsetBottom
        }
        js("window.flipInsets?.(${top / density}, ${bottom / density})")
    }

    private inner class Bridge {
        @JavascriptInterface
        fun version(): String = BuildConfig.VERSION_NAME

        @JavascriptInterface
        fun smooth(on: Boolean) = runOnUiThread { useScreenRate(on) }

        @JavascriptInterface
        fun feel(what: String): Boolean = haptics.play(what)

        @JavascriptInterface
        fun checkForUpdate() = Updater.check()

        @JavascriptInterface
        fun startUpdate() = Updater.start(this@MainActivity)

        @JavascriptInterface
        fun openInstallSettings() = runOnUiThread {
            waitingForPermission = true
            startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:$packageName")))
        }
    }

    /** Serves the game from the APK on a private https origin. Nothing else ever loads here. */
    private inner class Game : WebViewClient() {
        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) = true

        override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse {
            val path = request.url.path.orEmpty().trimStart('/')
            if (request.url.host == HOST && ".." !in path) {
                try {
                    return WebResourceResponse(mime(path), "utf-8", assets.open(path))
                } catch (_: IOException) { /* not in the APK */ }
            }
            return WebResourceResponse("text/plain", "utf-8", 404, "Not found", emptyMap(), null)
        }

        override fun onPageFinished(view: WebView, url: String) {
            web.rootWindowInsets?.let(::sendInsets)
        }

        override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
            // Android reclaimed the page's memory: start it again instead of crashing.
            // If it dies again straight away something is wrong, so close rather than loop.
            val now = SystemClock.elapsedRealtime()
            if (now - lastRestart > 10_000) recreate() else finish()
            lastRestart = now
            return true
        }
    }

    private fun mime(path: String) = when (path.substringAfterLast('.')) {
        "html" -> "text/html"
        "js" -> "text/javascript"
        "css" -> "text/css"
        "woff2" -> "font/woff2"
        "svg" -> "image/svg+xml"
        "ogg" -> "audio/ogg"
        else -> "application/octet-stream"
    }

    private companion object {
        const val HOST = "flip.invalid" // reserved, so it can never be a real site
        const val ORIGIN = "https://$HOST"
        var lastRestart = -10_001L
    }
}
