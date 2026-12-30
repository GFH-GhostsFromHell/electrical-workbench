import Foundation

/// Runs portal/src/test/resources/shared-calculation-cases.txt, the same file the web, Windows and Android tests run. The path is the first argument.
@main struct SharedCalculationCasesSelfTest {
    static func answer(_ kind: String, _ q: [String: String]) -> [String: Double?]? {
        func n(_ key: String) -> Double { Double(q[key] ?? "") ?? .nan }
        func i(_ key: String) -> Int { Int(n(key)) }
        func yes(_ value: Bool) -> Double { value ? 1 : 0 }
        switch kind {
        case "voltageDrop":
            guard let drop = OfflineElectricalMath.voltageDrop(amps: n("amps"), oneWayMetres: n("metres"), k: n("k"), circularMils: n("cmil"), phases: i("phases")) else { return nil }
            return ["drop": drop, "percent": drop / n("volts") * 100]
        case "correctedAmpacity":
            guard let amps = OfflineElectricalMath.correctedAmpacity(base: n("base"), terminationC: i("terminal"), insulationC: i("insulation"), ambientFactor: n("ambient"), groupingFactor: n("grouping")) else { return nil }
            return ["amps": amps]
        case "transformerCurrent":
            guard let amps = OfflineElectricalMath.transformerCurrent(kva: n("kva"), voltage: n("volts"), phases: i("phases")) else { return nil }
            return ["amps": amps]
        case "transformerFault":
            guard let amps = OfflineElectricalMath.transformerFault(kva: n("kva"), voltage: n("volts"), phases: i("phases"), impedancePercent: n("z"), upstreamA: n("upstream")) else { return nil }
            return ["amps": amps]
        case "circuit":
            let input = UnifiedCircuitMath.Input(
                loadA: n("load"), designMultiplier: n("factor"), voltageV: n("volts"), phases: i("phases"), oneWayLengthM: n("metres"), circularMils: n("cmil"),
                kOhmCircularMilPerFoot: n("k"), terminalColumnAmpacityA: n("base"), terminalC: i("terminal"), insulationC: i("insulation"), ambientFactor: n("ambient"),
                groupingFactor: n("grouping"), selectedOcpdA: n("device"), maxVoltageDropPercent: n("limit"), freeAir: q["free"] == "1")
            guard let r = UnifiedCircuitMath.calculate(input) else { return nil }
            return ["design": r.designCurrentA, "ampacity": r.adjustedAmpacityA, "drop": r.voltageDropV, "percent": r.voltageDropPercent, "longest": r.maximumOneWayLengthM,
                    "smallest": r.minimumCircularMilsForDrop, "wire": yes(r.ampacityArithmeticFits), "vd": yes(r.voltageDropArithmeticFits), "breaker": yes(r.protectionScreenFits)]
        case "pullBox":
            let entries = (q["entries"] ?? "").split(separator: ",").map { part -> (wall: String, trade: Double) in
                let pair = part.split(separator: ":")
                return (wall: String(pair[0]), trade: Double(pair[1]) ?? .nan)
            }
            guard let r = PullBoxMath.size(entries, type: q["type"] == "Back" ? "Back wall" : q["type"] ?? "", conductorOdMm: n("od")) else { return nil }
            return ["x": r.x, "y": r.y, "z": r.z]
        case "flatBar":
            guard let amps = OfflineElectricalMath.flatBarAmpacity(widthMm: n("width"), thicknessMm: n("thickness"), ampsPerSquareInch: n("density")) else { return nil }
            return ["amps": amps]
        default:
            fatalError("No iPhone runner for " + kind)
        }
    }

    static func main() throws {
        guard CommandLine.arguments.count > 1 else { fatalError("Give the path of shared-calculation-cases.txt") }
        let text = try String(contentsOfFile: CommandLine.arguments[1], encoding: .utf8)
        func parse(_ part: String) -> [String: String] {
            var out: [String: String] = [:]
            for item in part.split(separator: " ") {
                let pair = item.split(separator: "=", maxSplits: 1)
                out[String(pair[0])] = String(pair[1])
            }
            return out
        }
        var ran = 0
        for line in text.components(separatedBy: "\n") where !line.trimmingCharacters(in: .whitespaces).isEmpty && !line.hasPrefix("#") {
            let part = line.components(separatedBy: " | ").map { $0.trimmingCharacters(in: .whitespaces) }
            let label = part[0] + ", " + part[1], got = answer(part[0], parse(part[2]))
            ran += 1
            if part[3] == "refused" {
                if got != nil { fatalError(label + " should be refused") }
                continue
            }
            guard let got else { fatalError(label + " was refused") }
            for (key, value) in parse(part[3]) {
                let answer = got[key] ?? nil
                if value == "none" {
                    if answer != nil { fatalError("\(label): \(key) should not be set") }
                    continue
                }
                let want = Double(value) ?? .nan
                guard let answer, abs(answer - want) <= max(5e-4, 1e-4 * abs(want)) else {
                    fatalError("\(label): \(key) is \(String(describing: answer)), expected \(want)")
                }
            }
        }
        if ran < 30 { fatalError("Only \(ran) shared cases ran") }
        print("iPhone shared calculation cases passed (\(ran) cases).")
    }
}
