import SwiftUI
import WebKit
import UIKit

/// The same HTTPS site and WebKit cookie store are used by every cloud tool screen.
enum PortalEndpoint {
    private static let production = URL(string: "https://electricalworkbench.ca")!
    #if DEBUG
    /// The same production service answers at each of these, so none of them can be a sandbox.
    private static let productionHosts: Set<String> = ["electricalworkbench.ca", "www.electricalworkbench.ca", "remote-javafx-portal.onrender.com"]
    #endif

    static let root: URL = {
        #if DEBUG
        if Bundle.main.bundleIdentifier?.hasSuffix(".sandbox") == true {
            let configuredHost = Bundle.main.object(forInfoDictionaryKey: "WorkbenchSandboxHost") as? String
            guard let host = ProcessInfo.processInfo.environment["WORKBENCH_SANDBOX_HOST"] ?? configuredHost,
                  let url = URL(string: "https://" + host),
                  let parts = URLComponents(url: url, resolvingAgainstBaseURL: false),
                  let hostname = parts.host, !productionHosts.contains(hostname.lowercased()),
                  parts.user == nil, parts.password == nil, parts.path.isEmpty,
                  parts.query == nil, parts.fragment == nil else {
                preconditionFailure("Configure WORKBENCH_SANDBOX_HOST for the sandbox bundle.")
            }
            return url
        }
        #endif
        return production
    }()

    /// The same service under its former address. Only work saved on the device under it is read. A sandbox has none.
    static let former: URL? = root == production ? URL(string: "https://remote-javafx-portal.onrender.com") : nil

    static func ownsCookieDomain(_ domain: String) -> Bool {
        domain.trimmingCharacters(in: CharacterSet(charactersIn: ".")).lowercased() == root.host
    }

    static func url(for path: String) -> URL {
        // Never use a user-supplied remote URL for authenticated tools.
        let parts = path.split(separator: "#", maxSplits: 1, omittingEmptySubsequences: false)
        let relativePath = String(parts.first ?? "")
        // A "?" inside a path component would be escaped and the page would not be found.
        let query = relativePath.split(separator: "?", maxSplits: 1, omittingEmptySubsequences: false)
        let pagePath = String(query.first ?? "")
        let cleanPath = pagePath.hasPrefix("/") ? String(pagePath.dropFirst()) : pagePath
        var components = URLComponents(url: root.appendingPathComponent(cleanPath), resolvingAgainstBaseURL: false)!
        if query.count == 2 { components.query = String(query[1]) }
        if parts.count == 2 { components.fragment = String(parts[1]) }
        return components.url ?? root
    }

    static func isTrusted(_ url: URL) -> Bool {
        url.scheme == "https" && url.host == root.host && (url.port ?? 443) == (root.port ?? 443)
    }
}

@MainActor
final class PortalBrowserModel: ObservableObject {
    @Published var loading = true
    @Published var canGoBack = false
    @Published var canGoForward = false
    @Published var errorMessage: String?
    /// A page from the app itself has no AI Assist and no way to reach the website, so the app adds the report button.
    @Published var bundled = false
    weak var view: WKWebView?

    func back() {
        guard view?.canGoBack == true else { return }
        view?.goBack()
    }

    func forward() {
        guard view?.canGoForward == true else { return }
        view?.goForward()
    }

    func reload() {
        errorMessage = nil
        view?.reload()
    }

    func reportResult() {
        guard let url = Bundle.main.url(forResource: "calculation-flag", withExtension: "js"),
              let script = try? String(contentsOf: url, encoding: .utf8) else { return }
        view?.evaluateJavaScript("if(!window.EWBFlag){" + script + "\n}EWBFlag.open();0")
    }

    func update(from webView: WKWebView) {
        bundled = webView.url?.isFileURL == true
        loading = webView.isLoading
        canGoBack = webView.canGoBack
        canGoForward = webView.canGoForward
    }
}

struct PortalScreen: View {
    let title: String
    let path: String

    @EnvironmentObject private var account: CloudAccountSession
    @StateObject private var browser = PortalBrowserModel()

