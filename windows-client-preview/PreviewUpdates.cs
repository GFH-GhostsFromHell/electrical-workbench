using System.Diagnostics;
using System.IO;
using System.Net;
using System.Net.Http;
using System.Security.Cryptography;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace Workbench.WindowsPreview;

internal sealed record UpdateTrust(string Feed, string PublicKey, string PublisherSha256)
{
    public bool Enabled => !string.IsNullOrWhiteSpace(Feed) && !string.IsNullOrWhiteSpace(PublicKey) && !string.IsNullOrWhiteSpace(PublisherSha256);
}
internal sealed record UpdateEnvelope(string Payload, string Signature);
internal sealed record UpdateManifest(int Schema, string Channel, string Architecture, string Version, string Url, long Bytes, string Sha256, DateTimeOffset ExpiresUtc);
internal sealed record StagedUpdate(UpdateManifest Manifest, string File);

internal sealed class PreviewUpdateClient
{
    // An ARM64 computer must never be offered the x64 package, or the reverse.
    internal static readonly string Architecture = System.Runtime.InteropServices.RuntimeInformation.ProcessArchitecture == System.Runtime.InteropServices.Architecture.Arm64 ? "arm64" : "x64";
    internal const int ManifestLimit = 32 * 1024;
    internal const long PackageLimit = 256L * 1024 * 1024;
    internal static readonly TimeSpan CheckInterval = TimeSpan.FromMinutes(30);
    private static readonly JsonSerializerOptions Json = new() { PropertyNamingPolicy = JsonNamingPolicy.CamelCase, UnmappedMemberHandling = JsonUnmappedMemberHandling.Disallow };
    private readonly UpdateTrust trust;
    private readonly HttpClient http;
    private readonly Func<string, string, CancellationToken, Task<bool>> verifyPublisher;
    internal PreviewUpdateClient(UpdateTrust trust, HttpClient http, Func<string, string, CancellationToken, Task<bool>> verifyPublisher)
    { this.trust = trust; this.http = http; this.verifyPublisher = verifyPublisher; }

