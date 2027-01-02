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
    /// The same production service answers at each of these, so none of them can be a sandbox.
    static let productionHosts: Set<String> = ["electricalworkbench.ca", "www.electricalworkbench.ca", "remote-javafx-portal.onrender.com"]
    /// Names the place where one account's worksheets are kept on this device. The former address stays part of the
    /// production name for good: it is only a label, and a new one would hide every worksheet already saved.
    static func worksheetStoreKey(root: URL, former: URL?, username: String) -> String {
        "ewb.ios.worksheetStore.v1." + (former ?? root).absoluteString + ":" + username
    }
    static func validBillingHost(_ host: String) -> URL? {
        guard host.range(of: "^[A-Za-z0-9-]+(\\.[A-Za-z0-9-]+)+$", options: .regularExpression) != nil,
              let url = URL(string: "https://" + host),
              let p = URLComponents(url: url, resolvingAgainstBaseURL: false),
              let h = p.host, !h.isEmpty, !productionHosts.contains(h.lowercased()),
              p.user == nil, p.password == nil, p.path.isEmpty, p.query == nil, p.fragment == nil,
              p.port == nil || p.port == 443 else { return nil }
        return url
    }
    static let bundledPaths: Set<String> = [
        "/electrician-calculator.html",
        "/circuit-visual.html",
        "/pull-box-calcs.html",
        "/conduit-fill.html",
        "/bend-calcs.html",
        "/bender-calibration.html",
        "/burial-depth.html",
        "/strut-rack-builder.html",
        "/motor-starter-selector.html",
        "/receptacle-planner.html",
        "/termination-torque.html",
        "/existing-service-capacity.html",
        "/panel-load-balancing.html",
        "/industrial-commissioning.html",
        "/overhead-layout.html",
        "/calculators.html",
        "/guided-calculators.html",
        "/advanced-calculations.html",
        "/power-design.html",
        "/service-mast-planner.html",
        "/soil-resistivity.html",
        "/box-fill.html",
        "/cable-tray-planner.html",
        "/wire-connector-selector.html",
        "/circuit-sizing.html",
        "/one-line.html",
        "/conductor-weight.html",
        "/sag-tension.html",
        "/pole-guy.html",
        "/transformer-taps.html",
        "/transformer-connections.html",
        "/service-voltage.html",
        "/unit-conversions.html",
        "/grounding-bonding.html",
        "/fuse-selector.html",
        "/receptacle-selector.html",
        "/hardware-lookup.html",
        "/power-quality.html",
        "/splitter-planner.html",
        "/home-circuits.html",
        "/lighting-control.html",
        "/relay-trainer.html",
        "/complete-circuit.html",
        "/part-finder.html",
        "/lightning.html",
        "/news.html",
        "/plan-takeoff.html",
        "/installation-route.html",
        "/transformer-loads.html",
        "/transformer-install.html",
        "/generator-install.html",
        "/calculation-report.html",
        "/health-safety.html",
        "/equipment-checks.html",
        "/troubleshooting-kb.html",
        "/worker-timesheets.html",
        "/field-workflows.html",
        "/field-suite.html",
        "/fire-alarm.html"
    ]
    /// The tasks on the shared project page that this edition lists. Its other tasks were not reviewed for the App Store.
    static let projectRoutes: Set<String> = ["/field-suite.html#quote", "/field-suite.html#projects", "/field-suite.html#controls", "/field-suite.html#code", "/field-suite.html#blueprint"]
    /// Not packed: the portal gives a cut-down copy, with no links or outside scripts, to accounts that hold the feature.
    static let powerPath = "/engineering-power.html"
    /// The portal decides who may plan a conduit run. The app asks before it opens the packed page.
    static let checkedPath = "/installation-route.html"
    static func listsTool(_ path: String) -> Bool {
        path == powerPath || allowsWorksheet(path) && (worksheetFile(path) != "/field-suite.html" || projectRoutes.contains(path))
    }
    /// A bundled page, optionally with the reviewed parameters that open one calculator on it.
    private static let route = "^(/[a-z0-9-]+\\.html)(\\?(section|tab|tool|focus|workflow|task|timer|read|panel|from)=[a-z0-9]+(&(section|tab|tool|focus|workflow|task|timer|read|panel|from)=[a-z0-9]+)*)?(#([a-z-]+|[a-z]+=[A-Za-z0-9._-]*(&[a-z]+=[A-Za-z0-9._-]*)*))?$"
    static func worksheetFile(_ path: String) -> String? {
        guard path.range(of: route, options: .regularExpression) != nil else { return nil }
        let file = String(path.prefix { $0 != "?" && $0 != "#" })
        return bundledPaths.contains(file) ? file : nil
    }
    /// A bundled page's own link back to the app, such as /start.html?category=utility or Dashboard.
    static func opensToolList(_ url: URL) -> Bool {
        url.isFileURL && ["start.html", "calculator-center.html", "portal.html"].contains(url.lastPathComponent)
    }
    /// Tells app-output.js which worksheets are bundled, so links to any other page are hidden instead of doing nothing.
    static var worksheetPagesScript: String {
        "window.EWBPages=[" + bundledPaths.sorted().map { "\"" + $0 + "\"" }.joined(separator: ",") + "];"
    }
    /// Tells the packed plan page whether to load its route files. Tier 3 and up; the portal's own answer from the last sign-in, so it works offline.
    static func planRoutesScript(_ features: [String: Bool]?) -> String {
        "window.EWBRoutesOpen=" + (features?["PLAN_ROUTES"] == true ? "true" : "false") + ";"
    }
    /// The reference sites the worksheets link to. A worksheet can open no other website.
    static let referenceSites: Set<String> = [
        "data.kleintools.com",
        "el-sales.ca.abb.com",
        "esasafe.com",
        "handbook.ashrae.org",
        "literature.rockwellautomation.com",
        "ontariodigauthority.ca",
        "productinfo.se.com",
        "www.ccohs.ca",
        "www.google.com",
        "chatgpt.com",
        "www.greenlee.com",
        "www.manualslib.com",
        "www.nexans.ca",
        "www.ontario.ca",
        "weather.gc.ca",
        "s2maps.eu",
        "www.openstreetmap.org",
        "creativecommons.org"
    ]
    static func referenceSite(_ address: String) -> URL? {
        guard let url = URL(string: address), let parts = URLComponents(url: url, resolvingAgainstBaseURL: false),
              parts.scheme?.lowercased() == "https", let host = parts.host?.lowercased(), referenceSites.contains(host),
              parts.user == nil, parts.password == nil, parts.port == nil else { return nil }
        return url
    }
    /// What a bundled worksheet may keep in the account. saved-records.js and WorksheetAccount.kt hold the same list.
    static let syncBuckets: Set<String> = ["designReports", "equipmentChecks", "projects", "benderProfiles"]
    /// Reading a list has no body. Writing one goes to its batch address and has a body.
    static func allowsWorksheetSync(_ path: String, hasBody: Bool) -> Bool {
        syncBuckets.contains { path == "/api/sync/" + $0 + (hasBody ? "/batch" : "") }
    }
    static func allowsWorksheet(_ path: String) -> Bool { worksheetFile(path) != nil }
    /// False when a button to this page would only reach "unavailable in this edition". Such buttons are not shown.
    static func opensPage(_ path: String) -> Bool { !enabled || path == powerPath || allowsWorksheet(path) }
    /// The bundled file with its calculator selection. Nothing is loaded from the website.
    static func worksheetURL(_ path: String) -> URL? {
        guard let file = worksheetFile(path), let local = Bundle.main.url(forResource: String(file.dropFirst()), withExtension: nil) else { return nil }
        return URL(string: local.absoluteString + path.dropFirst(file.count))
    }
}
