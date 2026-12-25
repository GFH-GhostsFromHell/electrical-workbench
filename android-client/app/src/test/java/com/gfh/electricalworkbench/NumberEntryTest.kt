package com.gfh.electricalworkbench

import java.io.File
import org.junit.Assert.*
import org.junit.Test

class NumberEntryTest {
    private fun refusal(run: () -> Unit): String = assertThrows(IllegalArgumentException::class.java) { run() }.message.orEmpty()

    @Test fun readsTheSharedListLikeTheWorksheets() {
        val path = "portal/src/test/resources/number-entry-cases.txt"
        val file = generateSequence(File("").absoluteFile) { it.parentFile }.map { File(it, path) }.first { it.exists() }
        val rows = file.readLines().filter { it.isNotEmpty() && !it.startsWith("#") }
        assertTrue(rows.size > 30)
        for (row in rows) {
            val (typed, point, comma) = Regex("\\[(.*)]\\|(.*)\\|(.*)").matchEntire(row)!!.destructured
            val text = Regex("\\\\u([0-9a-f]{4})").replace(typed) { it.groupValues[1].toInt(16).toChar().toString() }
            assertEquals(typed, point.toDoubleOrNull(), NumberEntry.parse(text, false))
            assertEquals("$typed (comma)", comma.toDoubleOrNull(), NumberEntry.parse(text, true))
        }
    }

    @Test fun refusalNamesTheField() {
        assertTrue(refusal { NumberEntry.read("Load current (A)", "40 A") }.startsWith("Load current (A): enter one number only"))
        assertEquals("Hours: enter a number.", refusal { NumberEntry.positive("Hours", " ") })
        assertEquals("Hours: enter a number greater than zero.", refusal { NumberEntry.positive("Hours", "0") })
        assertEquals("Number of pipes: enter a whole number.", refusal { NumberEntry.whole("Number of pipes", "2.5") })
    }

    /** "3-phase" and a blank used to be calculated as single-phase. */
    @Test fun phasesAreOneOrThree() {
        assertEquals(3, NumberEntry.phases("3")); assertEquals(1, NumberEntry.phases(" 1 "))
        for (bad in listOf("", "2", "3-phase", "3ph", "three")) refusal { NumberEntry.phases(bad) }
    }

    @Test fun picturesAndSavedRecordsGetAnOrdinaryNumber() {
        assertEquals("1500", NumberEntry.plain(" 1 500 ")); assertEquals("1.00", NumberEntry.plain("1.00")); assertEquals("40 A", NumberEntry.plain("40 A"))
    }

    /** An unreadable quantity used to count as 1 and an unreadable cost as 0. */
    @Test fun takeoffTotalsOnlyLinesItCanRead() {
        val rows = MaterialTakeoffMath.rows("12/2 NMD90,100,1.25\n\nSquare boxes, 12, $4.50\n")
        assertEquals(2, rows.size); assertEquals(179.0, rows.sumOf { it.extended }, 1e-9)
        assertTrue(refusal { MaterialTakeoffMath.rows("Boxes,1,2\nWire,100 m,1.25") }.startsWith("Line 2 quantity"))
        assertTrue(refusal { MaterialTakeoffMath.rows("Wire,100,about 2") }.startsWith("Line 1 unit cost"))
        for (bad in listOf("Wire,1,500,1.25", "Wire, 14/2,100,1.25", "Wire,100", "Wire,-1,2", "", "Wire,,2")) refusal { MaterialTakeoffMath.rows(bad) }
    }

    @Test fun benderReadsGroupedNumbersAndStillReadsFractions() {
        assertEquals(1500.0, bendLength("1 500", false)!!, 1e-9)
        assertEquals(27.5, bendLength("27 1/2", true)!!, 1e-9); assertEquals(0.625, bendLength("⅝", true)!!, 1e-9)
        for (bad in listOf("27 1/2", "10 mm", "NaN", "1f")) assertNull(bad, bendLength(bad, false))
    }
}
