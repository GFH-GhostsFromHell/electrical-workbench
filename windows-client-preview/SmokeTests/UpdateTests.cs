using System.Net;
using System.Security.Cryptography;
using System.Text.Json;
using Workbench.WindowsPreview;

internal static class UpdateTests
{
    internal static async Task<int> RunAsync(string[] args)
    {
        // Used by installer/test-update.ps1 with real files; the checks below never touch the network.
        if (args is ["--live-feed", var folder])
        {
            using var live = PreviewUpdateClient.CreateHttp(); var got = await new PreviewUpdateClient(live, UpdateChannel.Repository, "", (_, _, _) => Task.FromResult(false)).CheckAndStageAsync(new Version(0, 8, 2), folder, default);
            if (got == null || got.Release.Version < new Version(0, 8, 3)) throw new Exception("The published release was not found."); Console.WriteLine("Downloaded and checked published version " + got.Release.Version); return 0;
        }
        if (args is ["--install", var msi, var app, var log]) { if (!UpdateInstaller.Start(msi, app, log)) throw new Exception("Installer refused."); return 0; }

        int count = 0; const string repo = "owner/app"; string arch = PreviewUpdateClient.Architecture;
        void Require(bool valid, string reason) { count++; if (!valid) throw new Exception(reason); }
        async Task Reject(Func<Task> action, string reason) { bool rejected = false; try { await action(); } catch (Exception e) when (e is InvalidDataException or CryptographicException or HttpRequestException or OperationCanceledException or JsonException or KeyNotFoundException) { rejected = true; } Require(rejected, reason); }
        byte[] fixture = [1, 2, 3, 4, 5]; string digest = Convert.ToHexString(SHA256.HashData(fixture)).ToLowerInvariant(); var installed = new Version(0, 8, 4);
        string Name(string v) => $"ElectricalWorkbench-{v}-{arch}.msi";
        string Url(string v) => $"https://github.com/{repo}/releases/download/windows-v{v}/{Name(v)}";
        string Release(string v, string? name = null, string? url = null, long? size = null, string? sum = null, string state = "uploaded", bool draft = false, string? tag = null) => JsonSerializer.Serialize(new { draft, prerelease = true, tag_name = tag ?? "windows-v" + v, assets = new object[] { new { name = "SHA256SUMS.txt", state = "uploaded", size = 5, digest = "sha256:" + digest, browser_download_url = "x" }, new { name = name ?? Name(v), state, size = size ?? fixture.Length, digest = sum ?? "sha256:" + digest, browser_download_url = url ?? Url(v) } } });
        const string storage = "https://release-assets.githubusercontent.com/file?sig=1";
        var asked = new List<string>();
        PreviewUpdateClient Client(string[] tags, Func<string, string?> release, byte[]? file = null, string location = storage, string pin = "", bool trusted = false)
        {
            HttpResponseMessage Answer(Uri uri)
            {
                asked.Add(uri.ToString()); string path = uri.AbsolutePath, start = "/repos/" + repo + "/";
                if (uri.Host == "api.github.com" && path == start + "git/matching-refs/tags/windows-v") return Text(JsonSerializer.Serialize(tags.Select(t => new { @ref = "refs/tags/" + t })));
                if (uri.Host == "api.github.com" && path.StartsWith(start + "releases/tags/windows-v")) return release(path.Split("windows-v")[1]) is { } body ? Text(body) : new(HttpStatusCode.NotFound);
                if (uri.Host == "github.com") { var r = new HttpResponseMessage(HttpStatusCode.Found); r.Headers.Location = new Uri(location, UriKind.RelativeOrAbsolute); return r; }
                if (uri.ToString() == storage) return new(HttpStatusCode.OK) { Content = new ByteArrayContent(file ?? fixture) };
                throw new Exception("Unexpected address " + uri);
            }
            return new(new HttpClient(new FakeHandler(Answer)), repo, pin, (path, wanted, _) => Task.FromResult(trusted && wanted == pin && File.Exists(path)));
        }
        static HttpResponseMessage Text(string s) => new(HttpStatusCode.OK) { Content = new StringContent(s) };

        foreach (var bad in new[] { "0.1.2.4", "256.1.2", "0.1.65536", "0.8", "", "v0.8.5", "0.8.05", "0.8.5-beta" }) Require(PreviewUpdateClient.ParseVersion(bad) == null, "Version accepted: " + bad);
        Require(UpdateChannel.Repository == "GFH-GhostsFromHell/electrical-workbench" && UpdateChannel.PublisherCertificateSha256.Length is 0 or 64, "Update source");
        const string program = @"C:\Program Files\GFH Electrical Workbench Windows Preview\ElectricalWorkbench.WindowsPreview.exe", cached = @"C:\Windows\Installer\{11111111-2222-3333-4444-555555555555}\Workbench.exe", name = "Electrical Workbench Windows Preview", about = "Electrical Workbench for Windows (C# preview)";
        bool Pin(string file, string target, string icon, string text) => TaskbarShortcut.NeedsRepair(file, new(target, icon, text), program);
        Require(Pin(name, cached, cached, about) && Pin(name, program, cached, "") && Pin("Renamed", cached, cached, about) && Pin("Renamed", program.ToUpperInvariant(), cached.ToLowerInvariant(), ""), "White taskbar pin not recognized");
        Require(!Pin(name, program, program, about) && !Pin(name, program, "", "") && !Pin(name, program, @"D:\my-icon.ico", "") && !Pin("Other", cached, cached, "") && !Pin("Other", @"C:\Other\Workbench.exe", @"C:\Other\Workbench.exe", "") && !Pin("MySQL Workbench", @"C:\MySQL\MySQLWorkbench.exe", "", ""), "Another shortcut would be changed");
        var root = Path.Combine(Path.GetTempPath(), "EwbUpdateTests", Guid.NewGuid().ToString("N"));
        try
        {
            Require(await Client(["windows-v0.8.4", "windows-v0.8.3", "windows-vNext", "windows-v0.8.4.1"], _ => throw new Exception("Release fetched")).CheckAndStageAsync(installed, root, default) == null, "Same or older version offered");
            var steps = new Steps(); var client = Client(["windows-v0.8.9", "windows-v0.8.10", "windows-v0.8.5"], v => Release(v)); var staged = await client.CheckAndStageAsync(installed, root, default, steps);
            Require(steps.Seen.Count >= 2 && steps.Seen[0] is { Percent: 0 } && steps.Seen[^1].Percent == 100 && steps.Seen.All(x => x.Release.Version == new Version(0, 8, 10)), "Update not announced before its download");
            Require(staged!.Release.Version == new Version(0, 8, 10) && File.ReadAllBytes(staged.File).SequenceEqual(fixture) && Path.GetFileName(staged.File) == Name("0.8.10"), "Newest version not staged");
            asked.Clear(); steps.Seen.Clear(); var again = await client.CheckAndStageAsync(installed, root, default, steps); Require(steps.Seen.Count == 0, "Finished download announced as downloading"); Require(again!.File == staged.File && !asked.Any(a => a.Contains("/download/")), "Downloaded twice");
            File.WriteAllBytes(staged.File, [1, 2, 3, 4, 0]); Require(!await client.VerifyAsync(staged, installed, default), "Changed installer accepted");
            asked.Clear(); Require(File.ReadAllBytes((await client.CheckAndStageAsync(installed, root, default))!.File).SequenceEqual(fixture) && asked.Any(a => a.Contains("/download/")), "Changed installer not replaced");
            Require(!await client.VerifyAsync(staged, new Version(0, 8, 10), default), "Installed version accepted as an update");
            Require((await Client(["windows-v0.8.6", "windows-v0.8.5"], v => v == "0.8.5" ? Release(v) : null).CheckAndStageAsync(installed, root, default))!.Release.Version == new Version(0, 8, 5) && Directory.GetDirectories(root).Length == 1, "Unpublished tag or old download handling");
            Require(await Client(["windows-v0.8.5"], v => Release(v, name: "ElectricalWorkbench-0.8.5-" + (arch == "arm64" ? "x64" : "arm64") + ".msi")).CheckAndStageAsync(installed, root, default) == null, "Wrong processor offered");
            Require(await Client(["windows-v0.8.5"], v => Release(v, draft: true)).CheckAndStageAsync(installed, root, default) == null && await Client(["windows-v0.8.5"], v => Release(v, tag: "windows-v0.8.3")).CheckAndStageAsync(installed, root, default) == null, "Draft or mismatched release offered");
            foreach (var (why, body) in new[] { ("address", Release("0.8.5", url: "https://github.com/other/app/x.msi")), ("size", Release("0.8.5", size: PreviewUpdateClient.PackageLimit + 1)), ("empty", Release("0.8.5", size: 0)), ("digest", Release("0.8.5", sum: "sha256:bad")), ("no digest", Release("0.8.5", sum: "")), ("state", Release("0.8.5", state: "starter")), ("shape", "{}"), ("json", "x") })
                await Reject(() => Client(["windows-v0.8.5"], _ => body).CheckAndStageAsync(installed, root, default), "Bad release accepted: " + why);
            foreach (var file in new byte[][] { [1, 2, 3, 4, 0], [1, 2], [1, 2, 3, 4, 5, 6] }) await Reject(() => Client(["windows-v0.8.5"], v => Release(v), file).CheckAndStageAsync(installed, root, default), "Wrong file accepted");
            var broken = new Steps(); await Reject(() => Client(["windows-v0.8.5"], v => Release(v), [1, 2]).CheckAndStageAsync(installed, root, default, broken), "Short file accepted"); Require(broken.Seen[0].Release.Version == new Version(0, 8, 5), "A failed download hid the update");
            foreach (var place in new[] { "https://example.com/a.msi", "http://release-assets.githubusercontent.com/a", "https://release-assets.githubusercontent.com:444/a", "https://a@release-assets.githubusercontent.com/a", "/a" }) await Reject(() => Client(["windows-v0.8.5"], v => Release(v), location: place).CheckAndStageAsync(installed, root, default), "Redirect followed to " + place);
            var pinned = new string('A', 64); await Reject(() => Client(["windows-v0.8.5"], v => Release(v), pin: pinned).CheckAndStageAsync(installed, root, default), "Unsigned file accepted after a certificate is pinned");
            Require(await Client(["windows-v0.8.5"], v => Release(v), pin: pinned, trusted: true).CheckAndStageAsync(installed, root, default) != null, "Signed file refused");
            using var stop = new CancellationTokenSource(); stop.Cancel(); await Reject(() => client.CheckAndStageAsync(installed, root, stop.Token), "Cancellation ignored");
        }
        finally { if (Directory.Exists(root)) Directory.Delete(root, true); }
        if (args.Length == 2 && args[0] == "--reject-unsigned-msi")
        {
            Require(File.Exists(args[1]), "Real unsigned MSI test file missing");
            Require(!await WindowsPublisher.VerifyAsync(args[1], new string('A', 64), default), "Real unsigned MSI accepted by the Windows signature check");
        }
        Console.WriteLine($"{count} updater checks passed (no network).");
        return count;
    }
    private sealed class Steps : IProgress<UpdateProgress> { internal readonly List<UpdateProgress> Seen = []; public void Report(UpdateProgress value) => Seen.Add(value); }
    private sealed class FakeHandler(Func<Uri, HttpResponseMessage> respond) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        { cancellationToken.ThrowIfCancellationRequested(); return Task.FromResult(respond(request.RequestUri!)); }
    }
}
