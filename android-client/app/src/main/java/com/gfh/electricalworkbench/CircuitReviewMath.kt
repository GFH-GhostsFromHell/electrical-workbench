package com.gfh.electricalworkbench

import kotlin.math.sqrt

/** Pure, offline calculation. No embedded or asserted verified CEC ampacity dataset. */
internal object CircuitReviewMath {
    data class Input(
        val loadA: Double,
        val designMultiplier: Double,
        val voltageV: Double,
        val phases: Int,
        val oneWayLengthM: Double,
        val circularMils: Double,
        val kOhmCircularMilPerFoot: Double,
        val terminalColumnAmpacityA: Double,
        val terminalC: Int,
        val insulationC: Int,
        val ambientFactor: Double,
        val groupingFactor: Double,
        val selectedOcpdA: Double,
        val maxVoltageDropPercent: Double,
        /** Single wires in free air on a continuous load. */
        val freeAir: Boolean = false
    )
    data class Result(
        val designCurrentA: Double,
        val adjustedAmpacityA: Double,
        val conductorMarginA: Double,
        val voltageDropV: Double,
        val voltageDropPercent: Double,
        val allowableDropV: Double,
        val minimumCircularMilsForDrop: Double,
        val maximumOneWayLengthM: Double,
        val ampacityArithmeticFits: Boolean,
        val voltageDropArithmeticFits: Boolean,
        val protectionScreenFits: Boolean,
        val breakerMinimumA: Double,
        val conductorLoading: Double
    )

    fun calculate(v: Input): Result {
        val positive = listOf(v.loadA, v.designMultiplier, v.voltageV, v.oneWayLengthM,
            v.circularMils, v.kOhmCircularMilPerFoot, v.terminalColumnAmpacityA,
            v.selectedOcpdA, v.maxVoltageDropPercent)
        require(positive.all { it.isFinite() && it > 0 }) {
            "Enter positive finite load, voltage, length, wire area, K, ampacity and breaker values."
        }
        require(v.designMultiplier == 1.0 || v.designMultiplier == 1.25) {
            "Select 100% or 125% load-sizing treatment; special loads need their own rule."
        }
        require(v.phases == 1 || v.phases == 3) {
            "Select one-phase or three-phase circuit."
        }
        require(v.maxVoltageDropPercent < 100) {
            "Voltage-drop limit must be below 100%."
        }
        val ampacity=OfflineElectricalMath.correctedAmpacity(
            v.terminalColumnAmpacityA,v.terminalC,v.insulationC,v.ambientFactor,v.groupingFactor
        )
        // Rule 8-104: the breaker loads to 80% or 100%. Single wires in free air on a continuous load go lower, to 70% or 85%.
        val breakerNeed=v.loadA*v.designMultiplier
        val loading=if(!v.freeAir)1/v.designMultiplier else if(v.designMultiplier==1.25).7 else .85
        val design=if(v.freeAir)v.loadA/loading else breakerNeed
        val feet=v.oneWayLengthM*OfflineElectricalMath.METRES_TO_FEET
        val phaseFactor=if (v.phases == 3) sqrt(3.0) else 2.0
        val drop=OfflineElectricalMath.voltageDrop(v.loadA,v.oneWayLengthM,v.kOhmCircularMilPerFoot,v.circularMils,v.phases)
        val maxDrop=v.voltageV*v.maxVoltageDropPercent/100.0
        val minimumArea=phaseFactor*v.kOhmCircularMilPerFoot*v.loadA*feet/maxDrop
        val maximumLengthFt=maxDrop*v.circularMils/(phaseFactor*v.kOhmCircularMilPerFoot*v.loadA)
        val maxLengthM=maximumLengthFt/OfflineElectricalMath.METRES_TO_FEET
        require(listOf(design,ampacity,drop,maxDrop,minimumArea,maxLengthM).all {
            it.isFinite() && it > 0
        }) { "Calculation is outside the supported range; check input magnitudes." }
        return Result(
            designCurrentA=design,
            adjustedAmpacityA=ampacity,
            conductorMarginA=ampacity-design,
            voltageDropV=drop,
            voltageDropPercent=drop/v.voltageV*100.0,
            allowableDropV=maxDrop,
            minimumCircularMilsForDrop=minimumArea,
            maximumOneWayLengthM=maxLengthM,
            ampacityArithmeticFits=design<=ampacity+1e-9,
            voltageDropArithmeticFits=drop<=maxDrop+1e-9,
            // Conservative general-purpose screen, not an OCPD authorization.
            protectionScreenFits=v.selectedOcpdA+1e-9>=breakerNeed &&
                v.selectedOcpdA<=ampacity+1e-9,
            breakerMinimumA=breakerNeed,
            conductorLoading=loading
        )
    }
}

