import Foundation
import SwiftUI
import WebKit
import Security

/// Server-verified entitlement map; never infer feature access from the subscription label.
struct CloudIdentity: Codable {
    let username: String
    let displayName: String
    let email: String
    let tier: String
    let provider: String
    let features: [String: Bool]
    let verifiedAt: Date

    var featureCount: Int { features.values.filter { $0 }.count }
}

private struct RememberedIOSSession: Codable {
    let identity: CloudIdentity
    let password: String
}

private enum IOSSessionVault {
    private static let query: [String: Any] = [
        kSecClass as String: kSecClassGenericPassword,
        kSecAttrService as String: AppStorePolicy.billingSandbox ? "com.electricalworkbench.apple-billing-test-session.v1" : "com.electricalworkbench.remembered-session.v1",
        kSecAttrAccount as String: "active-account",
        kSecAttrSynchronizable as String: false
    ]

    static func load() -> RememberedIOSSession? {
        var request = query
        request[kSecReturnData as String] = true
        request[kSecMatchLimit as String] = kSecMatchLimitOne
        var result: CFTypeRef?
        guard SecItemCopyMatching(request as CFDictionary, &result) == errSecSuccess,
              let data = result as? Data,
              let saved = try? JSONDecoder().decode(RememberedIOSSession.self, from: data),
              !saved.identity.username.isEmpty, !saved.password.isEmpty else { return nil }
        return saved
    }

    static func save(_ saved: RememberedIOSSession) -> Bool {
        guard let data = try? JSONEncoder().encode(saved) else { return false }
        let attributes: [String: Any] = [kSecValueData as String: data,
            kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly]
        let status = SecItemUpdate(query as CFDictionary, attributes as CFDictionary)
        if status == errSecSuccess { return true }
        guard status == errSecItemNotFound else { return false }
        var insert = query
        for (key, value) in attributes { insert[key] = value }
        return SecItemAdd(insert as CFDictionary, nil) == errSecSuccess
    }

    static func clear() { SecItemDelete(query as CFDictionary) }
}

enum CloudError: LocalizedError {
    case invalidCredentials
    case disabled
    case unexpectedResponse
    case serviceUnavailable
    case refused
    case api(String)

    var errorDescription: String? {
        switch self {
        case .invalidCredentials: "Incorrect username/password, unverified account, or access has been disabled."
        case .disabled: "This Electrical Workbench account is disabled."
        case .unexpectedResponse: "The portal returned an unexpected response. Please try again."
        case .serviceUnavailable: "The cloud portal is unavailable. Try again with a connection."
        case .refused: "The portal did not accept this."
        case .api(let detail): detail
        }
    }
}

final class StoreNoRedirectDelegate: NSObject, URLSessionTaskDelegate {
    func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }
}

enum PortalAPI {
    static let storeSession = URLSession(configuration: .ephemeral, delegate: StoreNoRedirectDelegate(), delegateQueue: nil)

    static let base = PortalEndpoint.root
    static let ticketPath = "/api/profile/calculation-tickets"

    static func reply(path: String, username: String, password: String, json: Data?, accept: String = "application/json") async throws -> (Int, Data) {
        guard path.hasPrefix("/"), !path.hasPrefix("//"), !path.contains("://") else { throw CloudError.unexpectedResponse }
        var request = URLRequest(url: base.appendingPathComponent(String(path.dropFirst())))
        request.timeoutInterval = 25
        request.setValue("Basic " + Data("\(username):\(password)".utf8).base64EncodedString(), forHTTPHeaderField: "Authorization")
        request.setValue(accept, forHTTPHeaderField: "Accept")
        if let json {
            request.httpMethod = "POST"
            request.httpBody = json
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        }
        do {
            let (data, response) = try await (AppStorePolicy.enabled ? storeSession : URLSession.shared).data(for: request)
            // A redirect, such as to the sign-in page, is not an answer.
            guard let http = response as? HTTPURLResponse, http.url?.path == request.url?.path else { throw CloudError.unexpectedResponse }
            return (http.statusCode, data)
        } catch let error as CloudError { throw error } catch { throw CloudError.serviceUnavailable }
    }

