import Foundation
@main struct AppStorePolicySelfTest {
    static func main() {
        #if DEBUG
        precondition(!AppStorePolicy.enabled)
        #else
        precondition(AppStorePolicy.enabled)
        #endif
        for path in ["/bend-calcs.html","/pull-box-calcs.html","/circuit-visual.html"] {
            precondition(AppStorePolicy.allowsWorksheet(path))
        }
        for path in ["/portal.html","/account.html","/api/profile/checkout/TIER_2","https://example.com/bend-calcs.html","/bend-calcs.html?checkout=1","/../portal.html","//bend-calcs.html"] {
            precondition(!AppStorePolicy.allowsWorksheet(path))
        }
        print("App Store worksheet allowlist tests passed")
    }
}
