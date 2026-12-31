using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Shapes;

namespace Workbench.WindowsPreview;

// Line icons drawn for this app on a 24 x 24 grid.
internal static class Icons
{
    internal static readonly IReadOnlyDictionary<string, string> Shapes = new Dictionary<string, string>
    {
        ["menu"] = "M4,6.5 H20 M4,12 H20 M4,17.5 H20",
        ["home"] = "M3,11 L12,3 L21,11 M5.5,9.5 V20.5 H18.5 V9.5 M10,20.5 V14 H14 V20.5",
        ["search"] = "M10.5,4 A6.5,6.5 0 1 1 10.5,17 A6.5,6.5 0 1 1 10.5,4 M15.3,15.3 L21,21",
        ["bolt"] = "M13.5,2 L4.5,13.5 H11 L9.5,22 L19.5,9.5 H12.5 Z",
        ["bend"] = "M3,21 V14 A10,10 0 0 1 13,4 H21 M8,21 V14 A5,5 0 0 1 13,9 H21 M3,21 H8 M21,4 V9",
        ["pullbox"] = "M5,5 H19 V19 H5 Z M1.5,9.5 H5 M1.5,14.5 H5 M19,9.5 H22.5 M19,14.5 H22.5 M9,9 H15 V15 H9 Z",
        ["conduit"] = "M12,2.5 A9.5,9.5 0 1 1 12,21.5 A9.5,9.5 0 1 1 12,2.5 M12,5.5 A3,3 0 1 1 12,11.5 A3,3 0 1 1 12,5.5 M8,12 A3,3 0 1 1 8,18 A3,3 0 1 1 8,12 M16,12 A3,3 0 1 1 16,18 A3,3 0 1 1 16,12",
        ["calculator"] = "M5,2.5 H19 V21.5 H5 Z M8,6 H16 V9.5 H8 Z M8.5,13.5 H8.6 M12,13.5 H12.1 M15.5,13.5 H15.6 M8.5,17.5 H8.6 M12,17.5 H12.1 M15.5,17.5 H15.6",
        ["panel"] = "M5,2.5 H19 V21.5 H5 Z M8,6.5 H11 M13,6.5 H16 M8,10.5 H11 M13,10.5 H16 M8,14.5 H11 M13,14.5 H16 M12,5 V16 M9.5,18.8 H14.5",
        ["box"] = "M12,2.5 L20.5,7 V17 L12,21.5 L3.5,17 V7 Z M3.5,7 L12,11.5 L20.5,7 M12,11.5 V21.5",
        ["meter"] = "M5,2.5 H19 V21.5 H5 Z M8,5.5 H16 V10 H8 Z M12,12.5 A3,3 0 1 1 12,18.5 A3,3 0 1 1 12,12.5 M12,15.5 L13.8,13.7",
        ["motor"] = "M12,4 A8,8 0 1 1 12,20 A8,8 0 1 1 12,4 M8.5,15.5 V8.8 L12,13 L15.5,8.8 V15.5 M1.5,12 H4 M20,12 H22.5",
        ["transformer"] = "M8.7,6 A6,6 0 1 1 8.7,18 A6,6 0 1 1 8.7,6 M15.3,6 A6,6 0 1 1 15.3,18 A6,6 0 1 1 15.3,6",
        ["ground"] = "M12,3 V12 M4,12 H20 M7,16 H17 M10,20 H14",
        ["tray"] = "M4,3 V21 M20,3 V21 M4,6 H20 M4,12 H20 M4,18 H20",
        ["trench"] = "M2,7 H7 L9,20 H15 L17,7 H22 M12,14.5 A2.5,2.5 0 1 1 12,19.5 A2.5,2.5 0 1 1 12,14.5 M10.5,3 L12,4.5 L13.5,3",
        ["pole"] = "M12,2.5 V21.5 M5,6 H19 M7.5,10.5 H16.5 M5,6 V4 M19,6 V4 M8,21.5 H16",
        ["shield"] = "M12,2.5 L20,5.5 V11.5 C20,16.5 16.8,20 12,21.5 C7.2,20 4,16.5 4,11.5 V5.5 Z M8.5,12 L11,14.5 L15.5,9.5",
        ["study"] = "M1.5,9 L12,4 L22.5,9 L12,14 Z M6,11.5 V16.5 C8,19.2 16,19.2 18,16.5 V11.5 M22.5,9 V15",
        ["folder"] = "M2.5,5 H9.5 L11.5,7.5 H21.5 V19.5 H2.5 Z M2.5,11 H21.5",
        ["check"] = "M5,3.5 H19 V21.5 H5 Z M9,2 H15 V5.5 H9 Z M8.5,13 L11,15.5 L15.5,10.5",
        ["career"] = "M12,2.5 A9.5,9.5 0 1 1 12,21.5 A9.5,9.5 0 1 1 12,2.5 M12,6.5 V12 L16,14.5",
        ["news"] = "M3,4.5 H17.5 V19.5 H5 A2,2 0 0 1 3,17.5 Z M17.5,9 H21 V17.5 A2,2 0 0 1 17.5,18.5 M6.5,8.5 H14 M6.5,12 H14 M6.5,15.5 H11",
        ["chat"] = "M3,4 H21 V17 H11 L6.5,21 V17 H3 Z M7.5,9 H16.5 M7.5,12.5 H13",
        ["globe"] = "M12,2.5 A9.5,9.5 0 1 1 12,21.5 A9.5,9.5 0 1 1 12,2.5 M2.5,12 H21.5 M12,2.5 C6.5,8 6.5,16 12,21.5 M12,2.5 C17.5,8 17.5,16 12,21.5",
        ["settings"] = "M3,6.5 H12 M17,6.5 H21 M14.5,4 A2.5,2.5 0 1 1 14.5,9 A2.5,2.5 0 1 1 14.5,4 M3,17.5 H7 M12,17.5 H21 M9.5,15 A2.5,2.5 0 1 1 9.5,20 A2.5,2.5 0 1 1 9.5,15",
        ["drawing"] = "M3,21 V3 L21,21 Z M7.5,16.5 V12.5 L11.5,16.5 Z",
        ["quote"] = "M5,2.5 H15 L19,6.5 V21.5 H5 Z M15,2.5 V6.5 H19 M12,9.5 V18.5 M14.3,11.3 C13.5,10.2 9.7,10.2 9.7,12.2 C9.7,14.4 14.3,13.6 14.3,15.9 C14.3,17.9 10.3,17.9 9.5,16.6",
        ["clear"] = "M12 7.5A4.5 4.5 0 1 1 12 16.5A4.5 4.5 0 1 1 12 7.5M12 2V4M12 20V22M2 12H4M20 12H22M4.9 4.9L6.3 6.3M17.7 17.7L19.1 19.1M4.9 19.1L6.3 17.7M17.7 6.3L19.1 4.9",
        ["night"] = "M19.5 14.5A8 8 0 0 1 9.5 4.5A8 8 0 1 0 19.5 14.5Z",
        ["cloudy"] = "M7 18.5A4.2 4.2 0 0 1 6.6 10.1A5.6 5.6 0 0 1 17.3 9.2A4.7 4.7 0 0 1 17 18.5Z",
        ["fog"] = "M7 14.5A4 4 0 0 1 6.6 6.6A5.4 5.4 0 0 1 17 5.7A4.4 4.4 0 0 1 17 14.5ZM4 18H20M7 21.5H17",
        ["rain"] = "M7 14.5A4 4 0 0 1 6.6 6.6A5.4 5.4 0 0 1 17 5.7A4.4 4.4 0 0 1 17 14.5ZM8 17.5L7 20.5M12.5 17.5L11.5 20.5M17 17.5L16 20.5",
        ["snow"] = "M7 14.5A4 4 0 0 1 6.6 6.6A5.4 5.4 0 0 1 17 5.7A4.4 4.4 0 0 1 17 14.5ZM8 18V18.1M12 20.5V20.6M16 18V18.1M8 21.5V21.6M16 21.5V21.6",
        ["line"] = "M12,2.5 V8 M7,8 H17 M7,8 V12.5 M17,8 V12.5 M5,12.5 H9 V16.5 H5 Z M15,12.5 H19 V16.5 H15 Z M7,16.5 V21.5 M17,16.5 V21.5",
        ["code"] = "M4,4.5 C7,3 10,3.5 12,5.5 C14,3.5 17,3 20,4.5 V19.5 C17,18 14,18.5 12,20.5 C10,18.5 7,18 4,19.5 Z M12,5.5 V20.5",
        ["power"] = "M2,12 C4,4 7,4 9,12 C11,20 14,20 16,12 C17.5,6 19.5,5 22,9 M2,21 H22",
        ["back"] = "M14.5,5 L7.5,12 L14.5,19",
        ["next"] = "M9.5,5 L16.5,12 L9.5,19",
        ["print"] = "M6.5,8.5 V3 H17.5 V8.5 M6.5,17 H3 V8.5 H21 V17 H17.5 M6.5,13.5 H17.5 V21 H6.5 Z",
        ["save"] = "M12,3 V15 M7,10.5 L12,15.5 L17,10.5 M4,17.5 V21 H20 V17.5",
        ["reload"] = "M19.5,12 A7.5,7.5 0 1 1 16.8,6.2 M17.5,2.5 V7 H13",
        ["theme"] = "M12,3 A9,9 0 1 1 12,21 A9,9 0 1 1 12,3 M12,3 V21 M12,8 L17.5,5 M12,12.5 L20.8,10 M12,17 L20,15.5",
        ["signout"] = "M10,4 H4 V20 H10 M9.5,12 H21 M16.5,7.5 L21,12 L16.5,16.5",
        ["star"] = "M12,3 L14.8,9 L21.3,9.7 L16.5,14.1 L17.8,20.5 L12,17.3 L6.2,20.5 L7.5,14.1 L2.7,9.7 L9.2,9 Z"
    };
    private static readonly Dictionary<string, Geometry> Drawn = new();
    private static readonly Dictionary<string, string> ByTool = new()
    {
        ["electrician-calculator"] = "calculator", ["conduit-marks"] = "bend", ["bender-calibrate"] = "bend", ["calc-voltage"] = "bolt", ["pull-box"] = "pullbox", ["calc-box-fill"] = "box", ["calc-conduit-fill"] = "conduit",
        ["cable-tray-planner"] = "tray", ["strut-rack"] = "tray", ["calc-soil-resistivity"] = "ground", ["burial-depth"] = "trench", ["service-mast"] = "pole", ["overhead-line-layout"] = "pole", ["calc-transformer"] = "transformer", ["cec-transformer"] = "transformer",
        ["calc-service"] = "panel", ["panel-designer"] = "panel", ["ontario-service-capacity"] = "panel", ["calc-existing-service-capacity"] = "panel", ["calc-grounding"] = "ground", ["substation-grounding"] = "ground", ["bonding-lookup-basis"] = "ground", ["calc-refrigeration"] = "motor", ["calc-firepump"] = "motor",
        ["calc-drives"] = "motor", ["motor-control"] = "motor", ["relay-trainer"] = "motor", ["calc-motors"] = "motor", ["complete-circuit"] = "bolt", ["calc-multi-motor"] = "motor", ["guided-motor-tap"] = "motor", ["fault"] = "meter", ["relay"] = "meter", ["one-line"] = "line", ["power-quality"] = "meter", ["nameplates"] = "meter", ["takeoff"] = "drawing", ["quote"] = "quote",
        ["code-reference"] = "code", ["study-centre"] = "study", ["electrical-safety"] = "shield", ["equipment-checks"] = "check", ["lightning-tracker"] = "shield", ["trade-career"] = "career", ["code-updates"] = "news", ["ask-chatgpt"] = "chat", ["power"] = "power", ["installation-route-planner"] = "bend", ["system-designer"] = "line", ["trade-credentials"] = "shield",
        ["full-path-voltage-drop"] = "bolt", ["bare-busbar-review"] = "tray", ["wire-connector-selector"] = "conduit", ["part-finder"] = "box"
    };
    internal static string ForCategory(string category) => category switch
    {
        "Installation" => "bend", "Powerline and utility" => "pole", "Calculations" => "calculator", "CEC calculators" => "code", "Power design" => "power", "Engineering and testing" => "check", "Projects and estimating" => "folder", "Study, safety and career" => "study", _ => "globe"
    };
    internal static string For(Tool tool) => ByTool.TryGetValue(tool.Id, out var name) ? name : ForCategory(tool.Category);
    internal static FrameworkElement Draw(string name, double size, string? brush = null, bool fill = false)
    {
        if (!Drawn.TryGetValue(name, out var shape)) { shape = Geometry.Parse(Shapes[name]); shape.Freeze(); Drawn[name] = shape; }
        var path = new Path { Data = shape, StrokeThickness = 1.8, StrokeLineJoin = PenLineJoin.Round, StrokeStartLineCap = PenLineCap.Round, StrokeEndLineCap = PenLineCap.Round };
        void Paint(DependencyProperty property) { if (brush != null) path.SetResourceReference(property, brush); else path.SetBinding(property, new System.Windows.Data.Binding { Path = new PropertyPath("(0)", System.Windows.Documents.TextElement.ForegroundProperty), RelativeSource = System.Windows.Data.RelativeSource.Self }); }
        Paint(Shape.StrokeProperty); if (fill) Paint(Shape.FillProperty);
        return new Viewbox { Width = size, Height = size, Child = new Canvas { Width = 24, Height = 24, Children = { path } } };
    }
}
