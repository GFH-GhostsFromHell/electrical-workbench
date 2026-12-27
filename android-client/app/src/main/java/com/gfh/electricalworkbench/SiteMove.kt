package com.gfh.electricalworkbench

import android.annotation.SuppressLint
import android.content.Context
import android.os.Handler
import android.os.Looper
import android.webkit.WebView
import android.webkit.WebViewClient

/** True for a page on [origin] itself. A plain prefix test would also accept electricalworkbench.ca.example.com. */
internal fun isOnOrigin(origin: String, url: String?): Boolean =
    url != null && url.startsWith(origin) && (url.length == origin.length || url[origin.length] in "/?#")

internal fun isPortalUrl(url: String?): Boolean = isOnOrigin(BuildConfig.PORTAL_ORIGIN, url)

/**
 * Packaged worksheets keep drawings and drafts in the web view under the portal's address, so changing that
 * address would hide them. This copies them across once, on the device: both pages are blank ones made here,
 * and nothing is loaded from or sent to the internet. The old copy is left in place.
 * The Google Play edition never kept worksheets under the portal's address, so it has nothing to copy.
 */
internal object SiteMove {
    private const val PREFS = "ewb.site.move"
    private const val DONE = "done.v1"
    /** The longest wait for each try. A slow phone gets a second, longer one with a fresh page before any page opens. */
    internal val WAITS_MS = listOf(6_000L, 15_000L)

    fun needed(context: Context): Boolean = !BuildConfig.PLAY_DISTRIBUTION && BuildConfig.FORMER_PORTAL_ORIGIN.isNotEmpty() &&
        !context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getBoolean(DONE, false)

    /** Runs on the main thread. [finished] is always called once. A copy that did not complete is tried once more, then again next time. */
    fun run(context: Context, finished: () -> Unit) {
        val app = context.applicationContext
        inTurn(WAITS_MS, { wait, answer -> copy(app, wait, answer) }) { copied ->
            if (copied) app.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putBoolean(DONE, true).apply()
            finished()
        }
    }

    /** Tries each wait in order until one works. [done] is called once, with whether any did. */
    internal fun inTurn(waits: List<Long>, attempt: (Long, (Boolean) -> Unit) -> Unit, done: (Boolean) -> Unit) {
        if (waits.isEmpty()) { done(false); return }
        attempt(waits.first()) { worked -> if (worked) done(true) else inTurn(waits.drop(1), attempt, done) }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun copy(app: Context, waitMs: Long, finished: (Boolean) -> Unit) {
        val script = runCatching { app.assets.open("site-move.js").bufferedReader().use { it.readText() } }.getOrNull()
        val view = if (script == null) null else runCatching { WebView(app) }.getOrNull()
        if (script == null || view == null) { finished(false); return }
        val main = Handler(Looper.getMainLooper())
        var over = false
        fun end(copied: Boolean) {
            if (over) return
            over = true
            main.removeCallbacksAndMessages(null)
            view.stopLoading()
            view.destroy()
            finished(copied)
        }
        view.settings.javaScriptEnabled = true
        view.settings.domStorageEnabled = true
        view.settings.blockNetworkLoads = true
        view.settings.allowFileAccess = false
        view.settings.allowContentAccess = false
        fun at(origin: String, expression: String, answer: (String) -> Unit) {
            var asked = false
            view.webViewClient = object : WebViewClient() {
                override fun onPageFinished(page: WebView?, url: String?) {
                    if (asked || over || !isOnOrigin(origin, url)) return
                    asked = true
                    view.evaluateJavascript("$script\n;$expression") { if (!over) answer(it ?: "null") }
                }
            }
            view.loadDataWithBaseURL("$origin/site-move", "<!doctype html><title>Electrical Workbench</title>", "text/html", "UTF-8", null)
        }
        main.postDelayed({ end(false) }, waitMs)
        at(BuildConfig.FORMER_PORTAL_ORIGIN, "EWBSiteMove.collect(localStorage)") { items ->
            when {
                !items.startsWith("{") -> end(false)
                items == "{}" -> end(true)
                else -> {
                    val safe = items.replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")
                    at(BuildConfig.PORTAL_ORIGIN, "EWBSiteMove.merge(localStorage,$safe).failed") { failed -> end(failed == "0") }
                }
            }
        }
    }
}
