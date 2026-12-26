using System.IO;
using System.Net;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;

namespace Workbench.WindowsPreview;

public sealed record PortalReply(int Status, byte[] Body, string ContentType = "application/json");
public enum SignInOutcome { Ok, Rejected, Unavailable }
// Which business pages the portal will open for this person, and when a lapsed company loses its records.
public sealed record BusinessAccess(bool FieldOperations, bool SystemDesigner, string? RecordsDeletedOn)
{
    public static readonly BusinessAccess None = new(false, false, null);
    public bool Offers(string toolId) => toolId switch { "field-operations" => FieldOperations, "system-designer" => SystemDesigner, _ => true };
}
public sealed record SignInReply(SignInOutcome Outcome, string? Cookie = null, string? Username = null, string? Profile = null);

// Forwards the few allowed worksheet requests to the existing portal with the signed-in session cookie.
// The cookie stays in this process: it is never written to disk here or given to a worksheet page.
public sealed class PortalGateway : IDisposable
{
    private static readonly byte[] Unavailable = Encoding.UTF8.GetBytes("{\"error\":\"Portal unavailable\"}");
    private readonly HttpClient _http;
    public PortalGateway(HttpMessageHandler? handler = null)
    {
        _http = new HttpClient(handler ?? new HttpClientHandler { AllowAutoRedirect = false, UseCookies = false, AutomaticDecompression = DecompressionMethods.All })
        { Timeout = TimeSpan.FromSeconds(120), MaxResponseContentBufferSize = OnlinePolicy.MaxResponseBytes };
    }
    public static PortalReply Error(int status, string message) => new(status, JsonSerializer.SerializeToUtf8Bytes(new { error = message, message }));

