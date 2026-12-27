using System.IO;
using System.Text;
using System.Text.Json;

namespace Workbench.WindowsPreview;

// The remembered portal sign-in, as the JavaFX app does it: encrypted by Windows for this Windows user only.
// The encryption is passed in so the rules can be tested without Windows. Any problem reads as "nothing saved".
public sealed record SavedSignIn(string Origin, string Login, string Password, string Username, string Profile)
{
    private const int MaxBytes = 4_000_000;
    public static SavedSignIn? Load(string file, Func<byte[], byte[]> unprotect)
    {
        byte[]? plain = null;
        try
        {
            if (!File.Exists(file) || new FileInfo(file).Length > MaxBytes) return null;
            plain = unprotect(File.ReadAllBytes(file));
            var item = JsonSerializer.Deserialize<SavedSignIn>(plain);
            if (item is { Origin: OnlinePolicy.FormerOrigin }) item = item with { Origin = OnlinePolicy.Origin };
            return item is { Origin: OnlinePolicy.Origin, Login.Length: > 0, Password.Length: > 0, Username.Length: > 0 } && UsernameIn(Encoding.UTF8.GetBytes(item.Profile ?? "")) == item.Username ? item : null;
        }
        catch { return null; }
        finally { if (plain != null) Array.Clear(plain); }
    }
    public bool Save(string file, Func<byte[], byte[]> protect)
    {
        byte[]? plain = null; var temp = file + ".tmp";
        try
        {
            plain = JsonSerializer.SerializeToUtf8Bytes(this);
            Directory.CreateDirectory(Path.GetDirectoryName(file)!);
            File.WriteAllBytes(temp, protect(plain)); File.Move(temp, file, true); return true;
        }
        catch { return false; }
        finally { if (plain != null) Array.Clear(plain); try { File.Delete(temp); } catch { } }
    }
    public static bool Forget(string file) { try { File.Delete(file); return true; } catch { return false; } }
    public static string? UsernameIn(byte[] profile)
    {
        try { using var json = JsonDocument.Parse(profile); return json.RootElement.ValueKind == JsonValueKind.Object && json.RootElement.TryGetProperty("username", out var n) && n.ValueKind == JsonValueKind.String && n.GetString() is { Length: > 0 and <= 255 } name ? name : null; }
        catch (JsonException) { return null; }
    }
}