    var body: some View {
        VStack(spacing: 0) {
            if browser.loading {
                ProgressView()
                    .progressViewStyle(.linear)
                    .tint(WorkbenchStyle.cyan)
                    .accessibilityLabel("Loading cloud tool")
            }

            if let error = browser.errorMessage {
                HStack(spacing: 10) {
                    Image(systemName: "wifi.exclamationmark")
                        .foregroundStyle(.orange)
                    Text(error)
                        .font(.caption)
                        .fixedSize(horizontal: false, vertical: true)
                    Spacer(minLength: 4)
                    Button("Retry") { browser.reload() }
                        .font(.caption.weight(.bold))
                }
                .padding(10)
                .background(WorkbenchStyle.surface)
            }

            PortalWebView(path: path, model: browser, account: account)
                .frame(maxWidth: .infinity, maxHeight: .infinity)

            HStack(spacing: 18) {
                Button { browser.back() } label: {
                    Label("Back", systemImage: "chevron.left")
                }
                .disabled(!browser.canGoBack)

                Button { browser.forward() } label: {
                    Label("Forward", systemImage: "chevron.right")
                }
                .disabled(!browser.canGoForward)

                Spacer(minLength: 8)

                if browser.bundled {
                    Button { browser.reportResult() } label: {
                        Label("Report a result", systemImage: "flag")
                    }
                }

                Button { browser.reload() } label: {
                    Image(systemName: "arrow.clockwise")
                        .accessibilityLabel("Reload tool")
                }
            }
            .font(.subheadline.weight(.semibold))
            .padding(.horizontal, 16)
            .padding(.vertical, 12)
            .background(WorkbenchStyle.background)
        }
        .background(WorkbenchStyle.background)
        .navigationTitle(title)
        .navigationBarTitleDisplayMode(.inline)
    }
}

struct PortalWebView: UIViewRepresentable {
    let path: String
    @ObservedObject var model: PortalBrowserModel
    let account: CloudAccountSession

    func makeCoordinator() -> Coordinator {
        Coordinator(model: model, account: account)
    }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default()
        config.defaultWebpagePreferences.allowsContentJavaScript = true
        config.allowsInlineMediaPlayback = true

        // Keep forms readable without overriding the field tools' dark/light themes.
        let mobileCSS = """
        (function () {
          var id = 'ew-ios-readable-layout';
          var style = document.getElementById(id);
          if (!style) {
            style = document.createElement('style');
            style.id = id;
            document.head.appendChild(style);
          }
          style.textContent = `
          @media(max-width:720px) {
            html,body {max-width:100%!important; overflow-x:hidden!important;}
            main,section,article,.wrap,.shell,.main,.screen,.card,.field,.quick-card,.quick-summary,.mark,.cue,.viewer {
              max-width:100%!important; min-width:0!important; overflow-wrap:anywhere!important;
            }
            input:not([type=checkbox]):not([type=radio]),select,textarea {
              max-width:100%!important; min-width:0!important; min-height:44px!important; font-size:16px!important;
            }
            button,.btn,.bendbtn,[role=button] {
              max-width:100%!important; min-height:44px!important; font-size:15px!important;
              line-height:1.35!important; white-space:normal!important; overflow-wrap:break-word!important;
            }
            .actions,.advanced-actions,.quick-actions,.toolbar,header nav {
              flex-wrap:wrap!important; gap:8px!important;
            }
            .fields,.quick-fields,.inputs,.marklist,.cues,.ops,.workspace,.grid,.refgrid,.welder-row {
              grid-template-columns:repeat(2,minmax(0,1fr))!important;
            }
            canvas,svg,img {max-width:100%!important;}
            .field,.actions>*,.advanced-actions>*,.toolbar>* {min-width:0!important;}
            .stepnav {grid-template-columns:repeat(2,minmax(0,1fr))!important;}
          }
          @media(max-width:520px) {
            .fields,.quick-fields,.inputs,.marklist,.cues,.ops,.workspace,.grid,.refgrid,.welder-row {
              grid-template-columns:minmax(0,1fr)!important;
            }
            .ops button,.quick-fields .field:first-child {grid-column:auto!important;}
            .actions>button,.advanced-actions>button,.quick-actions>button {
              flex:1 1 100%!important; width:100%!important;
            }
            .top,.backrow {flex-wrap:wrap!important;}
            .card {padding:12px!important;}
          }`;
        })();
        """
        config.userContentController.addUserScript(
            WKUserScript(source: mobileCSS, injectionTime: .atDocumentEnd, forMainFrameOnly: true)
        )

        config.userContentController.add(context.coordinator, name: "ewbTicket")
        let browser = WKWebView(frame: .zero, configuration: config)
        browser.navigationDelegate = context.coordinator
        browser.uiDelegate = context.coordinator
        browser.allowsBackForwardNavigationGestures = true
        browser.scrollView.keyboardDismissMode = .interactive
        browser.isOpaque = false
        browser.backgroundColor = UIColor.systemBackground

