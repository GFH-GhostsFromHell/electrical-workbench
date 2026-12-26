using System.ComponentModel;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Net.Http;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace Workbench.WindowsPreview;

internal sealed record UpdateRelease(Version Version, string Url, long Bytes, string Sha256);
// Reported while a found update downloads.
internal sealed record UpdateProgress(UpdateRelease Release, int Percent);
internal sealed record StagedUpdate(UpdateRelease Release, string File);

/// Finds, downloads and checks the newest published Windows release. Nothing is installed here.
/// GitHub is asked over HTTPS for the release, its exact file name, size and SHA-256; the download must match all of them.
internal sealed class PreviewUpdateClient
{
    // An ARM64 computer must never be offered the x64 package, or the reverse.
    internal static readonly string Architecture = System.Runtime.InteropServices.RuntimeInformation.ProcessArchitecture == System.Runtime.InteropServices.Architecture.Arm64 ? "arm64" : "x64";
    internal const string TagStart = "windows-v";
    internal const int AnswerLimit = 512 * 1024;
    internal const long PackageLimit = 256L * 1024 * 1024;
    internal static readonly TimeSpan CheckInterval = TimeSpan.FromHours(1);
    private static readonly HashSet<string> DownloadHosts = new(StringComparer.OrdinalIgnoreCase) { "release-assets.githubusercontent.com", "objects.githubusercontent.com" };
    private readonly HttpClient http;
    private readonly string repository, publisher;
    private readonly Func<string, string, CancellationToken, Task<bool>> verifyPublisher;
    internal PreviewUpdateClient(HttpClient http, string repository, string publisher, Func<string, string, CancellationToken, Task<bool>> verifyPublisher)
    { this.http = http; this.repository = repository; this.publisher = publisher; this.verifyPublisher = verifyPublisher; }

    internal static HttpClient CreateHttp()
    {
        var http = new HttpClient(new HttpClientHandler { AllowAutoRedirect = false, UseCookies = false, UseDefaultCredentials = false }) { Timeout = Timeout.InfiniteTimeSpan };
        http.DefaultRequestHeaders.UserAgent.ParseAdd("ElectricalWorkbenchWindows"); return http;
    }
    /// Three plain numbers that Windows Installer can compare, or null.
    internal static Version? ParseVersion(string? text) =>
        Version.TryParse(text, out var v) && v.Build >= 0 && v.Revision == -1 && v.Major <= 255 && v.Minor <= 255 && v.Build <= 65535 && v.ToString(3) == text ? v : null;
    internal static string AssetName(Version v) => $"ElectricalWorkbench-{v.ToString(3)}-{Architecture}.msi";

