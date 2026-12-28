import SwiftUI

struct WorkbenchRoot: View {
    @Environment(\.scenePhase) private var scenePhase
    @StateObject private var updates = IOSUpdateMonitor()
    @StateObject private var account = CloudAccountSession()

    var body: some View {
        Group {
            if account.signedIn {
                signedInContent.modifier(UsageQuestion())
            } else {
                CloudSignInView()
            }
        }
        .environmentObject(account)
    }

    private var signedInContent: some View {
        TabView {
            NavigationStack {
                WorkbenchHome()
            }
            .tabItem {
                Label("Home", systemImage: "house.fill")
            }

            NavigationStack {
                PortalScreen(title: "Conduit Bender", path: "/bend-calcs.html")
            }
            .tabItem {
                Label("Bender", systemImage: "ruler")
            }

            NavigationStack {
                WorkbenchTools()
            }
            .tabItem {
                Label("Tools", systemImage: "square.grid.2x2.fill")
            }

            NavigationStack {
                NativeSafetyWorkspaceView()
                    .toolbar {
                        ToolbarItem(placement: .topBarTrailing) {
                            NavigationLink {
                                PortalScreen(title: "Health & Safety", path: "/health-safety.html")
                            } label: { Label("Safety tools", systemImage: "clipboard.checkmark") }
                        }
                    }
            }
            .tabItem {
                Label("Safety", systemImage: "shield.lefthalf.filled")
            }

            NavigationStack {
                AccountCentreView(updates: updates)
            }
            .tabItem {
                Label("Account", systemImage: "person.crop.circle")
            }
        }
        .toolbarBackground(WorkbenchStyle.background, for: .tabBar)
        .toolbarBackground(.visible, for: .tabBar)
        .safeAreaInset(edge: .top) {
            if let url = updates.availableURL {
                Link(destination: url) {
                    Label("New iOS version available · Open App Store", systemImage: "arrow.down.circle.fill")
                        .font(.caption.weight(.semibold))
                        .frame(maxWidth: .infinity)
                        .padding(9)
                        .background(WorkbenchStyle.surface)
                }
            }
        }
        .task(id:account.username + (account.isOffline ? ":offline" : ":online")) {
            if !account.isOffline { await AppleStorePurchases.listen(account:account) }
        }
        .task {
            while !Task.isCancelled {
                await account.refresh()
                await AccountRecordSync.shared.syncIfDue(account: account)
                try? await Task.sleep(nanoseconds: 15_000_000_000)
            }
        }
        .onChange(of: scenePhase) { _, next in
            if next == .active {
                Task {
                    await account.refresh(force: true)
                    await AccountRecordSync.shared.syncIfDue(account: account)
                }
            }
        }
        .task {
            while !Task.isCancelled {
                await updates.checkIfDue()
                try? await Task.sleep(nanoseconds: 1_800_000_000_000)
            }
        }
        .onReceive(NotificationCenter.default.publisher(for: .ewbLocalRecordChanged)) { _ in
            Task { await AccountRecordSync.shared.syncIfDue(account: account, force: true) }
        }
    }
}

/// Two shortcuts share a row until large text would break a word such as "Troubleshoot".
enum ShortcutColumns {
    static func fitting(_ size: DynamicTypeSize) -> [GridItem] {
        Array(repeating: GridItem(.flexible()), count: size >= .xxLarge ? 1 : 2)
    }
}

struct WorkbenchHome: View {
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                Text("Quick tools")
                    .font(.title2.bold())
                    .foregroundStyle(WorkbenchStyle.text)

                NavigationLink {
                    WorkbenchTools()
                } label: {
                    HomeDestination(
                        icon: "magnifyingglass",
                        title: "Search all tools",
                        detail: "One searchable directory for electrical, jobsite and study tasks"
                    )
                }
                .buttonStyle(.plain)

                Text("Common jobs")
                    .font(.headline)
                    .foregroundStyle(WorkbenchStyle.text)
                    .padding(.top, 6)

                LazyVGrid(columns: ShortcutColumns.fitting(dynamicTypeSize), spacing: 10) {
                NavigationLink {
                    PortalScreen(title: "Conduit Bender", path: "/bend-calcs.html")
                } label: {
                    HomeDestination(icon: "ruler", title: "Bend conduit", detail: "Tape marks, a rotatable 3D preview and full bending instructions")
                }
                .buttonStyle(.plain)

                NavigationLink {
                    FeatureGate(feature: "ELECTRICAL_CALCULATORS", title: "Circuit sizing") {
                        UnifiedCircuitSizingView()
                    }
                } label: {
                    HomeDestination(icon: "bolt.circle", title: "Size an electrical circuit", detail: "Ampacity, voltage drop, assumptions and review")
                }
                .buttonStyle(.plain)

                NavigationLink {
                    TroubleshootingOfflineView()
                } label: {
                    HomeDestination(icon: "wrench.and.screwdriver", title: "Troubleshoot equipment", detail: "Offline motor, VFD, PLC and protection guides")
                }
                .buttonStyle(.plain)

                NavigationLink {
                    PortalScreen(title: "Pull Box Dimensions", path: "/pull-box-calcs.html")
                } label: {
                    HomeDestination(icon: "square.dashed", title: "Size a pull box", detail: "Straight, angle, U and back-wall pulls")
                }
                .buttonStyle(.plain)

                NavigationLink {
                    NativeWorkspacesView()
                } label: {
                    HomeDestination(icon: "folder", title: "Projects & saved work", detail: "Continue a jobsite record or export your work")
                }
                .buttonStyle(.plain)

                }
                Text("Code data and manufacturer requirements must be checked. Offline and cloud tools have different sync requirements.")
                    .font(.footnote)
                    .foregroundStyle(WorkbenchStyle.muted)
            }
            .padding(16)
            .frame(maxWidth: 740)
            .frame(maxWidth: .infinity)
        }
        .background(WorkbenchStyle.background)
        .navigationTitle("Home")
    }
}

private struct HomeDestination: View {
    let icon: String
    let title: String
    let detail: String

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            ToolTile(icon: icon)
            VStack(alignment: .leading, spacing: 5) {
                Text(title).font(.headline).foregroundStyle(WorkbenchStyle.text)
                Text(detail)
                    .font(.caption)
                    .foregroundStyle(WorkbenchStyle.muted)
                    .fixedSize(horizontal: false, vertical: true)
            }

        }
        .padding(14)
        .frame(maxWidth: .infinity, minHeight: 112, alignment: .topLeading)
        .background(WorkbenchStyle.surface, in: RoundedRectangle(cornerRadius: 10))
        .overlay(RoundedRectangle(cornerRadius: 10).stroke(WorkbenchStyle.border, lineWidth: 1))
        .accessibilityElement(children: .combine)
    }
}
