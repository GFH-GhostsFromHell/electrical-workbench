package com.gfh.electricalworkbench

import android.animation.ValueAnimator
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.State
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import kotlin.math.PI
import kotlin.math.floor
import kotlin.math.sin

/** Toronto's weather for the picture behind sign-in. The portal reads it from Environment Canada; the
 *  request carries nothing about the person. Without an answer, as when offline, the picture stays plain. */
internal data class SignInWeather(val sky: String, val line: String, val night: Boolean)

private val SKY_NAMES = mapOf("clear" to "Clear", "cloudy" to "Cloudy", "fog" to "Fog", "rain" to "Rain", "snow" to "Snow")

internal fun signInWeather(answer: String): SignInWeather? = try {
    val json = JSONObject(answer)
    val sky = if (json.isNull("sky")) "" else json.optString("sky")
    SKY_NAMES[sky]?.let { name ->
        val words = if (json.isNull("words")) name else json.optString("words").take(60).ifBlank { name }
        val warmth = if (json.isNull("celsius")) "" else ", " + json.getInt("celsius").toString().replace('-', '−') + " °C"
        SignInWeather(sky, "Toronto: $words$warmth · Environment Canada", json.optBoolean("night"))
    }
} catch (_: org.json.JSONException) { null }

internal object SignInSky {
    var now by mutableStateOf<SignInWeather?>(null)
        private set
    private var askedAt = 0L

    suspend fun ask() {
        val time = android.os.SystemClock.elapsedRealtime()
        if (askedAt != 0L && time - askedAt < 600_000L) return
        askedAt = time
        now = withContext(Dispatchers.IO) {
            try {
                val c = URL(BuildConfig.PORTAL_ORIGIN + "/api/public/weather").openConnection() as HttpURLConnection
                c.connectTimeout = 15_000
                c.readTimeout = 60_000
                c.instanceFollowRedirects = false
                c.setRequestProperty("Accept", "application/json")
                try { if (c.responseCode == 200) signInWeather(c.inputStream.bufferedReader().use { it.readText().take(4_000) }) else null }
                finally { c.disconnect() }
            } catch (_: java.io.IOException) { null }
        }
        // Try again soon after a failure, not on every redraw.
        if (now == null) askedAt = time - 540_000L
    }
}

/** Drawn over the picture and under the form. The numbers match the website, iPhone and Windows. */
@Composable
internal fun signInSky(): Modifier {
    LaunchedEffect(Unit) { while (true) { SignInSky.ask(); delay(60_000L) } }
    val weather = SignInSky.now ?: return Modifier
    val moves = weather.sky in setOf("rain", "snow") && ValueAnimator.areAnimatorsEnabled()
    val time: State<Float>? = if (moves) rememberInfiniteTransition(label = "sky")
        .animateFloat(0f, 1f, infiniteRepeatable(tween(12_000, easing = LinearEasing)), label = "sky") else null
    val dark = EWColors.selectedTheme == "midnight"
    return Modifier.drawBehind { drawSky(weather, dark, time?.value ?: 0f) }
}

private fun part(n: Double) = (n - floor(n)).toFloat()

/** Midnight is a night picture: a moon in place of the sun, darker haze and paler rain. */
private fun DrawScope.drawSky(weather: SignInWeather, dark: Boolean, t: Float) {
    val w = size.width
    val h = size.height
    fun veil(vararg stops: Pair<Float, Color>) = drawRect(Brush.verticalGradient(*stops))
    fun tint(day: Long, night: Long) = Color(if (dark) night else day)
    when (weather.sky) {
        "clear" -> if (dark || !weather.night) {
            val sun = if (w > h) Offset(w * .54f, h * .12f) else Offset(w * .86f, h * .07f)
            drawRect(Brush.radialGradient(0f to tint(0xF2FFD666, 0x66BED6F0), .3f to tint(0x73FFE496, 0x1F96B9DC), 1f to tint(0x00FFECB4, 0x0096B9DC),
                center = sun, radius = maxOf(w, h) * .38f))
            drawCircle(tint(0xFFFFCF4D, 0xFFE6EEFA), minOf(w, h) * .045f, sun)
        }
        "cloudy" -> veil(0f to tint(0x808A9CAC, 0x99344658), .75f to tint(0x1F8A9CAC, 0x26344658), 1f to tint(0x1F8A9CAC, 0x26344658))
        "fog" -> veil(0f to tint(0x8CECF0F3, 0x594E6276), .55f to tint(0xE0ECF0F3, 0xB34E6276), 1f to tint(0xCCECF0F3, 0x994E6276))
        "rain" -> {
            veil(0f to tint(0x8074899A, 0x8026384A), 1f to tint(0x4074899A, 0x4026384A))
            for (i in 0 until 90) {
                val y = part(i * .7548777 + t * (12 + i % 5)) * 1.1f - .05f
                val x = part(i * .6180339) * 1.1f - y * .06f
                drawLine(tint(0x803A607E, 0x73A8CCE6), Offset(x * w, y * h), Offset(x * w - h * .0022f, y * h + h * .036f),
                    1.4f * density, StrokeCap.Round)
            }
        }
        "snow" -> {
            veil(0f to tint(0x8C8498A9, 0x732C3E52), 1f to tint(0x338498A9, 0x262C3E52))
            for (i in 0 until 90) {
                val y = part(i * .7548777 + t * (1 + i % 2)) * 1.06f - .03f
                val x = part(i * .6180339) + .012f * sin(2 * PI * (2 * t + i * .37)).toFloat()
                drawCircle(Color(0xF2FFFFFF), (1.4f + i % 4 * .8f) * density, Offset(x * w, y * h))
            }
        }
    }
}
