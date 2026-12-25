import UIKit
import WebKit

/// Receives a file made by a bundled worksheet and offers it in the share sheet, and opens the print window for its print button.
/// It opens a worksheet's reference link in the person's browser when the site is on the reviewed list.
/// It never reads files or sends anything itself. app-output.js connects the worksheets' buttons to it.
final class WorksheetFileSharing: NSObject, WKScriptMessageHandler {
    /// Adds the save, print and reference link connections to a bundled worksheet's page view.
    static func connect(to controller: WKUserContentController) {
        let output = WorksheetFileSharing()
        controller.add(output, name: "ewbFiles")
        controller.add(output, name: "ewbPrint")
        controller.add(output, name: "ewbLink")
        guard let file = Bundle.main.url(forResource: "app-output.js", withExtension: nil),
              let script = try? String(contentsOf: file, encoding: .utf8) else { return }
        controller.addUserScript(WKUserScript(source: (AppStorePolicy.enabled ? AppStorePolicy.worksheetPagesScript : "") + script, injectionTime: .atDocumentStart, forMainFrameOnly: true))
    }

    private func printPage(_ view: WKWebView, title: String) {
        guard UIPrintInteractionController.isPrintingAvailable else { return }
        let info = UIPrintInfo(dictionary: nil)
        info.jobName = title.isEmpty ? "Electrical Workbench" : String(title.prefix(80))
        info.outputType = .general
        let job = UIPrintInteractionController.shared
        job.printInfo = info
        job.printFormatter = view.viewPrintFormatter()
        // An iPad shows the print window beside a point on the page; an iPhone shows it over the page.
        if UIDevice.current.userInterfaceIdiom == .pad {
            _ = job.present(from: CGRect(x: view.bounds.midX, y: 60, width: 1, height: 1), in: view, animated: true, completionHandler: nil)
        } else {
            _ = job.present(animated: true, completionHandler: nil)
        }
    }

    static let kinds: Set<String> = ["xlsx", "xml", "csv", "json", "svg", "png", "txt", "pdf"]

    /// A plain file name of a kind the worksheets make, or nil.
    static func fileName(_ raw: String) -> String? {
        let bad = CharacterSet(charactersIn: "/\\:*?\"<>|").union(.controlCharacters)
        let name = String(raw.components(separatedBy: bad).joined(separator: "-").trimmingCharacters(in: CharacterSet(charactersIn: " .")).suffix(120))
        let file = URL(fileURLWithPath: "/" + name)
        guard kinds.contains(file.pathExtension.lowercased()), !file.deletingPathExtension().lastPathComponent.isEmpty else { return nil }
        return name
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, message.frameInfo.request.url?.isFileURL == true else { return }
        if message.name == "ewbPrint" {
            if let view = message.webView { printPage(view, title: message.body as? String ?? "") }
            return
        }
        if message.name == "ewbLink" {
            if let address = message.body as? String, let site = AppStorePolicy.referenceSite(address) { UIApplication.shared.open(site) }
            return
        }
        guard let body = message.body as? [String: Any], let raw = body["name"] as? String, let name = Self.fileName(raw),
              let base64 = body["data"] as? String, base64.count < 40_000_000, let data = Data(base64Encoded: base64),
              let view = message.webView, let window = view.window, var presenter = window.rootViewController else { return }
        let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString, isDirectory: true)
        let file = folder.appendingPathComponent(name)
        do {
            try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
            try data.write(to: file, options: .completeFileProtection)
        } catch { return }
        while let next = presenter.presentedViewController { presenter = next }
        let sheet = UIActivityViewController(activityItems: [file], applicationActivities: nil)
        sheet.completionWithItemsHandler = { _, _, _, _ in try? FileManager.default.removeItem(at: folder) }
        sheet.popoverPresentationController?.sourceView = view
        sheet.popoverPresentationController?.sourceRect = CGRect(x: view.bounds.midX, y: 60, width: 1, height: 1)
        presenter.present(sheet, animated: true)
    }
}
