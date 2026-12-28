using System.IO;
using System.Text.Json;

namespace Workbench.WindowsPreview;
public sealed class LocalPreferences
{
    public List<string> Favorites { get; set; } = new();
    public List<string> Recent { get; set; } = new();
    public static readonly string[] Themes = ["system", "daylight", "midnight", "workshop", "contrast"];
    public bool Dark { get; set; } // before 0.4.0; read once to choose the first Theme
    public string? Theme { get; set; }
    public bool LargeTargets { get; set; } = true;
    public double[]? Window { get; set; } // left, top, width, height
    public bool Maximized { get; set; }
    public bool SmallMenu { get; set; }
    // The one portal account this PC's local records sync with. Null until the person agrees.
    public string? SyncAccount { get; set; }
    public bool SyncPaused { get; set; }
    // Usage statistics: null until the person answers. The identifier is random and exists only after a yes.
    public bool? ShareUsage { get; set; }
    public string? UsageId { get; set; }
    public static LocalPreferences Load(string file)
    {
        try {
            if (!File.Exists(file) || new FileInfo(file).Length > 65536) return Fresh();
            var data = JsonSerializer.Deserialize<LocalPreferences>(File.ReadAllText(file)) ?? new();
            var ids = PreviewPolicy.AllTools.Select(t=>t.Id).ToHashSet(StringComparer.Ordinal);
            data.Favorites = (data.Favorites ?? new()).OfType<string>().Select(PreviewPolicy.CanonicalId).Where(ids.Contains).Distinct().Take(25).ToList();
            data.Recent = (data.Recent ?? new()).OfType<string>().Select(PreviewPolicy.CanonicalId).Where(ids.Contains).Distinct().Take(12).ToList();
            if (!Themes.Contains(data.Theme)) data.Theme = data.Dark ? "midnight" : "daylight";
            if (data.Window is not { Length: 4 } box || box.Any(v => !double.IsFinite(v)) || box[2] < 480 || box[3] < 480 || box[2] > 20000 || box[3] > 20000) data.Window = null;
            if (string.IsNullOrWhiteSpace(data.SyncAccount) || data.SyncAccount.Length > 255) data.SyncAccount = null;
            return data;
        } catch { return Fresh(); }
    }
    private static LocalPreferences Fresh() => new() { Theme = "system" };
    // A saved position is used only if enough of the title bar is still on a connected screen.
    public static bool OnScreen(double[] box, double left, double top, double width, double height) =>
        Math.Min(box[0] + box[2], left + width) - Math.Max(box[0], left) >= 160 && box[1] >= top - 8 && box[1] <= top + height - 80;
    public void Remember(string id) { Recent.Remove(id); Recent.Insert(0,id); if (Recent.Count>12) Recent.RemoveRange(12,Recent.Count-12); }
    public bool Save(string file)
    {
        try {
            Directory.CreateDirectory(Path.GetDirectoryName(file)!);
            var temp=file+".tmp";
            File.WriteAllText(temp,JsonSerializer.Serialize(this));File.Move(temp,file,true);return true;
        } catch { return false; }
    }
}
