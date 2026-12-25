package com.gfh.electricalworkbench

import java.text.DecimalFormatSymbols
import java.util.Locale

/**
 * Reads what a person typed, by the same rules as the worksheets (parseEntry in calculation-results.js).
 * Both are tested against number-entry-cases.txt. Anything unclear is refused, never guessed.
 */
internal object NumberEntry {
    private val grouped = Regex("[+-]?[1-9][0-9]{0,2}(?:([ ,])[0-9]{3})(?:\\1[0-9]{3})*(?:\\.[0-9]+)?")
    private val commaDecimal = Regex("[+-]?[0-9]*,[0-9]+")
    private val zeroComma = Regex("[+-]?0?,[0-9]+")
    private val plainNumber = Regex("[+-]?(?:[0-9]+\\.?[0-9]*|\\.[0-9]+)(?:[eE][+-]?[0-9]+)?")

    /** Some regions' keypads have a comma and no point. */
    fun deviceUsesComma(): Boolean = DecimalFormatSymbols.getInstance().decimalSeparator == ','

    fun parse(text: String, commaIsDecimal: Boolean = deviceUsesComma()): Double? {
        var t = text.replace('\u00a0', ' ').replace('\u202f', ' ').trim()
        if (t.startsWith('\u2212')) t = "-" + t.drop(1)
        val group = grouped.matchEntire(t)
        if (group != null && !(commaIsDecimal && group.groupValues[1] == ",")) t = t.replace(" ", "").replace(",", "")
        else if ((if (commaIsDecimal) commaDecimal else zeroComma).matches(t)) t = t.replace(',', '.')
        if (!plainNumber.matches(t)) return null
        return t.toDoubleOrNull()?.takeIf { it.isFinite() }
    }

    /** The entry as an ordinary number for a picture or a saved record: "1,500" becomes "1500". Unreadable text is unchanged. */
    fun plain(text: String): String {
        val typed = text.trim()
        val value = parse(typed) ?: return typed
        if (typed.toDoubleOrNull() == value) return typed
        return if (value % 1.0 == 0.0 && kotlin.math.abs(value) < 1e15) String.format(Locale.ROOT, "%.0f", value) else value.toString()
    }

    /** The number, or an error that names the field as the screen does. */
    fun read(name: String, text: String): Double {
        require(text.isNotBlank()) { "$name: enter a number." }
        return requireNotNull(parse(text)) { "$name: enter one number only, without units or letters." }
    }
    fun positive(name: String, text: String): Double =
        read(name, text).also { require(it > 0) { "$name: enter a number greater than zero." } }
    fun notNegative(name: String, text: String): Double =
        read(name, text).also { require(it >= 0) { "$name: enter a number that is not negative." } }
    fun whole(name: String, text: String): Int =
        read(name, text).also { require(it % 1.0 == 0.0 && kotlin.math.abs(it) < 1e9) { "$name: enter a whole number." } }.toInt()
    fun phases(text: String): Int =
        whole("Phases", text).also { require(it == 1 || it == 3) { "Phases: enter 1 or 3." } }
}

/** One item per line: description, quantity, unit cost. A line that cannot be read stops the total. */
internal object MaterialTakeoffMath {
    data class Row(val description: String, val quantity: Double, val unitCost: Double) { val extended get() = quantity * unitCost }

    fun rows(text: String): List<Row> {
        val rows = text.lines().mapIndexedNotNull { index, line ->
            if (line.isBlank()) return@mapIndexedNotNull null
            val parts = line.split(',')
            // With more commas there is no telling whether "Wire,1,500,2" is 1 or 1,500.
            require(parts.size == 3) { "Line ${index + 1}: use description, quantity, unit cost with exactly two commas. Leave commas out of the description and the numbers, and enter 0 for a cost you do not know." }
            Row(parts[0].trim(), NumberEntry.notNegative("Line ${index + 1} quantity", parts[1]),
                NumberEntry.notNegative("Line ${index + 1} unit cost", parts[2].trim().removePrefix("$")))
        }
        require(rows.isNotEmpty()) { "Enter at least one material line." }
        return rows
    }
}