        model.view = browser
        if ["/electrician-calculator.html", "/bend-calcs.html", "/bender-calibration.html", "/conduit-fill.html", "/pull-box-calcs.html"].contains(path),
           let local = Bundle.main.url(forResource: String(path.dropFirst()), withExtension: nil) {
            browser.loadFileURL(local, allowingReadAccessTo: local.deletingLastPathComponent())
        } else {
            let request = URLRequest(url: PortalEndpoint.url(for: path),
                                     cachePolicy: .useProtocolCachePolicy,
                                     timeoutInterval: 30)
            SiteMove.run { [weak browser] in _ = browser?.load(request) }
        }
        return browser
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {
        // Navigation is managed by WKWebView; SwiftUI redraws must not reset web forms.
    }

    final class Coordinator: NSObject, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler {
        private let model: PortalBrowserModel
        private let account: CloudAccountSession

        init(model: PortalBrowserModel, account: CloudAccountSession) {
            self.model = model
            self.account = account
        }

        /// A ticket the person has read and chosen to send. Only this app's own pages and the portal may hand one over.
        func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
            guard message.name == "ewbTicket", message.frameInfo.isMainFrame, let raw = message.body as? String,
                  let page = message.webView?.url, page.isFileURL || PortalEndpoint.isTrusted(page),
                  let id = CalculationTickets.id(of: raw) else { return }
            let account = account
            Task { @MainActor [weak view = message.webView] in
                let answer = await CalculationTickets.file(raw, account: account)
                var reference = ""
                if case .sent(let number) = answer { reference = number }
                guard let data = try? JSONSerialization.data(withJSONObject: [id, answer.state, reference]) else { return }
                _ = try? await view?.evaluateJavaScript("window.EWBFlag&&EWBFlag.answered(..." + String(decoding: data, as: UTF8.self) + ");0")
            }
        }

        func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
            Task { @MainActor in
                model.errorMessage = nil
                model.update(from: webView)
            }
        }

        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            Task { @MainActor in model.update(from: webView) }
        }

        func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
            handleFailure(error, webView: webView)
        }

        func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
            handleFailure(error, webView: webView)
        }

        private func handleFailure(_ error: Error, webView: WKWebView) {
            guard (error as NSError).code != NSURLErrorCancelled else { return }
            Task { @MainActor in
                model.errorMessage = "Unable to load this tool. Check your connection."
                model.update(from: webView)
            }
        }

        func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction,
                     decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            guard let url = navigationAction.request.url else {
                decisionHandler(.cancel)
                return
            }

            if url.isFileURL {
                if ["electrician-calculator.html", "bend-calcs.html", "bender-calibration.html", "conduit-fill.html", "pull-box-calcs.html"].contains(url.lastPathComponent),
                   let local = Bundle.main.url(forResource: url.lastPathComponent, withExtension: nil),
                   local.standardizedFileURL.path == url.standardizedFileURL.path {
                    decisionHandler(.allow)
                } else {
                    decisionHandler(.cancel)
                    var page = URLComponents(url: PortalEndpoint.url(for: "/" + url.lastPathComponent), resolvingAgainstBaseURL: false)
                    if url.lastPathComponent == "part-finder.html" {
                        // A worksheet hands over the part it suggests after the #. Keep it, and stay in the app.
                        page?.percentEncodedFragment = URLComponents(url: url, resolvingAgainstBaseURL: false)?.percentEncodedFragment
                        if let address = page?.url { webView.load(URLRequest(url: address)) }
                    } else if let address = page?.url {
                        UIApplication.shared.open(address)
                    }
                }
            } else if PortalEndpoint.isTrusted(url) || url.scheme == "about" {
                decisionHandler(.allow)
            } else {
                // Third-party sites, payment providers, and OAuth go to the system browser.
                if ["https", "http", "mailto", "tel"].contains(url.scheme ?? "") {
                    UIApplication.shared.open(url)
                }
                decisionHandler(.cancel)
            }
        }

        func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                     for navigationAction: WKNavigationAction,
                     windowFeatures: WKWindowFeatures) -> WKWebView? {
            if navigationAction.targetFrame == nil,
               let url = navigationAction.request.url {
                if PortalEndpoint.isTrusted(url) {
                    webView.load(URLRequest(url: url))
                } else if url.scheme == "https" {
                    UIApplication.shared.open(url)
                }
            }
            return nil
        }
    }
}