    // Callers pass a URL already accepted by OnlinePolicy.Classify. It is checked again here.
    public async Task<PortalReply> SendAsync(string method, string localUrl, byte[]? body, string? cookie, CancellationToken stop = default)
    {
        var kind = OnlinePolicy.Classify(method, localUrl);
        if (kind == OnlinePolicy.Api.Refused) return Error(403, "Not available in this app.");
        if (kind == OnlinePolicy.Api.Place) return await PlaceAsync(OnlinePolicy.PlaceUrl(localUrl[PreviewPolicy.Origin.Length..])!, stop);
        if (kind == OnlinePolicy.Api.Weather) return await WeatherAsync(OnlinePolicy.WeatherUrl(localUrl[PreviewPolicy.Origin.Length..])!, stop);
        if (kind != OnlinePolicy.Api.Public && string.IsNullOrEmpty(cookie)) return Error(401, "Sign in to your account.");
        if (body?.Length > OnlinePolicy.MaxRequestBytes) return Error(413, "Request is too large.");
        using var request = new HttpRequestMessage(new HttpMethod(method), OnlinePolicy.Origin + localUrl[PreviewPolicy.Origin.Length..]);
        request.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("application/json"));
        request.Headers.CacheControl = new CacheControlHeaderValue { NoCache = true };
        if (kind != OnlinePolicy.Api.Public && !request.Headers.TryAddWithoutValidation("Cookie", cookie)) return Error(401, "Sign in to your account.");
        if (method == "POST") { request.Content = new ByteArrayContent(body ?? []); request.Content.Headers.ContentType = new MediaTypeHeaderValue("application/json"); }
        try
        {
            using var reply = await _http.SendAsync(request, stop);
            int status = (int)reply.StatusCode;
            // An expired session redirects to the sign-in page.
            if (status is >= 300 and < 400) return Error(401, "Sign in to your account.");
            var bytes = await reply.Content.ReadAsByteArrayAsync(stop);
            if (status is >= 200 and < 300 && reply.Content.Headers.ContentType?.MediaType is { } type && !type.EndsWith("json", StringComparison.OrdinalIgnoreCase)) return new(502, Unavailable);
            return new(status, bytes);
        }
        catch (Exception e) when (e is HttpRequestException or TaskCanceledException or IOException) { return new(503, Unavailable); }
    }

    public async Task<string?> UsernameAsync(string? cookie, CancellationToken stop = default)
    {
        var reply = await SendAsync("GET", PreviewPolicy.Origin + "/api/profile", null, cookie, stop);
        if (reply.Status != 200) return null;
        return SavedSignIn.UsernameIn(reply.Body);
    }

    // Asked by the app itself. Worksheet pages cannot make this request. Null means there was no usable answer.
    public async Task<BusinessAccess?> BusinessAccessAsync(string? cookie, CancellationToken stop = default)
    {
        if (string.IsNullOrEmpty(cookie)) return null;
        try
        {
            using var request = new HttpRequestMessage(HttpMethod.Get, OnlinePolicy.Origin + "/api/enterprise/access");
            request.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("application/json"));
            if (!request.Headers.TryAddWithoutValidation("Cookie", cookie)) return null;
            using var reply = await _http.SendAsync(request, stop);
            if (reply.StatusCode != HttpStatusCode.OK) return null;
            using var json = JsonDocument.Parse(await reply.Content.ReadAsByteArrayAsync(stop)); var a = json.RootElement;
            if (a.ValueKind != JsonValueKind.Object) return null;
            bool Yes(string name) => a.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.True;
            return new(Yes("fieldOperations"), Yes("systemDesigner"), a.TryGetProperty("recordsDeletedOn", out var d) && d.ValueKind == JsonValueKind.String ? d.GetString() : null);
        }
        catch (Exception e) when (e is HttpRequestException or TaskCanceledException or IOException or JsonException) { return null; }
    }

    // No account cookie is sent. Only a JSON list counts as an answer.
    private async Task<PortalReply> PlaceAsync(string url, CancellationToken stop)
    {
        try
        {
            using var limit = CancellationTokenSource.CreateLinkedTokenSource(stop); limit.CancelAfter(TimeSpan.FromSeconds(20));
            using var reply = await _http.GetAsync(url, limit.Token);
            var bytes = reply.IsSuccessStatusCode ? await reply.Content.ReadAsByteArrayAsync(limit.Token) : [];
            if (bytes.Length is < 2 or > 2_000_000) return new(503, Unavailable);
            using var list = JsonDocument.Parse(bytes);
            return list.RootElement.ValueKind == JsonValueKind.Array ? new(200, bytes) : new(503, Unavailable);
        }
        catch (Exception e) when (e is HttpRequestException or TaskCanceledException or IOException or JsonException) { return new(503, Unavailable); }
    }

    // No account cookie is sent. The answer must be the picture or the time list that was asked for, whatever type the service claims.
    private async Task<PortalReply> WeatherAsync(string url, CancellationToken stop)
    {
        try
        {
            using var reply = await _http.GetAsync(url, stop);
            var bytes = reply.IsSuccessStatusCode ? await reply.Content.ReadAsByteArrayAsync(stop) : [];
            if (bytes.Length is < 60 or > 8_000_000) return new(503, Unavailable);
            if (url.Contains("GetCapabilities", StringComparison.Ordinal)) return bytes.AsSpan().IndexOf("<Dimension"u8) >= 0 ? new(200, bytes, "text/xml") : new(503, Unavailable);
            if (bytes.AsSpan().StartsWith(new byte[] { 0x89, 0x50, 0x4E, 0x47 })) return new(200, bytes, "image/png");
            return bytes.AsSpan().StartsWith(new byte[] { 0xFF, 0xD8, 0xFF }) ? new(200, bytes, "image/jpeg") : new(503, Unavailable);
        }
        catch (Exception e) when (e is HttpRequestException or TaskCanceledException or IOException) { return new(503, Unavailable); }
    }

    // The portal's existing sign-in form. The password goes only to the fixed portal address over HTTPS.
    public async Task<SignInReply> SignInAsync(string login, string password, CancellationToken stop = default)
    {
        try
        {
            using var request = new HttpRequestMessage(HttpMethod.Post, OnlinePolicy.Origin + "/login") { Content = new FormUrlEncodedContent(new Dictionary<string, string> { ["username"] = login, ["password"] = password }) };
            using var reply = await _http.SendAsync(request, stop);
            if ((int)reply.StatusCode is < 300 or >= 400 || reply.Headers.Location is not { } to) return new(SignInOutcome.Unavailable);
            var target = new Uri(new Uri(OnlinePolicy.Origin), to);
            if (target.Host != OnlinePolicy.Host) return new(SignInOutcome.Unavailable);
            if (target.AbsolutePath != "/portal.html") return new(SignInOutcome.Rejected);
            var cookies = reply.Headers.TryGetValues("Set-Cookie", out var set) ? set.Select(c => c.Split(';')[0].Trim()).Where(c => c.IndexOf('=') is var at and > 0 && at < c.Length - 1 && !c.Any(ch => char.IsControl(ch) || ch == ',')).ToList() : [];
            if (cookies.Count == 0) return new(SignInOutcome.Unavailable);
            var cookie = string.Join("; ", cookies);
            var profile = await SendAsync("GET", PreviewPolicy.Origin + "/api/profile", null, cookie, stop);
            return profile.Status == 200 && SavedSignIn.UsernameIn(profile.Body) is { } name ? new(SignInOutcome.Ok, cookie, name, Encoding.UTF8.GetString(profile.Body)) : new(SignInOutcome.Unavailable);
        }
        catch (Exception e) when (e is HttpRequestException or TaskCanceledException or IOException or UriFormatException) { return new(SignInOutcome.Unavailable); }
    }
    public void Dispose() => _http.Dispose();
}
