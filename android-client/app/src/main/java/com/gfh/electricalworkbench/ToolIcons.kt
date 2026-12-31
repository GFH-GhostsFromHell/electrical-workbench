package com.gfh.electricalworkbench

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.addPathNodes
import androidx.compose.ui.unit.dp

/** Line drawings shared with the Windows app (Icons.cs) and the web tool finder: one per tool, or one per kind of work. */
private val toolDrawings = mapOf(
    "bend" to "M3 21V14A10 10 0 0 1 13 4H21M8 21V14A5 5 0 0 1 13 9H21M3 21H8M21 4V9",
    "bolt" to "M13.5 2L4.5 13.5H11L9.5 22L19.5 9.5H12.5Z",
    "box" to "M12 2.5L20.5 7V17L12 21.5L3.5 17V7ZM3.5 7L12 11.5L20.5 7M12 11.5V21.5",
    "calculator" to "M5 2.5H19V21.5H5ZM8 6H16V9.5H8ZM8.5 13.5H8.6M12 13.5H12.1M15.5 13.5H15.6M8.5 17.5H8.6M12 17.5H12.1M15.5 17.5H15.6",
    "career" to "M12 2.5A9.5 9.5 0 1 1 12 21.5A9.5 9.5 0 1 1 12 2.5M12 6.5V12L16 14.5",
    "check" to "M5 3.5H19V21.5H5ZM9 2H15V5.5H9ZM8.5 13L11 15.5L15.5 10.5",
    "code" to "M4 4.5C7 3 10 3.5 12 5.5C14 3.5 17 3 20 4.5V19.5C17 18 14 18.5 12 20.5C10 18.5 7 18 4 19.5ZM12 5.5V20.5",
    "conduit" to "M12 2.5A9.5 9.5 0 1 1 12 21.5A9.5 9.5 0 1 1 12 2.5M12 5.5A3 3 0 1 1 12 11.5A3 3 0 1 1 12 5.5M8 12A3 3 0 1 1 8 18A3 3 0 1 1 8 12M16 12A3 3 0 1 1 16 18A3 3 0 1 1 16 12",
    "drawing" to "M3 21V3L21 21ZM7.5 16.5V12.5L11.5 16.5Z",
    "folder" to "M2.5 5H9.5L11.5 7.5H21.5V19.5H2.5ZM2.5 11H21.5",
    "ground" to "M12 3V12M4 12H20M7 16H17M10 20H14",
    "open" to "M1.5 15H6M8 15A1 1 0 1 1 6 15A1 1 0 1 1 8 15M7.8 14.3L16.5 7.5M18 15A1 1 0 1 1 16 15A1 1 0 1 1 18 15M18 15H22.5",
    "clear" to "M12 7.5A4.5 4.5 0 1 1 12 16.5A4.5 4.5 0 1 1 12 7.5M12 2V4M12 20V22M2 12H4M20 12H22M4.9 4.9L6.3 6.3M17.7 17.7L19.1 19.1M4.9 19.1L6.3 17.7M17.7 6.3L19.1 4.9",
    "night" to "M19.5 14.5A8 8 0 0 1 9.5 4.5A8 8 0 1 0 19.5 14.5Z",
    "cloudy" to "M7 18.5A4.2 4.2 0 0 1 6.6 10.1A5.6 5.6 0 0 1 17.3 9.2A4.7 4.7 0 0 1 17 18.5Z",
    "fog" to "M7 14.5A4 4 0 0 1 6.6 6.6A5.4 5.4 0 0 1 17 5.7A4.4 4.4 0 0 1 17 14.5ZM4 18H20M7 21.5H17",
    "rain" to "M7 14.5A4 4 0 0 1 6.6 6.6A5.4 5.4 0 0 1 17 5.7A4.4 4.4 0 0 1 17 14.5ZM8 17.5L7 20.5M12.5 17.5L11.5 20.5M17 17.5L16 20.5",
    "snow" to "M7 14.5A4 4 0 0 1 6.6 6.6A5.4 5.4 0 0 1 17 5.7A4.4 4.4 0 0 1 17 14.5ZM8 18V18.1M12 20.5V20.6M16 18V18.1M8 21.5V21.6M16 21.5V21.6",
    "line" to "M12 2.5V8M7 8H17M7 8V12.5M17 8V12.5M5 12.5H9V16.5H5ZM15 12.5H19V16.5H15ZM7 16.5V21.5M17 16.5V21.5",
    "meter" to "M5 2.5H19V21.5H5ZM8 5.5H16V10H8ZM12 12.5A3 3 0 1 1 12 18.5A3 3 0 1 1 12 12.5M12 15.5L13.8 13.7",
    "motor" to "M12 4A8 8 0 1 1 12 20A8 8 0 1 1 12 4M8.5 15.5V8.8L12 13L15.5 8.8V15.5M1.5 12H4M20 12H22.5",
    "news" to "M3 4.5H17.5V19.5H5A2 2 0 0 1 3 17.5ZM17.5 9H21V17.5A2 2 0 0 1 17.5 18.5M6.5 8.5H14M6.5 12H14M6.5 15.5H11",
    "panel" to "M5 2.5H19V21.5H5ZM8 6.5H11M13 6.5H16M8 10.5H11M13 10.5H16M8 14.5H11M13 14.5H16M12 5V16M9.5 18.8H14.5",
    "pole" to "M12 2.5V21.5M5 6H19M7.5 10.5H16.5M5 6V4M19 6V4M8 21.5H16",
    "power" to "M2 12C4 4 7 4 9 12C11 20 14 20 16 12C17.5 6 19.5 5 22 9M2 21H22",
    "pullbox" to "M5 5H19V19H5ZM1.5 9.5H5M1.5 14.5H5M19 9.5H22.5M19 14.5H22.5M9 9H15V15H9Z",
    "quote" to "M5 2.5H15L19 6.5V21.5H5ZM15 2.5V6.5H19M12 9.5V18.5M14.3 11.3C13.5 10.2 9.7 10.2 9.7 12.2C9.7 14.4 14.3 13.6 14.3 15.9C14.3 17.9 10.3 17.9 9.5 16.6",
    "search" to "M10.5 4A6.5 6.5 0 1 1 10.5 17A6.5 6.5 0 1 1 10.5 4M15.3 15.3L21 21",
    "shield" to "M12 2.5L20 5.5V11.5C20 16.5 16.8 20 12 21.5C7.2 20 4 16.5 4 11.5V5.5ZM8.5 12L11 14.5L15.5 9.5",
    "study" to "M1.5 9L12 4L22.5 9L12 14ZM6 11.5V16.5C8 19.2 16 19.2 18 16.5V11.5M22.5 9V15",
    "transformer" to "M8.7 6A6 6 0 1 1 8.7 18A6 6 0 1 1 8.7 6M15.3 6A6 6 0 1 1 15.3 18A6 6 0 1 1 15.3 6",
    "tray" to "M4 3V21M20 3V21M4 6H20M4 12H20M4 18H20",
    "trench" to "M2 7H7L9 20H15L17 7H22M12 14.5A2.5 2.5 0 1 1 12 19.5A2.5 2.5 0 1 1 12 14.5M10.5 3L12 4.5L13.5 3"
)
private val drawingByTool = mapOf(
    "conduit-marks" to "bend",
    "bender-calibrate" to "bend",
    "pull-box" to "pullbox",
    "burial-depth" to "trench",
    "strut-rack" to "tray",
    "conduit-fill" to "conduit",
    "box-fill" to "box",
    "wire-connector-selector" to "conduit",
    "conductor-drop" to "bolt",
    "service-demand" to "panel",
    "transformer" to "transformer",
    "motor" to "motor",
    "motor-drive-select" to "motor",
    "refrigeration" to "motor",
    "fire-pump" to "motor",
    "motor-control" to "motor",
    "relay-trainer" to "motor",
    "grounding" to "ground",
    "substation-grounding" to "ground",
    "transformer-from-loads" to "transformer",
    "complete-circuit" to "bolt",
    "home-circuits" to "bolt",
    "lighting-control" to "panel",
    "splitter-planner" to "bolt",
    "calculation-report" to "quote",
    "relay" to "meter",
    "fault" to "meter",
    "nameplates" to "meter",
    "one-line" to "line",
    "panel-designer" to "panel",
    "power" to "power",
    "fault-current" to "power",
    "takeoff" to "drawing", "symbol-count" to "drawing",
    "quote" to "quote",
    "code-reference" to "code",
    "code-updates" to "news",
    "safety" to "shield",
    "quiz" to "study",
    "career" to "career"
)
private val drawingByGroup = mapOf(
    "Installation" to "bend",
    "Powerline & Utility" to "pole",
    "Calculations" to "calculator",
    "Power & Protection" to "power",
    "Troubleshooting" to "meter",
    "Testing & Commissioning" to "check",
    "Code Reference" to "code"
)
private val drawn = mutableMapOf<String, ImageVector>()

