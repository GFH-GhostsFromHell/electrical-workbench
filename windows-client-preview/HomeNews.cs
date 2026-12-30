using System.Globalization;
using System.Text.Json;

namespace Workbench.WindowsPreview;

// Reads what Home shows from the portal's answers. Anything unexpected gives nothing, and Home leaves that part out.
public static class HomeNews
{
    private static string Text(JsonElement row, string name) => row.ValueKind == JsonValueKind.Object && row.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString()!.Trim() : "";
    // The newest bulletin, with its date.
    public static string? Latest(byte[] answer)
    {
        try
        {
            using var json = JsonDocument.Parse(answer); if (json.RootElement.ValueKind != JsonValueKind.Object || !json.RootElement.TryGetProperty("items", out var items) || items.ValueKind != JsonValueKind.Array) return null;
            foreach (var item in items.EnumerateArray()) if (Text(item, "title") is { Length: > 0 } title) return (title.Length > 90 ? title[..89].TrimEnd() + "…" : title) + (Text(item, "dateLabel") is { Length: > 0 and < 40 } date ? " (" + date + ")" : "");
            return null;
        }
        catch (JsonException) { return null; }
    }
    // The account's project saved last. Deleted ones do not count.
    public static (string Name, string Saved)? LastProject(byte[] answer)
    {
        try
        {
            using var json = JsonDocument.Parse(answer); if (json.RootElement.ValueKind != JsonValueKind.Array) return null; (string Name, string When)? best = null;
            foreach (var row in json.RootElement.EnumerateArray())
            {
                if (row.ValueKind != JsonValueKind.Object || row.TryGetProperty("deleted", out var gone) && gone.ValueKind == JsonValueKind.True || !row.TryGetProperty("data", out var data)) continue;
                var name = Text(data, "name"); if (name.Length == 0) name = Text(data, "title"); if (name.Length == 0) name = Text(data, "project"); if (name.Length == 0) continue;
                var when = Text(row, "updatedAt"); if (best == null || string.CompareOrdinal(when, best.Value.When) >= 0) best = (name.Length > 80 ? name[..80] : name, when);
            }
            return best is not { } b ? null : (b.Name, DateTimeOffset.TryParse(b.When, CultureInfo.InvariantCulture, DateTimeStyles.AssumeUniversal, out var at) ? at.ToLocalTime().ToString("MMMM d", CultureInfo.GetCultureInfo("en-CA")) : "");
        }
        catch (JsonException) { return null; }
    }
}
