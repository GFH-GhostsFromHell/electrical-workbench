package com.gfh.electricalworkbench

import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.webkit.WebResourceResponse
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback

private const val ACCOUNT_PORTAL_BASE = BuildConfig.PORTAL_ORIGIN
private val PLAY_ACCOUNT_API = setOf("/api/public/account-options", "/api/public/register/start", "/api/public/register/verify", "/api/public/recovery/username", "/api/public/recovery/password/start", "/api/public/recovery/password/complete")

class AccountAccessActivity : ComponentActivity() {
    private lateinit var webView: WebView

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        title = "Electrical Workbench Account"

        val tab = intent.getStringExtra("tab")?.takeIf {
            it in setOf("signup", "verify", "forgot-password", "forgot-username")
        } ?: "signup"

        webView = WebView(this).apply {
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.allowFileAccess = false
            settings.allowContentAccess = false
            settings.cacheMode = WebSettings.LOAD_NO_CACHE
            settings.textZoom = 105
            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(view: WebView?, request: WebResourceRequest?): WebResourceResponse? {
                    if (!BuildConfig.PLAY_DISTRIBUTION) return null
                    val url = request?.url
                    val origin = Uri.parse(ACCOUNT_PORTAL_BASE)
                    if (url != null && url.scheme == "https" && url.host == origin.host && url.port == origin.port && url.path in PLAY_ACCOUNT_API) return null
                    return WebResourceResponse("text/plain", "UTF-8", 403, "Blocked", emptyMap(), "Blocked".byteInputStream())
                }

                override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                    if (BuildConfig.PLAY_DISTRIBUTION) return true
                    val url = request?.url?.toString() ?: return false
                    return if (url.startsWith(ACCOUNT_PORTAL_BASE)) {
                        false
                    } else {
                        runCatching { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url))) }
                        true
                    }
                }

                override fun onPageFinished(view: WebView?, url: String?) {
                    super.onPageFinished(view, url)
                    view?.let(::applyMobileWebStyle)
                }
            }
            clearCache(true)
            if (BuildConfig.PLAY_DISTRIBUTION) {
                val html = context.assets.open("play-account.html").bufferedReader().use { it.readText() }
                    .replace("__PLAY_ACCOUNT_TAB__", tab)
                loadDataWithBaseURL("$ACCOUNT_PORTAL_BASE/", html, "text/html", "UTF-8", null)
            } else loadUrl("$ACCOUNT_PORTAL_BASE/account.html#$tab")
        }
        setContentView(webView)

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (webView.canGoBack()) webView.goBack() else finish()
            }
        })
    }

    override fun onDestroy() {
        webView.stopLoading()
        webView.destroy()
        super.onDestroy()
    }
}
