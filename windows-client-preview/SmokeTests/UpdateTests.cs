using System.Net;
using System.Security.Cryptography;
using System.Text.Json;
using Workbench.WindowsPreview;

internal static class UpdateTests
{
    internal static async Task<int> RunAsync(string[] args)
    {
        int count = 0;
        void Require(bool valid, string reason) { count++; if (!valid) throw new Exception(reason); }
        async Task Reject(Func<Task> action, string reason) { bool rejected = false; try { await action(); } catch (Exception e) when (e is InvalidDataException or CryptographicException or HttpRequestException or OperationCanceledException or JsonException or FormatException or ArgumentException) { rejected = true; } Require(rejected, reason); }
        using var key = RSA.Create(2048);
        using var other = RSA.Create(2048);
        var trust = new UpdateTrust("https://updates.example.invalid/preview.json", Convert.ToBase64String(key.ExportSubjectPublicKeyInfo()), new string('A', 64));
        var json = new JsonSerializerOptions { PropertyNamingPolicy = JsonNamingPolicy.CamelCase };
        byte[] fixture = [1, 2, 3, 4, 5];
        string digest = Convert.ToHexString(SHA256.HashData(fixture));
        var now = DateTimeOffset.UtcNow;
        var valid = new UpdateManifest(1, "windows-preview", "win-" + PreviewUpdateClient.Architecture, "0.1.2", "https://updates.example.invalid/preview.msi", fixture.Length, digest, now.AddDays(1));
        byte[] Envelope(UpdateManifest manifest, RSA? signer = null)
        {
            var payload = JsonSerializer.SerializeToUtf8Bytes(manifest, json);
            return JsonSerializer.SerializeToUtf8Bytes(new UpdateEnvelope(Convert.ToBase64String(payload), Convert.ToBase64String((signer ?? key).SignData(payload, HashAlgorithmName.SHA256, RSASignaturePadding.Pss))), json);
        }
        Require(!UpdateChannel.Trust.Enabled, "Unsigned CI must not have live trust configured");
        Require(PreviewUpdateClient.CheckInterval == TimeSpan.FromMinutes(30), "Background interval");
        Require(PreviewUpdateClient.VerifyManifest(Envelope(valid), trust, now) == valid, "Signed manifest round trip");
        await Reject(() => Task.Run(() => PreviewUpdateClient.VerifyManifest(Envelope(valid, other), trust, now)), "Wrong manifest key accepted");
        var signed = JsonSerializer.Deserialize<UpdateEnvelope>(Envelope(valid), json)!;
        byte[] changed = Convert.FromBase64String(signed.Payload); changed[10] ^= 1;
        var tampered = JsonSerializer.SerializeToUtf8Bytes(signed with { Payload = Convert.ToBase64String(changed) }, json);
        await Reject(() => Task.Run(() => PreviewUpdateClient.VerifyManifest(tampered, trust, now)), "Tampered signed bytes accepted");
        foreach (var bad in new[] {
            valid with { Schema = 2 }, valid with { Channel = "production" }, valid with { Architecture = PreviewUpdateClient.Architecture == "arm64" ? "win-x64" : "win-arm64" },
            valid with { Version = "0.1.2.4" }, valid with { Version = "256.1.2" }, valid with { Version = "0.1.65536" },
            valid with { Url = "http://updates.example.invalid/preview.msi" }, valid with { Url = "https://other.example.invalid/preview.msi" },
            valid with { Url = "https://updates.example.invalid:444/preview.msi" }, valid with { Url = "https://alice@updates.example.invalid/preview.msi" },
            valid with { Url = "https://updates.example.invalid/preview.msi?key=x" }, valid with { Url = "https://updates.example.invalid/preview.exe" },
            valid with { Bytes = PreviewUpdateClient.PackageLimit + 1 }, valid with { Bytes = 0 }, valid with { Sha256 = "bad" },
            valid with { ExpiresUtc = now.AddSeconds(-1) }, valid with { ExpiresUtc = now.AddDays(32) }
        }) await Reject(() => Task.Run(() => PreviewUpdateClient.VerifyManifest(Envelope(bad), trust, now)), "Malformed manifest accepted: " + bad);
        await Reject(() => Task.Run(() => PreviewUpdateClient.VerifyManifest(new byte[PreviewUpdateClient.ManifestLimit + 1], trust, now)), "Oversized manifest accepted");

        var root = Path.Combine(Path.GetTempPath(), "EwbUpdateTests", Guid.NewGuid().ToString("N"));
        int signatures = 0;
        Task<bool> Trusted(string path, string pin, CancellationToken _) { signatures++; return Task.FromResult(pin == trust.PublisherSha256 && Path.GetExtension(path) == ".msi"); }
        Task<bool> Untrusted(string path, string pin, CancellationToken _) => Task.FromResult(false);
        HttpClient Client(UpdateManifest m, byte[] bytes, HttpStatusCode code = HttpStatusCode.OK) => new(new FakeHandler(uri => uri.AbsolutePath.EndsWith(".json") ? new HttpResponseMessage(HttpStatusCode.OK) { Content = new ByteArrayContent(Envelope(m)) } : new HttpResponseMessage(code) { Content = new ByteArrayContent(bytes) }));
        try
        {
            var installed = new Version(0, 1, 1);
            using var disabledHttp = new HttpClient(new FakeHandler(_ => throw new Exception("Disabled network touched")));
            Require(await new PreviewUpdateClient(new("", "", ""), disabledHttp, Untrusted).CheckAndStageAsync(installed, root, default) == null, "Disabled feed made request");
            using var http = Client(valid, fixture);
            var client = new PreviewUpdateClient(trust, http, Trusted);
            var staged = await client.CheckAndStageAsync(installed, root, default);
            Require(staged != null && File.ReadAllBytes(staged.File).SequenceEqual(fixture), "Verified bytes not staged");
            Require(signatures == 1, "Publisher verification skipped");
            Require(await client.VerifyStagedAsync(staged!, installed, default), "Re-verification failed");
            File.WriteAllBytes(staged!.File, [1, 2, 3, 4, 0]);
            Require(!await client.VerifyStagedAsync(staged, installed, default), "Tampered cached installer accepted");
            PreviewUpdateClient.DeleteStage(staged);
            Require(!File.Exists(staged.File), "Stage cleanup failed");
            foreach (string version in new[] { "0.1.1", "0.1.0" })
            {
                using var oldHttp = new HttpClient(new FakeHandler(uri => uri.AbsolutePath.EndsWith(".json") ? new HttpResponseMessage(HttpStatusCode.OK) { Content = new ByteArrayContent(Envelope(valid with { Version = version })) } : throw new Exception("Old package fetched")));
                Require(await new PreviewUpdateClient(trust, oldHttp, Trusted).CheckAndStageAsync(installed, root, default) == null, "Same or older version accepted");
            }
            using var corrupt = Client(valid, [1, 2, 3, 4, 0]);
            await Reject(() => new PreviewUpdateClient(trust, corrupt, Trusted).CheckAndStageAsync(installed, root, default), "Corrupt package staged");
            using var wrongSize = Client(valid, [1, 2]);
            await Reject(() => new PreviewUpdateClient(trust, wrongSize, Trusted).CheckAndStageAsync(installed, root, default), "Wrong-size package accepted");
            using var unsigned = Client(valid, fixture);
            await Reject(() => new PreviewUpdateClient(trust, unsigned, Untrusted).CheckAndStageAsync(installed, root, default), "Unsigned or wrong-publisher package accepted");
            using var redirect = Client(valid, fixture, HttpStatusCode.Redirect);
            await Reject(() => new PreviewUpdateClient(trust, redirect, Trusted).CheckAndStageAsync(installed, root, default), "Redirect accepted");
            Require(!Directory.Exists(root) || !Directory.EnumerateFileSystemEntries(root).Any(), "Rejected downloads left cache files");
            using var cancelled = new CancellationTokenSource(); cancelled.Cancel();
            using var cancelledHttp = Client(valid, fixture);
            await Reject(() => new PreviewUpdateClient(trust, cancelledHttp, Trusted).CheckAndStageAsync(installed, root, cancelled.Token), "Cancellation ignored");
        }
        finally { if (Directory.Exists(root)) Directory.Delete(root, true); }
        if (args.Length == 2 && args[0] == "--reject-unsigned-msi")
        {
            Require(File.Exists(args[1]), "Real unsigned MSI test file missing");
            Require(!await WindowsPublisher.VerifyAsync(args[1], trust.PublisherSha256, default), "Real unsigned MSI accepted by Windows trust gate");
        }
        Console.WriteLine($"{count} updater assertions passed (ephemeral test manifest keys, fake transport, no real feed or signing key).");
        return count;
    }
    private sealed class FakeHandler(Func<Uri, HttpResponseMessage> respond) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        { cancellationToken.ThrowIfCancellationRequested(); return Task.FromResult(respond(request.RequestUri!)); }
    }
}
