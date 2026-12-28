using System.Net.Http;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace Workbench.WindowsPreview;

// Anonymous usage counts, off until the person agrees. Our server passes them to Google Analytics, so there is no Google
// software or key in the app. Sent: which tool was opened, never an account or a value. See docs/USAGE_ANALYTICS.md.
public sealed class UsageReports : IDisposable
{
    private readonly HttpClient _http;
    private readonly long _session = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
    private bool _opened;
    public UsageReports(HttpMessageHandler? handler = null) => _http = new HttpClient(handler ?? new HttpClientHandler { AllowAutoRedirect = false, UseCookies = false }) { Timeout = TimeSpan.FromSeconds(8) };

    // Saying no also forgets the random identifier.
    public static void Choose(LocalPreferences prefs, bool yes) { prefs.ShareUsage = yes; prefs.UsageId = yes ? prefs.UsageId ?? Guid.NewGuid().ToString("D") : null; }

    public static string? Body(LocalPreferences prefs, string name, string? tool, string version, long session)
    {
        if (prefs.ShareUsage != true || !Guid.TryParseExact(prefs.UsageId, "D", out var id)) return null;
        if (tool != null && !Regex.IsMatch(tool, "^[a-z0-9][a-z0-9-]{0,59}\\z")) return null;
        var number = Regex.Match(version, "^[0-9]{1,5}(\\.[0-9]{1,5}){0,3}"); if (!number.Success) return null;
        var report = new Dictionary<string, object> { ["event"] = name, ["platform"] = "windows", ["version"] = number.Value, ["client"] = id.ToString("D"), ["session"] = session };
        if (tool != null) report["tool"] = tool;
        return JsonSerializer.Serialize(report);
    }

    public Task AppOpenedAsync(LocalPreferences prefs, string version)
    {
        if (_opened || prefs.ShareUsage != true) return Task.CompletedTask;
        _opened = true; return SendAsync(Body(prefs, "workbench_open", null, version, _session));
    }
    public Task ToolOpenedAsync(LocalPreferences prefs, string version, string tool) => SendAsync(Body(prefs, "tool_open", tool, version, _session));

    // Offline or refused: the count is dropped. Nothing is queued or retried.
    private async Task SendAsync(string? body)
    {
        if (body == null) return;
        try { using var content = new StringContent(body, Encoding.UTF8, "application/json"); using var reply = await _http.PostAsync(OnlinePolicy.Origin + "/api/public/usage", content); }
        catch (Exception e) when (e is HttpRequestException or TaskCanceledException or ObjectDisposedException) { }
    }
    public void Dispose() => _http.Dispose();
}
