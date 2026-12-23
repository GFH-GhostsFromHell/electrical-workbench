using System.Net;
using System.Text;
using Workbench.WindowsPreview;

// Fake transport only. No portal, account or network is used.
static class OnlineTests
{
    const string L = PreviewPolicy.Origin, P = OnlinePolicy.Origin;
    public static void Run(Action<bool, string> require)
    {
        foreach (var u in new[] { P + "/", P + "/portal.html", P + "/news.html?x=1#a", "https://accounts.google.com/o/oauth2/auth", "https://auth.openai.com/authorize" }) require(OnlinePolicy.PageAllowed(u), "Online page refused: " + u);
        foreach (var u in new[] { "http://" + OnlinePolicy.Host + "/", P + ":8443/", "https://user@" + OnlinePolicy.Host + "/", "https://" + OnlinePolicy.Host + ".evil.example/", "https://evil.example/", "https://google.com/", "file:///C:/a.html", "javascript:alert(1)", "data:text/html,x", "about:blank", "", null }) require(!OnlinePolicy.PageAllowed(u), "Online page allowed: " + u);
        require(OnlinePolicy.ExternalAllowed("https://esasafe.com/a.pdf") && !OnlinePolicy.ExternalAllowed("http://esasafe.com/") && !OnlinePolicy.ExternalAllowed("ms-settings:x") && !OnlinePolicy.ExternalAllowed("file:///C:/Windows/System32/calc.exe"), "External links must be https");
        require(OnlinePolicy.IsSignInPage(P + "/?error=1") && !OnlinePolicy.IsSignInPage(P + "/portal.html") && !OnlinePolicy.IsSignInPage("https://evil.example/") && OnlinePolicy.IsPublicPage(P + "/account.html") && !OnlinePolicy.IsPublicPage(P + "/news.html"), "Sign-in page detection");
        require(OnlinePolicy.AfterSignIn(P + "/portal.html", "/engineering-power.html") == "/engineering-power.html" && OnlinePolicy.AfterSignIn(P + "/portal.html", null) is null && OnlinePolicy.AfterSignIn(P + "/portal.html", "/portal.html") is null && OnlinePolicy.AfterSignIn(P + "/", "/news.html") is null && OnlinePolicy.AfterSignIn("https://evil.example/portal.html", "/news.html") is null, "Return after sign-in");
        require(OnlinePolicy.OnlinePathFor(L + "/calculators.html?section=s12&tab=4") == "/calculators.html?section=s12&tab=4" && OnlinePolicy.OnlinePathFor(L + "/account-records.html") == "/account-records.html", "Unpackaged portal page");
        foreach (var u in new[] { L + "/", L + "/box-fill.html", L + "/study-centre.html?x=1", L + "/../portal.html", L + "/a/b.html", L + "/Portal.html", L + "/%70ortal.html", L + "//evil.example/a.html", L + "/api/profile", P + "/portal.html", L + "/x.html?a= b" }) require(OnlinePolicy.OnlinePathFor(u) is null, "Bad online path: " + u);
        foreach (var (m, u, k) in new[] {
            ("GET", "/api/profile", OnlinePolicy.Api.Profile), ("GET", "/api/public/news/electrical", OnlinePolicy.Api.Public), ("GET", "/api/public/build-info", OnlinePolicy.Api.Public),
            ("POST", "/api/calculators/motor", OnlinePolicy.Api.Calculator), ("POST", "/api/calculators/service/school", OnlinePolicy.Api.Calculator),
            ("GET", "/api/sync/projects", OnlinePolicy.Api.Sync), ("POST", "/api/sync/calculationRecords/batch", OnlinePolicy.Api.Sync) }) require(OnlinePolicy.Classify(m, L + u) == k, "API route: " + u);
        foreach (var (m, u) in new[] { ("PUT", "/api/profile"), ("POST", "/api/profile"), ("PUT", "/api/profile/password"), ("POST", "/api/profile/checkout/TIER_4"), ("GET", "/api/admin/users"), ("GET", "/api/enterprise"), ("POST", "/api/public/news/electrical"), ("POST", "/api/public/register/start"),
            ("DELETE", "/api/sync/projects"), ("POST", "/api/sync/projects"), ("GET", "/api/sync/projects/batch"), ("POST", "/api/sync/projects/batch/x"), ("GET", "/api/sync/"), ("GET", "/api/sync/../admin/users"), ("GET", "/api/sync/projects?x=1"), ("GET", "/api/sync/%70rojects"), ("POST", "/api/calculators/"), ("POST", "/api/calculators/../profile"), ("POST", "/api/calculators/a/b/c"), ("GET", "/api/profile#x"), ("get", "/api/profile") })
            require(OnlinePolicy.Classify(m, L + u) == OnlinePolicy.Api.Refused, "API route allowed: " + m + " " + u);
        require(OnlinePolicy.Classify("GET", P + "/api/profile") == OnlinePolicy.Api.Refused && OnlinePolicy.Classify("GET", null) == OnlinePolicy.Api.Refused, "API origin");
        require(OnlinePolicy.SyncAllowed("Bryn", "bryn") && !OnlinePolicy.SyncAllowed("bryn", null) && !OnlinePolicy.SyncAllowed(null, "bryn") && !OnlinePolicy.SyncAllowed("other", "bryn") && !OnlinePolicy.SyncAllowed("", ""), "Records may only sync with the linked account");
        foreach (var (a, b) in new[] { ("quote.csv", "quote.csv"), ("..\\..\\a.pdf", "a.pdf"), ("C:\\x\\plan:1?.PDF", "plan-1-.PDF"), ("run.exe", null), ("a.pdf.exe", null), ("a.html.lnk", null), (".csv", null), ("", null), ("a.csv. ", "a.csv"), ("a.js", null) }) require(OnlinePolicy.SafeFileName(a) == b, "File name: " + a + " -> " + OnlinePolicy.SafeFileName(a));
        require(OnlinePolicy.SafeFileName(new string('a', 300) + ".csv") is { Length: 120 } n && n.EndsWith(".csv"), "Long file name");
    }
    sealed class Fake(Func<HttpRequestMessage, string?, HttpResponseMessage> reply) : HttpMessageHandler
    {
        public int Calls;
        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage r, CancellationToken c) { Calls++; return reply(r, r.Content == null ? null : await r.Content.ReadAsStringAsync(c)); }
    }
    static HttpResponseMessage Json(string body, HttpStatusCode code = HttpStatusCode.OK, string type = "application/json") => new(code) { Content = new StringContent(body, Encoding.UTF8, type) };
    public static async Task RunGatewayAsync(Action<bool, string> require)
    {
        HttpRequestMessage? seen = null; string? sent = null;
        var ok = new Fake((r, b) => { seen = r; sent = b; return Json("{\"username\":\"bryn\"}"); });
        using (var g = new PortalGateway(ok))
        {
            require(await g.UsernameAsync("JSESSIONID=abc") == "bryn" && seen!.RequestUri!.AbsoluteUri == P + "/api/profile" && seen.Headers.GetValues("Cookie").Single() == "JSESSIONID=abc", "Profile request");
            var reply = await g.SendAsync("POST", L + "/api/sync/projects/batch", Encoding.UTF8.GetBytes("{\"records\":[]}"), "JSESSIONID=abc");
            require(reply.Status == 200 && sent == "{\"records\":[]}" && seen!.Content!.Headers.ContentType!.MediaType == "application/json", "Sync body forwarded");
            await g.SendAsync("GET", L + "/api/public/news/electrical", null, "JSESSIONID=abc");
            require(!seen!.Headers.Contains("Cookie"), "Session cookie sent to a public service");
            int before = ok.Calls;
            require((await g.SendAsync("GET", L + "/api/profile", null, null)).Status == 401 && (await g.SendAsync("GET", L + "/api/admin/users", null, "JSESSIONID=abc")).Status == 403 && (await g.SendAsync("POST", L + "/api/sync/projects/batch", new byte[OnlinePolicy.MaxRequestBytes + 1], "JSESSIONID=abc")).Status == 413 && ok.Calls == before, "Refused before any network use");
        }
        using (var g = new PortalGateway(new Fake((_, _) => new HttpResponseMessage(HttpStatusCode.Found)))) require((await g.SendAsync("GET", L + "/api/sync/projects", null, "x=1")).Status == 401 && await g.UsernameAsync("x=1") is null, "Expired session");
        using (var g = new PortalGateway(new Fake((_, _) => Json("<html>", type: "text/html")))) require((await g.SendAsync("GET", L + "/api/sync/projects", null, "x=1")).Status == 502, "HTML accepted as data");
        using (var g = new PortalGateway(new Fake((_, _) => throw new HttpRequestException("offline")))) require((await g.SendAsync("GET", L + "/api/public/build-info", null, null)).Status == 503, "Offline");
        using (var g = new PortalGateway(new Fake((_, _) => Json("not json")))) require(await g.UsernameAsync("x=1") is null, "Bad profile");
        using (var g = new PortalGateway(new Fake((_, _) => Json("{\"message\":\"Tier\"}", HttpStatusCode.Forbidden)))) { var r = await g.SendAsync("POST", L + "/api/calculators/motor", [], "x=1"); require(r.Status == 403 && Encoding.UTF8.GetString(r.Body).Contains("Tier"), "Portal errors pass through"); }
    }
}
