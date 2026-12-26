import WebKit

/// Lets two packed worksheets use the one portal service each needs. A packed page has no network of its own.
/// It never passes on an address, a header or the sign-in, and any other request is refused.
final class WorksheetPortalBridge: NSObject, WKScriptMessageHandlerWithReply {
    struct Service { let page: String; let posts: Bool }
    static let services: [String: Service] = [
        "/api/public/news/electrical": Service(page: "news.html", posts: false),
        "/api/installation-route/revit-draft": Service(page: "installation-route.html", posts: true)
    ]
    private let account: CloudAccountSession
    private init(account: CloudAccountSession) { self.account = account }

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
        })();
        """, injectionTime: .atDocumentStart, forMainFrameOnly: true))
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping @MainActor @Sendable (Any?, String?) -> Void) {
        guard message.frameInfo.isMainFrame, let url = message.frameInfo.request.url, url.isFileURL,
              let body = message.body as? [String: Any], let path = body["path"] as? String, let service = Self.services[path],
              url.lastPathComponent == service.page, let text = body["body"] as? String, text.utf8.count < 1_000_000,
              service.posts != text.isEmpty else {
            replyHandler(nil, "Not available.")
            return
        }
        Task { @MainActor in
            do {
                let (status, data) = try await account.worksheetReply(path, json: service.posts ? Data(text.utf8) : nil)
                guard data.count < 8_000_000, let reply = String(data: data, encoding: .utf8) else { throw URLError(.cannotDecodeContentData) }
                replyHandler(["status": status, "body": reply], nil)
            } catch { replyHandler(nil, "The portal could not be reached.") }
        }
    }
}
