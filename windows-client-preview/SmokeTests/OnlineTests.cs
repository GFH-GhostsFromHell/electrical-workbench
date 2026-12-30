using System.Net;
using System.Text;
using Workbench.WindowsPreview;

// Fake transport only. No portal, account or network is used.
static class OnlineTests
{
    const string L = PreviewPolicy.Origin, P = OnlinePolicy.Origin;
    public static void Run(Action<bool, string> require)
    {
        // Home: the newest bulletin and the last saved project. Anything unexpected is left out.
        byte[] B(string s) => Encoding.UTF8.GetBytes(s);
        require(HomeNews.Latest(B("{\"items\":[{\"title\":\" \"},{\"title\":\"Bonding\",\"dateLabel\":\"December 1, 2026\"},{\"title\":\"Old\"}]}")) == "Bonding (December 1, 2026)", "Newest bulletin");
        foreach (var bad in new[] { "", "<html>", "{}", "[]", "{\"items\":{}}", "{\"items\":[1,{\"title\":2}]}" }) require(HomeNews.Latest(B(bad)) == null, "Bulletin from " + bad);
        require(HomeNews.LastProject(B("[{\"updatedAt\":\"2026-12-20T17:00:00Z\",\"data\":{\"name\":\"Newest\"}},{\"updatedAt\":\"2026-12-01T17:00:00Z\",\"data\":{\"title\":\"Older\"}},{\"updatedAt\":\"2026-12-28T17:00:00Z\",\"deleted\":true,\"data\":{\"name\":\"Deleted\"}}]")) == ("Newest", "December 20"), "Last project");
        foreach (var bad in new[] { "", "{}", "[]", "[1,{}]", "[{\"data\":{\"name\":\" \"}}]" }) require(HomeNews.LastProject(B(bad)) == null, "Project from " + bad);
        require(P == "https://electricalworkbench.ca" && OnlinePolicy.Host == "electricalworkbench.ca", "Production endpoint must use the custom domain");
        require(OnlinePolicy.FormerOrigin == "https://remote-javafx-portal.onrender.com" && !OnlinePolicy.PageAllowed(OnlinePolicy.FormerOrigin + "/portal.html") && !OnlinePolicy.IsPortal(OnlinePolicy.FormerOrigin), "Former origin is only accepted for saved sign-in migration, not authenticated navigation");
        foreach (var u in new[] { P + "/", P + "/portal.html", P + "/news.html?x=1#a", "https://accounts.google.com/o/oauth2/auth", "https://auth.openai.com/authorize" }) require(OnlinePolicy.PageAllowed(u), "Online page refused: " + u);
        foreach (var u in new[] { "http://" + OnlinePolicy.Host + "/", P + ":8443/", "https://user@" + OnlinePolicy.Host + "/", "https://" + OnlinePolicy.Host + ".evil.example/", "https://evil.example/", "https://google.com/", "file:///C:/a.html", "javascript:alert(1)", "data:text/html,x", "about:blank", "", null }) require(!OnlinePolicy.PageAllowed(u), "Online page allowed: " + u);
        require(OnlinePolicy.ExternalAllowed("https://esasafe.com/a.pdf") && !OnlinePolicy.ExternalAllowed("http://esasafe.com/") && !OnlinePolicy.ExternalAllowed("ms-settings:x") && !OnlinePolicy.ExternalAllowed("file:///C:/Windows/System32/calc.exe"), "External links must be https");
        foreach (var page in new[] { "/terms.html", "/downloads.html", "/testers.html", "/testers", "/privacy", "/support", "/terms", "/downloads" }) require(OnlinePolicy.IsPublicPage(P + page), "Public page: " + page);
        require(OnlinePolicy.IsSignInPage(P + "/?error=1") && !OnlinePolicy.IsSignInPage(P + "/portal.html") && !OnlinePolicy.IsSignInPage("https://evil.example/") && OnlinePolicy.IsPublicPage(P + "/account.html") && !OnlinePolicy.IsPublicPage(P + "/news.html"), "Sign-in page detection");
        require(OnlinePolicy.AfterSignIn(P + "/portal.html", "/engineering-power.html") == "/engineering-power.html" && OnlinePolicy.AfterSignIn(P + "/portal.html", null) is null && OnlinePolicy.AfterSignIn(P + "/portal.html", "/portal.html") is null && OnlinePolicy.AfterSignIn(P + "/", "/news.html") is null && OnlinePolicy.AfterSignIn("https://evil.example/portal.html", "/news.html") is null, "Return after sign-in");
        require(OnlinePolicy.OnlinePathFor(L + "/calculators.html?section=s12&tab=4") == "/calculators.html?section=s12&tab=4" && OnlinePolicy.OnlinePathFor(L + "/account-records.html") == "/account-records.html", "Unpackaged portal page");
        foreach (var u in new[] { L + "/", L + "/box-fill.html", L + "/study-centre.html?x=1", L + "/../portal.html", L + "/a/b.html", L + "/Portal.html", L + "/%70ortal.html", L + "//evil.example/a.html", L + "/api/profile", P + "/portal.html", L + "/x.html?a= b" }) require(OnlinePolicy.OnlinePathFor(u) is null, "Bad online path: " + u);
        foreach (var (m, u, k) in new[] {
            ("GET", "/api/profile", OnlinePolicy.Api.Profile), ("GET", "/api/public/news/electrical", OnlinePolicy.Api.Public), ("GET", "/api/public/build-info", OnlinePolicy.Api.Public), ("GET", "/api/public/weather", OnlinePolicy.Api.Public),
            ("POST", "/api/profile/calculation-tickets", OnlinePolicy.Api.Ticket), ("POST", "/api/calculators/motor", OnlinePolicy.Api.Calculator), ("POST", "/api/calculators/service/school", OnlinePolicy.Api.Calculator),
            ("GET", "/api/sync/projects", OnlinePolicy.Api.Sync), ("POST", "/api/sync/calculationRecords/batch", OnlinePolicy.Api.Sync) }) require(OnlinePolicy.Classify(m, L + u) == k, "API route: " + u);
        foreach (var (m, u) in new[] { ("PUT", "/api/profile"), ("POST", "/api/profile"), ("PUT", "/api/profile/password"), ("GET", "/api/profile/calculation-tickets"), ("POST", "/api/profile/calculation-tickets/x"), ("GET", "/api/admin/calculation-tickets"), ("POST", "/api/profile/checkout/TIER_4"), ("GET", "/api/admin/users"), ("GET", "/api/enterprise"), ("POST", "/api/public/news/electrical"), ("POST", "/api/public/register/start"),
            ("DELETE", "/api/sync/projects"), ("POST", "/api/sync/projects"), ("GET", "/api/sync/projects/batch"), ("POST", "/api/sync/projects/batch/x"), ("GET", "/api/sync/"), ("GET", "/api/sync/../admin/users"), ("GET", "/api/sync/projects?x=1"), ("GET", "/api/sync/%70rojects"), ("POST", "/api/calculators/"), ("POST", "/api/calculators/../profile"), ("POST", "/api/calculators/a/b/c"), ("GET", "/api/profile#x"), ("get", "/api/profile") })
            require(OnlinePolicy.Classify(m, L + u) == OnlinePolicy.Api.Refused, "API route allowed: " + m + " " + u);
        require(OnlinePolicy.Classify("GET", P + "/api/profile") == OnlinePolicy.Api.Refused && OnlinePolicy.Classify("GET", null) == OnlinePolicy.Api.Refused, "API origin");
        require(OnlinePolicy.SyncAllowed("Bryn", "bryn") && !OnlinePolicy.SyncAllowed("bryn", null) && !OnlinePolicy.SyncAllowed(null, "bryn") && !OnlinePolicy.SyncAllowed("other", "bryn") && !OnlinePolicy.SyncAllowed("", ""), "Records may only sync with the linked account");
        const string Find = "https://geolocator.api.geo.ca/?lang=en&keys=geonames,nominatim,locate,fsa&q=";
        require(OnlinePolicy.Classify("GET", L + "/api/desktop/find-place?q=70%20Collier%20Street%2C%20Barrie") == OnlinePolicy.Api.Place && OnlinePolicy.PlaceUrl("/api/desktop/find-place?q=70%20Collier%20Street%2C%20Barrie") == Find + "70%20Collier%20Street%2C%20Barrie", "Place lookup address");
        require(OnlinePolicy.PlaceUrl("/api/desktop/find-town?q=kinc") == "https://geolocator.api.geo.ca/?lang=en&keys=geonames&q=kinc*", "Town suggestions address");
        foreach (var u in new[] { "ki", "Kinc", "kinc*", "owen%20s", "a1b", "kinc&keys=x", "" }) require(OnlinePolicy.Classify("GET", L + "/api/desktop/find-town?q=" + u) == OnlinePolicy.Api.Refused, "Town request allowed: " + u);
        require(OnlinePolicy.PlaceUrl("/api/desktop/find-place?q=a%26keys%3Dx%23y") == Find + "a%26keys%3Dx%23y", "Place words stay words");
        foreach (var u in new[] { "", "?q=", "?q=a", "?q=Barrie&keys=x", "?q=Barrie#x", "?q=a%0Ab", "?q=" + new string('a', 121), "?x=Barrie", "/../x?q=Barrie", "?q=Barrie Ontario" }) require(OnlinePolicy.Classify("GET", L + "/api/desktop/find-place" + u) == OnlinePolicy.Api.Refused, "Place request allowed: " + u);
        const string D = "/api/desktop/";
        require(OnlinePolicy.WeatherUrl(D + "weather/lightning/202612251920/-8871000/5530000/350000") == "https://geo.weather.gc.ca/geomet?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=Lightning_2.5km_Density&STYLES=Lightning&CRS=EPSG:3857&BBOX=-9221000,5180000,-8521000,5880000&WIDTH=640&HEIGHT=640&FORMAT=image/png&TRANSPARENT=TRUE&TIME=2026-12-25T19:20:00Z", "Lightning picture address");
        require(OnlinePolicy.WeatherUrl(D + "base-map/map/8/92/71") == "https://maps-cartes.services.geo.ca/server2_serveur2/rest/services/BaseMaps/CBMT_CBCT_GEOM_3857/MapServer/tile/8/92/71", "Base map address");
        require(OnlinePolicy.WeatherUrl(D + "base-map/satellite/9/184/143") == "https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/9/184/143.jpg", "Satellite address");
        foreach (var good in new[] { "weather-times/lightning", "weather-times/radar", "weather-times/clouds", "weather/clouds/202612251920/0/5530000/350000", "base-map/satellite/9/184/143", "weather/radar/202612251918/-8871000/5530000/350000", "base-map/names/14/16383/0" }) require(OnlinePolicy.Classify("GET", L + D + good) == OnlinePolicy.Api.Weather && OnlinePolicy.Classify("POST", L + D + good) == OnlinePolicy.Api.Refused, "Weather route: " + good);
        foreach (var bad in new[] { "weather-times/other", "weather-times/lightning?x=1", "weather/lightning/202613251920/0/0/350000", "weather/lightning/202612251920/0/0/999", "weather/lightning/202612251920/1.5/0/350000", "weather/lightning/202612251920/+1/0/350000", "weather/lightning/202612251920/0/0/350000/1", "weather/lightning/2026122519200/0/0/350000", "base-map/map/2/0/0", "base-map/map/8/256/0", "base-map/map/8/-1/0", "base-map/other/8/92/71", "base-map/map/8/92/71?token=1", "base-map/map/8/92/../71" }) require(OnlinePolicy.Classify("GET", L + D + bad) == OnlinePolicy.Api.Refused, "Weather route allowed: " + bad);
        require(OnlinePolicy.Classify("POST", L + "/api/desktop/find-place?q=Barrie") == OnlinePolicy.Api.Refused && OnlinePolicy.Classify("GET", L + "/api/desktop/other") == OnlinePolicy.Api.Refused, "Desktop route limits");
        Preferences(require); Saved(require);
        foreach (var (a, b) in new[] { ("quote.csv", "quote.csv"), ("..\\..\\a.pdf", "a.pdf"), ("C:\\x\\plan:1?.PDF", "plan-1-.PDF"), ("run.exe", null), ("a.pdf.exe", null), ("a.html.lnk", null), (".csv", null), ("", null), ("a.csv. ", "a.csv"), ("a.js", null) }) require(OnlinePolicy.SafeFileName(a) == b, "File name: " + a + " -> " + OnlinePolicy.SafeFileName(a));
        require(OnlinePolicy.SafeFileName(new string('a', 300) + ".csv") is { Length: 120 } n && n.EndsWith(".csv"), "Long file name");
    }
    static void Preferences(Action<bool, string> require)
    {
        var dir = Directory.CreateTempSubdirectory(); var file = Path.Combine(dir.FullName, "p.json");
        try
        {
            require(LocalPreferences.Load(file).Theme == "system", "First run follows Windows");
            File.WriteAllText(file, "{\"Dark\":true}"); require(LocalPreferences.Load(file) is { Theme: "midnight", LargeTargets: true, Window: null }, "Dark preference migrates");
            File.WriteAllText(file, "{\"Dark\":false}"); require(LocalPreferences.Load(file).Theme == "daylight", "Light preference migrates");
            File.WriteAllText(file, "{\"Theme\":\"x');alert(1)\",\"Window\":[0,0,10,10]}"); require(LocalPreferences.Load(file) is { Theme: "daylight", Window: null }, "Bad theme and size refused");
            new LocalPreferences { Theme = "contrast", LargeTargets = false, Window = [10, 20, 900, 700], Maximized = true }.Save(file); require(LocalPreferences.Load(file) is { Theme: "contrast", LargeTargets: false, Maximized: true, Window: [10, 20, 900, 700] }, "Settings round trip");
            require(LocalPreferences.OnScreen([10, 20, 900, 700], 0, 0, 1920, 1080) && !LocalPreferences.OnScreen([2500, 20, 900, 700], 0, 0, 1920, 1080) && LocalPreferences.OnScreen([-1900, 20, 900, 700], -1920, 0, 3840, 1080) && !LocalPreferences.OnScreen([10, -600, 900, 700], 0, 0, 1920, 1080) && !LocalPreferences.OnScreen([10, 1060, 900, 700], 0, 0, 1920, 1080), "Window restored off screen");
        }
        finally { dir.Delete(true); }
    }
    static void Saved(Action<bool, string> require)
    {
        var dir = Directory.CreateTempSubdirectory(); var file = Path.Combine(dir.FullName, "a", "s.bin");
        static byte[] Flip(byte[] b) => b.Select(x => (byte)(x ^ 0x5A)).ToArray();
        try
        {
            var item = new SavedSignIn(P, "me@example.com", "not-a-real-password", "bryn", "{\"username\":\"bryn\"}");
            require(SavedSignIn.Load(file, Flip) is null && item.Save(file, Flip) && SavedSignIn.Load(file, Flip) == item, "Saved sign-in round trip");
            require(!Encoding.UTF8.GetString(File.ReadAllBytes(file)).Contains("not-a-real") && Directory.GetFiles(Path.GetDirectoryName(file)!).Length == 1, "Password readable on disk");
            require((item with { Origin = OnlinePolicy.FormerOrigin }).Save(file, Flip) && SavedSignIn.Load(file, Flip) == item && item.Save(file, Flip), "Sign-in saved under the former address");
            require(SavedSignIn.Load(file, _ => throw new InvalidOperationException()) is null && SavedSignIn.Load(file, b => b) is null, "Another Windows user must not read it");
            foreach (var bad in new[] { item with { Origin = "https://evil.example" }, item with { Password = "" }, item with { Username = "other" }, item with { Profile = "[]" } }) { bad.Save(file, Flip); require(SavedSignIn.Load(file, Flip) is null, "Bad saved sign-in accepted"); }
            require(SavedSignIn.Forget(file) && !File.Exists(file) && SavedSignIn.Forget(file), "Forget");
            require(!item.Save(file, _ => throw new InvalidOperationException()) && !File.Exists(file), "Failed encryption must not write");
        }
        finally { dir.Delete(true); }
    }
    static HttpResponseMessage Redirect(string to, string? cookie = null) { var r = new HttpResponseMessage(HttpStatusCode.Found); r.Headers.Location = new Uri(to, UriKind.RelativeOrAbsolute); if (cookie != null) r.Headers.TryAddWithoutValidation("Set-Cookie", cookie); return r; }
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
            require(await g.BusinessAccessAsync("JSESSIONID=abc") == BusinessAccess.None && seen!.RequestUri!.AbsoluteUri == P + "/api/enterprise/access" && await g.BusinessAccessAsync(null) == null, "Business access request");
            await g.SendAsync("GET", L + "/api/public/news/electrical", null, "JSESSIONID=abc");
            require(!seen!.Headers.Contains("Cookie"), "Session cookie sent to a public service");
            int before = ok.Calls;
            require((await g.SendAsync("GET", L + "/api/profile", null, null)).Status == 401 && (await g.SendAsync("GET", L + "/api/admin/users", null, "JSESSIONID=abc")).Status == 403 && (await g.SendAsync("POST", L + "/api/sync/projects/batch", new byte[OnlinePolicy.MaxRequestBytes + 1], "JSESSIONID=abc")).Status == 413 && ok.Calls == before, "Refused before any network use");
        }
        using (var g = new PortalGateway(new Fake((_, _) => new HttpResponseMessage(HttpStatusCode.Found)))) require((await g.SendAsync("GET", L + "/api/sync/projects", null, "x=1")).Status == 401 && await g.UsernameAsync("x=1") is null, "Expired session");
        using (var g = new PortalGateway(new Fake((_, _) => Json("<html>", type: "text/html")))) require((await g.SendAsync("GET", L + "/api/sync/projects", null, "x=1")).Status == 502, "HTML accepted as data");
        using (var g = new PortalGateway(new Fake((_, _) => Json("{\"fieldOperations\":true,\"systemDesigner\":false,\"recordsDeletedOn\":\"2027-06-27\"}")))) { var a = await g.BusinessAccessAsync("x=1"); require(a is { FieldOperations: true, SystemDesigner: false, RecordsDeletedOn: "2027-06-27" } && a.Offers("field-operations") && !a.Offers("system-designer") && a.Offers("quote"), "Business access answer"); }
        foreach (var bad in new[] { "[]", "<html>" }) using (var g = new PortalGateway(new Fake((_, _) => Json(bad)))) require(await g.BusinessAccessAsync("x=1") == null, "Business access from " + bad);
        using (var g = new PortalGateway(new Fake((_, _) => throw new HttpRequestException("offline")))) require((await g.SendAsync("GET", L + "/api/public/build-info", null, null)).Status == 503, "Offline");
        using (var g = new PortalGateway(new Fake((_, _) => Json("not json")))) require(await g.UsernameAsync("x=1") is null, "Bad profile");
        using (var g = new PortalGateway(new Fake((_, _) => Json("{\"message\":\"Tier\"}", HttpStatusCode.Forbidden)))) { var r = await g.SendAsync("POST", L + "/api/calculators/motor", [], "x=1"); require(r.Status == 403 && Encoding.UTF8.GetString(r.Body).Contains("Tier"), "Portal errors pass through"); }

        string? form = null, login = null;
        var portal = new Fake((r, b) => { if (r.RequestUri!.AbsolutePath != "/login") return r.Headers.TryGetValues("Cookie", out var c) && c.Single() == "JSESSIONID=new1" ? Json("{\"username\":\"bryn\"}") : new(HttpStatusCode.Found); form = b; login = r.Method + " " + r.RequestUri.AbsoluteUri; return b!.EndsWith("password=p%26w%3D1") ? Redirect(P + "/portal.html", "JSESSIONID=new1; Path=/; HttpOnly; Secure") : Redirect("/?error=1", "JSESSIONID=anon"); });
        using (var g = new PortalGateway(portal))
        {
            require(await g.SignInAsync("me@x.ca", "p&w=1") is { Outcome: SignInOutcome.Ok, Cookie: "JSESSIONID=new1", Username: "bryn" } && login == "POST " + P + "/login" && form == "username=me%40x.ca&password=p%26w%3D1", "Sign-in form");
            require(await g.SignInAsync("me@x.ca", "wrong") is { Outcome: SignInOutcome.Rejected, Cookie: null }, "Wrong password");
        }
        foreach (var (what, make) in new (string, Func<HttpResponseMessage>)[] { ("elsewhere", () => Redirect("https://evil.example/portal.html", "JSESSIONID=x")), ("no cookie", () => Redirect("/portal.html")), ("starting up", () => new(HttpStatusCode.BadGateway)), ("offline", () => throw new HttpRequestException("x")) })
            using (var g = new PortalGateway(new Fake((_, _) => make()))) require(await g.SignInAsync("a", "b") is { Outcome: SignInOutcome.Unavailable, Cookie: null }, "Sign-in when " + what);
        var place = L + "/api/desktop/find-place?q=Barrie"; HttpRequestMessage? weather = null; var png = new byte[200]; new byte[] { 0x89, 0x50, 0x4E, 0x47 }.CopyTo(png, 0);
        using (var g = new PortalGateway(new Fake((r, _) => { weather = r; return Json("[{\"name\":\"Barrie\"}]"); }))) require(await g.SendAsync("GET", place, null, "JSESSIONID=abc") is { Status: 200, ContentType: "application/json" } && weather!.RequestUri!.Host == "geolocator.api.geo.ca" && !weather.Headers.Contains("Cookie"), "Place lookup");
        foreach (var wrong in new[] { "{}", "<html>", "" }) using (var g = new PortalGateway(new Fake((_, _) => Json(wrong)))) require((await g.SendAsync("GET", place, null, null)).Status == 503, "A bad place answer was accepted: " + wrong);
        var frame = L + "/api/desktop/weather/lightning/202612251920/-8871000/5530000/350000"; var list = L + "/api/desktop/weather-times/lightning"; var xml = "<Layer><Name>Lightning_2.5km_Density</Name><Dimension name=\"time\">a/b/PT10M</Dimension></Layer>";
        using (var g = new PortalGateway(new Fake((r, _) => { weather = r; return new(HttpStatusCode.OK) { Content = new ByteArrayContent(png) }; }))) { require(await g.SendAsync("GET", frame, null, "JSESSIONID=abc") is { Status: 200, ContentType: "image/png" } && !weather!.Headers.Contains("Cookie"), "Lightning picture"); require((await g.SendAsync("GET", list, null, null)).Status == 503, "A picture was accepted as a time list"); }
        using (var g = new PortalGateway(new Fake((_, _) => Json(xml, type: "text/xml")))) { require(await g.SendAsync("GET", list, null, null) is { Status: 200, ContentType: "text/xml" }, "Lightning times"); require((await g.SendAsync("GET", frame, null, null)).Status == 503, "Weather error shown as a clear picture"); }
    }
}