    static func request(
        path: String,
        username: String,
        password: String,
        method: String = "GET",
        json: Data? = nil,
        headers: [String: String] = [:]
    ) async throws -> Data {
        guard path.hasPrefix("/"), !path.hasPrefix("//"), !path.contains("://") else {
            throw CloudError.unexpectedResponse
        }
        var request = URLRequest(url: base.appendingPathComponent(String(path.dropFirst())))
        request.httpMethod = method
        request.timeoutInterval = 25
        let basic = Data("\(username):\(password)".utf8).base64EncodedString()
        request.setValue("Basic \(basic)", forHTTPHeaderField: "Authorization")
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        for (key,value) in headers { request.setValue(value, forHTTPHeaderField: key) }
        if let json {
            request.httpBody = json
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        }
        do {
            let session = AppStorePolicy.enabled ? storeSession : URLSession.shared
            let (data, response) = try await session.data(for: request)
            guard let http = response as? HTTPURLResponse else {
                throw CloudError.unexpectedResponse
            }
            if http.statusCode == 401 || http.statusCode == 403 {
                throw CloudError.invalidCredentials
            }
            if [400, 409, 413].contains(http.statusCode) && path == ticketPath { throw CloudError.refused }
            guard (200..<300).contains(http.statusCode) else {
                throw CloudError.api("Portal request failed (HTTP \(http.statusCode)).")
            }
            return data
        } catch let error as CloudError {
            throw error
        } catch {
            throw CloudError.serviceUnavailable
        }
    }
}

@MainActor
final class CloudAccountSession: ObservableObject {
    @Published private(set) var identity: CloudIdentity?
    @Published private(set) var isOffline = false
    @Published private(set) var busy = false
    @Published var error = ""
    @Published var webSessionWarning = ""

    private var password: String?
    private let cacheKey = "ewb.ios.verifiedIdentity.v1"
    private var generation = UUID()
    private var refreshing = false
    private var lastRefresh = Date.distantPast
    @Published private(set) var remembered = false

    var signedIn: Bool { identity != nil }
    var username: String { identity?.username ?? "Local user" }

    init() {
        // Only a previously server-verified, device-local Keychain session can restore access.
        if let saved = IOSSessionVault.load() {
            identity = saved.identity
            password = saved.password
            isOffline = true
            remembered = true
            webSessionWarning = "Local tools ready. Cloud access will resume after verification."
        }
        UserDefaults.standard.removeObject(forKey: cacheKey)
    }

    func feature(_ name: String) -> Bool {
        guard let identity else { return false }
        if isOffline {
            // Permit previously verified basic local tools; premium cloud features fail closed.
            let basic: Set<String> = ["ELECTRICAL_CALCULATORS", "RESIDENTIAL_REFERENCE", "DASHBOARD", "REPORTS"]
            return basic.contains(name) && identity.features[name] == true
        }
        return identity.features[name] == true
    }

    var canUseBasicTools: Bool {
        identity != nil && (!isOffline || identity?.features["ELECTRICAL_CALCULATORS"] == true)
    }

    func signIn(username: String, password: String) async {
        let user = username.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !user.isEmpty && !password.isEmpty else {
            error = "Enter your Electrical Workbench username and password."
            return
        }
        guard !busy else { return }
        busy = true
        error = ""
        defer { busy = false }
        do {
            let identity = try await verify(user, password: password)
            self.identity = identity
            self.password = password
            isOffline = false
            generation = UUID()
            lastRefresh = .now
            remembered = IOSSessionVault.save(RememberedIOSSession(identity: identity, password: password))
            webSessionWarning = remembered ? "" : "Secure sign-in storage unavailable. You may need to sign in again after closing the app."
            do {
                try await establishWebSession(username: user, password: password)
            } catch {
                webSessionWarning = "Cloud tools may ask you to sign in separately. The native account and entitlements are verified."
            }
        } catch {
            self.identity = nil
            self.password = nil
            self.error = error.localizedDescription
        }
    }

