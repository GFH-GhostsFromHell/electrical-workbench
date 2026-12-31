package com.gfh.electricalworkbench

import android.content.Context
import android.graphics.BitmapFactory
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.clipRect
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.painter.BitmapPainter
import androidx.compose.ui.graphics.painter.Painter
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.delay
import java.time.LocalDate

/** The job sites Home shows, one a day. home-day.js, WorkbenchRoot.swift and HomeDays.cs keep the same order,
 *  so every app shows the same place on the same day. */
internal object HomeDays {
    val places = listOf("nuclear", "winery", "highrise", "satellite", "hospital", "mine", "school", "switchyard", "care", "solar", "factory", "water")

    /** Whole days on this device's calendar, so a clock change never skips or repeats a picture. */
    fun place(day: LocalDate): String = places[Math.floorMod(day.toEpochDay(), places.size.toLong()).toInt()]

    fun file(day: LocalDate, theme: String): String {
        val version = if (theme == "midnight" || theme == "workshop") theme else "daylight"
        return "home-days/${place(day)}-$version.webp"
    }

    fun picture(context: Context, file: String): Painter? = runCatching {
        context.assets.open(file).use { BitmapFactory.decodeStream(it) }?.let { BitmapPainter(it.asImageBitmap()) }
    }.getOrNull()
}

/** Today on this device. It is checked every minute, so an open Home changes at midnight and after the phone has slept. */
@Composable
private fun homeDay(): LocalDate {
    var day by remember { mutableStateOf(LocalDate.now()) }
    LaunchedEffect(Unit) {
        while (true) {
            day = LocalDate.now()
            delay(60_000L - System.currentTimeMillis() % 60_000L)
        }
    }
    return day
}

/** Home: the day's job site in the theme's colours, once, behind the heading. It scrolls away with the page
 *  and fades into it. High Contrast has no picture. The website, iPhone and Windows look the same. */
@Composable
internal fun Modifier.homeScene(): Modifier {
    if (EWColors.selectedTheme == "contrast") return this
    val file = HomeDays.file(homeDay(), EWColors.selectedTheme)
    val context = LocalContext.current
    // The transmission line from sign-in stands in if the picture cannot be read.
    val line = painterResource(when (EWColors.selectedTheme) {
        "midnight" -> R.drawable.sign_in_scene_midnight
        "workshop" -> R.drawable.sign_in_scene_workshop
        else -> R.drawable.sign_in_scene
    })
    val today = remember(file) { HomeDays.picture(context, file) }
    val page = EWColors.background
    return drawBehind {
        // As wide as the phone. A tablet keeps it to the side.
        val wide = minOf(size.width, 600.dp.toPx())
        val full = Size(wide, wide * 9f / 16f)
        val left = size.width - full.width
        val band = full.height * 0.74f
        clipRect(left = left, bottom = band) {
            if (today != null) translate(left, 0f) { with(today) { draw(Size(full.width, full.width * 800f / 1920f)) } }
            else translate(left, -full.height * 0.08f) { with(line) { draw(full) } }
            // The page's own colour covers the left side, where the words are, and the lower edge.
            drawRect(Brush.horizontalGradient(0f to page.copy(alpha = 0.92f), 0.6f to page.copy(alpha = 0.89f), 1f to page.copy(alpha = 0f),
                startX = left, endX = size.width), Offset(left, 0f), Size(full.width, band))
            drawRect(Brush.verticalGradient(0.55f to page.copy(alpha = 0f), 1f to page, startY = 0f, endY = band),
                Offset(left, 0f), Size(full.width, band))
        }
    }
}

/** The heading beside the picture. It keeps to the left, where the picture is faint. */
@Composable
internal fun HomeHeading(title: String, subtitle: String) {
    Column(Modifier.fillMaxWidth(0.6f).heightIn(min = 124.dp).padding(top = 6.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(title, color = EWColors.text, fontSize = 24.sp, fontWeight = FontWeight.Bold, lineHeight = 29.sp)
        Text(subtitle, color = EWColors.muted, fontSize = 13.sp, lineHeight = 18.sp)
    }
}
