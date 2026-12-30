package com.gfh.electricalworkbench

import kotlin.math.sqrt

/**
 * Pure offline electrical arithmetic shared with transformer and conductor review.
 * Does not contain licensed CEC table data or approve installation conditions.
 */
internal object OfflineElectricalMath {
    const val METRES_TO_FEET = 3.280839895013123

    /** Resistive voltage drop. K is ohm-circular mils per FOOT and the run is entered in METRES, so the length is converted here and nowhere else. */
    fun voltageDrop(amps: Double, oneWayMetres: Double, k: Double, circularMils: Double, phases: Int): Double {
        require(listOf(amps, oneWayMetres, k, circularMils).all { it.isFinite() && it > 0 }) { "Enter positive current, length, K and wire area." }
        require(phases == 1 || phases == 3) { "Select one-phase or three-phase." }
        return (if (phases == 3) sqrt(3.0) else 2.0) * k * amps * oneWayMetres * METRES_TO_FEET / circularMils
    }

    /** Bolted fault at the transformer terminals. upstreamA is the fault current ahead of it; 0 means unlimited. */
    fun transformerFault(kva: Double, voltage: Double, phases: Int, impedancePercent: Double, upstreamA: Double): Double {
        require(impedancePercent.isFinite() && impedancePercent > 0 && upstreamA.isFinite() && upstreamA >= 0) { "Check the impedance and upstream fault current." }
        val limited = transformerCurrent(kva, voltage, phases) / (impedancePercent / 100.0)
        return if (upstreamA > 0) 1.0 / (1.0 / limited + 1.0 / upstreamA) else limited
    }

    fun transformerCurrent(kva: Double, voltage: Double, phases: Int): Double {
        require(kva.isFinite() && kva > 0 && voltage.isFinite() && voltage > 0) {
            "Enter finite positive transformer kVA and voltage."
        }
        require(phases == 1 || phases == 3) { "Transformer phase count must be 1 or 3." }
        val result = kva * 1000.0 / (if (phases == 3) sqrt(3.0) * voltage else voltage)
        require(result.isFinite() && result > 0) { "Transformer current is outside the supported range." }
        return result
    }

    fun correctedAmpacity(
        terminationColumnAmpacityA: Double,
        terminationC: Int,
        insulationC: Int,
        ambientFactor: Double,
        groupingFactor: Double
    ): Double {
        require(terminationColumnAmpacityA.isFinite() && terminationColumnAmpacityA > 0) {
            "Enter a finite positive ampacity from the selected equipment termination column."
        }
        require(terminationC in listOf(60, 75, 90) && insulationC in listOf(60, 75, 90)
            && insulationC >= terminationC) {
            "Select compatible termination and insulation ratings (60/75/90 °C)."
        }
        require(ambientFactor.isFinite() && ambientFactor > 0 && ambientFactor <= 1
            && groupingFactor.isFinite() && groupingFactor > 0 && groupingFactor <= 1) {
            "Verify the ambient and grouping factors against the applicable CEC 2024 tables."
        }
        val corrected = terminationColumnAmpacityA * ambientFactor * groupingFactor
        require(corrected.isFinite() && corrected > 0) { "Ampacity calculation exceeded numeric limits." }
        return corrected
    }
}