    private func verify(_ username: String, password: String) async throws -> CloudIdentity {
        let data = try await PortalAPI.request(path: "/api/client/bootstrap", username: username, password: password)
        guard let json = try JSONSerialization.jsonObject(with: data) as? [String: Any],
              let user = json["user"] as? [String: Any],
              let features = json["features"] as? [String: Bool] else {
            throw CloudError.unexpectedResponse
        }
        guard user["enabled"] as? Bool ?? true else { throw CloudError.disabled }
        return CloudIdentity(
            username: user["username"] as? String ?? username,
            displayName: user["displayName"] as? String ?? username,
            email: user["email"] as? String ?? "",
            tier: user["subscriptionTier"] as? String ?? "TIER_1",
            provider: user["loginProvider"] as? String ?? "PASSWORD",
            features: features,
            verifiedAt: .now
        )
    }

    func refresh(force: Bool = false) async {
        guard let name = identity?.username, let password, !busy, !refreshing else { return }
        let interval: TimeInterval = isOffline ? 15 : 60
        guard force || Date().timeIntervalSince(lastRefresh) >= interval else { return }
        let token = generation
        refreshing = true
        lastRefresh = .now
        defer { refreshing = false }
        do {
            let verified = try await verify(name, password: password)
            guard generation == token, identity?.username == name else { return }
            guard verified.username == name else { throw CloudError.unexpectedResponse }
            let reconnecting = isOffline
            defer { Task { await CalculationTickets.flush(self) } }
            identity = verified
            isOffline = false
            remembered = IOSSessionVault.save(RememberedIOSSession(identity: verified, password: password))
            webSessionWarning = remembered ? "" : "Secure sign-in storage unavailable."
            if reconnecting {
                do {
                    try await establishWebSession(username: name, password: password)
                } catch {
                    if generation == token { webSessionWarning = "Native account verified; web tools may require sign-in." }
                }
            }
        } catch CloudError.invalidCredentials {
            guard generation == token else { return }
            await signOut()
            error = "Your session is no longer authorized. Please sign in. Local records are retained."
        } catch CloudError.disabled {
            guard generation == token else { return }
            await signOut()
            error = "Your account is no longer enabled."
        } catch {
            guard generation == token, !Task.isCancelled else { return }
            isOffline = true
            webSessionWarning = "Offline or cloud unavailable. Local tools remain ready; cloud features require verification."
        }
    }

    func signOut() async {
        generation = UUID()
        IOSSessionVault.clear()
        remembered = false
        identity = nil
        password = nil
        isOffline = false
        UserDefaults.standard.removeObject(forKey: cacheKey)
        let store = WKWebsiteDataStore.default().httpCookieStore
        let cookies = await withCheckedContinuation { continuation in
            store.getAllCookies { continuation.resume(returning: $0) }
        }
        for cookie in cookies where PortalEndpoint.ownsCookieDomain(cookie.domain) {
            await withCheckedContinuation { continuation in
                store.delete(cookie) { continuation.resume() }
            }
        }
    }

    func api(_ path: String, method: String = "GET", json: Data? = nil) async throws -> Data {
        guard let identity, let password, !isOffline else {
            throw CloudError.api("Sign in online to use this cloud feature.")
        }
        guard feature("DASHBOARD") || path.hasPrefix("/api/client") else {
            throw CloudError.api("Your account does not have portal access.")
        }
        return try await PortalAPI.request(path: path, username: identity.username,
                                           password: password, method: method, json: json)
    }

    /// Accept, decline or leave a team. The header is one that a form on another website cannot send.
    func teamAction(_ path: String, json: Data? = nil) async throws {
        guard path.range(of: "^/api/enterprise/(invitations/[A-Za-z0-9-]{1,64}/(accept|decline)|membership/leave)$", options: .regularExpression) != nil else { throw CloudError.unexpectedResponse }
        guard let identity, let password, !isOffline else { throw CloudError.serviceUnavailable }
        _ = try await PortalAPI.request(path: path, username: identity.username, password: password, method: "POST",
                                        json: json ?? Data("{}".utf8), headers: ["X-EWB-Invitation-Action": "1"])
    }

