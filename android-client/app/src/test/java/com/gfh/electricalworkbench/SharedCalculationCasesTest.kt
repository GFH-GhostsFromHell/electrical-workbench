package com.gfh.electricalworkbench

import java.io.File
import kotlin.math.abs
import org.junit.Assert.*
import org.junit.Test

/** Runs portal/src/test/resources/shared-calculation-cases.txt, the same file the web, Windows and iPhone tests run. */
class SharedCalculationCasesTest {
    private data class Case(val kind: String, val name: String, val given: Map<String, String>, val want: Map<String, String>?)

    private val cases: List<Case> by lazy {
        val path = "portal/src/test/resources/shared-calculation-cases.txt"
        val file = generateSequence(File("").absoluteFile) { it.parentFile }.map { File(it, path) }.first { it.exists() }
        fun parse(text: String) = text.split(Regex("\\s+")).associate { it.substringBefore('=') to it.substringAfter('=') }
        file.readLines().filter { it.isNotBlank() && !it.startsWith("#") }.map { line ->
            val part = line.split(" | ").map { it.trim() }
            Case(part[0], part[1], parse(part[2]), if (part[3] == "refused") null else parse(part[3]))
        }
    }

    private fun answer(kind: String, q: Map<String, String>): Map<String, Double> {
        fun n(key: String) = q.getValue(key).toDouble()
        fun i(key: String) = q.getValue(key).toInt()
        fun yes(value: Boolean) = if (value) 1.0 else 0.0
        return when (kind) {
            "voltageDrop" -> OfflineElectricalMath.voltageDrop(n("amps"), n("metres"), n("k"), n("cmil"), i("phases")).let { mapOf("drop" to it, "percent" to it / n("volts") * 100) }
            "correctedAmpacity" -> mapOf("amps" to OfflineElectricalMath.correctedAmpacity(n("base"), i("terminal"), i("insulation"), n("ambient"), n("grouping")))
            "transformerCurrent" -> mapOf("amps" to OfflineElectricalMath.transformerCurrent(n("kva"), n("volts"), i("phases")))
            "transformerFault" -> mapOf("amps" to OfflineElectricalMath.transformerFault(n("kva"), n("volts"), i("phases"), n("z"), n("upstream")))
            "circuit" -> CircuitReviewMath.calculate(CircuitReviewMath.Input(n("load"), n("factor"), n("volts"), i("phases"), n("metres"), n("cmil"), n("k"), n("base"), i("terminal"), i("insulation"),
                n("ambient"), n("grouping"), n("device"), n("limit"), q["free"] == "1")).let {
                mapOf("design" to it.designCurrentA, "ampacity" to it.adjustedAmpacityA, "drop" to it.voltageDropV, "percent" to it.voltageDropPercent, "longest" to it.maximumOneWayLengthM,
                    "smallest" to it.minimumCircularMilsForDrop, "wire" to yes(it.ampacityArithmeticFits), "vd" to yes(it.voltageDropArithmeticFits), "breaker" to yes(it.protectionScreenFits)) }
            "pullBox" -> PullBoxMath.size(q.getValue("entries").split(",").map { PullBoxMath.Entry(it.substringBefore(':'), it.substringAfter(':').toInt()) },
                if (q["type"] == "Back") "Back wall" else q.getValue("type"), n("od")).let { mapOf("x" to it.x, "y" to it.y, "z" to it.z) }
            else -> error("No Android runner for $kind")
        }
    }

    @Test fun everySharedCaseGivesTheSharedAnswer() {
        var ran = 0
        // The busbar screen is a web page on Android, so shared-calculation-cases.test.cjs covers it.
        for (case in cases.filter { it.kind != "flatBar" }) {
            ran++
            val label = case.kind + ", " + case.name
            if (case.want == null) { assertThrows(label, IllegalArgumentException::class.java) { answer(case.kind, case.given) }; continue }
            val got = answer(case.kind, case.given)
            for ((key, text) in case.want) {
                val value = got.getValue(key)
                if (text == "none") { assertTrue("$label: $key should not be set", value.isNaN()); continue }
                val want = text.toDouble()
                assertTrue("$label: $key is $value, expected $want", abs(value - want) <= maxOf(5e-4, 1e-4 * abs(want)))
            }
        }
        assertTrue("Only $ran cases ran", ran >= 26)
    }
}
