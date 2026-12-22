namespace Workbench.WindowsPreview;

public sealed record Tool(string Id, string Name, string Description, string Page, string Category);

// Isolated preview routes only. This policy is NOT an entitlement implementation.
// No portal origin, account endpoints, credentials or network transport is exposed.
public static class PreviewPolicy
{
    public const string Origin = "https://ewb-preview.invalid";
    public static readonly IReadOnlyList<Tool> Tools = Array.AsReadOnly(new[] {
        new Tool("electrician-calculator", "Electrician’s Calculator", "Fractions, tape measurements and quick formulas", "electrician-calculator.html", "Calculations"),
        new Tool("conduit-marks", "Bend conduit", "Bend diagrams, shoe orientation and field marks", "bend-calcs.html", "Installation"),
        new Tool("calc-voltage", "Size a circuit", "Ampacity, voltage drop and circuit review", "circuit-sizing.html", "Calculations"),
        new Tool("pull-box", "Size a pull box", "Straight, angle, U-pull and back-wall layouts", "pull-box-calcs.html", "Installation"),
        new Tool("calc-box-fill", "Box fill", "Interactive box and conductor quantities", "box-fill.html", "Calculations"),
        new Tool("calc-conduit-fill", "Conduit fill", "Conductor groups and cross-section visual", "conduit-fill.html", "Calculations"),
        new Tool("cable-tray-planner", "Cable tray", "Tray lengths, support stations and fittings", "cable-tray-planner.html", "Installation"),
        new Tool("wire-connector-selector", "Wire connectors", "Review splice combinations and catalogue limits", "wire-connector-selector.html", "Installation"),
        new Tool("bender-calibrate", "Calibrate a bender", "Measured shoe deduct and gain", "bender-calibration.html", "Installation"),
        new Tool("strut-rack", "3D strut rack builder", "Proposed rack layout, cut list, stock and hardware allowance", "strut-rack-builder.html", "Installation"),
        new Tool("soil-resistivity", "Soil resistivity", "Apparent resistivity and two-direction survey", "soil-resistivity.html", "Calculations"),
        new Tool("termination-torque", "Termination torque", "Convert a verified source torque between units", "termination-torque.html", "Installation"),
        new Tool("burial-depth", "Underground burial planning", "Low/high-voltage cover reference and trench geometry", "burial-depth.html", "Installation"),
        new Tool("service-mast", "Service mast planner", "Service entrance geometry, schematic and preliminary materials", "service-mast-planner.html", "Installation"),
        new Tool("overhead-line-layout", "Overhead line layout", "Pole span, deflection and guy geometry", "overhead-layout.html", "Installation")
    });
    public static readonly IReadOnlySet<string> Assets = new HashSet<string>(new[] {
        "electrician-calculator.html", "bend-calcs.html", "bender-calibration.html", "pull-box-calcs.html", "box-fill.html",
        "conduit-fill.html", "cable-tray-planner.html", "circuit-sizing.html", "wire-connector-selector.html", "circuit-visual.html",
        "workbench-theme.js", "readable-daylight.css", "workbench-themes.css", "calculation-results.css", "project-calculation-records.js",
        "bend-view-3d.js", "field-workflow-return.js", "electrical-assistant-bend-draft.js", "account-sync.js",
        "electrical-assistant-design-drafts.js", "box-fill-engine.js", "electrical-assistant-wire-groups.js", "box-fill-field.js",
        "electrical-assistant-box-draft.js", "electrical-assistant-fill-draft.js", "cable-tray-math.js", "cable-tray-planner.js",
        "circuit-review-math.js", "circuit-project-print.js", "circuit-project-archive.js", "wire-connector-selector.js",
        "strut-rack-builder.html", "strut-rack-math.js", "strut-rack-builder.js", "soil-resistivity.html", "soil-resistivity.js",
        "termination-torque.html", "termination-torque.js", "burial-depth.html", "burial-depth.js", "burial-depth-math.js", "underground-appendix.js",
        "service-mast-planner.html", "overhead-layout.html", "overhead-layout-math.js", "overhead-layout.js", "installation-planner-math.js", "installation-planner-view.js"
    }, StringComparer.Ordinal);

    public static string? AssetName(string? raw)
    {
        if (raw is null || !raw.StartsWith(Origin + "/", StringComparison.Ordinal) || !Uri.TryCreate(raw, UriKind.Absolute, out var uri)) return null;
        if (uri.Scheme != "https" || uri.Host != "ewb-preview.invalid" || !uri.IsDefaultPort || uri.UserInfo.Length != 0) return null;
        var tail = raw[(Origin.Length + 1)..];
        var name = tail.Split('?', '#')[0];
        // Flat, exact names only. Refuse encoded traversal, duplicate slashes and other origins.
        if (!Assets.Contains(name) || uri.AbsolutePath != "/" + name) return null;
        return name;
    }
    public static bool ResourceAllowed(string? raw, string method) => (method is "GET" or "HEAD") && AssetName(raw) is not null;
    public static bool NavigationAllowed(string? raw)
    {
        var name = AssetName(raw);
        return name is not null && Tools.Any(t => t.Page == name) && !new Uri(raw!).Query.Any();
    }
    public static bool FrameAllowed(string? raw) => AssetName(raw)=="circuit-visual.html" && !new Uri(raw!).Query.Any();
    public static bool IsUnavailableAccountRequest(string? raw) => raw is not null && raw.StartsWith(Origin + "/api/", StringComparison.Ordinal);
    public static IEnumerable<Tool> Search(string? query) => Tools.Where(t => string.IsNullOrWhiteSpace(query) ||
        (t.Name + " " + t.Description + " " + t.Category + " " + t.Id).Contains(query.Trim(), StringComparison.OrdinalIgnoreCase));
    public static int Columns(double width) => width >= 1100 ? 3 : width >= 660 ? 2 : 1;
}
