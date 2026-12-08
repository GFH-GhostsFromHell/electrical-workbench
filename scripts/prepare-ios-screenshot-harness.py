#!/usr/bin/env python3
"""Runner-only view selection, never included in the signed or normal simulator app."""
from pathlib import Path

app = Path(__file__).resolve().parents[1] / "ios-client/ElectricalWorkbench/ElectricalWorkbenchApp.swift"
source = app.read_text()
needle = "            WorkbenchRoot()"
if source.count(needle) != 1:
    raise SystemExit("App root changed; review screenshot harness")
source = source.replace(needle, """            ScreenshotCaptureRoot()""", 1)
source += """
// Generated only in the screenshot job's disposable checkout.
// No authenticated identity, credentials, or account entitlement is manufactured.
#if targetEnvironment(simulator)
struct ScreenshotCaptureRoot: View {
    @StateObject private var account = CloudAccountSession()
    private var screen: String {
        let arguments = ProcessInfo.processInfo.arguments
        if let index = arguments.firstIndex(of: "--ewb-capture"), index + 1 < arguments.count {
            return arguments[index + 1]
        }
        return "login"
    }
    var body: some View {
        Group {
            if screen == "login" {
                CloudSignInView()
            } else {
                NavigationStack {
                    switch screen {
                    case "home": WorkbenchHome()
                    case "bender": PortalScreen(title: "Conduit Bender", path: "/bend-calcs.html")
                    case "circuit": UnifiedCircuitSizingView()
                    case "panel": PortalScreen(title: "Panel Schedule & Load Balancing", path: "/panel-load-balancing.html")
                    case "industrial": PortalScreen(title: "Industrial Commissioning Worksheet", path: "/industrial-commissioning.html")
                    default: WorkbenchHome()
                    }
                }
            }
        }
        .environmentObject(account)
    }
}
#endif
"""
app.write_text(source)
print("Prepared simulator-only view capture in disposable checkout.")
