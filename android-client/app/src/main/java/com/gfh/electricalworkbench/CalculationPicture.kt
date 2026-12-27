package com.gfh.electricalworkbench

import android.webkit.WebChromeClient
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

/** The fuse or breaker a native screen has just sized: the same panel the worksheets show. It picks a type and never changes the size. */
internal data class SizedDevice(val title: String, val job: String, val amps: Double, val volts: Double, val phases: Int) {
    fun json(): String = JSONObject().put("note", "").put("devices", org.json.JSONArray().put(
        JSONObject().put("title", title).put("job", job).put("amps", amps).put("volts", volts).put("phases", phases))).toString()
}

/** The page has no network, file or app access. It reports the height it needs in its title. */
internal fun sizedDeviceHtml(scripts: List<String>, styles: String, payload: String, theme: String): String {
    val shown = if (theme in setOf("daylight", "midnight", "workshop", "contrast")) theme else "daylight"
    return "<!doctype html><html lang=\"en\" data-ewb-theme=\"" + shown + "\"><head><meta charset=\"utf-8\">" +
        "<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><style>" + styles +
        "html body{margin:0!important;padding:0!important;min-height:0!important;background:transparent!important}.device-panel{margin:0!important}</style></head><body><section id=\"device\"></section>" +
        scripts.joinToString("") { "<script>$it</script>" } + "<script>EWBDeviceViewer.page(document.getElementById('device')," +
        payload.replace("<", "\\u003c").replace("\u2028", "\\u2028").replace("\u2029", "\\u2029") + ");</script></body></html>"
}

/** Callers pass null as soon as an input changes or the size does not pass, so a wrong size is never drawn. */
@Composable
internal fun SizedDevicePanel(device: SizedDevice?) {
    if (device == null || device.volts > 600) return
    val context = LocalContext.current
    val theme = EWColors.selectedTheme
    key(device, theme) {
        val html = remember {
            fun asset(name: String) = context.assets.open(name).bufferedReader().use { it.readText() }
            runCatching { sizedDeviceHtml(listOf(asset("fuse-math.js"), asset("device-viewer.js")), asset("workbench-themes.css"), device.json(), theme) }.getOrNull()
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
                        webChromeClient = object : WebChromeClient() {
                            override fun onReceivedTitle(view: WebView?, title: String?) {
                                val height = title?.removePrefix("height:")?.toIntOrNull() ?: 0
                                if (height > 0) contentHeight = height.coerceAtMost(4000)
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
