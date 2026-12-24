using System.Net;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Workbench.WindowsPreview;

// Runs the app's real sign-in, calculator and sync code against the real portal code on this machine:
//   dotnet run -- --portal http://127.0.0.1:18080
// EWB_QA_USER, EWB_QA_PASSWORD, EWB_QA_OTHER and EWB_QA_OTHER_PASSWORD name two disposable accounts. Never the live site.
static class PortalTests
{
    sealed class Local(Uri portal) : DelegatingHandler(new HttpClientHandler { AllowAutoRedirect = false, UseCookies = false, UseProxy = false })
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken stop)
        {
            if (request.RequestUri!.Host != OnlinePolicy.Host) throw new HttpRequestException("Only the local portal may be contacted");
            // The hosting service forwards requests in this form, so the portal builds the same addresses and cookies as online.
            request.Headers.Host = OnlinePolicy.Host; request.Headers.TryAddWithoutValidation("X-Forwarded-Proto", "https"); request.Headers.TryAddWithoutValidation("X-Forwarded-Port", "443");
            request.RequestUri = new Uri(portal, request.RequestUri.PathAndQuery); return base.SendAsync(request, stop);
        }
    }
    public static async Task RunAsync(string address)
    {
        var portal = new Uri(address); if (!portal.IsLoopback) throw new Exception("This test only runs against a portal on this computer.");
        int count = 0; var problems = new List<string>();
        void Check(bool ok, string what) { count++; if (!ok) { problems.Add(what); Console.WriteLine("FAILED " + what); } }
        static string Env(string n) => Environment.GetEnvironmentVariable(n) ?? throw new Exception(n + " is not set");
        static string Text(PortalReply r) { var s = Encoding.UTF8.GetString(r.Body); return s.Length > 160 ? s[..160] : s; }
        string user = Env("EWB_QA_USER"), password = Env("EWB_QA_PASSWORD"); const string L = PreviewPolicy.Origin;
        using var gateway = new PortalGateway(new Local(portal)); using var pages = new HttpClient(new Local(portal));

        Check((await gateway.SignInAsync(user, password + "x")).Outcome == SignInOutcome.Rejected, "wrong password is rejected");
        Check((await gateway.SignInAsync("nobody-here", password)).Outcome == SignInOutcome.Rejected, "unknown account is rejected");
        var signed = await gateway.SignInAsync(user, password);
        if (signed.Outcome != SignInOutcome.Ok) throw new Exception("Sign-in to the real portal failed: " + signed.Outcome);
        Check(signed.Username == user && SavedSignIn.UsernameIn(Encoding.UTF8.GetBytes(signed.Profile!)) == user, "profile names the account");
        Check((await gateway.SignInAsync(user.ToUpperInvariant(), password)).Username == user, "username in capitals gives the same account name");
        var cookie = signed.Cookie!;

        // Every request the calculator pages send, exactly as recorded from the pages.
        using var recorded = JsonDocument.Parse(File.ReadAllText(Find("SmokeTests/calculator-requests.json")));
        foreach (var x in recorded.RootElement.EnumerateArray())
        {
            string method = x.GetProperty("method").GetString()!, path = x.GetProperty("path").GetString()!; var body = Encoding.UTF8.GetBytes(x.GetProperty("body").GetString() ?? "");
            var reply = await gateway.SendAsync(method, L + path, body, cookie); Console.WriteLine("RESPONSE " + path + "\t" + x.GetProperty("body").GetString() + "\t" + Encoding.UTF8.GetString(reply.Body)); Check(reply.Status == 200 && reply.Body.Length > 2, $"{path} answered {reply.Status} {Text(reply)}");
        }
        Check((await gateway.SendAsync("POST", L + "/api/calculators/motor", "{}"u8.ToArray(), "JSESSIONID=ended")).Status == 401, "an ended session asks for sign-in");

        // Records: save, read back, conflict on an old revision, delete, and separation between accounts.
        var second = await gateway.SignInAsync(Env("EWB_QA_OTHER"), Env("EWB_QA_OTHER_PASSWORD")); Check(second.Outcome == SignInOutcome.Ok, "second account signs in");
        var buckets = Regex.Match(File.ReadAllText(Find("Pages/job-records.html")), "<select id=\"bucket\".*?</select>", RegexOptions.Singleline).Value;
        var names = Regex.Matches(buckets, "<option>([A-Za-z]+)</option>").Select(m => m.Groups[1].Value).Where(b => b != "calculationRecords").ToList(); Check(names.Count >= 15, "record types found");
        async Task<JsonElement> Post(string bucket, int revision, bool deleted, string value)
        {
            var json = JsonSerializer.SerializeToUtf8Bytes(new { records = new[] { new { id = "qa-1", revision, deleted, data = new { id = "qa-1", note = value } } } });
            var reply = await gateway.SendAsync("POST", L + "/api/sync/" + bucket + "/batch", json, cookie); if (reply.Status != 200) { Check(false, $"sync {bucket} answered {reply.Status} {Text(reply)}"); return default; }
            using var doc = JsonDocument.Parse(reply.Body); return doc.RootElement.Clone();
        }
        static int Size(JsonElement e, string name) => e.ValueKind == JsonValueKind.Object ? e.GetProperty(name).GetArrayLength() : -1;
        foreach (var bucket in names)
        {
            Check(Size(await Post(bucket, 0, false, "Ω é 14 AWG"), "accepted") == 1, "save " + bucket);
            var mine = await gateway.SendAsync("GET", L + "/api/sync/" + bucket, null, cookie); using (var doc = JsonDocument.Parse(mine.Body)) Check(mine.Status == 200 && doc.RootElement.GetArrayLength() == 1 && doc.RootElement[0].GetProperty("data").GetProperty("note").GetString() == "Ω é 14 AWG", "read back " + bucket);
            var other = await gateway.SendAsync("GET", L + "/api/sync/" + bucket, null, second.Cookie); using (var doc = JsonDocument.Parse(other.Body)) Check(other.Status == 200 && doc.RootElement.GetArrayLength() == 0, "other account sees nothing in " + bucket);
        }
        Check(Size(await Post("hours", 1, false, "second"), "accepted") == 1 && Size(await Post("hours", 1, false, "stale"), "conflicts") == 1 && Size(await Post("hours", 2, true, ""), "accepted") == 1, "revisions, conflict and delete");

        // The online pages must exist. A plan can still refuse one: with 403. The route planner answers 404 while its server switch is off, which is the default.
        foreach (var tool in PreviewPolicy.OnlineTools)
        {
            using var request = new HttpRequestMessage(HttpMethod.Get, OnlinePolicy.Origin + "/" + tool.Route); request.Headers.TryAddWithoutValidation("Cookie", cookie); request.Headers.Accept.ParseAdd("text/html"); using var reply = await pages.SendAsync(request);
            Console.WriteLine($"{tool.Route} {(int)reply.StatusCode} {reply.Headers.Location}"); Check(reply.StatusCode is HttpStatusCode.OK or HttpStatusCode.Forbidden || reply.StatusCode == HttpStatusCode.NotFound && tool.Id == "installation-route-planner" || (int)reply.StatusCode is 302 or 303 && reply.Headers.Location?.ToString() is { } to && !to.EndsWith(OnlinePolicy.Host + "/"), "online page " + tool.Route + " answered " + (int)reply.StatusCode);
        }
        using (var request = new HttpRequestMessage(HttpMethod.Get, OnlinePolicy.Origin + "/portal.html")) { request.Headers.TryAddWithoutValidation("Cookie", "JSESSIONID=ended"); request.Headers.Accept.ParseAdd("text/html"); using var reply = await pages.SendAsync(request); Check((int)reply.StatusCode == 302 && OnlinePolicy.IsSignInPage(new Uri(new Uri(OnlinePolicy.Origin), reply.Headers.Location!).ToString()), "an ended session goes to the sign-in page"); }
        if (problems.Count > 0) { foreach (var p in problems) Console.WriteLine("::error::" + p); throw new Exception(problems.Count + " of " + count + " real portal checks failed"); }
        Console.WriteLine($"{count} checks passed against the real portal code ({names.Count} record types).");
    }
    static string Find(string relative) { for (var d = new DirectoryInfo(Directory.GetCurrentDirectory()); d != null; d = d.Parent) foreach (var root in new[] { d.FullName, Path.Combine(d.FullName, "windows-client-preview") }) if (File.Exists(Path.Combine(root, relative))) return Path.Combine(root, relative); throw new FileNotFoundException(relative); }
}
