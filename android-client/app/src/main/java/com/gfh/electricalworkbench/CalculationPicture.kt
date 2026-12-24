package com.gfh.electricalworkbench

import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import org.json.JSONObject

/** One calculated result, with the exact inputs it came from. */
internal data class CalculatedPicture(
    val kind: String,
    val text: String,
    val fields: Map<String, String>,
    val data: Map<String, Double> = emptyMap()
) {
    fun json(): String = JSONObject().apply {
        put("kind", kind)
        put("text", text)
        put("fields", JSONObject(fields))
        put("data", JSONObject(data.filterValues { it.isFinite() }))
    }.toString()
}

/** The drawing code is the same bundled file the website uses. The page has no network, file or app access. */
internal fun calculationPictureHtml(script: String, payload: String, theme: String): String {
    val shown = if (theme in setOf("daylight", "midnight", "workshop", "contrast")) theme else "daylight"
    val text = if (shown == "midnight" || shown == "contrast") "#f2f7ff" else "#14283e"
    return "<!doctype html><html lang=\"en\" data-ewb-theme=\"" + shown + "\"><head><meta charset=\"utf-8\">" +
        "<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">" +
        "<style>html,body{margin:0;background:transparent;color:" + text + "}.ewb-visual{margin:0!important}</style></head><body><main id=\"picture\"></main>" +
        "<script>" + script + "</script><script>EWBVisuals.render(document.getElementById('picture')," +
        payload.replace("<", "\\u003c").replace("\u2028", "\\u2028").replace("\u2029", "\\u2029") + ");</script></body></html>"
}

/** Shows the result as equipment. Callers pass null as soon as an input changes, so an old answer is never drawn. */
@Composable
internal fun CalculationPicture(picture: CalculatedPicture?) {
    if (picture == null) return
    val context = LocalContext.current
    val theme = EWColors.selectedTheme
    key(picture, theme) {
        val html = remember {
            runCatching {
                calculationPictureHtml(
                    context.assets.open("worksheet-visuals.js").bufferedReader().use { it.readText() },
                    picture.json(), theme
                )
            }.getOrNull()
        }
        if (html != null) {
            var contentHeight by remember { mutableIntStateOf(1) }
            AndroidView(
                modifier = Modifier.fillMaxWidth().height(contentHeight.dp),
                factory = { ctx ->
                    WebView(ctx).apply {
                        settings.javaScriptEnabled = true
                        settings.allowFileAccess = false
                        settings.allowContentAccess = false
                        settings.blockNetworkLoads = true
                        setBackgroundColor(android.graphics.Color.TRANSPARENT)
                        isVerticalScrollBarEnabled = false
                        webViewClient = object : WebViewClient() {
                            override fun onPageFinished(view: WebView, url: String?) = measure(view, 6)
                            private fun measure(view: WebView, tries: Int) {
                                view.evaluateJavascript("Math.ceil(document.getElementById('picture').getBoundingClientRect().height)") { value ->
                                    val height = value?.toIntOrNull() ?: 0
                                    if (height > 0) contentHeight = height.coerceAtMost(4000)
                                    if (tries > 0) view.postDelayed({ measure(view, tries - 1) }, 150)
                                }
                            }
                        }
                        loadDataWithBaseURL(null, html, "text/html", "UTF-8", null)
                    }
                },
                onRelease = { it.destroy() }
            )
        }
    }
}