    /// The two portal services a packed worksheet uses. Returns the status so the page can show the portal's own wording.
    func worksheetReply(_ path: String, json: Data?) async throws -> (Int, Data) {
        guard let identity, let password, !isOffline else { throw CloudError.serviceUnavailable }
        return try await PortalAPI.reply(path: path, username: identity.username, password: password, json: json)
    }

    /// A page the portal gives only to accounts that hold it.
    func page(_ path: String) async throws -> String {
        guard let identity, let password, !isOffline else { throw CloudError.serviceUnavailable }
        let (status, data) = try await PortalAPI.reply(path: path, username: identity.username, password: password, json: nil, accept: "text/html")
        if status == 401 || status == 403 { throw CloudError.api("Your account does not include this tool.") }
        guard status == 200, data.count < 4_000_000, let html = String(data: data, encoding: .utf8) else { throw CloudError.serviceUnavailable }
        return html
    }

    func appleBilling(_ path: String, body: [String:String]? = nil) async throws -> [String:Any] {
        guard AppStorePolicy.billingSandbox, ["options","reserve","verify"].contains(path),
              let identity, let password, !isOffline else { throw CloudError.serviceUnavailable }
        let token = generation
        let json = try body.map { try JSONSerialization.data(withJSONObject:$0) }
        let data = try await PortalAPI.request(path:"/api/client/apple-billing/" + path, username:identity.username,
            password:password, method:body == nil ? "GET" : "POST", json:json, headers:["X-Workbench-Apple":"1"])
        guard generation == token, !Task.isCancelled, data.count <= 65536,
              let result = try JSONSerialization.jsonObject(with:data) as? [String:Any],
              result["testOnly"] as? Bool == true else { throw CloudError.unexpectedResponse }
        return result
    }

    func deletionRequest(submit: Bool) async throws -> String {
        guard let identity, let password, !isOffline else { throw CloudError.serviceUnavailable }
        let token = generation
        let data = try await PortalAPI.request(path: "/api/profile/account-deletion-request", username: identity.username, password: password, method: submit ? "POST" : "GET", headers: ["X-Workbench-Deletion":"1"])
        guard generation == token, let result = try JSONSerialization.jsonObject(with: data) as? [String:Any], let requested = result["requested"] as? Bool else { throw CloudError.unexpectedResponse }
        if submit && !requested { throw CloudError.unexpectedResponse }
        return result["message"] as? String ?? (requested ? "Deletion request recorded; processing is pending." : "No pending deletion request.")
    }

    /// Any signed-in account may report a questionable result, whatever its plan.
    func sendTicket(_ json: Data) async throws -> Data {
        guard let identity, let password else { throw CloudError.serviceUnavailable }
        return try await PortalAPI.request(path: PortalAPI.ticketPath, username: identity.username,
                                           password: password, method: "POST", json: json)
    }

    private func establishWebSession(username: String, password: String) async throws {
        if AppStorePolicy.enabled { return }
        let configuration = URLSessionConfiguration.ephemeral
        configuration.httpCookieAcceptPolicy = .always
        configuration.httpShouldSetCookies = true
        let session = URLSession(configuration: configuration)
        defer { session.invalidateAndCancel() }
        var req = URLRequest(url: PortalEndpoint.url(for: "/login"))
        req.httpMethod = "POST"
        req.timeoutInterval = 25
        req.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
        var form = URLComponents()
        form.queryItems = [URLQueryItem(name: "username", value: username),
                           URLQueryItem(name: "password", value: password)]
        req.httpBody = (form.percentEncodedQuery ?? "").data(using: .utf8)
        let (_, response) = try await session.data(for: req)
        guard let http = response as? HTTPURLResponse,
              (200..<400).contains(http.statusCode) else { throw CloudError.invalidCredentials }
        let cookies = configuration.httpCookieStorage?.cookies?.filter {
            PortalEndpoint.ownsCookieDomain($0.domain)
        } ?? []
        guard !cookies.isEmpty else { throw CloudError.unexpectedResponse }
        for cookie in cookies {
            await withCheckedContinuation { continuation in
                WKWebsiteDataStore.default().httpCookieStore.setCookie(cookie) {
                    continuation.resume()
                }
            }
        }
    }
}

