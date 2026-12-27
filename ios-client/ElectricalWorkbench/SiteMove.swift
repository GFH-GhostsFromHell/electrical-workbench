import Foundation
import WebKit

/// Web pages keep drafts under the portal's address, so changing that address would hide them.
/// This copies them across once, on the device: both pages are blank ones made here, and nothing is
/// loaded from or sent to the internet. The old copy is left in place.
@MainActor
final class SiteMove: NSObject, WKNavigationDelegate {
    private static let doneKey = "ewb.site.move.done.v1"
    private static var active: SiteMove?

    private let view: WKWebView
    private let script: String
    private let former: URL
    private var waiting: [() -> Void] = []
    private var step: ((Result<String, Error>) -> Void)?
    private var expression = ""

    private init(script: String, former: URL) {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default()
        view = WKWebView(frame: .zero, configuration: config)
        self.script = script
        self.former = former
        super.init()
        view.navigationDelegate = self
    }

    /// Calls `then` once the copy has finished, or at once when there is nothing to do.
    /// A copy that did not complete is tried again next time.
    static func run(then: @escaping () -> Void) {
        if let active { active.waiting.append(then); return }
        guard !UserDefaults.standard.bool(forKey: doneKey), let former = PortalEndpoint.former,
              let file = Bundle.main.url(forResource: "site-move", withExtension: "js"),
              let script = try? String(contentsOf: file, encoding: .utf8) else { then(); return }
        let move = SiteMove(script: script, former: former)
        active = move
        move.waiting = [then]
        move.start()
    }

    private func start() {
        Task { @MainActor [weak self] in
            try? await Task.sleep(nanoseconds: 6_000_000_000)
            self?.end(copied: false)
        }
        ask(former, "JSON.stringify(EWBSiteMove.collect(localStorage))") { [weak self] answer in
            guard let self, case .success(let items) = answer, items.hasPrefix("{") else { self?.end(copied: false); return }
            if items == "{}" { self.end(copied: true); return }
            self.ask(PortalEndpoint.root, "String(EWBSiteMove.merge(localStorage,\(items)).failed)") { [weak self] answer in
                if case .success("0") = answer { self?.end(copied: true) } else { self?.end(copied: false) }
            }
        }
    }

    private func ask(_ origin: URL, _ expression: String, _ answer: @escaping (Result<String, Error>) -> Void) {
        self.expression = expression
        step = answer
        view.loadHTMLString("<!doctype html><title>Electrical Workbench</title>", baseURL: origin.appendingPathComponent("site-move"))
    }

    private func end(copied: Bool) {
        guard Self.active === self else { return }
        Self.active = nil
        step = nil
        view.navigationDelegate = nil
        view.stopLoading()
        if copied { UserDefaults.standard.set(true, forKey: Self.doneKey) }
        let ready = waiting
        waiting = []
        ready.forEach { $0() }
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        guard let answer = step else { return }
        step = nil
        view.evaluateJavaScript(script + "\n;" + expression) { value, error in
            if let text = value as? String { answer(.success(text)) } else { answer(.failure(error ?? URLError(.cannotParseResponse))) }
        }
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { end(copied: false) }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { end(copied: false) }
}
