import SwiftUI
import WebKit

/// One calculated result with the exact inputs it came from.
struct CalculatedPicture: Equatable {
    let kind: String
    let text: String
    let fields: [String: String]
    var data: [String: Double] = [:]

    var json: String? {
        let payload: [String: Any] = ["kind": kind, "text": text, "fields": fields,
                                      "data": data.filter { $0.value.isFinite }]
        guard let bytes = try? JSONSerialization.data(withJSONObject: payload, options: [.sortedKeys]) else { return nil }
        return String(data: bytes, encoding: .utf8)
    }
}

/// Draws a result as equipment with the same bundled file the website uses. The page is local and has no network content.
/// Callers show it only while the inputs still match, so an old answer is never drawn.
struct CalculationPicture: View {
    let picture: CalculatedPicture
    @State private var height: CGFloat = 1

    var body: some View {
        CalculationPictureWebView(picture: picture, theme: WorkbenchStyle.selection, height: $height)
            .frame(maxWidth: .infinity)
            .frame(height: height)
            .id(picture.json ?? picture.kind)
    }

    static func html(script: String, payload: String, theme: String) -> String {
        let text = theme == "midnight" || theme == "contrast" ? "#f2f7ff" : "#14283e"
        let safe = payload.replacingOccurrences(of: "<", with: "\\u003c")
            .replacingOccurrences(of: "\u{2028}", with: "\\u2028")
            .replacingOccurrences(of: "\u{2029}", with: "\\u2029")
        return "<!doctype html><html lang=\"en\" data-ewb-theme=\"\(theme)\"><head><meta charset=\"utf-8\">"
            + "<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">"
            + "<style>html,body{margin:0;background:transparent;color:\(text)}.ewb-visual{margin:0!important}</style></head>"
            + "<body><main id=\"picture\"></main><script>" + script + "</script>"
            + "<script>EWBVisuals.render(document.getElementById('picture')," + safe + ");</script></body></html>"
    }
}

private struct CalculationPictureWebView: UIViewRepresentable {
    let picture: CalculatedPicture
    let theme: String
    @Binding var height: CGFloat

    func makeCoordinator() -> Coordinator { Coordinator(height: $height) }

    func makeUIView(context: Context) -> WKWebView {
        let configuration = WKWebViewConfiguration()
        configuration.websiteDataStore = .nonPersistent()
        let view = WKWebView(frame: .zero, configuration: configuration)
        view.isOpaque = false
        view.backgroundColor = .clear
        view.scrollView.backgroundColor = .clear
        view.scrollView.isScrollEnabled = false
        view.navigationDelegate = context.coordinator
        if let url = Bundle.main.url(forResource: "worksheet-visuals", withExtension: "js"),
           let script = try? String(contentsOf: url, encoding: .utf8), let payload = picture.json {
            view.loadHTMLString(CalculationPicture.html(script: script, payload: payload, theme: theme), baseURL: nil)
        }
        return view
    }

    func updateUIView(_ view: WKWebView, context: Context) {
        context.coordinator.measure(view, tries: 2)
    }

    final class Coordinator: NSObject, WKNavigationDelegate {
        private let height: Binding<CGFloat>
        init(height: Binding<CGFloat>) { self.height = height }

        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            measure(webView, tries: 6)
        }

        func measure(_ view: WKWebView, tries: Int) {
            view.evaluateJavaScript("Math.ceil(document.getElementById('picture')?.getBoundingClientRect().height || 0)") { [weak self, weak view] value, _ in
                guard let self else { return }
                if let number = value as? NSNumber, number.doubleValue > 0 {
                    let next = CGFloat(min(number.doubleValue, 4000))
                    if abs(self.height.wrappedValue - next) > 0.5 { self.height.wrappedValue = next }
                }
                if tries > 0 {
                    DispatchQueue.main.asyncAfter(deadline: .now() + 0.15) { [weak self, weak view] in
                        if let view { self?.measure(view, tries: tries - 1) }
                    }
                }
            }
        }
    }
}

