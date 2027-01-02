import Foundation
@main struct AppStorePolicySelfTest {
    static func main() {
        #if DEBUG
        precondition(!AppStorePolicy.enabled)
        #else
        precondition(AppStorePolicy.enabled)
        #endif
        precondition(AppStorePolicy.validBillingHost("sandbox.example.com") != nil)
        // Worksheets saved before the move to electricalworkbench.ca must still be found, and a sandbox keeps its own.
        let production = URL(string: "https://electricalworkbench.ca")!, former = URL(string: "https://remote-javafx-portal.onrender.com")!, sandbox = URL(string: "https://sandbox.example.com")!
        precondition(AppStorePolicy.worksheetStoreKey(root: production, former: former, username: "sam") == "ewb.ios.worksheetStore.v1.https://remote-javafx-portal.onrender.com:sam")
        precondition(AppStorePolicy.worksheetStoreKey(root: sandbox, former: nil, username: "sam") == "ewb.ios.worksheetStore.v1.https://sandbox.example.com:sam")
        for bad in ["electricalworkbench.ca","www.electricalworkbench.ca","ElectricalWorkbench.ca","remote-javafx-portal.onrender.com","REMOTE-JAVAFX-PORTAL.ONRENDER.COM.","remote-javafx-portal.onrender.com.","evil.example.com/checkout","user@host.example","host.example?query=1","host.example:81",""] {
            precondition(AppStorePolicy.validBillingHost(bad) == nil)
        }
        for path in ["/bend-calcs.html","/pull-box-calcs.html","/circuit-visual.html","/calculators.html?section=s28&tab=0","/guided-calculators.html?tool=xfmr","/advanced-calculations.html?tool=hvac&focus=heating","/power-design.html#continuous-load","/one-line.html","/one-line.html?read=panel","/one-line.html?panel=new","/equipment-checks.html#harness","/fire-alarm.html","/equipment-checks.html","/troubleshooting-kb.html","/field-workflows.html","/unit-conversions.html","/conduit-fill.html?workflow=raceway","/grounding-bonding.html","/grounding-bonding.html?task=grid","/fuse-selector.html","/fuse-selector.html#task=general&amps=62.5&system=120","/transformer-install.html#kva=112.5&pv=600&sv=208&ph=3","/transformer-install.html#config=bank-wye&kva=75&pv=600&sv=208","/grounding-bonding.html?task=transformer","/one-line.html?from=lighting","/one-line.html?from=plan","/generator-install.html#material"] {
            precondition(AppStorePolicy.allowsWorksheet(path))
        }
        for path in ["/portal.html","/account.html","/api/profile/checkout/TIER_2","https://example.com/bend-calcs.html","/bend-calcs.html?checkout=1","/../portal.html","//bend-calcs.html","/calculators.html?section=../x","/one-line.html?panel=../x","/calculators.html?tab=0&checkout=1","/start.html?category=calculations","/field-suite.html?checkout=1","/fuse-selector.html#task=<b>","/fuse-selector.html#task=a/../portal.html"] {
            precondition(!AppStorePolicy.allowsWorksheet(path))
        }
        for path in ["/field-suite.html#quote","/field-suite.html#projects","/field-suite.html#controls","/field-suite.html#code","/field-suite.html#blueprint","/lightning.html?timer=app","/home-circuits.html","/lighting-control.html","/lighting-control.html#practice","/relay-trainer.html","/receptacle-selector.html","/hardware-lookup.html","/power-quality.html","/splitter-planner.html","/complete-circuit.html","/complete-circuit.html#motor","/news.html","/plan-takeoff.html","/installation-route.html","/engineering-power.html","/transformer-loads.html","/transformer-install.html","/generator-install.html","/calculation-report.html","/bend-calcs.html"] { precondition(AppStorePolicy.listsTool(path)) }
        for path in ["/field-suite.html","/field-suite.html#capture","/engineering-power.html?x=1","/portal.html"] { precondition(!AppStorePolicy.listsTool(path)) }
        for link in ["file:///start.html","file:///start.html?category=utility","file:///calculator-center.html?topic=busbar","file:///portal.html","file:///app/ElectricalWorkbench.app/start.html?category=installation"] {
            precondition(AppStorePolicy.opensToolList(URL(string: link)!))
        }
        for link in ["https://example.com/start.html","https://example.com/portal.html","file:///bend-calcs.html","file:///account.html"] {
            precondition(!AppStorePolicy.opensToolList(URL(string: link)!))
        }
        for site in ["https://www.google.com/search?q=EATON%20BR230","https://chatgpt.com/?q=What%20is%20this","https://esasafe.com/role/oesc/","https://www.ontario.ca/laws/regulation/910213","https://data.kleintools.com/a/ConduitBenderGuide.pdf#page=10"] {
            precondition(AppStorePolicy.referenceSite(site) != nil)
        }
        for bad in ["http://www.google.com/search?q=x","https://google.com.evil.example/","https://user@chatgpt.com/","https://accounts.google.com/","http://esasafe.com/","https://esasafe.com.evil.invalid/","https://evil.invalid/?esasafe.com","https://evil.invalid@esasafe.com/","https://esasafe.com:8443/","https://remote-javafx-portal.onrender.com/portal.html","https://checkout.stripe.com/","javascript:alert(1)",""] {
            precondition(AppStorePolicy.referenceSite(bad) == nil)
        }
        precondition(AppStorePolicy.worksheetPagesScript.hasPrefix("window.EWBPages=[\"/") && AppStorePolicy.worksheetPagesScript.hasSuffix("\"];"))
        precondition(AppStorePolicy.bundledPaths.allSatisfy { AppStorePolicy.worksheetPagesScript.contains("\"" + $0 + "\"") })
        precondition(AppStorePolicy.planRoutesScript(["PLAN_ROUTES": true]) == "window.EWBRoutesOpen=true;")
        for closed in [nil, [:], ["PLAN_ROUTES": false], ["DASHBOARD": true]] as [[String: Bool]?] { precondition(AppStorePolicy.planRoutesScript(closed) == "window.EWBRoutesOpen=false;") }
        for bucket in AppStorePolicy.syncBuckets {
            precondition(AppStorePolicy.allowsWorksheetSync("/api/sync/\(bucket)", hasBody: false) && AppStorePolicy.allowsWorksheetSync("/api/sync/\(bucket)/batch", hasBody: true))
            precondition(!AppStorePolicy.allowsWorksheetSync("/api/sync/\(bucket)", hasBody: true) && !AppStorePolicy.allowsWorksheetSync("/api/sync/\(bucket)/batch", hasBody: false))
        }
        for path in ["/api/profile","/api/sync/credentials","/api/sync/hours","/api/sync/","/api/sync/projects/","/api/sync/projects?x=1","/api/sync/projects/batch/batch","//evil.example/api/sync/projects","https://evil.example/api/sync/projects"] {
            precondition(!AppStorePolicy.allowsWorksheetSync(path, hasBody: false) && !AppStorePolicy.allowsWorksheetSync(path, hasBody: true))
        }
        print("App Store worksheet allowlist tests passed")
    }
}
