import SwiftUI

@main
struct ElectricalWorkbenchApp: App {
    @AppStorage("ewb.ios.theme.v1") private var appearance = "midnight"

    var body: some Scene {
        WindowGroup {
            opening
                .tint(WorkbenchStyle.cyan)
                .preferredColorScheme(appearance == "daylight" || appearance == "workshop" ? .light : .dark)
        }
    }

    @ViewBuilder private var opening: some View {
        #if DEBUG && targetEnvironment(simulator)
        // Build checks only: photographs a packaged worksheet. Not compiled into a device or release build, and it opens no account.
        if let at = CommandLine.arguments.firstIndex(of: "-ewbPictureOf"), CommandLine.arguments.indices.contains(at + 1),
           ["/pull-box-calcs.html", "/conduit-fill.html", "/bend-calcs.html"].contains(CommandLine.arguments[at + 1]) {
            NavigationStack { PortalScreen(title: "Worksheet", path: CommandLine.arguments[at + 1]) }
        } else { WorkbenchRoot() }
        #else
        WorkbenchRoot()
        #endif
    }
}

/** Persistent local appearance. No change to the underlying engineering data. */
enum WorkbenchStyle {
    static var selection: String {
        let value = UserDefaults.standard.string(forKey: "ewb.ios.theme.v1") ?? "midnight"
        return ["daylight","midnight","workshop","contrast"].contains(value) ? value : "midnight"
    }
    static var background: Color {
        switch selection {
        case "daylight": return Color(red: 0.953, green: 0.967, blue: 0.988)
        case "workshop": return Color(red: 0.973, green: 0.941, blue: 0.902)
        case "contrast": return .black
        default: return Color(red: 0.035, green: 0.075, blue: 0.125)
        }
    }
    static var surface: Color {
        switch selection {
        case "daylight": return .white
        case "workshop": return Color(red: 1.0, green: 0.980, blue: 0.949)
        case "contrast": return Color(red: 0.035, green: 0.035, blue: 0.035)
        default: return Color(red: 0.094, green: 0.173, blue: 0.251)
        }
    }
    /// Behind an icon: one step away from the card it sits on.
    static var raised: Color {
        switch selection {
        case "daylight": return Color(red: 0.922, green: 0.945, blue: 0.965)
        case "workshop": return Color(red: 0.953, green: 0.910, blue: 0.851)
        case "contrast": return Color(red: 0.086, green: 0.086, blue: 0.086)
        default: return Color(red: 0.133, green: 0.220, blue: 0.298)
        }
    }
    static var border: Color {
        switch selection {
        case "daylight": return Color(red: 0.816, green: 0.859, blue: 0.898)
        case "workshop": return Color(red: 0.875, green: 0.812, blue: 0.729)
        case "contrast": return .white
        default: return Color(red: 0.227, green: 0.329, blue: 0.420)
        }
    }
    static var cyan: Color {
        switch selection {
        case "daylight": return Color(red: 0.078, green: 0.353, blue: 0.498)
        case "workshop": return Color(red: 0.47, green: 0.25, blue: 0.11)
        case "contrast": return Color(red: 1.0, green: 0.88, blue: 0.36)
        default: return Color(red: 0.525, green: 0.784, blue: 0.894)
        }
    }
    static var muted: Color {
        switch selection {
        case "daylight": return Color(red: 0.27, green: 0.36, blue: 0.43)
        case "workshop": return Color(red: 0.38, green: 0.30, blue: 0.23)
        case "contrast": return .white
        default: return Color(red: 0.73, green: 0.84, blue: 0.90)
        }
    }
    /// The yellow of the bolt, the same on every platform.
    static let mark = Color(red: 1.0, green: 0.784, blue: 0.239)
    static var text: Color {
        switch selection {
        case "daylight": return Color(red: 0.08, green: 0.16, blue: 0.24)
        case "workshop": return Color(red: 0.23, green: 0.17, blue: 0.13)
        default: return .white
        }
    }
}

/// A tool's icon on a quiet tile. Decorative: the tool's name is always written beside it.
struct ToolTile: View {
    let icon: String
    var size: CGFloat = 40

    var body: some View {
        Image(systemName: icon)
            .font(.system(size: size * 0.45, weight: .medium))
            .foregroundStyle(WorkbenchStyle.cyan)
            .frame(width: size, height: size)
            .background(WorkbenchStyle.raised, in: RoundedRectangle(cornerRadius: 8))
            .accessibilityHidden(true)
    }
}
