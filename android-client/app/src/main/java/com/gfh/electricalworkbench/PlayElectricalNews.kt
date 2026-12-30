package com.gfh.electricalworkbench

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URI
import java.net.URL
import java.util.Locale

internal fun isOfficialPlayNewsUrl(value: String): Boolean = runCatching {
    val uri = URI(value)
    uri.scheme.equals("https", ignoreCase = true) && uri.rawUserInfo == null &&
        (uri.port == -1 || uri.port == 443) &&
        uri.host?.lowercase(Locale.ROOT) in setOf("esasafe.com", "www.esasafe.com")
}.getOrDefault(false)

internal data class PlayNewsItem(val title: String, val type: String, val date: String, val url: String, val summary: String)
internal data class PlayNewsSnapshot(val items: List<PlayNewsItem>, val polledAt: String, val status: String)

internal fun loadPlayNews(): PlayNewsSnapshot {
    val connection = URL(BuildConfig.PORTAL_ORIGIN + "/api/public/news/electrical").openConnection() as HttpURLConnection
    connection.instanceFollowRedirects = false
    connection.connectTimeout = 15000
    connection.readTimeout = 20000
    connection.setRequestProperty("Accept", "application/json")
    try {
        check(connection.responseCode == 200) { "Feed unavailable" }
        val body = connection.inputStream.bufferedReader().use { reader ->
            val out = StringBuilder()
            val buf = CharArray(4096)
            while (true) {
                val count = reader.read(buf)
                if (count < 0) break
                check(out.length + count <= 2_000_000) { "Feed too large" }
                out.append(buf, 0, count)
            }
            out.toString()
        }
        val json = JSONObject(body)
        val source = json.optJSONArray("items")
        val items = buildList {
            if (source != null) for (i in 0 until minOf(source.length(), 500)) {
                val entry = source.optJSONObject(i) ?: continue
                val url = entry.optString("url")
                val title = entry.optString("title").trim()
                if (title.isBlank() || !isOfficialPlayNewsUrl(url)) continue
                add(PlayNewsItem(title.take(500), entry.optString("type").take(100),
                    entry.optString("dateLabel").take(100), url, entry.optString("summary").take(2000)))
            }
        }
        return PlayNewsSnapshot(items, json.optString("polledAt"), json.optString("status"))
    } finally { connection.disconnect() }
}

@Composable
internal fun PlayElectricalNews(onClose: () -> Unit) {
    val context = LocalContext.current
    var refresh by remember { mutableIntStateOf(0) }
    var loading by remember { mutableStateOf(true) }
    var failed by remember { mutableStateOf(false) }
    var snapshot by remember { mutableStateOf<PlayNewsSnapshot?>(null) }
    var filter by remember { mutableStateOf("All") }
    BackHandler(onBack = onClose)
    LaunchedEffect(refresh) {
        loading = true
        failed = false
        val result = withContext(Dispatchers.IO) { runCatching { loadPlayNews() } }
        result.onSuccess { snapshot = it }.onFailure { failed = true }
        loading = false
    }
    MWPage("Electrical code updates", "Official ESA bulletins and notices. Verify current requirements at the source.") {
        OutlinedButton(onClick = onClose, modifier = Modifier.fillMaxWidth()) { Text("Back to workspace") }
        MWCard("Official sources") {
            OutlinedButton(onClick = { openExternal(context, "https://esasafe.com/electrical-products/bulletins/") }, modifier = Modifier.fillMaxWidth()) { Text("ESA public bulletins") }
            OutlinedButton(onClick = { openExternal(context, "https://esasafe.com/code-technical/") }, modifier = Modifier.fillMaxWidth()) { Text("ESA code and technical resources") }
            Text("The feed is informational. Read the official notice and check the applicable code edition before acting.", fontSize = 12.sp, color = EWColors.muted)
        }
        Button(onClick = { refresh++ }, enabled = !loading, modifier = Modifier.fillMaxWidth()) { Text("Refresh official feed") }
        if (loading) CircularProgressIndicator()
        if (failed) Text("Unable to refresh the feed. Use the official links above. Any previously loaded items may be out of date.", color = EWColors.warning)
        snapshot?.let { data ->
            if (data.polledAt.isNotBlank()) Text("Source checked: " + data.polledAt, fontSize = 12.sp, color = EWColors.muted)
            if (data.status.isNotBlank()) Text(data.status, fontSize = 12.sp, color = EWColors.muted)
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                for (kind in listOf("All","OESC Bulletin","CEC/OESC Code Notice")) {
                    OutlinedButton(onClick = { filter = kind }, modifier = Modifier.fillMaxWidth()) {
                        Text(if (filter == kind) "Selected: " + kind else kind)
                    }
                }
            }
            val visible = data.items.filter { filter == "All" || it.type == filter }
            if (visible.isEmpty()) Text(if (data.items.isEmpty()) "No source items available. Check the official ESA links." else "No items match this filter.")
            for (item in visible) MWCard(item.title) {
                Text(listOf(item.type, item.date).filter { it.isNotBlank() }.joinToString(" · "), fontWeight = FontWeight.SemiBold, fontSize = 12.sp)
                if (item.summary.isNotBlank()) Text(item.summary, fontSize = 13.sp)
                OutlinedButton(onClick = { if (isOfficialPlayNewsUrl(item.url)) openExternal(context, item.url) }, modifier = Modifier.fillMaxWidth()) { Text("Read official notice") }
            }
        }
    }
}
