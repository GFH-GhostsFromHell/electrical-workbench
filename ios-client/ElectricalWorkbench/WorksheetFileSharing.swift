import UIKit
import WebKit

/// Receives a file made by a bundled worksheet and offers it in the share sheet. It never reads files or sends anything itself.
final class WorksheetFileSharing: NSObject, WKScriptMessageHandler {
    static let kinds: Set<String> = ["xlsx", "csv", "json", "svg", "png", "txt", "pdf"]

    /// A plain file name of a kind the worksheets make, or nil.
    static func fileName(_ raw: String) -> String? {
        let bad = CharacterSet(charactersIn: "/\\:*?\"<>|").union(.controlCharacters)
        let name = String(raw.components(separatedBy: bad).joined(separator: "-").trimmingCharacters(in: CharacterSet(charactersIn: " .")).suffix(120))
        let file = URL(fileURLWithPath: "/" + name)
        guard kinds.contains(file.pathExtension.lowercased()), !file.deletingPathExtension().lastPathComponent.isEmpty else { return nil }
        return name
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, message.frameInfo.request.url?.isFileURL == true,
              let body = message.body as? [String: Any], let raw = body["name"] as? String, let name = Self.fileName(raw),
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
