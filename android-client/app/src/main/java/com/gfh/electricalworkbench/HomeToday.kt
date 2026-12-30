package com.gfh.electricalworkbench

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.util.Locale

/** The newest bulletin, asked for at most every half hour while Home is open. Without an answer the plain link stays. */
internal object TodayNews {
    var latest by mutableStateOf<PlayNewsItem?>(null)
        private set
    private var askedAt = 0L

    suspend fun ask() {
        val time = android.os.SystemClock.elapsedRealtime()
        if (askedAt != 0L && time - askedAt < 1_800_000L) return
        askedAt = time
        val found = withContext(Dispatchers.IO) { runCatching { loadPlayNews().items.firstOrNull() }.getOrNull() }
        if (found != null) latest = found else askedAt = time - 1_500_000L
    }
}

/** The last saved project of the signed-in account, newest date first; the later record wins a tie. */
internal data class LastProject(val name: String, val saved: String)

internal fun lastProject(projects: List<JSONObject>): LastProject? = projects
    .filter { it.optString("name").ifBlank { it.optString("title") }.isNotBlank() }
    .map { row ->
        val date = listOf("updated", "updatedAt", "saved", "savedAt", "created", "createdAt", "date")
            .map { row.optString(it) }.firstOrNull { it.length >= 10 && parseLocalDate(it.take(10)) != null }.orEmpty()
        LastProject(row.optString("name").ifBlank { row.optString("title") }.trim().take(80), date)
    }.reduceOrNull { best, next -> if (next.saved >= best.saved) next else best }

internal fun LastProject.detail(): String = parseLocalDate(saved.take(10))
    ?.let { "Project, saved " + it.format(DateTimeFormatter.ofPattern("MMMM d", Locale.CANADA)) } ?: "Saved project"

/** Weather, the newest bulletin, the quiz and the lightning tracker, as on the website and the other apps. */
@Composable
internal fun HomeToday(onNews: () -> Unit, onQuiz: () -> Unit, onLightning: () -> Unit) {
    LaunchedEffect(Unit) { while (true) { SignInSky.ask(); TodayNews.ask(); delay(60_000L) } }
    SectionLine(LocalDate.now().format(DateTimeFormatter.ofPattern("EEEE, MMMM d", Locale.CANADA)))
    Surface(Modifier.fillMaxWidth(), shape = RoundedCornerShape(10.dp), color = EWColors.card,
        border = BorderStroke(1.dp, EWColors.hairline)) {
        Column {
            SignInSky.now?.let { weather ->
                TodayRow(if (weather.sky == "clear" && weather.night) "night" else weather.sky,
                    weather.line.substringBefore(" · "), weather.line.substringAfter(" · ", ""), null)
                TodayRule()
            }
            val news = TodayNews.latest
            TodayRow("news", news?.title ?: "Code updates",
                news?.let { listOf(it.type, it.date).filter(String::isNotBlank).joinToString(", ") } ?: "CEC and Ontario bulletins", onNews)
            TodayRule()
            TodayRow("check", "Daily Red Seal quiz", "25 practice questions", onQuiz)
            TodayRule()
            TodayRow("bolt", "Lightning tracker", "Distance to your site and stand-down timer", onLightning)
        }
    }
}

@Composable
private fun TodayRule() = Box(Modifier.fillMaxWidth().height(1.dp).background(EWColors.hairline))

@Composable
private fun TodayRow(icon: String, title: String, detail: String, onOpen: (() -> Unit)?) {
    val row = if (onOpen == null) Modifier.semantics(mergeDescendants = true) {} else Modifier.clickable(role = Role.Button, onClick = onOpen)
    Row(row.fillMaxWidth().heightIn(min = 56.dp).padding(horizontal = 13.dp, vertical = 9.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        LineIcon(icon)
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(title, color = EWColors.text, fontSize = 15.sp, lineHeight = 19.sp, fontWeight = FontWeight.SemiBold,
                maxLines = 2, overflow = TextOverflow.Ellipsis)
            if (detail.isNotBlank()) Text(detail, color = EWColors.muted, fontSize = 12.sp, lineHeight = 16.sp)
        }
    }
}
