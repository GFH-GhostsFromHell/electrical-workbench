import Foundation

/// Native offline circuit assessment. Arithmetic only: no licensed CEC tables,
/// approved conductor sizes, equipment-specific OCPD selection or AC-impedance model.
enum UnifiedCircuitMath {
    struct Input: Equatable {
        let loadA: Double
        let designMultiplier: Double
        let voltageV: Double
        let phases: Int
        let oneWayLengthM: Double
        let circularMils: Double
        let kOhmCircularMilPerFoot: Double
        let terminalColumnAmpacityA: Double
        let terminalC: Int
        let insulationC: Int
        let ambientFactor: Double
        let groupingFactor: Double
        let selectedOcpdA: Double
        let maxVoltageDropPercent: Double
        /// Single wires in free air on a continuous load.
        var freeAir = false
    }

    struct Result {
        let designCurrentA: Double
        let adjustedAmpacityA: Double
        let conductorMarginA: Double
        let voltageDropV: Double
        let voltageDropPercent: Double
        let allowableDropV: Double
        let minimumCircularMilsForDrop: Double
        let maximumOneWayLengthM: Double
        let ampacityArithmeticFits: Bool
        let voltageDropArithmeticFits: Bool
        let protectionScreenFits: Bool
        let breakerMinimumA: Double
        let conductorLoading: Double
        let codeComplianceVerified = false
    }

    static func calculate(_ input: Input) -> Result? {
        let positive = [input.loadA, input.designMultiplier, input.voltageV,
                        input.oneWayLengthM, input.circularMils,
                        input.kOhmCircularMilPerFoot, input.terminalColumnAmpacityA,
                        input.selectedOcpdA, input.maxVoltageDropPercent]
        guard positive.allSatisfy({ $0.isFinite && $0 > 0 }),
              input.designMultiplier == 1 || input.designMultiplier == 1.25,
              input.phases == 1 || input.phases == 3,
              input.maxVoltageDropPercent < 100,
              let ampacity = OfflineElectricalMath.correctedAmpacity(
                base: input.terminalColumnAmpacityA,
                terminationC: input.terminalC,
                insulationC: input.insulationC,
                ambientFactor: input.ambientFactor,
                groupingFactor: input.groupingFactor) else { return nil }

        // Rule 8-104: the breaker loads to 80% or 100%. Single wires in free air on a continuous load go lower, to 70% or 85%.
        let breakerNeed = input.loadA * input.designMultiplier
        let loading = input.freeAir ? (input.designMultiplier == 1.25 ? 0.7 : 0.85) : 1 / input.designMultiplier
        let design = input.freeAir ? input.loadA / loading : breakerNeed
        let metresToFeet = OfflineElectricalMath.metresToFeet
        let feet = input.oneWayLengthM * metresToFeet
        let phaseFactor = input.phases == 3 ? sqrt(3.0) : 2.0
        guard let drop = OfflineElectricalMath.voltageDrop(amps: input.loadA, oneWayMetres: input.oneWayLengthM,
                k: input.kOhmCircularMilPerFoot, circularMils: input.circularMils, phases: input.phases) else { return nil }
        let limit = input.voltageV * input.maxVoltageDropPercent / 100
        let minArea = phaseFactor * input.kOhmCircularMilPerFoot * input.loadA
                      * feet / limit
        let maxLength = (limit * input.circularMils /
                        (phaseFactor * input.kOhmCircularMilPerFoot * input.loadA))
                        / metresToFeet

        guard [design, ampacity, drop, limit, minArea, maxLength]
                .allSatisfy({ $0.isFinite && $0 > 0 }) else { return nil }

        return Result(
            designCurrentA: design,
            adjustedAmpacityA: ampacity,
            conductorMarginA: ampacity - design,
            voltageDropV: drop,
            voltageDropPercent: drop / input.voltageV * 100,
            allowableDropV: limit,
            minimumCircularMilsForDrop: minArea,
            maximumOneWayLengthM: maxLength,
            ampacityArithmeticFits: design <= ampacity + 1e-9,
            voltageDropArithmeticFits: drop <= limit + 1e-9,
            protectionScreenFits: input.selectedOcpdA + 1e-9 >= breakerNeed
                && input.selectedOcpdA <= ampacity + 1e-9,
            breakerMinimumA: breakerNeed,
            conductorLoading: loading
        )
    }
}

