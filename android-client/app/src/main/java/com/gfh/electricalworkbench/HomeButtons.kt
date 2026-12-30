package com.gfh.electricalworkbench

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/** Two buttons share a row only while the longest word, "commissioning", fits in half of it. */
internal fun homeButtonColumns(widthDp: Float, fontScale: Float): Int = if (widthDp / fontScale >= 235f) 2 else 1

/** Buttons side by side, or one per row on narrow screens and with large text, so no word is broken. */
@Composable
internal fun HomeButtons(vararg buttons: Pair<String, () -> Unit>) {
    BoxWithConstraints(Modifier.fillMaxWidth()) {
        val columns = homeButtonColumns(maxWidth.value, LocalDensity.current.fontScale)
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            buttons.toList().chunked(columns).forEach { row ->
                Row(Modifier.fillMaxWidth().height(IntrinsicSize.Min), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    row.forEach { (label, open) ->
                        OutlinedButton(
                            onClick = open,
                            modifier = Modifier.weight(1f).fillMaxHeight().heightIn(min = 48.dp),
                            shape = RoundedCornerShape(20.dp),
                            contentPadding = PaddingValues(horizontal = 8.dp, vertical = 8.dp)
                        ) { Text(label, textAlign = TextAlign.Center) }
                    }
                }
            }
        }
    }
}

/** A section name on a line that ends in a terminal, as on a one-line drawing. The line is decorative. */
@Composable
internal fun SectionLine(name: String) {
    Row(Modifier.fillMaxWidth().padding(top = 4.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(name, color = EWColors.text, fontSize = 17.sp, fontWeight = FontWeight.SemiBold)
        Box(Modifier.weight(1f).padding(start = 12.dp).height(1.dp).background(EWColors.hairline))
        Box(Modifier.size(7.dp).border(1.5.dp, EWColors.primary, CircleShape))
    }
}

/** One tab of the bottom bar. Every tab takes an equal share, so the last one is never cut off. */
@Composable
internal fun RowScope.MobileTabItem(selected: Boolean, onClick: () -> Unit, icon: ImageVector, label: String, active: Color, idle: Color) {
    val color = if (selected) active else idle
    // Tabs cannot grow, so their labels stop growing at 1.3 times. The page text keeps following the phone's setting.
    val size = 11f * minOf(1f, 1.3f / LocalDensity.current.fontScale)
    Column(
        modifier = Modifier.weight(1f).heightIn(min = 64.dp).selectable(selected = selected, role = Role.Tab, onClick = onClick).padding(vertical = 7.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Icon(icon, null, tint = color)
        Text(label, color = color, fontSize = size.sp, letterSpacing = 0.sp, maxLines = 1, softWrap = false)
        if (selected) Box(Modifier.padding(top = 4.dp).size(24.dp, 3.dp).background(active, RoundedCornerShape(2.dp)))
    }
}
