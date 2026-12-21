package com.gfh.electricalworkbench

/** Presentation only. Stable task IDs, full accessible titles and destinations stay unchanged. */
internal data class QuickToolLabel(val title: String, val subtitle: String? = null)

internal fun quickToolLabel(id: String, fullTitle: String): QuickToolLabel = when (id) {
    "conduit-marks" -> QuickToolLabel("Conduit bender", "Field marks")
    "conductor-drop" -> QuickToolLabel("Circuit sizing", "Voltage drop")
    "pull-box" -> QuickToolLabel("Pull box", "Dimensions")
    "wire-connector-selector" -> QuickToolLabel("Wire connectors", "Preview")
    "conduit-fill" -> QuickToolLabel("Conduit fill", "Sizing")
    "box-fill" -> QuickToolLabel("Box fill", "Preview")
    "strut-rack" -> QuickToolLabel("3D strut rack", "Builder")
    else -> QuickToolLabel(fullTitle)
}

/** Each column needs space for a readable title plus an independent 48 dp favourite target. */
internal fun quickToolColumns(availableWidthDp: Float, fontScale: Float): Int =
    if (availableWidthDp >= 320f && fontScale <= 1.15f) 2 else 1
