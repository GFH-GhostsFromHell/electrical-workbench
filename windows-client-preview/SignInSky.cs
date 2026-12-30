using System.Text.Json;
using System.Windows;
using System.Windows.Media;
using System.Windows.Threading;

namespace Workbench.WindowsPreview;

// Toronto's weather for the picture behind sign-in. The portal reads it from Environment Canada.
// Without an answer, as when offline, the picture stays plain.
public sealed record SkyReport(string Sky, string Line, bool Night)
{
    private static readonly Dictionary<string, string> Names = new() { ["clear"] = "Clear", ["cloudy"] = "Cloudy", ["fog"] = "Fog", ["rain"] = "Rain", ["snow"] = "Snow" };
    public static SkyReport? Read(byte[] answer)
    {
        try
        {
            using var json = JsonDocument.Parse(answer); var a = json.RootElement; if (a.ValueKind != JsonValueKind.Object) return null;
            string? Text(string name) => a.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;
            if (Text("sky") is not { } sky || !Names.TryGetValue(sky, out var name)) return null;
            var words = Text("words") is { Length: > 0 and <= 60 } said ? said : name;
            var warmth = a.TryGetProperty("celsius", out var c) && c.ValueKind == JsonValueKind.Number && c.TryGetInt32(out var degrees) ? ", " + (degrees < 0 ? "−" : "") + Math.Abs(degrees) + " °C" : "";
            return new(sky, "Toronto: " + words + warmth + " · Environment Canada", a.TryGetProperty("night", out var n) && n.ValueKind == JsonValueKind.True);
        }
        catch (JsonException) { return null; }
    }
}

// Drawn over the picture and under the form. The numbers match the website, Android and iPhone.
public sealed class SignInSky : FrameworkElement
{
    private readonly DispatcherTimer _timer = new() { Interval = TimeSpan.FromMilliseconds(33) };
    private readonly System.Diagnostics.Stopwatch _clock = System.Diagnostics.Stopwatch.StartNew();
    private SkyReport? _report;
    public SignInSky()
    {
        IsHitTestVisible = false; ClipToBounds = true;
        _timer.Tick += (_, _) => InvalidateVisual(); IsVisibleChanged += (_, _) => Pace(); Unloaded += (_, _) => _timer.Stop();
    }
    public SkyReport? Report { get => _report; set { _report = value; Pace(); InvalidateVisual(); } }
    private static bool Still => !SystemParameters.ClientAreaAnimation;
    private void Pace() { if (IsVisible && !Still && _report?.Sky is "rain" or "snow") _timer.Start(); else _timer.Stop(); }
    private static Color Shade(uint rgb, double alpha) => Color.FromArgb((byte)Math.Round(alpha * 255), (byte)(rgb >> 16), (byte)(rgb >> 8), (byte)rgb);
    private static double Part(double n) => n - Math.Floor(n);

    protected override void OnRender(DrawingContext d)
    {
        double w = ActualWidth, h = ActualHeight; if (_report == null || w < 1 || h < 1) return;
        var all = new Rect(0, 0, w, h); double t = Still ? 0 : _clock.Elapsed.TotalSeconds % 12 / 12;
        void Veil(params (uint Rgb, double Alpha, double At)[] stops) => d.DrawRectangle(new LinearGradientBrush(new GradientStopCollection(stops.Select(s => new GradientStop(Shade(s.Rgb, s.Alpha), s.At))), new Point(0, 0), new Point(0, 1)), null, all);
        switch (_report.Sky)
        {
            case "clear" when !_report.Night:
                var sun = w > h ? new Point(w * .54, h * .12) : new Point(w * .86, h * .07); double reach = Math.Max(w, h) * .38, size = Math.Min(w, h) * .045;
                var glow = new RadialGradientBrush { MappingMode = BrushMappingMode.Absolute, Center = sun, GradientOrigin = sun, RadiusX = reach, RadiusY = reach };
                glow.GradientStops.Add(new(Shade(0xFFD666, .95), 0)); glow.GradientStops.Add(new(Shade(0xFFE496, .45), .3)); glow.GradientStops.Add(new(Shade(0xFFECB4, 0), 1));
                d.DrawRectangle(glow, null, all); d.DrawEllipse(new SolidColorBrush(Shade(0xFFCF4D, 1)), null, sun, size, size); break;
            case "cloudy": Veil((0x8A9CAC, .5, 0), (0x8A9CAC, .12, .75), (0x8A9CAC, .12, 1)); break;
            case "fog": Veil((0xECF0F3, .55, 0), (0xECF0F3, .88, .55), (0xECF0F3, .8, 1)); break;
            case "rain":
                Veil((0x74899A, .5, 0), (0x74899A, .25, 1));
                var pen = new Pen(new SolidColorBrush(Shade(0x3A607E, .5)), 1.4) { StartLineCap = PenLineCap.Round, EndLineCap = PenLineCap.Round }; pen.Freeze();
                for (int i = 0; i < 90; i++) { double y = Part(i * .7548777 + t * (12 + i % 5)) * 1.1 - .05, x = Part(i * .6180339) * 1.1 - y * .06; d.DrawLine(pen, new Point(x * w, y * h), new Point(x * w - h * .0022, y * h + h * .036)); }
                break;
            case "snow":
                Veil((0x8498A9, .55, 0), (0x8498A9, .2, 1)); var white = new SolidColorBrush(Shade(0xFFFFFF, .95)); white.Freeze();
                for (int i = 0; i < 90; i++) { double y = Part(i * .7548777 + t * (1 + i % 2)) * 1.06 - .03, x = Part(i * .6180339) + .012 * Math.Sin(2 * Math.PI * (2 * t + i * .37)), r = 1.4 + i % 4 * .8; d.DrawEllipse(white, null, new Point(x * w, y * h), r, r); }
                break;
        }
    }
}
