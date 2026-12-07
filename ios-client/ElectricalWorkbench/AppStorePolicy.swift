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
    static var billingSandbox: Bool {
        let value = Bundle.main.object(forInfoDictionaryKey: "WorkbenchAppleBillingSandbox")
        return enabled && ((value as? Bool) == true || (value as? String)?.uppercased() == "YES")
    }
    static func validBillingHost(_ host: String) -> URL? {
        guard host.range(of: "^[A-Za-z0-9-]+(\\.[A-Za-z0-9-]+)+$", options: .regularExpression) != nil,
              let url = URL(string: "https://" + host),
              let p = URLComponents(url: url, resolvingAgainstBaseURL: false),
              let h = p.host, !h.isEmpty, h.lowercased() != "remote-javafx-portal.onrender.com",
              p.user == nil, p.password == nil, p.path.isEmpty, p.query == nil, p.fragment == nil,
              p.port == nil || p.port == 443 else { return nil }
        return url
    }
    static let bundledPaths: Set<String> = [
        "/electrician-calculator.html", "/bend-calcs.html", "/bender-calibration.html",
        "/conduit-fill.html", "/pull-box-calcs.html", "/circuit-visual.html"
    ]
    static func allowsWorksheet(_ path: String) -> Bool {
        bundledPaths.contains(path)
    }
}
