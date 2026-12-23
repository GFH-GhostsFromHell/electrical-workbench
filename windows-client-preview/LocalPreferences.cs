using System.IO;
using System.Text.Json;

namespace Workbench.WindowsPreview;
public sealed class LocalPreferences
{
    public List<string> Favorites { get; set; } = new();
    public List<string> Recent { get; set; } = new();
    public bool Dark { get; set; }
    public static LocalPreferences Load(string file)
    {
        try {
            if (!File.Exists(file) || new FileInfo(file).Length > 65536) return new();
            var data = JsonSerializer.Deserialize<LocalPreferences>(File.ReadAllText(file)) ?? new();
            var ids = PreviewPolicy.Tools.Select(t=>t.Id).ToHashSet(StringComparer.Ordinal);
            data.Favorites = (data.Favorites ?? new()).OfType<string>().Select(PreviewPolicy.CanonicalId).Where(ids.Contains).Distinct().Take(25).ToList();
            data.Recent = (data.Recent ?? new()).OfType<string>().Select(PreviewPolicy.CanonicalId).Where(ids.Contains).Distinct().Take(12).ToList();
            return data;
        } catch { return new(); }
    }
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
