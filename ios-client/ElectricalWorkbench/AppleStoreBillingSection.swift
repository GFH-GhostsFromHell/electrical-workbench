import SwiftUI
import StoreKit

enum AppleStorePurchases {
    static let products = ["ewb_ios_tier2_monthly","ewb_ios_tier3_monthly"]

    @MainActor static func deliver(_ result: VerificationResult<StoreKit.Transaction>, account: CloudAccountSession) async -> Bool {
        guard AppStorePolicy.billingSandbox, !account.isOffline, !Task.isCancelled else { return false }
        guard case .verified(let transaction) = result,
              transaction.environment == .sandbox, products.contains(transaction.productID),
              transaction.appAccountToken != nil else { return false }
        let name = account.username
        do {
            let response = try await account.appleBilling("verify",body:["signedTransaction":result.jwsRepresentation])
            guard account.username == name, !Task.isCancelled, response["accepted"] as? Bool == true,
                  response["eligible"] as? Bool == true else { return false }
            // Server has durably recorded the verified grant. Never finish on local receipt alone.
            await transaction.finish()
            await account.refresh(force:true)
            return true
        } catch { return false }
    }

    @MainActor static func listen(account: CloudAccountSession) async {
        guard AppStorePolicy.billingSandbox else { return }
        let user = account.username
        for await result in StoreKit.Transaction.unfinished {
            guard !Task.isCancelled, user == account.username else { return }
            _ = await deliver(result,account:account)
        }
        for await result in StoreKit.Transaction.updates {
            guard !Task.isCancelled, user == account.username else { return }
            _ = await deliver(result,account:account)
        }
    }
}

struct AppleStoreBillingSection: View {
    @EnvironmentObject private var account: CloudAccountSession
    @State private var plans: [Product] = []
    @State private var enabled = false
    @State private var busy = false
    @State private var status = "Checking Apple sandbox billing…"
    @State private var selection: Product?
    @State private var confirm = false

    var body: some View {
        Section("Apple subscriptions · TEST ONLY") {
            Text("Use a disposable Workbench account and an authorized Apple sandbox tester. This build must not be distributed publicly.").font(.footnote).foregroundStyle(.orange)
            Text(status).font(.footnote)
            if busy { ProgressView() }
            if enabled {
                ForEach(plans,id:\.id) { product in
                    Button {
                        selection=product;confirm=true
                    } label: {
                        VStack(alignment:.leading,spacing:4) {
                            Text(product.displayName).font(.headline)
                            Text("\(product.displayPrice) / month · auto-renewing").font(.subheadline)
                            Text(product.description).font(.caption)
                        }
                    }
                    .disabled(busy || account.isOffline || account.identity?.tier != "TIER_1")
                }
                Button("Restore Apple subscriptions") { Task { await restore() } }.disabled(busy || account.isOffline)
                Link("Manage Apple subscriptions",destination:URL(string:"https://apps.apple.com/account/subscriptions")!)
            }
            Link("Privacy policy",destination:PortalEndpoint.url(for:"/privacy.html"))
            Link("Terms of use",destination:URL(string:"https://www.apple.com/legal/internet-services/itunes/dev/stdeula/")!)
            Button("Refresh available plans") { Task { await load() } }.disabled(busy || account.isOffline)
        }
        .task(id:account.username){await load()}
        .confirmationDialog("Start a sandbox subscription?",isPresented:$confirm,titleVisibility:.visible) {
            Button("Continue to Apple") { if let selection { Task { await buy(selection) } } }
            Button("Cancel",role:.cancel){selection=nil}
        } message: {
            Text("Confirm your Apple account is enrolled for sandbox testing. The App Store confirmation provides the actual subscription terms.")
        }
    }
    @MainActor private func load() async {
        guard !busy else { return }
        busy=true;defer{busy=false}
        do {
            let options=try await account.appleBilling("options")
            enabled=options["enabled"] as? Bool == true
            if !enabled {plans=[];status="Sandbox billing is not enabled on the server.";return}
            let configured=Set(options["productIds"] as? [String] ?? [])
            plans=try await Product.products(for:AppleStorePurchases.products.filter(configured.contains))
                .filter { product in
                    product.type == .autoRenewable &&
                    product.subscription?.subscriptionPeriod.unit == .month &&
                    product.subscription?.subscriptionPeriod.value == 1
                }.sorted{$0.id < $1.id}
            status=plans.isEmpty ? "No configured monthly sandbox plans found." : "Apple test subscription plans loaded."
        } catch {enabled=false;plans=[];status="Unable to connect to the Apple sandbox billing service."}
    }
    @MainActor private func buy(_ product:Product) async {
        guard enabled,!busy,account.identity?.tier == "TIER_1",!account.isOffline else{return}
        busy=true;defer{busy=false;selection=nil}
        let name=account.username
        do {
            let key="ewb.apple.test.attempt.v1."+name
            let attempt=UserDefaults.standard.string(forKey:key) ?? UUID().uuidString
            UserDefaults.standard.set(attempt,forKey:key)
            let response=try await account.appleBilling("reserve",body:["attemptId":attempt])
            guard account.username==name,let raw=response["accountToken"] as? String,let token=UUID(uuidString:raw) else{throw CloudError.unexpectedResponse}
            switch try await product.purchase(options:[.appAccountToken(token)]) {
            case .success(let result):
                let delivered=await AppleStorePurchases.deliver(result,account:account)
                status=delivered ? "Subscription verified; account access updated." : "Purchase not yet verified. Restore or retry after reconnecting."
            case .pending: status="Purchase awaiting Apple approval."
            case .userCancelled: status="Purchase cancelled. Existing reservation is retained for safe reconciliation."
            @unknown default: status="Unexpected Apple purchase response."
            }
        }catch{status="Unable to start or verify the test purchase. An existing billing reservation may need review."}
    }
    @MainActor private func restore() async {
        guard enabled,!busy,!account.isOffline else{return}
        busy=true;defer{busy=false}
        do{
            try await AppStore.sync()
            var success=0,failed=0
            for await result in StoreKit.Transaction.currentEntitlements {
                guard !Task.isCancelled else{return}
                switch result {
                case .verified(let txn) where AppleStorePurchases.products.contains(txn.productID):
                    if await AppleStorePurchases.deliver(result,account:account){success+=1}else{failed+=1}
                default:break
                }
            }
            status="Restoration: \(success) verified, \(failed) not verified. Account access is determined by the server."
            await account.refresh(force:true)
        }catch{status="Unable to restore Apple purchases. Try again when online."}
    }
}