    private async Task<HttpResponseMessage> GetAsync(Uri uri, CancellationToken ct)
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, uri);
        request.Headers.CacheControl = new() { NoCache = true };
        return await http.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, ct).ConfigureAwait(false);
    }
    private static async Task CopyBoundedAsync(Stream source, Stream target, long max, CancellationToken ct, Action<long>? copied = null)
    {
        byte[] buffer = new byte[64 * 1024]; long total = 0;
        for (int n; (n = await source.ReadAsync(buffer.AsMemory(), ct).ConfigureAwait(false)) > 0;)
        {
            if ((total += n) > max) throw new InvalidDataException("Update response exceeds allowed length.");
            await target.WriteAsync(buffer.AsMemory(0, n), ct).ConfigureAwait(false); copied?.Invoke(total);
        }
    }
    private async Task<JsonDocument?> AskAsync(string path, CancellationToken ct)
    {
        using var response = await GetAsync(new Uri($"https://api.github.com/repos/{repository}/{path}"), ct).ConfigureAwait(false);
        if (response.StatusCode == HttpStatusCode.NotFound) return null;
        if (response.StatusCode != HttpStatusCode.OK) throw new HttpRequestException("Update check returned " + (int)response.StatusCode + ".");
        using var source = await response.Content.ReadAsStreamAsync(ct).ConfigureAwait(false); using var sink = new MemoryStream();
        await CopyBoundedAsync(source, sink, AnswerLimit, ct).ConfigureAwait(false);
        return JsonDocument.Parse(sink.ToArray());
    }
    /// Newest release above the installed version that has this computer's installer.
    internal async Task<UpdateRelease?> FindAsync(Version installed, CancellationToken ct)
    {
        using var tags = await AskAsync("git/matching-refs/tags/" + TagStart, ct).ConfigureAwait(false);
        if (tags == null || tags.RootElement.ValueKind != JsonValueKind.Array) return null;
        const string start = "refs/tags/" + TagStart;
        var newer = tags.RootElement.EnumerateArray().Select(t => t.GetProperty("ref").GetString() ?? "").Where(r => r.StartsWith(start, StringComparison.Ordinal))
            .Select(r => ParseVersion(r[start.Length..])).Where(v => v != null && v > installed).OrderDescending().Take(3).ToArray();
        foreach (var version in newer)
        {
            // A tag can exist before its release is published.
            using var release = await AskAsync("releases/tags/" + TagStart + version!.ToString(3), ct).ConfigureAwait(false);
            if (release != null && Read(release.RootElement, version) is { } found) return found;
        }
        return null;
    }
    internal UpdateRelease? Read(JsonElement release, Version version)
    {
        string name = AssetName(version), url = $"https://github.com/{repository}/releases/download/{TagStart}{version.ToString(3)}/{name}";
        if (release.GetProperty("draft").GetBoolean() || release.GetProperty("tag_name").GetString() != TagStart + version.ToString(3)) return null;
        foreach (var asset in release.GetProperty("assets").EnumerateArray())
        {
            if (asset.GetProperty("name").GetString() != name) continue;
            string digest = asset.TryGetProperty("digest", out var d) ? d.GetString() ?? "" : ""; long size = asset.GetProperty("size").GetInt64();
            if (asset.GetProperty("state").GetString() != "uploaded" || asset.GetProperty("browser_download_url").GetString() != url || size is <= 0 or > PackageLimit ||
                !digest.StartsWith("sha256:", StringComparison.Ordinal) || digest.Length != 71 || !digest[7..].All(Uri.IsHexDigit)) throw new InvalidDataException("The published update is incomplete.");
            return new(version, url, size, digest[7..]);
        }
        return null;
    }
    private async Task<HttpResponseMessage> OpenPackageAsync(string url, CancellationToken ct)
    {
        var response = await GetAsync(new Uri(url), ct).ConfigureAwait(false);
        if (response.StatusCode is HttpStatusCode.Found or HttpStatusCode.TemporaryRedirect)
        {
            // GitHub hands release files to its own storage. No other address is followed.
            var next = response.Headers.Location; response.Dispose();
            if (next is not { IsAbsoluteUri: true, Scheme: "https", IsDefaultPort: true } || next.UserInfo.Length != 0 || !DownloadHosts.Contains(next.Host)) throw new InvalidDataException("The update download went to an unexpected address.");
            response = await GetAsync(next, ct).ConfigureAwait(false);
        }
        if (response.StatusCode == HttpStatusCode.OK) return response;
        response.Dispose(); throw new HttpRequestException("Update download failed.");
    }
    /// Returns a downloaded and checked installer, or null when this version is current.
    internal async Task<StagedUpdate?> CheckAndStageAsync(Version installed, string root, CancellationToken cancellation, IProgress<UpdateProgress>? progress = null)
    {
        using var deadline = CancellationTokenSource.CreateLinkedTokenSource(cancellation); deadline.CancelAfter(TimeSpan.FromMinutes(30)); var ct = deadline.Token;
        var release = await FindAsync(installed, ct).ConfigureAwait(false); string? folder = release == null ? null : Path.Combine(root, release.Version.ToString(3));
        CleanUp(root, folder); if (release == null || folder == null) return null;
        var stage = new StagedUpdate(release, Path.Combine(folder, AssetName(release.Version)));
        // Already downloaded earlier: check it again instead of downloading it again.
        if (File.Exists(stage.File)) { if (await VerifyAsync(stage, installed, ct).ConfigureAwait(false)) return stage; File.Delete(stage.File); }
        // The person hears about the update now, not after the download.
        progress?.Report(new(release, 0)); int shown = 0;
        Directory.CreateDirectory(folder); string partial = Path.Combine(folder, "download.partial");
        try
        {
            using (var response = await OpenPackageAsync(release.Url, ct).ConfigureAwait(false))
            {
                if (response.Content.Headers.ContentLength is long length && length != release.Bytes) throw new InvalidDataException("Unexpected update size.");
                using var source = await response.Content.ReadAsStreamAsync(ct).ConfigureAwait(false);
                using var output = new FileStream(partial, FileMode.Create, FileAccess.Write, FileShare.None, 65536, true);
                await CopyBoundedAsync(source, output, release.Bytes, ct, n => { int percent = (int)(n * 100 / release.Bytes); if (percent != shown) progress?.Report(new(release, shown = percent)); }).ConfigureAwait(false);
            }
            File.Move(partial, stage.File);
            if (!await VerifyAsync(stage, installed, ct).ConfigureAwait(false)) throw new CryptographicException("The update did not match the published file.");
            return stage;
        }
        catch { Remove(folder); throw; }
    }
    internal async Task<bool> VerifyAsync(StagedUpdate stage, Version installed, CancellationToken ct)
    {
        if (stage.Release.Version <= installed) return false;
        using (var input = new FileStream(stage.File, FileMode.Open, FileAccess.Read, FileShare.Read, 65536, true))
        {
            if (input.Length != stage.Release.Bytes) return false;
            if (!CryptographicOperations.FixedTimeEquals(await SHA256.HashDataAsync(input, ct).ConfigureAwait(false), Convert.FromHexString(stage.Release.Sha256))) return false;
        }
        return publisher.Length == 0 || await verifyPublisher(stage.File, publisher, ct).ConfigureAwait(false);
    }
    private static void CleanUp(string root, string? keep)
    {
        if (!Directory.Exists(root)) return;
        foreach (var folder in Directory.GetDirectories(root)) if (!string.Equals(folder, keep, StringComparison.OrdinalIgnoreCase)) Remove(folder);
    }
    internal static void Remove(string path) { try { if (Directory.Exists(path)) Directory.Delete(path, true); } catch (IOException) { } catch (UnauthorizedAccessException) { } }
}