/// The app's unverified 75°C planning sizes, the same list the web page and one-line use. scripts/validate-wire-sizes.cjs keeps them equal.
enum WireSizes {
    struct Size: Equatable { let name: String; let amps: Double; let circularMils: Double }
    static let copper: [Size] = [
        Size(name: "14 AWG", amps: 20, circularMils: 4110), Size(name: "12 AWG", amps: 25, circularMils: 6530),
        Size(name: "10 AWG", amps: 35, circularMils: 10380), Size(name: "8 AWG", amps: 50, circularMils: 16510),
        Size(name: "6 AWG", amps: 65, circularMils: 26240), Size(name: "4 AWG", amps: 85, circularMils: 41740),
        Size(name: "3 AWG", amps: 100, circularMils: 52620), Size(name: "2 AWG", amps: 115, circularMils: 66360),
        Size(name: "1 AWG", amps: 130, circularMils: 83690), Size(name: "1/0 AWG", amps: 150, circularMils: 105600),
        Size(name: "2/0 AWG", amps: 175, circularMils: 133100), Size(name: "3/0 AWG", amps: 200, circularMils: 167800),
        Size(name: "4/0 AWG", amps: 230, circularMils: 211600), Size(name: "250 kcmil", amps: 255, circularMils: 250000),
        Size(name: "300 kcmil", amps: 285, circularMils: 300000), Size(name: "350 kcmil", amps: 310, circularMils: 350000),
        Size(name: "400 kcmil", amps: 335, circularMils: 400000), Size(name: "500 kcmil", amps: 380, circularMils: 500000),
        Size(name: "600 kcmil", amps: 420, circularMils: 600000), Size(name: "750 kcmil", amps: 475, circularMils: 750000),
        Size(name: "1000 kcmil", amps: 545, circularMils: 1000000)
    ]
    static let aluminum: [Size] = [
        Size(name: "12 AWG", amps: 20, circularMils: 6530), Size(name: "10 AWG", amps: 30, circularMils: 10380),
        Size(name: "8 AWG", amps: 40, circularMils: 16510), Size(name: "6 AWG", amps: 50, circularMils: 26240),
        Size(name: "4 AWG", amps: 65, circularMils: 41740), Size(name: "3 AWG", amps: 75, circularMils: 52620),
        Size(name: "2 AWG", amps: 90, circularMils: 66360), Size(name: "1 AWG", amps: 100, circularMils: 83690),
        Size(name: "1/0 AWG", amps: 120, circularMils: 105600), Size(name: "2/0 AWG", amps: 135, circularMils: 133100),
        Size(name: "3/0 AWG", amps: 155, circularMils: 167800), Size(name: "4/0 AWG", amps: 180, circularMils: 211600),
        Size(name: "250 kcmil", amps: 205, circularMils: 250000), Size(name: "300 kcmil", amps: 230, circularMils: 300000),
        Size(name: "350 kcmil", amps: 250, circularMils: 350000), Size(name: "400 kcmil", amps: 270, circularMils: 400000),
        Size(name: "500 kcmil", amps: 310, circularMils: 500000), Size(name: "600 kcmil", amps: 340, circularMils: 600000),
        Size(name: "750 kcmil", amps: 385, circularMils: 750000), Size(name: "1000 kcmil", amps: 445, circularMils: 1000000)
    ]
    static let metals = ["Copper", "Aluminum"]
    static func list(_ metal: String) -> [Size] { metal == "Aluminum" ? aluminum : copper }
    static func k(_ metal: String) -> Double { metal == "Aluminum" ? 21.2 : 12.9 }
    static func table(_ metal: String) -> String { metal == "Aluminum" ? "Table 4" : "Table 2" }
    static func label(_ size: Size, _ metal: String) -> String { size.name + " " + metal.lowercased() }
    /// Largest breaker the app allows on a small wire, or nil when it has no such limit.
    static func smallLimit(_ name: String, _ metal: String) -> Double? {
        let limits: [String: Double] = metal == "Aluminum" ? ["12 AWG": 15, "10 AWG": 25] : ["14 AWG": 15, "12 AWG": 20, "10 AWG": 30]
        return limits[name]
    }
    /// The listed size whose values are all still in place, so an edited value never keeps a size name.
    static func match(_ v: UnifiedCircuitMath.Input, description: String, metal: String) -> Size? {
        guard v.terminalC == 75, v.kOhmCircularMilPerFoot == k(metal) else { return nil }
        return list(metal).first { size in
            description == label(size, metal) && v.terminalColumnAmpacityA == size.amps && v.circularMils == size.circularMils
        }
    }
    static func with(_ v: UnifiedCircuitMath.Input, _ size: Size, _ metal: String) -> UnifiedCircuitMath.Input {
        UnifiedCircuitMath.Input(
            loadA: v.loadA, designMultiplier: v.designMultiplier, voltageV: v.voltageV, phases: v.phases,
            oneWayLengthM: v.oneWayLengthM, circularMils: size.circularMils, kOhmCircularMilPerFoot: k(metal),
            terminalColumnAmpacityA: size.amps, terminalC: 75, insulationC: max(75, v.insulationC),
            ambientFactor: v.ambientFactor, groupingFactor: v.groupingFactor,
            selectedOcpdA: v.selectedOcpdA, maxVoltageDropPercent: v.maxVoltageDropPercent, freeAir: v.freeAir)
    }
    /// Smallest listed size passing all three checks and the small-wire limit.
    static func smallest(_ v: UnifiedCircuitMath.Input, metal: String) -> Size? {
        list(metal).first { size in
            guard let r = UnifiedCircuitMath.calculate(with(v, size, metal)) else { return false }
            let limit = smallLimit(size.name, metal) ?? Double.greatestFiniteMagnitude
            return r.ampacityArithmeticFits && r.voltageDropArithmeticFits && r.protectionScreenFits && v.selectedOcpdA <= limit
        }
    }
}
