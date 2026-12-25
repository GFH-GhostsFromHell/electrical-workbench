import Foundation

/// Reads what a person typed, by the same rules as the worksheets (parseEntry in calculation-results.js) and Android.
/// All are tested against number-entry-cases.txt. Anything unclear is refused, never guessed.
enum NumberEntry {
    /// In some regions the decimal keypad has a comma and no point.
    static var deviceUsesComma: Bool { Locale.current.decimalSeparator == "," }

    private static func matches(_ text: String, _ pattern: String) -> Bool {
        text.range(of: "\\A(?:" + pattern + ")\\z", options: .regularExpression) != nil
    }

    static func parse(_ text: String, commaIsDecimal: Bool = NumberEntry.deviceUsesComma) -> Double? {
        var t = text.replacingOccurrences(of: "\u{00a0}", with: " ").replacingOccurrences(of: "\u{202f}", with: " ")
            .trimmingCharacters(in: .whitespacesAndNewlines)
        if t.hasPrefix("\u{2212}") { t = "-" + t.dropFirst() }
        let grouped = matches(t, "[+-]?[1-9][0-9]{0,2}(?:([ ,])[0-9]{3})(?:\\1[0-9]{3})*(?:\\.[0-9]+)?")
        if grouped && !(commaIsDecimal && t.contains(",")) {
            t = t.replacingOccurrences(of: " ", with: "").replacingOccurrences(of: ",", with: "")
        } else if matches(t, commaIsDecimal ? "[+-]?[0-9]*,[0-9]+" : "[+-]?0?,[0-9]+") {
            t = t.replacingOccurrences(of: ",", with: ".")
        }
        guard matches(t, "[+-]?(?:[0-9]+\\.?[0-9]*|\\.[0-9]+)(?:[eE][+-]?[0-9]+)?"),
              let value = Double(t), value.isFinite else { return nil }
        return value
    }

    /// The entry as an ordinary number for a picture: "1,500" becomes "1500". Unreadable text is unchanged.
    static func plain(_ text: String) -> String {
        let typed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard let value = parse(typed), Double(typed) != value else { return typed }
        return value.rounded() == value && abs(value) < 1e15 ? String(format: "%.0f", value) : String(value)
    }
}

/// One item per line: description, quantity, unit cost. A line that cannot be read stops the total.
enum MaterialTakeoff {
    enum Outcome: Equatable { case empty, total(Double), problem(String) }

    static func read(_ text: String, commaIsDecimal: Bool = NumberEntry.deviceUsesComma) -> Outcome {
        var sum = 0.0, items = 0
        for (index, line) in text.components(separatedBy: .newlines).enumerated() {
            if line.trimmingCharacters(in: .whitespaces).isEmpty { continue }
            let parts = line.components(separatedBy: ","), name = "Line \(index + 1)"
            // With more commas there is no telling whether "Wire,1,500,2" is 1 or 1,500.
            guard parts.count == 3 else {
                return .problem("\(name): use description, quantity, unit cost with exactly two commas. Leave commas out of the description and the numbers, and enter 0 for a cost you do not know.")
            }
            var cost = parts[2].trimmingCharacters(in: .whitespaces)
            if cost.hasPrefix("$") { cost.removeFirst() }
            guard let quantity = NumberEntry.parse(parts[1], commaIsDecimal: commaIsDecimal), quantity >= 0 else {
                return .problem("\(name) quantity: enter one number only, without units or letters.")
            }
            guard let unitCost = NumberEntry.parse(cost, commaIsDecimal: commaIsDecimal), unitCost >= 0 else {
                return .problem("\(name) unit cost: enter one number only, without units or letters.")
            }
            sum += quantity * unitCost
            items += 1
        }
        return items == 0 ? .empty : .total(sum)
    }
}
