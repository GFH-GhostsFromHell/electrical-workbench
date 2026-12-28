import Foundation
import WebKit
#if canImport(FoundationModels)
import FoundationModels
#endif

/// Lets AI Assist in a packed worksheet use Apple's model on this device, or the ChatGPT account connected through the portal.
/// The page chooses which, after the person presses. It never receives a sign-in, a token or an account name.
final class AssistBridge: NSObject, WKScriptMessageHandlerWithReply {
    static let longestText = 20_000
    private let account: CloudAccountSession
    @MainActor private var answering = false
    private init(account: CloudAccountSession) { self.account = account }

    @MainActor static func connect(to controller: WKUserContentController, account: CloudAccountSession) {
        controller.addScriptMessageHandler(AssistBridge(account: account), contentWorld: .page, name: "ewbAssist")
    }

    private struct Problem: Error { let text: String }
    private struct Status: Decodable { let sharingEnabled: Bool }
    private struct Models: Decodable { struct Model: Decodable { let slug: String }; let models: [Model] }
    private struct Line: Encodable { let role: String; let text: String }
    private struct Question: Encodable { let model: String; let messages: [Line] }
    private struct Answer: Decodable { let text: String }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping @MainActor @Sendable (Any?, String?) -> Void) {
        guard message.frameInfo.isMainFrame, let url = message.frameInfo.request.url, url.isFileURL,
              let body = message.body as? [String: Any], let operation = body["op"] as? String,
              let text = body["text"] as? String, text.utf16.count <= Self.longestText else {
            replyHandler(nil, "Not available.")
            return
        }
        Task { @MainActor in
            if operation == "status" { replyHandler(await status(), nil); return }
            guard operation == "device" || operation == "external",
                  !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { replyHandler(nil, "Not available."); return }
            guard !answering else { replyHandler(nil, "The last question is still being answered. Try again in a moment."); return }
            answering = true
            defer { answering = false }
            do {
                replyHandler(["text": operation == "device" ? try await askDevice(text) : try await askChatGPT(text)], nil)
            } catch let problem as Problem {
                replyHandler(nil, problem.text)
            } catch {
                replyHandler(nil, operation == "device" ? "Apple's on-device AI did not answer. The built-in helper still works." : error.localizedDescription)
            }
        }
    }

    @MainActor private func status() async -> [String: Any] {
        let allowed = account.feature("ASK_CHATGPT")
        var connected = false
        if allowed, let data = try? await account.api("/api/chatgpt/status") {
            connected = (try? JSONDecoder().decode(Status.self, from: data))?.sharingEnabled == true
        }
        // Offline, the switch is not known, so the page says to connect rather than that it is turned off.
        return ["device": deviceState(), "name": "this device", "external": connected,
                "connect": allowed || account.isOffline, "blocked": !allowed && !account.isOffline]
    }

    @MainActor private func deviceState() -> String {
        #if canImport(FoundationModels)
        if #available(iOS 26.0, *) {
            switch SystemLanguageModel.default.availability {
            case .available: return "available"
            case .unavailable(.modelNotReady): return "downloading"
            case .unavailable: return "unavailable"
            @unknown default: return "unavailable"
            }
        }
        #endif
        return "unavailable"
    }

    /// A new session each time, so nothing from an earlier calculation is carried into this one.
    @MainActor private func askDevice(_ text: String) async throws -> String {
        #if canImport(FoundationModels)
        if #available(iOS 26.0, *), deviceState() == "available" {
            return try await LanguageModelSession().respond(to: text).content
        }
        #endif
        throw Problem(text: "This device has no AI model ready. The built-in helper still works.")
    }

    @MainActor private func askChatGPT(_ text: String) async throws -> String {
        guard account.feature("ASK_CHATGPT") else { throw Problem(text: "ChatGPT is turned off for this account.") }
        let models = try JSONDecoder().decode(Models.self, from: try await account.api("/api/chatgpt/models"))
        guard let model = models.models.first?.slug else { throw Problem(text: "ChatGPT offered no model for this account.") }
        let question = try JSONEncoder().encode(Question(model: model, messages: [Line(role: "user", text: text)]))
        return try JSONDecoder().decode(Answer.self, from: try await account.api("/api/chatgpt/respond", method: "POST", json: question)).text
    }
}