/// The fuse or breaker a native screen has just sized.
struct SizedDevice: Equatable {
    let title: String
    let job: String
    let amps: Double
    let volts: Double
    let phases: Int

    var json: String? {
        let device: [String: Any] = ["title": title, "job": job, "amps": amps, "volts": volts, "phases": phases]
        guard let bytes = try? JSONSerialization.data(withJSONObject: ["devices": [device], "note": ""] as [String: Any],
                                                      options: [.sortedKeys]) else { return nil }
        return String(data: bytes, encoding: .utf8)
    }
}

/// The same panel the worksheets show beside a size. It picks a type and never changes the size.
/// Callers show it only while the inputs still match and the size passes.
struct SizedDevicePanel: View {
    let device: SizedDevice
    @State private var height: CGFloat = 1

    var body: some View {
        SizedDeviceWebView(device: device, theme: WorkbenchStyle.selection, height: $height)
            .frame(maxWidth: .infinity)
            .frame(height: height)
            .id(device.json ?? device.title)
    }

    static func html(scripts: [String], styles: String, payload: String, theme: String) -> String {
        let safe = payload.replacingOccurrences(of: "<", with: "\\u003c")
            .replacingOccurrences(of: "\u{2028}", with: "\\u2028")
            .replacingOccurrences(of: "\u{2029}", with: "\\u2029")
        let code = scripts.map { "<script>" + $0 + "</script>" }.joined()
        return "<!doctype html><html lang=\"en\" data-ewb-theme=\"\(theme)\"><head><meta charset=\"utf-8\">"
            + "<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><style>" + styles
            + "html body{margin:0!important;padding:0!important;min-height:0!important;background:transparent!important}"
            + ".device-panel{margin:0!important}</style></head><body><section id=\"device\"></section>" + code
            + "<script>EWBDeviceViewer.page(document.getElementById('device')," + safe + ");</script></body></html>"
    }
}

private struct SizedDeviceWebView: UIViewRepresentable {
    let device: SizedDevice
    let theme: String
    @Binding var height: CGFloat

    func makeCoordinator() -> Coordinator { Coordinator(height: $height) }

    func makeUIView(context: Context) -> WKWebView {
        let configuration = WKWebViewConfiguration()
        configuration.websiteDataStore = .nonPersistent()
        let view = WKWebView(frame: .zero, configuration: configuration)
        view.isOpaque = false
        view.backgroundColor = .clear
        view.scrollView.backgroundColor = .clear
        view.scrollView.isScrollEnabled = false
        context.coordinator.watch(view)
        func file(_ name: String, _ type: String) -> String? {
            guard let url = Bundle.main.url(forResource: name, withExtension: type) else { return nil }
            return try? String(contentsOf: url, encoding: .utf8)
        }
        if let math = file("fuse-math", "js"), let viewer = file("device-viewer", "js"),
           let styles = file("workbench-themes", "css"), let payload = device.json {
            view.loadHTMLString(SizedDevicePanel.html(scripts: [math, viewer], styles: styles, payload: payload, theme: theme), baseURL: nil)
        }
        return view
    }

    func updateUIView(_ view: WKWebView, context: Context) {}

    /// The page puts the height it needs in its title.
    final class Coordinator: NSObject {
        private let height: Binding<CGFloat>
        private var watching: NSKeyValueObservation?
        init(height: Binding<CGFloat>) { self.height = height }

        func watch(_ view: WKWebView) {
            watching = view.observe(\.title, options: [.new]) { [weak self] view, _ in
                DispatchQueue.main.async { [weak self, weak view] in
                    guard let self, let title = view?.title, title.hasPrefix("height:"),
                          let number = Double(title.dropFirst(7)), number > 0 else { return }
                    let next = CGFloat(min(number, 4000))
                    if abs(self.height.wrappedValue - next) > 0.5 { self.height.wrappedValue = next }
                }
            }
        }
    }
}
