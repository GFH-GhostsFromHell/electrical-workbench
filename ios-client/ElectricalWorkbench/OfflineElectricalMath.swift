import Foundation

/// Shared offline arithmetic. These helpers do not embed or certify any CEC table
/// values: callers must supply ampacity and correction factors from an authorized
/// CEC 2024/OESC source appropriate to the actual installation.
enum OfflineElectricalMath {
    static let metresToFeet = 3.280839895013123

    /// Resistive voltage drop. K is ohm-circular mils per FOOT and the run is entered in METRES, so the length is converted here and nowhere else.
    static func voltageDrop(amps: Double, oneWayMetres: Double, k: Double, circularMils: Double, phases: Int) -> Double? {
        guard [amps, oneWayMetres, k, circularMils].allSatisfy({ $0.isFinite && $0 > 0 }), phases == 1 || phases == 3 else { return nil }
        return (phases == 3 ? sqrt(3.0) : 2.0) * k * amps * oneWayMetres * metresToFeet / circularMils
    }

    /// Bolted fault at the transformer terminals. upstreamA is the fault current ahead of it; 0 means unlimited.
    static func transformerFault(kva: Double, voltage: Double, phases: Int, impedancePercent: Double, upstreamA: Double) -> Double? {
        guard let full = transformerCurrent(kva: kva, voltage: voltage, phases: phases), impedancePercent.isFinite, impedancePercent > 0,
              upstreamA.isFinite, upstreamA >= 0 else { return nil }
        let limited = full / (impedancePercent / 100)
        return upstreamA > 0 ? 1 / (1 / limited + 1 / upstreamA) : limited
    }

    /// Bare flat bar screen the web page uses for Rule 4-036: density per square inch (645 mm²), held to 1200 A, for bars up to 6.35 mm thick.
    static func flatBarAmpacity(widthMm: Double, thicknessMm: Double, ampsPerSquareInch: Double) -> Double? {
        guard [widthMm, thicknessMm, ampsPerSquareInch].allSatisfy({ $0.isFinite && $0 > 0 }), thicknessMm <= 6.35 else { return nil }
        return min(1200, widthMm * thicknessMm / 645 * ampsPerSquareInch)
    }

    static func transformerCurrent(kva: Double, voltage: Double, phases: Int) -> Double? {
        guard kva.isFinite, kva > 0, voltage.isFinite, voltage > 0,
              phases == 1 || phases == 3 else { return nil }
        let value = kva * 1000 / ((phases == 3 ? sqrt(3.0) : 1.0) * voltage)
        return value.isFinite && value > 0 ? value : nil
    }

    static func correctedAmpacity(base: Double, terminationC: Int, insulationC: Int,
                                  ambientFactor: Double, groupingFactor: Double) -> Double? {
        guard base.isFinite, base > 0,
              [60,75,90].contains(terminationC),
              [60,75,90].contains(insulationC),
              insulationC >= terminationC,
              ambientFactor.isFinite, ambientFactor > 0, ambientFactor <= 1,
              groupingFactor.isFinite, groupingFactor > 0, groupingFactor <= 1 else {
            return nil
        }
        let result = base * ambientFactor * groupingFactor
        return result.isFinite && result > 0 ? result : nil
    }
}
