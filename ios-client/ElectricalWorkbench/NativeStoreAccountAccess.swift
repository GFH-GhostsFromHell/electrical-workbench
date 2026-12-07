import SwiftUI
import Foundation

struct NativeStoreAccountAccess: View {
    enum Mode: String, CaseIterable, Identifiable {
        case register = "Create free account", verify = "Verify email", reminder = "Find username", reset = "Reset password", complete = "Complete reset"
        var id: String { rawValue }
    }
    @State private var mode = Mode.register
    @State private var username = ""
    @State private var displayName = ""
    @State private var email = ""
    @State private var password = ""
    @State private var code = ""
    @State private var status = ""
    @State private var busy = false
    var body: some View {
        Form {
            Picker("Account task", selection: $mode) { ForEach(Mode.allCases) { Text($0.rawValue).tag($0) } }
            if mode != .reminder {
                TextField(mode == .reset ? "Username or email" : "Username", text: $username).textInputAutocapitalization(.never).autocorrectionDisabled()
            }
            if mode == .register { TextField("Display name", text: $displayName) }
            if mode == .register || mode == .reminder {
                TextField("Email", text: $email).keyboardType(.emailAddress).textInputAutocapitalization(.never).autocorrectionDisabled()
            }
            if mode == .register || mode == .complete { SecureField("Password (at least 8 characters)", text: $password).textContentType(.newPassword) }
            if mode == .verify || mode == .complete { TextField("Email verification code", text: $code).keyboardType(.numberPad).textContentType(.oneTimeCode) }
            Button(mode.rawValue) { Task { await submit() } }.disabled(busy)
            if busy { ProgressView() }
            if !status.isEmpty { Text(status).font(.footnote) }
            Link("Privacy policy", destination: PortalEndpoint.url(for: "/privacy.html"))
        }
        .navigationTitle("Account access")
    }
    @MainActor private func submit() async {
        busy = true; status = ""
        defer { busy = false }
        let path: String
        let body: [String:String]
        switch mode {
        case .register: path="/api/public/register/start"; body=["username":username,"displayName":displayName,"email":email,"password":password,"requestedTier":"TIER_1"]
        case .verify: path="/api/public/register/verify"; body=["username":username,"code":code]
        case .reminder: path="/api/public/recovery/username"; body=["email":email]
        case .reset: path="/api/public/recovery/password/start"; body=["account":username]
        case .complete: path="/api/public/recovery/password/complete"; body=["username":username,"code":code,"newPassword":password]
        }
        do {
            var request=URLRequest(url:PortalEndpoint.url(for:path))
            request.httpMethod="POST"; request.timeoutInterval=30
            request.setValue("application/json",forHTTPHeaderField:"Accept")
            request.setValue("application/json",forHTTPHeaderField:"Content-Type")
            request.httpBody=try JSONSerialization.data(withJSONObject:body)
            let (data,response)=try await PortalAPI.storeSession.data(for:request)
            guard let http=response as? HTTPURLResponse, PortalEndpoint.isTrusted(http.url ?? PortalEndpoint.root) else { throw CloudError.unexpectedResponse }
            guard (200..<300).contains(http.statusCode) else { status="Request could not be completed (HTTP \(http.statusCode)). Check the details and try again."; return }
            guard (try JSONSerialization.jsonObject(with:data)) is [String:Any] else { throw CloudError.unexpectedResponse }
            password=""
            switch mode {
            case .register: mode = .verify; status="Check your email for the verification code."
            case .verify: status="Verification completed. Return to sign in."
            case .reminder: status="If the email matches an account, a reminder has been sent."
            case .reset: mode = .complete; status="If the account matches, check your email for the reset code."
            case .complete: status="Password reset completed. Return to sign in."
            }
        } catch { status="Unable to complete request. Check your connection and try again." }
    }
}

struct StoreDeletionSection: View {
    @EnvironmentObject private var account: CloudAccountSession
    @State private var confirmation=false
    @State private var busy=false
    @State private var status=""
    var body: some View {
        Section("Privacy & account deletion") {
            Link("Privacy policy", destination: PortalEndpoint.url(for:"/privacy.html"))
            Button("Check deletion request status") { Task { await update(false) } }.disabled(busy || account.isOffline)
            Button("Request account deletion",role:.destructive) { confirmation=true }.disabled(busy || account.isOffline)
            if !status.isEmpty { Text(status).font(.footnote) }
            Text("Save any records you need before requesting deletion. The request is processed by support; submitting it does not immediately erase data or cancel payments.").font(.footnote)
        }
        .confirmationDialog("Request account deletion?",isPresented:$confirmation,titleVisibility:.visible) {
            Button("Submit deletion request",role:.destructive) { Task { await update(true) } }
            Button("Cancel",role:.cancel) {}
        }
    }
    @MainActor private func update(_ submit:Bool) async {
        busy=true; defer {busy=false}
        do { status=try await account.deletionRequest(submit:submit) }
        catch { status="Unable to confirm the request. Reconnect and retry." }
    }
}
