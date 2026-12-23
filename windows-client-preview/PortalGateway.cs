using System.IO;
using System.Net;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;

namespace Workbench.WindowsPreview;

public sealed record PortalReply(int Status, byte[] Body);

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
        try { using var json = JsonDocument.Parse(reply.Body); return json.RootElement.TryGetProperty("username", out var n) && n.ValueKind == JsonValueKind.String && n.GetString() is { Length: > 0 and <= 255 } name ? name : null; }
        catch (JsonException) { return null; }
    }
    public void Dispose() => _http.Dispose();
}
