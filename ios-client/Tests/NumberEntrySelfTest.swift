import Foundation

/// Run with the path of number-entry-cases.txt, the list the Android, website and Windows tests also read.
@main struct NumberEntrySelfTest {
    static func main() throws {
        let rows = try String(contentsOfFile: CommandLine.arguments[1], encoding: .utf8)
            .components(separatedBy: "\n").filter { !$0.isEmpty && !$0.hasPrefix("#") }
        precondition(rows.count > 30, "the shared list was not read")
        for row in rows {
            let end = row.range(of: "]|", options: .backwards)!
            var typed = String(row[row.index(after: row.startIndex)..<end.lowerBound])
            while let mark = typed.range(of: "\\\\u[0-9a-f]{4}", options: .regularExpression) {
                typed.replaceSubrange(mark, with: String(UnicodeScalar(UInt32(typed[mark].dropFirst(2), radix: 16)!)!))
            }
            let wanted = row[end.upperBound...].components(separatedBy: "|")
            precondition(NumberEntry.parse(typed, commaIsDecimal: false) == Double(wanted[0]), "point: \(row)")
            precondition(NumberEntry.parse(typed, commaIsDecimal: true) == Double(wanted[1]), "comma: \(row)")
        }
        precondition(NumberEntry.plain("1 500") == "1500" && NumberEntry.plain("1.00") == "1.00" && NumberEntry.plain("40 A") == "40 A")
        func read(_ text: String) -> MaterialTakeoff.Outcome { MaterialTakeoff.read(text, commaIsDecimal: false) }
        precondition(read("12/2 NMD90,100,1.25\n\nSquare boxes, 12, $4.50\n") == .total(179))
        precondition(read(" \n") == .empty)
        for bad in ["Wire,1,500,1.25", "Wire,100 m,1.25", "Wire,100", "Wire,-1,2", "Wire,100,about 2"] {
            guard case .problem = read(bad) else { preconditionFailure("not refused: \(bad)") }
        }
        print("Number entry tests passed")
    }
}
