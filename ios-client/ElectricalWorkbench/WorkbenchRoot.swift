import SwiftUI

struct WorkbenchRoot: View {
    @Environment(\.scenePhase) private var scenePhase
    @StateObject private var updates = IOSUpdateMonitor()
    @StateObject private var account = CloudAccountSession()
    @StateObject private var toolSearch = ToolSearch()

    var body: some View {
        Group {
            if account.signedIn {
                signedInContent.modifier(UsageQuestion())
            } else {
                CloudSignInView()
            }
        }
        .environmentObject(account)
        .environmentObject(toolSearch)
        .onChange(of: account.username) { _, _ in toolSearch.clear() }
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

/// The tool search in progress. The Tools tab and Home's search share it, so leaving a list and coming back
/// finds the same words, category and list. Held in memory only, and cleared when the account changes.
final class ToolSearch: ObservableObject {
    @Published var text = ""
    @Published var category = "All tools"
    @Published var showAll = false

    func clear() {
        text = ""
        category = "All tools"
        showAll = false
    }
}

/// A section name on a line that ends in a terminal, as on a one-line drawing. The line is decorative.
struct SectionLine: View {
    let name: String

    var body: some View {
        HStack(spacing: 0) {
            Text(name)
                .font(.headline)
                .foregroundStyle(WorkbenchStyle.text)
                .accessibilityAddTraits(.isHeader)
            Rectangle().fill(WorkbenchStyle.border).frame(height: 1).padding(.leading, 12)
            Circle().stroke(WorkbenchStyle.cyan, lineWidth: 1.5).frame(width: 7, height: 7)
        }
    }
}

/// An open switch: nothing found. The words beside it say so.
struct OpenSwitch: View {
    var body: some View {
        Path { path in
            path.move(to: CGPoint(x: 3, y: 30)); path.addLine(to: CGPoint(x: 12, y: 30))
            path.addEllipse(in: CGRect(x: 12, y: 28, width: 4, height: 4))
            path.move(to: CGPoint(x: 15.6, y: 28.6)); path.addLine(to: CGPoint(x: 33, y: 15))
            path.addEllipse(in: CGRect(x: 32, y: 28, width: 4, height: 4))
            path.move(to: CGPoint(x: 36, y: 30)); path.addLine(to: CGPoint(x: 45, y: 30))
        }
        .stroke(WorkbenchStyle.cyan, style: StrokeStyle(lineWidth: 2, lineCap: .round))
        .frame(width: 48, height: 40)
        .accessibilityHidden(true)
    }
}

/// Two shortcuts share a row until large text would break a word such as "Troubleshoot".
enum ShortcutColumns {
    static func fitting(_ size: DynamicTypeSize) -> [GridItem] {
        Array(repeating: GridItem(.flexible()), count: size >= .xxLarge ? 1 : 2)
    }
}

struct WorkbenchHome: View {
    @EnvironmentObject private var account: CloudAccountSession
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                VStack(alignment: .leading, spacing: 4) {
                    Text("Ready for the job?")
                        .font(.title2.bold())
                        .foregroundStyle(WorkbenchStyle.text)
                        .accessibilityAddTraits(.isHeader)
                    Text("Choose a common task, or search all tools.")
                        .font(.subheadline)
                        .foregroundStyle(WorkbenchStyle.muted)
                }
                .fixedSize(horizontal: false, vertical: true)
                // Keeps to the left, where the picture is faint.
                .padding(.trailing, 150)
                .frame(minHeight: 92, alignment: .topLeading)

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

                WorkbenchTools(lastTools: 2)

                SectionLine(name: "Common jobs")
                    .padding(.top, 6)

                LazyVGrid(columns: ShortcutColumns.fitting(dynamicTypeSize), spacing: 10) {
                NavigationLink {
                    PortalScreen(title: "Conduit Bender", path: "/bend-calcs.html").onAppear { opened("conduit-marks") }
                } label: {
                    HomeDestination(icon: "ruler", title: "Bend conduit", detail: "Tape marks, a rotatable 3D preview and full bending instructions")
                }
                .buttonStyle(.plain)

                NavigationLink {
                    FeatureGate(feature: "ELECTRICAL_CALCULATORS", title: "Circuit sizing") {
                        UnifiedCircuitSizingView()
                    }
                    .onAppear { opened("conductor-drop") }
                } label: {
                    HomeDestination(icon: "bolt.circle", title: "Size an electrical circuit", detail: "Ampacity, voltage drop, assumptions and review")
                }
                .buttonStyle(.plain)

                NavigationLink {
                    TroubleshootingOfflineView().onAppear { opened("fault") }
                } label: {
                    HomeDestination(icon: "wrench.and.screwdriver", title: "Troubleshoot equipment", detail: "Offline motor, VFD, PLC and protection guides")
                }
                .buttonStyle(.plain)

                NavigationLink {
                    PortalScreen(title: "Pull Box Dimensions", path: "/pull-box-calcs.html").onAppear { opened("pull-box") }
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
                HomeToday()
                    .padding(.top, 6)
                Text("Code data and manufacturer requirements must be checked. Offline and cloud tools have different sync requirements.")
                    .font(.footnote)
                    .foregroundStyle(WorkbenchStyle.muted)
            }
            .padding(16)
            .frame(maxWidth: 740)
            .frame(maxWidth: .infinity)
            .background(alignment: .topTrailing) { HomeScene() }
        }
        .background(WorkbenchStyle.background)
        .navigationTitle("Home")
        .navigationBarTitleDisplayMode(.inline)
    }

    private func opened(_ id: String) {
        WorkbenchTools.noteOpened(id, username: account.username)
    }
}

/// The job sites Home shows, one a day. home-day.js, HomeScene.kt and HomeDays.cs keep the same order,
/// so every app shows the same place on the same day.
enum HomeDays {
    static let places = ["nuclear", "winery", "highrise", "satellite", "hospital", "mine", "school", "switchyard", "care", "solar", "factory", "water"]

