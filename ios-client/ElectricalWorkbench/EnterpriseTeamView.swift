import SwiftUI
import Foundation

private struct EnterpriseDashboard: Decodable {
    let businessName: String?
    let ownerUsername: String?
    let seatCount: Int?
    let tier1Count: Int?
    let tier2Count: Int?
    let tier3Count: Int?
}
private struct EnterpriseMembership: Decodable {
    let managed: Bool
    let businessName: String?
    let ownerUsername: String?
    let assignedTier: String?
    let roleLabel: String?
}

private struct TeamInvitation: Decodable, Identifiable {
    let id: String
    let businessName: String
    let ownerUsername: String
}

/// Which business pages the server will open for this person.
private struct BusinessAccess: Decodable {
    let fieldOperations: Bool
    let recordsDeletedOn: String?
}

struct EnterpriseTeamView: View {
    @EnvironmentObject private var account: CloudAccountSession
    @State private var dashboard: EnterpriseDashboard?
    @State private var membership: EnterpriseMembership?
    @State private var invitations: [TeamInvitation] = []
    @State private var access: BusinessAccess?
    @State private var busy = false
    @State private var error = ""

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                VStack(alignment: .leading, spacing: 8) {
                    Text("BUSINESS / ENTERPRISE")
                        .font(.caption.bold())
                        .foregroundStyle(WorkbenchStyle.cyan)
                    Text("The same business/team account and server-controlled seat allocations used on Android.")
                        .font(.subheadline)
                        .foregroundStyle(WorkbenchStyle.muted)
                    if busy { ProgressView("Checking business membership…") }
                    if !error.isEmpty {
                        Label(error, systemImage: "info.circle")
                            .font(.subheadline)
                            .foregroundStyle(.orange)
                    }
                    Button("Refresh membership") {
                        Task { await load() }
                    }
                    .disabled(busy || account.isOffline)
                    .font(.subheadline.weight(.semibold))
                }
                .enterpriseCard()

                if !invitations.isEmpty {
                    VStack(alignment: .leading, spacing: 8) {
                        Text(invitations.count == 1 ? "TEAM INVITATION" : "TEAM INVITATIONS")
                            .font(.caption.bold())
                            .foregroundStyle(WorkbenchStyle.cyan)
                        ForEach(invitations) { invitation in
                            Text("\(invitation.businessName) (account \(invitation.ownerUsername)) invited you to join its team.")
                        }
                        Text("Nothing changes unless you accept. Open your online Home page to see what would change, then accept or decline.")
                            .font(.caption)
                            .foregroundStyle(WorkbenchStyle.muted)
                        if AppStorePolicy.opensPage("/portal.html") {
                            NavigationLink {
                                PortalScreen(title: "Team invitation", path: "/portal.html")
                            } label: {
                                Label("See invitation", systemImage: "envelope.open")
                            }
                            .disabled(account.isOffline)
                        }
                    }
                    .enterpriseCard()
                }

                if let membership, membership.managed {
                    VStack(alignment: .leading, spacing: 7) {
                        Text("BUSINESS-MANAGED ACCOUNT")
                            .font(.caption.bold())
                            .foregroundStyle(WorkbenchStyle.cyan)
                        Text(membership.businessName ?? "Business Team").font(.headline)
                        Text("Assigned tier: \(membership.assignedTier ?? "Unknown")")
                        if let role = membership.roleLabel, !role.isEmpty {
                            Text("Role: \(role)")
                        }
                        Text("Your company controls your assigned subscription seat.")
                            .font(.caption)
                            .foregroundStyle(WorkbenchStyle.muted)
                        if AppStorePolicy.opensPage("/portal.html#team") {
                            NavigationLink {
                                PortalScreen(title: "Leave this team", path: "/portal.html#team")
                            } label: {
                                Label("Leave this team", systemImage: "rectangle.portrait.and.arrow.right")
                            }
                            .font(.subheadline)
                            .disabled(account.isOffline)
                        }
                    }
                    .enterpriseCard()
                }

                if let date = access?.recordsDeletedOn {
                    VStack(alignment: .leading, spacing: 8) {
                        Label("Your company records will be deleted on \(date)", systemImage: "exclamationmark.triangle")
                            .font(.headline)
                            .foregroundStyle(.orange)
                        Text("Your account is no longer on an active Tier 4 plan. Field jobs and saved system designs are permanently deleted on that date unless you return to Tier 4.")
                            .font(.subheadline)
                        // The App Store edition does not hold the Home page, so it says what that page says about a copy.
                        if AppStorePolicy.opensPage("/portal.html") {
                            NavigationLink {
                                PortalScreen(title: "Company records", path: "/portal.html")
                            } label: {
                                Label("What you can do", systemImage: "arrow.right.circle")
                            }
                            .disabled(account.isOffline)
                        } else {
                            Text("If you need a copy, contact support before then.")
                                .font(.subheadline)
                        }
                    }
                    .enterpriseCard()
                }