/** The app's unverified 75°C planning sizes, the same list the web page and one-line use. scripts/validate-wire-sizes.cjs keeps them equal. */
internal object WireSizes {
    data class Size(val name: String, val amps: Double, val circularMils: Double)
    val copper = listOf(
        Size("14 AWG",20.0,4110.0), Size("12 AWG",25.0,6530.0), Size("10 AWG",35.0,10380.0), Size("8 AWG",50.0,16510.0),
        Size("6 AWG",65.0,26240.0), Size("4 AWG",85.0,41740.0), Size("3 AWG",100.0,52620.0), Size("2 AWG",115.0,66360.0),
        Size("1 AWG",130.0,83690.0), Size("1/0 AWG",150.0,105600.0), Size("2/0 AWG",175.0,133100.0), Size("3/0 AWG",200.0,167800.0),
        Size("4/0 AWG",230.0,211600.0), Size("250 kcmil",255.0,250000.0), Size("300 kcmil",285.0,300000.0), Size("350 kcmil",310.0,350000.0),
        Size("400 kcmil",335.0,400000.0), Size("500 kcmil",380.0,500000.0), Size("600 kcmil",420.0,600000.0), Size("750 kcmil",475.0,750000.0),
        Size("1000 kcmil",545.0,1000000.0)
    )
    val aluminum = listOf(
        Size("12 AWG",20.0,6530.0), Size("10 AWG",30.0,10380.0), Size("8 AWG",40.0,16510.0), Size("6 AWG",50.0,26240.0),
        Size("4 AWG",65.0,41740.0), Size("3 AWG",75.0,52620.0), Size("2 AWG",90.0,66360.0), Size("1 AWG",100.0,83690.0),
        Size("1/0 AWG",120.0,105600.0), Size("2/0 AWG",135.0,133100.0), Size("3/0 AWG",155.0,167800.0), Size("4/0 AWG",180.0,211600.0),
        Size("250 kcmil",205.0,250000.0), Size("300 kcmil",230.0,300000.0), Size("350 kcmil",250.0,350000.0), Size("400 kcmil",270.0,400000.0),
        Size("500 kcmil",310.0,500000.0), Size("600 kcmil",340.0,600000.0), Size("750 kcmil",385.0,750000.0), Size("1000 kcmil",445.0,1000000.0)
    )
    val metals = listOf("Copper", "Aluminum")
    fun list(metal: String) = if (metal == "Aluminum") aluminum else copper
    fun k(metal: String) = if (metal == "Aluminum") 21.2 else 12.9
    fun table(metal: String) = if (metal == "Aluminum") "Table 4" else "Table 2"
    fun label(size: Size, metal: String) = size.name + " " + metal.lowercase()
    /** Largest breaker the app allows on a small wire, or null when it has no such limit. */
    fun smallLimit(name: String, metal: String): Double? =
        (if (metal == "Aluminum") mapOf("12 AWG" to 15.0, "10 AWG" to 25.0)
        else mapOf("14 AWG" to 15.0, "12 AWG" to 20.0, "10 AWG" to 30.0))[name]
    /** The listed size whose values are all still in place, so an edited value never keeps a size name. */
    fun match(v: CircuitReviewMath.Input, description: String, metal: String): Size? =
        list(metal).find { description == label(it, metal) && v.terminalC == 75 && v.terminalColumnAmpacityA == it.amps &&
            v.circularMils == it.circularMils && v.kOhmCircularMilPerFoot == k(metal) }
    fun with(v: CircuitReviewMath.Input, size: Size, metal: String) = v.copy(terminalC = 75,
        insulationC = maxOf(75, v.insulationC), terminalColumnAmpacityA = size.amps,
        circularMils = size.circularMils, kOhmCircularMilPerFoot = k(metal))
    /** Smallest listed size passing all three checks and the small-wire limit. */
    fun smallest(v: CircuitReviewMath.Input, metal: String): Size? = list(metal).find {
        val r = CircuitReviewMath.calculate(with(v, it, metal))
        r.ampacityArithmeticFits && r.voltageDropArithmeticFits && r.protectionScreenFits &&
            v.selectedOcpdA <= (smallLimit(it.name, metal) ?: Double.MAX_VALUE)
    }
}