internal fun toolDrawing(id: String, group: String): String = drawingByTool[id] ?: drawingByGroup[group] ?: "folder"

private fun vector(name: String): ImageVector = drawn.getOrPut(name) {
    ImageVector.Builder(name, 24.dp, 24.dp, 24f, 24f).addPath(
        pathData = addPathNodes(toolDrawings.getValue(if (name in toolDrawings) name else "folder")),
        stroke = SolidColor(Color.Black), strokeLineWidth = 1.7f,
        strokeLineCap = StrokeCap.Round, strokeLineJoin = StrokeJoin.Round
    ).build()
}

/** A drawing on its own, in the theme's colour. Decorative: words are always beside it. */
@Composable
internal fun LineIcon(name: String) {
    Icon(vector(name), null, tint = EWColors.primary, modifier = Modifier.size(24.dp))
}

/** An open switch: nothing found. The words beside it say so. */
@Composable
internal fun OpenSwitch() {
    Icon(vector("open"), null, tint = EWColors.primary, modifier = Modifier.size(56.dp))
}

/** Decorative: the tool's name is always written beside it. */
@Composable
internal fun ToolTile(name: String) {
    Box(Modifier.size(40.dp).background(EWColors.raised, RoundedCornerShape(8.dp)), contentAlignment = Alignment.Center) {
        Icon(vector(name), null, tint = EWColors.primary, modifier = Modifier.size(24.dp))
    }
}