    /// Whole days on this device's clock, so a clock change never skips or repeats a picture.
    static func place(_ now: Date, zone: TimeZone = .current) -> String {
        let day = Int(((now.timeIntervalSince1970 + Double(zone.secondsFromGMT(for: now))) / 86_400).rounded(.down))
        return places[(day % places.count + places.count) % places.count]
    }

    static func picture(_ now: Date, theme: String) -> UIImage? {
        Bundle.main.url(forResource: place(now) + "-" + theme, withExtension: "webp", subdirectory: "home-days")
            .flatMap { UIImage(contentsOfFile: $0.path) }
    }
}

/// The day's job site in the theme's colours, once, behind the heading. It scrolls away with the page and
/// fades into it. High Contrast has no picture. The website, Android and Windows look the same.
private struct HomeScene: View {
    @State private var now = Date()

    private var theme: String? {
        switch WorkbenchStyle.selection {
        case "daylight": return "daylight"
        case "workshop": return "workshop"
        case "contrast": return nil
        default: return "midnight"
        }
    }

    var body: some View {
        if let theme {
            // As wide as the phone. An iPad keeps it to the side.
            GeometryReader { room in
                let wide = min(room.size.width, 600)
                let tall = wide * 800 / 1920
                picture(theme)
                    .resizable()
                    .scaledToFill()
                    .frame(width: wide, height: tall, alignment: .top)
                    .clipped()
                    .mask(LinearGradient(stops: [.init(color: .black.opacity(0.08), location: 0), .init(color: .black.opacity(0.11), location: 0.6), .init(color: .black, location: 1)],
                                         startPoint: .leading, endPoint: .trailing))
                    .mask(LinearGradient(stops: [.init(color: .black, location: 0.55), .init(color: .clear, location: 1)],
                                         startPoint: .top, endPoint: .bottom))
                    .frame(width: room.size.width, alignment: .trailing)
            }
            .allowsHitTesting(false)
            .accessibilityHidden(true)
            // iOS sends this at midnight, and when the app comes back after a day or a time zone has changed.
            .onReceive(NotificationCenter.default.publisher(for: UIApplication.significantTimeChangeNotification)) { _ in now = Date() }
            .onAppear { now = Date() }
        }
    }