/// Runs Windows Installer for a checked update and opens the app again afterwards.
internal static class UpdateInstaller
{
    private static string System32(string file) => Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.System), file);
    // Waits without administrator rights, so the app never reopens as administrator.
    private const string Reopen = "$n=0; while((Get-Process -Id $env:EWB_INSTALLER -ErrorAction SilentlyContinue) -and $n -lt 900){Start-Sleep -Seconds 1; $n++}; Start-Process -FilePath $env:EWB_APP -WorkingDirectory (Split-Path $env:EWB_APP)";

    /// False when the person says no to the Windows permission question. The app then simply stays open.
    internal static bool Start(string msi, string app, string log)
    {
        var info = new ProcessStartInfo(System32("msiexec.exe")) { UseShellExecute = true, Verb = "runas", Arguments = $"/i \"{msi}\" /passive /norestart /L*v \"{log}\"" };
        Process? installer;
        try { installer = Process.Start(info); } catch (Win32Exception e) when (e.NativeErrorCode == 1223) { return false; }
        if (installer == null) throw new InvalidOperationException("Windows Installer did not start.");
        using (installer)
        {
            var wait = new ProcessStartInfo(System32(Path.Combine("WindowsPowerShell", "v1.0", "powershell.exe"))) { UseShellExecute = false, CreateNoWindow = true };
            foreach (var arg in new[] { "-NoProfile", "-NonInteractive", "-EncodedCommand", Convert.ToBase64String(Encoding.Unicode.GetBytes(Reopen)) }) wait.ArgumentList.Add(arg);
            wait.Environment["EWB_INSTALLER"] = installer.Id.ToString(System.Globalization.CultureInfo.InvariantCulture); wait.Environment["EWB_APP"] = app;
            using var helper = Process.Start(wait);
        }
        return true;
    }
}

// Use Windows' Authenticode/SIP validation, including trust status, and match a pinned SHA-256
// digest of the actual signer's DER certificate. Used as soon as a certificate is pinned in UpdateChannel.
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
