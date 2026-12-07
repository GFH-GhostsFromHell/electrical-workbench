import Foundation

enum AppStorePolicy {
    static var enabled: Bool {
        let raw = Bundle.main.object(forInfoDictionaryKey: "WorkbenchAppStore")
        if let flag = raw as? Bool { return flag }
        return (raw as? String)?.uppercased() == "YES"
    }
    static let bundledPaths: Set<String> = [
        "/electrician-calculator.html", "/bend-calcs.html", "/bender-calibration.html",
        "/conduit-fill.html", "/pull-box-calcs.html", "/circuit-visual.html"
    ]
    static func allowsWorksheet(_ path: String) -> Bool {
        bundledPaths.contains(path)
    }
}