    /// The transmission line from sign-in stands in if the picture cannot be read.
    private func picture(_ theme: String) -> Image {
        if let today = HomeDays.picture(now, theme: theme) { return Image(uiImage: today) }
        return Image(["daylight": "SignInScene", "workshop": "SignInSceneWorkshop"][theme] ?? "SignInSceneMidnight")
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

/// The newest bulletin on the portal's public feed. The request carries nothing about the person.
private struct LatestBulletin: Decodable {
    struct Item: Decodable {
        let title: String?
        let type: String?
        let dateLabel: String?
    }
    let items: [Item]?

    static func ask() async -> Item? {
        var request = URLRequest(url: PortalEndpoint.root.appendingPathComponent("api/public/news/electrical"), timeoutInterval: 30)
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        request.httpShouldHandleCookies = false
        guard let (data, response) = try? await URLSession.shared.data(for: request),
              (response as? HTTPURLResponse)?.statusCode == 200,
              let feed = try? JSONDecoder().decode(LatestBulletin.self, from: data) else { return nil }
        return feed.items?.first { !($0.title ?? "").trimmingCharacters(in: .whitespaces).isEmpty }
    }
}

/// Weather, the newest bulletin, the quiz and the lightning tracker, as on the website and the other apps.
/// The weather stays hidden, and the bulletin keeps its plain link, until there is an answer.
private struct HomeToday: View {
    @State private var weather: SignInWeather?
    @State private var bulletin: LatestBulletin.Item?
    @State private var asked: Date?

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            SectionLine(name: Date.now.formatted(.dateTime.weekday(.wide).month(.wide).day()))
            VStack(spacing: 0) {
                if let weather {
                    let parts = weather.line.components(separatedBy: " · ")
                    row(symbol(weather), parts[0], parts.count > 1 ? parts[1] : "")
                        .accessibilityElement(children: .combine)
                    Divider().overlay(WorkbenchStyle.border)
                }
                NavigationLink {
                    PortalScreen(title: "Code Updates", path: "/news.html")
                } label: {
                    row("newspaper", bulletin?.title ?? "Code updates", bulletinDetail)
                }
                Divider().overlay(WorkbenchStyle.border)
                NavigationLink {
                    PracticeQuizView()
                } label: {
                    row("checklist", "Daily Red Seal quiz", "25 practice questions")
                }
                Divider().overlay(WorkbenchStyle.border)
                NavigationLink {
                    PortalScreen(title: "Lightning Tracker", path: "/lightning.html")
                } label: {
                    row("cloud.bolt", "Lightning tracker", "Distance to your site and stand-down timer")
                }
            }
            .buttonStyle(.plain)
            .background(WorkbenchStyle.surface, in: RoundedRectangle(cornerRadius: 10))
            .overlay(RoundedRectangle(cornerRadius: 10).stroke(WorkbenchStyle.border, lineWidth: 1))
        }
        .task {
            // Home can appear many times; ask again only after ten minutes.
            if let asked, Date.now.timeIntervalSince(asked) < 600 { return }
            asked = .now
            async let sky = SignInWeather.ask()
            async let news = LatestBulletin.ask()
            weather = await sky
            if let latest = await news { bulletin = latest }
            if weather == nil && bulletin == nil { asked = nil }
        }
    }

    private var bulletinDetail: String {
        let known = [bulletin?.type, bulletin?.dateLabel].compactMap { $0 }.filter { !$0.isEmpty }
        return known.isEmpty ? "CEC and Ontario bulletins" : known.joined(separator: ", ")
    }

    private func symbol(_ weather: SignInWeather) -> String {
        switch weather.sky {
        case "clear": return weather.night == true ? "moon.stars" : "sun.max"
        case "fog": return "cloud.fog"
        case "rain": return "cloud.rain"
        case "snow": return "cloud.snow"
        default: return "cloud"
        }
    }

    private func row(_ icon: String, _ title: String, _ detail: String) -> some View {
        HStack(spacing: 12) {
            Image(systemName: icon)
                .font(.system(size: 18, weight: .medium))
                .foregroundStyle(WorkbenchStyle.cyan)
                .frame(width: 28)
                .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 2) {
                Text(title).font(.subheadline.weight(.semibold)).foregroundStyle(WorkbenchStyle.text).lineLimit(3)
                if !detail.isEmpty { Text(detail).font(.caption).foregroundStyle(WorkbenchStyle.muted) }
            }
            .multilineTextAlignment(.leading)
            Spacer(minLength: 0)
        }
        .padding(.horizontal, 14)
        .padding(.vertical, 10)
        .frame(minHeight: 52)
        .contentShape(Rectangle())
    }
}