    internal static HttpClient CreateHttp() => new(new HttpClientHandler { AllowAutoRedirect = false, UseCookies = false, UseDefaultCredentials = false, AutomaticDecompression = DecompressionMethods.None }) { Timeout = Timeout.InfiniteTimeSpan };
    internal static Version ParseVersion(string? text)
    {
        if (!Version.TryParse(text, out var v) || v.Build < 0 || v.Revision != -1 || v.Major > 255 || v.Minor > 255 || v.Build > 65535 || v.ToString(3) != text)
            throw new InvalidDataException("Invalid MSI version.");
        return v;
    }
    private static bool Hex(string? s) => s is { Length: 64 } && s.All(Uri.IsHexDigit);
    private static Uri Https(string? value)
    {
        if (!Uri.TryCreate(value, UriKind.Absolute, out var uri) || uri.Scheme != Uri.UriSchemeHttps || !uri.IsDefaultPort ||
            uri.UserInfo.Length != 0 || uri.Fragment.Length != 0 || uri.Query.Length != 0)
            throw new InvalidDataException("Update URL must be direct HTTPS without credentials, query or fragment.");
        return uri;
    }
    internal static UpdateManifest VerifyManifest(byte[] envelopeBytes, UpdateTrust trust, DateTimeOffset now)
    {
        if (!trust.Enabled || !Hex(trust.PublisherSha256) || envelopeBytes.Length > ManifestLimit) throw new InvalidDataException("Update trust disabled or invalid.");
        var feed = Https(trust.Feed);
        var envelope = JsonSerializer.Deserialize<UpdateEnvelope>(envelopeBytes, Json) ?? throw new InvalidDataException("Missing envelope.");
        byte[] message = Convert.FromBase64String(envelope.Payload), signature = Convert.FromBase64String(envelope.Signature);
        using var key = RSA.Create();
        var publicKey = Convert.FromBase64String(trust.PublicKey);
        key.ImportSubjectPublicKeyInfo(publicKey, out int consumed);
        if (consumed != publicKey.Length || key.KeySize < 2048 || !key.VerifyData(message, signature, HashAlgorithmName.SHA256, RSASignaturePadding.Pss))
            throw new CryptographicException("Update manifest signature invalid.");
        var manifest = JsonSerializer.Deserialize<UpdateManifest>(message, Json) ?? throw new InvalidDataException("Missing manifest.");
        var package = Https(manifest.Url);
        if (manifest.Schema != 1 || manifest.Channel != "windows-preview" || manifest.Architecture != "win-" + Architecture ||
            !string.Equals(package.Host, feed.Host, StringComparison.OrdinalIgnoreCase) || !package.AbsolutePath.EndsWith(".msi", StringComparison.OrdinalIgnoreCase) ||
            manifest.Bytes <= 0 || manifest.Bytes > PackageLimit || !Hex(manifest.Sha256) || manifest.ExpiresUtc <= now || manifest.ExpiresUtc > now.AddDays(31))
            throw new InvalidDataException("Update manifest constraints failed.");
        _ = ParseVersion(manifest.Version);
        return manifest;
    }
    private async Task<HttpResponseMessage> GetAsync(Uri uri, CancellationToken ct)
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, uri);
        request.Headers.CacheControl = new() { NoCache = true };
        var response = await http.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, ct).ConfigureAwait(false);
        try { response.EnsureSuccessStatusCode(); if (response.Content.Headers.ContentEncoding.Count != 0) throw new InvalidDataException("Encoded update response refused."); return response; }
        catch { response.Dispose(); throw; }
    }
    private static async Task CopyBoundedAsync(Stream source, Stream target, long max, CancellationToken ct)
    {
        byte[] buffer = new byte[64 * 1024]; long total = 0;
        while (true)
        {
            int n = await source.ReadAsync(buffer.AsMemory(), ct).ConfigureAwait(false);
            if (n == 0) break;
            total += n;
            if (total > max) throw new InvalidDataException("Update response exceeds allowed length.");
            await target.WriteAsync(buffer.AsMemory(0, n), ct).ConfigureAwait(false);
        }
    }
    internal async Task<StagedUpdate?> CheckAndStageAsync(Version installed, string stageRoot, CancellationToken cancellation)
    {
        if (!trust.Enabled) return null;
        using var deadline = CancellationTokenSource.CreateLinkedTokenSource(cancellation);
        deadline.CancelAfter(TimeSpan.FromMinutes(4));
        var ct = deadline.Token;
        byte[] envelope;
        using (var feedResponse = await GetAsync(Https(trust.Feed), ct).ConfigureAwait(false))
        {
            if (feedResponse.Content.Headers.ContentLength > ManifestLimit) throw new InvalidDataException("Manifest too large.");
            using var source = await feedResponse.Content.ReadAsStreamAsync(ct).ConfigureAwait(false);
            using var sink = new MemoryStream();
            await CopyBoundedAsync(source, sink, ManifestLimit, ct).ConfigureAwait(false);
            envelope = sink.ToArray();
        }
        var manifest = VerifyManifest(envelope, trust, DateTimeOffset.UtcNow);
        if (ParseVersion(manifest.Version) <= installed) return null;
        string directory = Path.Combine(stageRoot, Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(directory);
        string partial = Path.Combine(directory, "download.partial");
        string installer = Path.Combine(directory, $"ElectricalWorkbench-WindowsPreview-{Architecture}.msi");
        try
        {
            using (var response = await GetAsync(Https(manifest.Url), ct).ConfigureAwait(false))
            {
                if (response.Content.Headers.ContentLength is long length && length != manifest.Bytes) throw new InvalidDataException("Unexpected update size.");
                using var source = await response.Content.ReadAsStreamAsync(ct).ConfigureAwait(false);
                using var output = new FileStream(partial, FileMode.CreateNew, FileAccess.Write, FileShare.None, 65536, true);
                await CopyBoundedAsync(source, output, manifest.Bytes, ct).ConfigureAwait(false);
            }
            File.Move(partial, installer);
            var stage = new StagedUpdate(manifest, installer);
            if (!await VerifyStagedAsync(stage, installed, ct).ConfigureAwait(false)) throw new CryptographicException("Update package verification failed.");
            return stage;
        }
        catch { DeleteStageDirectory(directory); throw; }
    }
    internal async Task<bool> VerifyStagedAsync(StagedUpdate stage, Version installed, CancellationToken ct)
    {
        if (!trust.Enabled || stage.Manifest.ExpiresUtc <= DateTimeOffset.UtcNow || ParseVersion(stage.Manifest.Version) <= installed) return false;
        using var input = new FileStream(stage.File, FileMode.Open, FileAccess.Read, FileShare.Read, 65536, true);
        if (input.Length != stage.Manifest.Bytes) return false;
        var hash = await SHA256.HashDataAsync(input, ct).ConfigureAwait(false);
        if (!CryptographicOperations.FixedTimeEquals(hash, Convert.FromHexString(stage.Manifest.Sha256))) return false;
        // A matching hash is not a substitute for Windows publisher trust.
        return await verifyPublisher(stage.File, trust.PublisherSha256, ct).ConfigureAwait(false);
    }
    internal static void DeleteStage(StagedUpdate stage) => DeleteStageDirectory(Path.GetDirectoryName(stage.File)!);
    private static void DeleteStageDirectory(string path) { try { Directory.Delete(path, true); } catch (IOException) { } catch (UnauthorizedAccessException) { } }
}