/// Sign-in follows the saved theme, in the colours of the website. It is Daylight until a theme is chosen,
/// although the workspace itself starts in Midnight.
private enum SignInStyle {
    static var theme: String {
        UserDefaults.standard.string(forKey: "ewb.ios.theme.v1") == nil ? "daylight" : WorkbenchStyle.selection
    }
    static var contrast: Bool { theme == "contrast" }
    static var scheme: ColorScheme { contrast || theme == "midnight" ? .dark : .light }
    static var picture: String {
        switch theme {
        case "midnight": return "SignInSceneMidnight"
        case "workshop": return "SignInSceneWorkshop"
        default: return "SignInScene"
        }
    }
    static var background: Color { pick(0xF2F6FB, 0x0A1625, 0xF8F0E6, 0x000000) }
    static var surface: Color { pick(0xFFFFFF, 0x182C40, 0xFFFAF2, 0x000000) }
    static var text: Color { pick(0x14283E, 0xF2F7FF, 0x392B20, 0xFFFFFF) }
    static var muted: Color { pick(0x4A5D70, 0xD0DFEC, 0x604E3C, 0xFFFFFF) }
    static var accent: Color { pick(0x145A7F, 0x86C8E4, 0x79411C, 0xFFE15C) }
    static var onAccent: Color { pick(0xFFFFFF, 0x08222E, 0xFFFFFF, 0x000000) }
    static var outline: Color { pick(0x7F93A5, 0x7690A5, 0x9B8267, 0xFFFFFF) }
    static var error: Color { pick(0xAB271C, 0xFF9A94, 0xA42720, 0xFFB5B0) }

    private static func pick(_ daylight: UInt32, _ midnight: UInt32, _ workshop: UInt32, _ contrast: UInt32) -> Color {
        switch theme {
        case "midnight": return rgb(midnight)
        case "workshop": return rgb(workshop)
        case "contrast": return rgb(contrast)
        default: return rgb(daylight)
        }
    }

    private static func rgb(_ hex: UInt32) -> Color {
        Color(red: Double(hex >> 16 & 0xFF) / 255, green: Double(hex >> 8 & 0xFF) / 255, blue: Double(hex & 0xFF) / 255)
    }
}

struct CloudSignInView: View {
    @EnvironmentObject private var account: CloudAccountSession
    @State private var username = ""
    @State private var password = ""
    @State private var weather: SignInWeather?

