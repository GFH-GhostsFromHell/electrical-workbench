import Foundation

enum AppStorePolicy {
    static var enabled: Bool {
        #if EWB_APP_STORE
        return true
        #elseif DEBUG
        return false
        #else
        // Never expose the unrestricted development portal in a non-debug build,
        // even if a generated Info.plist setting is missing.
        return true
        #endif
    }
    static let bundledPaths: Set<String> = [
        "/electrician-calculator.html", "/bend-calcs.html", "/bender-calibration.html",
        "/conduit-fill.html", "/pull-box-calcs.html", "/circuit-visual.html"
    ]
    static func allowsWorksheet(_ path: String) -> Bool {
        bundledPaths.contains(path)
    }
}
