package com.gfh.electricalworkbench

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.drawscope.clipRect
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/** Home: the sign-in picture in the theme's colours, once, behind the heading. It scrolls away with the page
 *  and fades into it. High Contrast has no picture. The website, iPhone and Windows look the same. */
@Composable
internal fun Modifier.homeScene(): Modifier {
    if (EWColors.selectedTheme == "contrast") return this
    val picture = painterResource(when (EWColors.selectedTheme) {
        "midnight" -> R.drawable.sign_in_scene_midnight
        "workshop" -> R.drawable.sign_in_scene_workshop
        else -> R.drawable.sign_in_scene
    })
    val page = EWColors.background
    return drawBehind {
        val full = Size(320.dp.toPx(), 180.dp.toPx())
        val left = size.width - full.width
        val band = 138.dp.toPx()
        clipRect(left = left, bottom = band) {
            translate(left, -20.dp.toPx()) { with(picture) { draw(full, alpha = 0.8f) } }
            // The page's own colour covers the left side, where the words are, and the lower edge.
            drawRect(Brush.horizontalGradient(0f to page, 0.25f to page, 0.75f to page.copy(alpha = 0f),
                startX = left, endX = size.width), Offset(left, 0f), Size(full.width, band))
            drawRect(Brush.verticalGradient(0.55f to page.copy(alpha = 0f), 1f to page, startY = 0f, endY = band),
                Offset(left, 0f), Size(full.width, band))
        }
    }
}

/** The heading beside the picture. It keeps to the left, so words never run over the tower. */
@Composable
internal fun HomeHeading(title: String, subtitle: String) {
    Column(Modifier.fillMaxWidth(0.66f).heightIn(min = 96.dp).padding(top = 6.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(title, color = EWColors.text, fontSize = 24.sp, fontWeight = FontWeight.Bold, lineHeight = 29.sp)
        Text(subtitle, color = EWColors.muted, fontSize = 13.sp, lineHeight = 18.sp)
    }
}
