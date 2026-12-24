import Foundation
@main struct AppStorePolicySelfTest {
    static func main() {
        #if DEBUG
        precondition(!AppStorePolicy.enabled)
        #else
        precondition(AppStorePolicy.enabled)
        #endif
        precondition(AppStorePolicy.validBillingHost("sandbox.example.com") != nil)
        for bad in ["remote-javafx-portal.onrender.com","REMOTE-JAVAFX-PORTAL.ONRENDER.COM.","remote-javafx-portal.onrender.com.","evil.example.com/checkout","user@host.example","host.example?query=1","host.example:81",""] {
            precondition(AppStorePolicy.validBillingHost(bad) == nil)
        }
        for path in ["/bend-calcs.html","/pull-box-calcs.html","/circuit-visual.html","/calculators.html?section=s28&tab=0","/guided-calculators.html?tool=xfmr","/advanced-calculations.html?tool=hvac&focus=heating","/power-design.html#continuous-load","/one-line.html"] {
            precondition(AppStorePolicy.allowsWorksheet(path))
        }
        for path in ["/portal.html","/account.html","/api/profile/checkout/TIER_2","https://example.com/bend-calcs.html","/bend-calcs.html?checkout=1","/../portal.html","//bend-calcs.html","/calculators.html?section=../x","/calculators.html?tab=0&checkout=1","/start.html?category=calculations","/field-suite.html#projects"] {
            precondition(!AppStorePolicy.allowsWorksheet(path))
        }
        for link in ["file:///start.html","file:///start.html?category=utility","file:///calculator-center.html?topic=busbar","file:///app/ElectricalWorkbench.app/start.html?category=installation"] {
            precondition(AppStorePolicy.opensToolList(URL(string: link)!))
        }
        for link in ["https://example.com/start.html","file:///bend-calcs.html","file:///portal.html"] {
            precondition(!AppStorePolicy.opensToolList(URL(string: link)!))
        }
        print("App Store worksheet allowlist tests passed")
    }
}
