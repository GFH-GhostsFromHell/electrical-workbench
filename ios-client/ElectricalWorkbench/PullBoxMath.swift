import Foundation

/// Pull-box inside dimensions in millimetres, Rule 12-3036. The web page and the Android app use the same steps;
/// shared-calculation-cases.txt holds all three to the same answers. nil means the entries do not set that dimension.
enum PullBoxMath {
    struct Result { let x: Double?; let y: Double?; let z: Double?; let notes: [String] }
    static let sides = ["Left", "Right", "Top", "Bottom"]

    /// Returns nil when a back-wall raceway or the conductor diameter it needs is missing.
    static func size(_ entries: [(wall: String, trade: Double)], type: String, conductorOdMm: Double?) -> Result? {
        guard !entries.isEmpty else { return nil }
        func group(_ wall: String) -> [Double] { entries.filter { $0.wall == wall }.map { $0.trade } }
        var x: Double?, y: Double?, z: Double?, notes: [String] = []
        func greater(_ old: Double?, _ next: Double) -> Double { max(old ?? 0, next) }
        if type == "Straight" || type == "Mixed" {
            if !group("Left").isEmpty, !group("Right").isEmpty, let largest = (group("Left") + group("Right")).max() {
                x = greater(x, 8 * largest); notes.append("Straight left/right: 8 × \(Int(largest)) mm.")
            }
            if !group("Top").isEmpty, !group("Bottom").isEmpty, let largest = (group("Top") + group("Bottom")).max() {
                y = greater(y, 8 * largest); notes.append("Straight top/bottom: 8 × \(Int(largest)) mm.")
            }
        }
        if ["Angle", "U", "Mixed", "Splice review"].contains(type) {
            for wall in sides {
                let sizes = group(wall)
                guard let largest = sizes.max() else { continue }
                let other = sizes.reduce(0, +) - largest, need = 6 * largest + other
                if wall == "Left" || wall == "Right" { x = greater(x, need) } else { y = greater(y, need) }
                notes.append("\(wall) wall: 6 × \(Int(largest)) + \(Int(other)) mm.")
            }
            if type == "U" {
                for wall in sides {
                    // Which two carry the same wires is not entered, so the two largest are used.
                    let pair = Array(group(wall).sorted(by: >).prefix(2))
                    guard pair.count == 2 else { continue }
                    let span = pair[0] + pair[1] + 6 * pair[0]
                    if wall == "Top" || wall == "Bottom" { x = greater(x, span) } else { y = greater(y, span) }
                    notes.append("U-pull nearest-edge opening span applied for \(wall).")
                }
            }
            notes.append("Entries carrying the same conductor also require nearest-edge spacing checks.")
        }
        if type == "Back wall" || !group("Back").isEmpty {
            guard let largest = group("Back").max(), let od = conductorOdMm, od.isFinite, od > 0 else { return nil }
            z = largest + 6 * od; notes.append("Back-to-cover: largest conduit + 6 × insulated conductor OD.")
        }
        return Result(x: x, y: y, z: z, notes: notes)
    }
}
