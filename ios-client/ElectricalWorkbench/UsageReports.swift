import SwiftUI

/// Anonymous usage counts, off until the person agrees. Our server passes them to Google Analytics, so there is no Google
/// software or key in the app. Sent: which tool was opened, never an account or a value. See docs/USAGE_ANALYTICS.md.
@MainActor
enum UsageReports {
    static let choiceKey = "ewb.ios.usage.choice.v1"
    private static let clientKey = "ewb.ios.usage.client.v1"
    private static let session = Int(Date().timeIntervalSince1970)
    private static var opened = false

    /// Nil until the person has answered.
    static var choice: Bool? { UserDefaults.standard.object(forKey: choiceKey) as? Bool }

    /// Saying no also forgets the random identifier.
    static func choose(_ yes: Bool) {
        UserDefaults.standard.set(yes, forKey: choiceKey)
        if yes { appOpened() } else {
            UserDefaults.standard.removeObject(forKey: clientKey)
            opened = false
        }
    }

    static func appOpened() {
        guard !opened, choice == true else { return }
        opened = true
        send("workbench_open", tool: nil)
    }

    static func toolOpened(_ id: String) {
        guard id.range(of: "^[a-z0-9][a-z0-9-]{0,59}$", options: .regularExpression) != nil else { return }
        send("tool_open", tool: id)
    }

    private static func send(_ event: String, tool: String?) {
        #if DEBUG
        return
        #else
        guard choice == true else { return }
        let defaults = UserDefaults.standard
        let client = defaults.string(forKey: clientKey) ?? UUID().uuidString.lowercased()
        defaults.set(client, forKey: clientKey)
        let version = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "0"
        var report: [String: Any] = ["event": event, "platform": "ios", "version": version, "client": client, "session": session]
        if let tool { report["tool"] = tool }
        guard let body = try? JSONSerialization.data(withJSONObject: report) else { return }
        var request = URLRequest(url: PortalEndpoint.url(for: "/api/public/usage"))
        request.httpMethod = "POST"
        request.timeoutInterval = 8
        request.httpShouldHandleCookies = false
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = body
        let ready = request
        // Offline or refused: the count is dropped. Nothing is queued or retried.
        Task { _ = try? await URLSession.shared.data(for: ready) }
        #endif
    }
}

/// Asks once, after sign-in. The answer can be changed on the Account page.
struct UsageQuestion: ViewModifier {
    @State private var asking = false

    func body(content: Content) -> some View {
        content
            .onAppear {
                asking = UsageReports.choice == nil
                UsageReports.appOpened()
            }
            .alert("Share which tools you use?", isPresented: $asking) {
                Button("Yes, share") { UsageReports.choose(true) }
                Button("No", role: .cancel) { UsageReports.choose(false) }
            } message: {
                Text("It helps decide what to improve. Only the tool name, app version and a random number are sent, through our server to Google Analytics. Your account, calculations and projects are not. You can change this on the Account page.")
            }
    }
}

struct UsageSection: View {
    @State private var on = UsageReports.choice == true

    var body: some View {
        Section("Usage statistics") {
            Toggle("Share which tools I use", isOn: $on)
                .onChange(of: on) { _, next in UsageReports.choose(next) }
            Text("Only the tool name, app version and a random number are sent. Your account, calculations and projects are not.")
                .font(.footnote)
                .foregroundStyle(WorkbenchStyle.muted)
        }
        .onAppear { on = UsageReports.choice == true }
    }
}