                if AppStorePolicy.opensPage("/field-operations.html"), access?.fieldOperations == true {
                    VStack(alignment: .leading, spacing: 8) {
                        NavigationLink {
                            PortalScreen(title: "Field Operations", path: "/field-operations.html")
                        } label: {
                            Label("My assignments & field operations", systemImage: "clipboard")
                        }
                        .disabled(account.isOffline)
                        Text("Online shared workspace. Server checks current membership and project permissions.")
                            .font(.caption).foregroundStyle(WorkbenchStyle.muted)
                    }
                    .enterpriseCard()
                }

                if let dashboard, account.feature("ENTERPRISE_TEAM_MANAGEMENT") {
                    VStack(alignment: .leading, spacing: 10) {
                        Text(dashboard.businessName ?? "Business Team")
                            .font(.headline)
                        Text("Owner: \(dashboard.ownerUsername ?? "Unknown")")
                            .font(.subheadline)
                            .foregroundStyle(WorkbenchStyle.muted)
                        enterpriseStat("Seats", dashboard.seatCount)
                        enterpriseStat("Tier 1", dashboard.tier1Count)
                        enterpriseStat("Tier 2", dashboard.tier2Count)
                        enterpriseStat("Tier 3", dashboard.tier3Count)
                        if AppStorePolicy.opensPage("/portal.html#enterprise") {
                            NavigationLink {
                                PortalScreen(title: "Business Team Manager", path: "/portal.html#enterprise")
                            } label: {
                                Label("Manage team members and seats", systemImage: "person.3")
                            }
                            .font(.subheadline.weight(.semibold))
                        }
                        Text("Team mutations remain on the server and require the connected business owner's permissions.")
                            .font(.caption)
                            .foregroundStyle(WorkbenchStyle.muted)
                    }
                    .enterpriseCard()
                } else if !account.feature("ENTERPRISE_TEAM_MANAGEMENT") {
                    VStack(alignment: .leading, spacing: 6) {
                        Label("Team administration requires a verified Business / Tier 4 account, or an explicit server entitlement.",
                              systemImage: "lock.shield")
                            .font(.subheadline)
                            .foregroundStyle(.orange)
                        Text("This account cannot manage other users. Any assigned business membership above is read-only.")
                            .font(.caption).foregroundStyle(WorkbenchStyle.muted)
                    }
                    .enterpriseCard()
                }
            }
            .padding(14)
            .frame(maxWidth: 740)
            .frame(maxWidth: .infinity)
        }
        .background(WorkbenchStyle.background)
        .navigationTitle("Business Team")
        .navigationBarTitleDisplayMode(.inline)
        .task { await load() }
    }

    private func enterpriseStat(_ title: String, _ number: Int?) -> some View {
        HStack {
            Text(title)
            Spacer()
            Text(number.map(String.init) ?? "—")
                .font(.headline.monospacedDigit())
                .foregroundStyle(WorkbenchStyle.cyan)
        }
        .font(.subheadline)
    }

    private func load() async {
        guard account.signedIn && !account.isOffline && !busy else { return }
        busy = true
        error = ""
        defer { busy = false }
        do {
            let data = try await account.api("/api/enterprise/membership")
            membership = try JSONDecoder().decode(EnterpriseMembership.self, from: data)
        } catch {
            self.error = "Business membership could not be verified: " + error.localizedDescription
        }
        // Older servers have no invitations; that is not an error worth showing.
        if let data = try? await account.api("/api/enterprise/invitations") {
            invitations = (try? JSONDecoder().decode([TeamInvitation].self, from: data)) ?? []
        }
        if let data = try? await account.api("/api/enterprise/access") {
            access = try? JSONDecoder().decode(BusinessAccess.self, from: data)
        }
        guard account.feature("ENTERPRISE_TEAM_MANAGEMENT") else { return }
        do {
            let data = try await account.api("/api/enterprise")
            dashboard = try JSONDecoder().decode(EnterpriseDashboard.self, from: data)
        } catch {
            self.error = "Business team could not be loaded: " + error.localizedDescription
        }
    }
}

private struct EnterpriseCard: ViewModifier {
    func body(content: Content) -> some View {
        content.padding(14)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(WorkbenchStyle.surface, in: RoundedRectangle(cornerRadius: 14))
            .overlay(RoundedRectangle(cornerRadius: 14).stroke(WorkbenchStyle.border))
    }
}
private extension View {
    func enterpriseCard() -> some View { modifier(EnterpriseCard()) }
}

struct FeatureGate<Content: View>: View {
    @EnvironmentObject private var account: CloudAccountSession
    let feature: String
    let title: String
    @ViewBuilder let content: () -> Content

    var body: some View {
        Group {
            if account.feature(feature) {
                content()
            } else {
                VStack(alignment: .leading, spacing: 14) {
                    Label(title + " is not enabled for this signed-in account.",
                          systemImage: "lock.shield")
                        .font(.headline)
                        .foregroundStyle(.orange)
                    Text("Connect to the cloud and refresh your server entitlements. This feature cannot be opened from an expired/offline permission cache or by changing a local tier label.")
                        .font(.subheadline)
                        .foregroundStyle(WorkbenchStyle.muted)
                    Button("Refresh permissions") {
                        Task { await account.refresh() }
                    }
                    .buttonStyle(.borderedProminent)
                }
                .padding(18)
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
                .background(WorkbenchStyle.background)
                .navigationTitle(title)
            }
        }
    }
}
