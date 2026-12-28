package com.gfh.electricalworkbench

/**
 * Pull-box inside dimensions in millimetres, Rule 12-3036. The web page and the iPhone app use the same steps;
 * shared-calculation-cases.txt holds all three to the same answers. NaN means the entries do not set that dimension.
 */
internal object PullBoxMath {
    data class Entry(val wall: String, val size: Int)
    data class Result(val x: Double, val y: Double, val z: Double, val notes: List<String>)
    val walls = listOf("Left", "Right", "Top", "Bottom", "Back")

    fun size(entries: List<Entry>, type: String, conductorOdMm: Double, show: (Double) -> String = { it.toString() }): Result {
        require(entries.isNotEmpty()) { "Add raceways." }
        val group = walls.associateWith { key -> entries.filter { it.wall == key }.map { it.size } }
        var x = Double.NaN; var y = Double.NaN; var z = Double.NaN
        val notes = mutableListOf<String>()
        fun greater(old: Double, n: Double): Double = maxOf(if (old.isNaN()) 0.0 else old, n)
        if (type == "Straight" || type == "Mixed") {
            val l = group.getValue("Left"); val r = group.getValue("Right")
            if (l.isNotEmpty() && r.isNotEmpty()) {
                val biggest = (l + r).max(); x = greater(x, 8.0 * biggest)
                notes.add("Left↔right straight: 8 × " + biggest + " = " + show(8.0 * biggest))
            }
            val top = group.getValue("Top"); val bottom = group.getValue("Bottom")
            if (top.isNotEmpty() && bottom.isNotEmpty()) {
                val biggest = (top + bottom).max(); y = greater(y, 8.0 * biggest)
                notes.add("Top↔bottom straight: 8 × " + biggest + " = " + show(8.0 * biggest))
            }
        }
        if (type in listOf("Angle", "U", "Mixed", "Splice review")) {
            for (wall in walls - "Back") {
                val a = group.getValue(wall)
                if (a.isEmpty()) continue
                val largest = a.max(); val other = a.sum() - largest; val v = 6.0 * largest + other
                if (wall == "Left" || wall == "Right") x = greater(x, v) else y = greater(y, v)
                notes.add(wall + " wall: 6 × " + largest + " + " + other + " = " + show(v))
            }
            if (type == "U") for (wall in walls - "Back") {
                // Which two carry the same wires is not entered, so the two largest are used.
                val pair = group.getValue(wall).sortedDescending().take(2)
                if (pair.size < 2) continue
                val span = pair.sum() + 6.0 * pair.max()
                if (wall == "Top" || wall == "Bottom") x = greater(x, span) else y = greater(y, span)
                notes.add("U-pair opening span on " + wall + " to maintain nearest-edge separation: " + show(span) + " (before edge/fitting clearance).")
            }
            notes.add("Same-conductor entry/exit nearest-edge separation: 6 × larger trade size.")
        }
        if (type == "Back wall" || group.getValue("Back").isNotEmpty()) {
            require(group.getValue("Back").isNotEmpty()) { "Add a Back-wall conduit." }
            require(conductorOdMm.isFinite() && conductorOdMm > 0) { "Specify actual insulated conductor OD." }
            val big = group.getValue("Back").max(); z = big + 6 * conductorOdMm
            notes.add("Back wall → front removable cover: " + big + " + 6 × " + conductorOdMm + " = " + show(z))
        }
        return Result(x, y, z, notes)
    }
}
