import WebKit

/// Lets two packed worksheets use the one portal service each needs, and lets worksheets save to the account. A packed page has no network of its own.
/// It never passes on an address, a header or the sign-in, and any other request is refused.
final class WorksheetPortalBridge: NSObject, WKScriptMessageHandlerWithReply {
    struct Service { let page: String; let posts: Bool }
    static let services: [String: Service] = [
        "/api/public/news/electrical": Service(page: "news.html", posts: false),
        "/api/installation-route/revit-draft": Service(page: "installation-route.html", posts: true)
    ]
    private let account: CloudAccountSession
    /// Whose page this is. Each account has its own page storage, so nobody's work reaches another account.
    private let username: String
    @MainActor private init(account: CloudAccountSession) { self.account = account; username = account.username }

    @MainActor static func connect(to controller: WKUserContentController, account: CloudAccountSession) {
        controller.addScriptMessageHandler(WorksheetPortalBridge(account: account), contentWorld: .page, name: "ewbPortal")
        let paths = services.keys.sorted().map { "\"" + $0 + "\"" }.joined(separator: ",")
        // The worksheets keep calling fetch, as they do on the website.
        controller.addUserScript(WKUserScript(source: """
        (function () {
          const services = [\(paths)], usual = window.fetch;
          window.fetch = async function (address, options) {
            if (!services.includes(address)) return usual.apply(this, arguments);
            const reply = await window.webkit.messageHandlers.ewbPortal.postMessage({ path: address, body: (options && options.body) || "" });
            return new Response(reply.body, { status: reply.status, headers: { "Content-Type": "application/json" } });
          };
          window.EWBAccountSend = (address, body) => window.webkit.messageHandlers.ewbPortal.postMessage({ path: address, body: body || "" });
        })();
        """, injectionTime: .atDocumentStart, forMainFrameOnly: true))
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping @MainActor @Sendable (Any?, String?) -> Void) {
        guard message.frameInfo.isMainFrame, let url = message.frameInfo.request.url, url.isFileURL,
              let body = message.body as? [String: Any], let path = body["path"] as? String, let text = body["body"] as? String else {
            replyHandler(nil, "Not available.")
            return
        }
        let syncs = AppStorePolicy.enabled && AppStorePolicy.allowsWorksheetSync(path, hasBody: !text.isEmpty) && text.utf8.count < 16_000_000
        let serves = Self.services[path].map { url.lastPathComponent == $0.page && $0.posts != text.isEmpty && text.utf8.count < 1_000_000 } ?? false
        guard syncs || serves else {
            replyHandler(nil, "Not available.")
            return
        }
        Task { @MainActor in
            do {
                if syncs { guard !username.isEmpty, account.username == username else { throw URLError(.userAuthenticationRequired) } }
                let (status, data) = try await account.worksheetReply(path, json: text.isEmpty ? nil : Data(text.utf8))
                guard data.count < (syncs ? 64_000_000 : 8_000_000), let reply = String(data: data, encoding: .utf8) else { throw URLError(.cannotDecodeContentData) }
                replyHandler(["status": status, "body": reply], nil)
                // The app's own lists hold the same records. Bring them up to date too.
                if syncs, !text.isEmpty, (200..<300).contains(status) { await AccountRecordSync.shared.syncIfDue(account: account, force: true) }
            } catch { replyHandler(nil, "The portal could not be reached.") }
        }
    }
}