    var body: some View {
        NavigationStack {
            GeometryReader { screen in
                // One screen at normal sizes. It scrolls only with the keyboard, large text, landscape or an error.
                ScrollView {
                    VStack(alignment: .leading, spacing: 16) {
                        brand
                        card
                    }
                    .environment(\.colorScheme, SignInStyle.scheme)
                    .padding(.horizontal, 20)
                    .padding(.vertical, 12)
                    .frame(maxWidth: 440)
                    .frame(maxWidth: .infinity, minHeight: screen.size.height)
                }
                .scrollBounceBehavior(.basedOnSize)
            }
            .background { scene.ignoresSafeArea() }
            .task {
                while !Task.isCancelled {
                    if let now = await SignInWeather.ask() { weather = now }
                    try? await Task.sleep(for: .seconds(weather == nil ? 60 : 600))
                }
            }
            // The title names the Back button of the account pages. The card already shows it here.
            .navigationTitle("Sign in")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .principal) { Color.clear.frame(width: 1, height: 1).accessibilityHidden(true) } }
            // Clear over the picture; the bar fills in only when the form scrolls under it.
            .toolbarBackground(SignInStyle.background, for: .navigationBar)
            .toolbarColorScheme(SignInStyle.scheme, for: .navigationBar)
        }
    }

    /// The blog's transmission line in the theme's colours, placed as on the website. High Contrast stays plain.
    private var scene: some View {
        GeometryReader { area in
            let width = max(area.size.width, area.size.height * 16 / 9)
            let height = width * 9 / 16
            ZStack(alignment: .topLeading) {
                SignInStyle.background
                if !SignInStyle.contrast {
                    Image(SignInStyle.picture)
                        .resizable()
                        .frame(width: width, height: height)
                        .offset(x: (area.size.width - width) * 0.85, y: area.size.height - height)
                    if let weather { SignInSky(weather: weather, dark: SignInStyle.theme == "midnight").frame(width: area.size.width, height: area.size.height) }
                }
            }
            .frame(width: area.size.width, height: area.size.height, alignment: .topLeading)
            .clipped()
        }
        .accessibilityHidden(true)
    }

    private var brand: some View {
        HStack(spacing: 10) {
            Image("WorkbenchBrand")
                .resizable().scaledToFit()
                .frame(width: 48, height: 48)
                .clipShape(RoundedRectangle(cornerRadius: 10))
                .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 2) {
                Text("Electrical Workbench").font(.title3.weight(.semibold)).foregroundStyle(SignInStyle.text)
                // Darker when the weather greys the picture behind it.
                Text("Built for the Canadian Electrical Code").font(.caption).foregroundStyle(weather == nil ? SignInStyle.muted : SignInStyle.text)
                if let weather { Text(weather.line).font(.caption).foregroundStyle(SignInStyle.text) }
            }
            .fixedSize(horizontal: false, vertical: true)
        }
    }

    private var card: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("Sign in").font(.title2.weight(.bold)).foregroundStyle(SignInStyle.text)
                .accessibilityAddTraits(.isHeader)

            field(TextField("Username", text: $username, prompt: Text("Username").foregroundColor(SignInStyle.muted))
                .textContentType(.username)
                .textInputAutocapitalization(.never)
                .autocorrectionDisabled()
                .submitLabel(.next))

            field(SecureField("Password", text: $password, prompt: Text("Password").foregroundColor(SignInStyle.muted))
                .textContentType(.password)
                .submitLabel(.go)
                .onSubmit { Task { await account.signIn(username: username, password: password) } })

            if !account.error.isEmpty {
                Label(account.error, systemImage: "exclamationmark.circle")
                    .font(.subheadline)
                    .foregroundStyle(SignInStyle.error)
            }

            Button {
                Task { await account.signIn(username: username, password: password) }
            } label: {
                Group {
                    if account.busy { ProgressView().tint(SignInStyle.onAccent) }
                    else { Text("Sign in to Workbench").fontWeight(.semibold) }
                }
                .frame(maxWidth: .infinity, minHeight: 48)
                .foregroundStyle(SignInStyle.onAccent)
                .background(SignInStyle.accent, in: RoundedRectangle(cornerRadius: 10))
            }
            .buttonStyle(.plain)
            .disabled(account.busy)

            NavigationLink {
                if AppStorePolicy.enabled { NativeStoreAccountAccess() }
                else { PortalScreen(title: "Account recovery", path: "/account.html") }
            } label: {
                Text("Create account, verify email, or reset password")
                    .font(.subheadline.weight(.medium))
                    .foregroundStyle(SignInStyle.accent)
                    .multilineTextAlignment(.center)
                    .frame(maxWidth: .infinity, minHeight: 44)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)

            Text("Sign in online once. Your sign-in is stored in this device's Keychain for automatic offline access. Cloud features require verification. Sign out on shared devices.")
                .font(.caption)
                .foregroundStyle(SignInStyle.muted)
                .fixedSize(horizontal: false, vertical: true)
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 18)
        .background(SignInStyle.surface, in: RoundedRectangle(cornerRadius: 16))
        .overlay(RoundedRectangle(cornerRadius: 16).stroke(SignInStyle.accent, lineWidth: 2))
    }

    private func field(_ input: some View) -> some View {
        input
            .foregroundStyle(SignInStyle.text)
            .tint(SignInStyle.accent)
            .padding(.horizontal, 14)
            .frame(minHeight: 50)
            .background(SignInStyle.surface, in: RoundedRectangle(cornerRadius: 10))
            .overlay(RoundedRectangle(cornerRadius: 10).stroke(SignInStyle.outline, lineWidth: 1))
    }
}