// Use Windows' Authenticode/SIP validation, including trust status, and match a pinned SHA-256
// digest of the actual signer's DER certificate. Never run unsigned or merely hash-matching packages.
internal static class WindowsPublisher
{
    internal static async Task<bool> VerifyAsync(string file, string expectedSha256, CancellationToken cancellation)
    {
        if (!OperatingSystem.IsWindows() || expectedSha256.Length != 64) return false;
        var shell = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.System), "WindowsPowerShell", "v1.0", "powershell.exe");
        var info = new ProcessStartInfo(shell) { UseShellExecute = false, CreateNoWindow = true, RedirectStandardOutput = true, RedirectStandardError = true };
        foreach (var arg in new[] { "-NoProfile", "-NonInteractive", "-Command", "$ErrorActionPreference='Stop'; $s=Get-AuthenticodeSignature -LiteralPath $env:EWB_VERIFY_MSI; if($s.Status -ne 'Valid' -or !$s.SignerCertificate){exit 2}; $h=[Security.Cryptography.SHA256]::Create(); try { [Console]::WriteLine([BitConverter]::ToString($h.ComputeHash($s.SignerCertificate.RawData)).Replace('-','')) } finally { $h.Dispose() }" }) info.ArgumentList.Add(arg);
        info.Environment["EWB_VERIFY_MSI"] = Path.GetFullPath(file);
        using var deadline = CancellationTokenSource.CreateLinkedTokenSource(cancellation);
        deadline.CancelAfter(TimeSpan.FromSeconds(45));
        using var p = Process.Start(info);
        if (p == null) return false;
        try
        {
            var output = p.StandardOutput.ReadToEndAsync(deadline.Token);
            var errors = p.StandardError.ReadToEndAsync(deadline.Token);
            await p.WaitForExitAsync(deadline.Token).ConfigureAwait(false);
            var digest = (await output.ConfigureAwait(false)).Trim();
            _ = await errors.ConfigureAwait(false);
            return p.ExitCode == 0 && string.Equals(digest, expectedSha256, StringComparison.OrdinalIgnoreCase);
        }
        catch (OperationCanceledException) { try { if (!p.HasExited) p.Kill(true); } catch { } throw; }
    }
}
