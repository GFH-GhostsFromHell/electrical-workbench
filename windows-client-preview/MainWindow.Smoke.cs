using Microsoft.Web.WebView2.Core;
using System.IO;
using System.Net;
using System.Net.Http;
using System.Text;
using System.Text.Json;
using System.Windows;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using System.Windows.Threading;

namespace Workbench.WindowsPreview;

// Stand-in for the portal, used only by --smoke-test. It answers in memory: no network, account or real data.
internal sealed class SmokePortal : HttpMessageHandler
{
    public string User = "smoke-one", Password = "smoke secret & 1";
    public readonly Dictionary<string, List<string>> Synced = new();
    public readonly List<string> Calls = new();
    public string Session = "";
    public bool Offline;
    private int _sessions;

    public void Attach(CoreWebView2Environment environment, CoreWebView2 web)
    {
        web.AddWebResourceRequestedFilter("*", CoreWebView2WebResourceContext.All, CoreWebView2WebResourceRequestSourceKinds.All);
        web.WebResourceRequested += (_, e) =>
        {
            bool portal = OnlinePolicy.IsPortal(e.Request.Uri);
            e.Response = environment.CreateWebResourceResponse(new MemoryStream(Encoding.UTF8.GetBytes("<!doctype html><title>Portal page</title><p>Portal page</p>")), portal ? 200 : 403, portal ? "OK" : "Forbidden", "Content-Type: text/html; charset=utf-8");
        };
    }

    protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken stop)
    {
        var path = request.RequestUri!.AbsolutePath; lock (Calls) Calls.Add(request.Method + " " + path);
        if (Offline) throw new HttpRequestException("Self-test: offline");
        static HttpResponseMessage Json(string body) => new(HttpStatusCode.OK) { Content = new StringContent(body, Encoding.UTF8, "application/json") };
        if (request.RequestUri.Host != OnlinePolicy.Host) { var png = new byte[200]; new byte[] { 0x89, 0x50, 0x4E, 0x47 }.CopyTo(png, 0); return new(HttpStatusCode.OK) { Content = new ByteArrayContent(png) }; }
        if (path.StartsWith("/api/public/", StringComparison.Ordinal)) return Json("{}");
        if (path == "/login")
        {
            var good = await request.Content!.ReadAsStringAsync(stop) == await new FormUrlEncodedContent(new Dictionary<string, string> { ["username"] = User, ["password"] = Password }).ReadAsStringAsync(stop);
            var to = new HttpResponseMessage(HttpStatusCode.Found); to.Headers.Location = new Uri(good ? "/portal.html" : "/?error=1", UriKind.Relative);
            if (good) { Session = "JSESSIONID=smoke" + ++_sessions; to.Headers.TryAddWithoutValidation("Set-Cookie", Session + "; Path=/; Secure; HttpOnly"); }
            return to;
        }
        if (Session == "" || !request.Headers.TryGetValues("Cookie", out var cookies) || cookies.Single() != Session) return new HttpResponseMessage(HttpStatusCode.Found);
        if (path == "/api/profile") return Json(JsonSerializer.Serialize(new { username = User, displayName = "Smoke Person", subscriptionTier = "TIER_4" }));
        if (path.StartsWith("/api/sync/", StringComparison.Ordinal))
        {
            var bucket = User + "/" + path.Split('/')[3]; if (!Synced.TryGetValue(bucket, out var rows)) Synced[bucket] = rows = new();
            if (request.Method == HttpMethod.Get) return Json("[" + string.Join(",", rows) + "]");
            using var batch = JsonDocument.Parse(await request.Content!.ReadAsStringAsync(stop)); var added = new List<string>();
            foreach (var x in batch.RootElement.GetProperty("records").EnumerateArray()) added.Add("{\"id\":" + x.GetProperty("id").GetRawText() + ",\"revision\":1,\"deleted\":false,\"data\":" + x.GetProperty("data").GetRawText() + "}");
            rows.AddRange(added); return Json("{\"accepted\":[" + string.Join(",", added) + "],\"conflicts\":[]}");
        }
        return Json("{\"smokeCalculator\":true}");
    }
}

public partial class MainWindow
{
    private async Task UntilAsync(Func<bool> done, string what)
    {
        for (int i = 0; i < 150; i++) { if (done()) return; await Task.Delay(100); }
        string page; try { page = await ScriptAsync("location.href+' '+document.readyState+' '+document.title+' '+(document.querySelector('.section.active')?.id||'')"); } catch (Exception ex) { page = ex.Message; }
        throw new TimeoutException("Online self-test stopped at: " + what + " | user " + _username + " | active " + _active?.Id + " | status " + StatusText.Text + " | link " + _state + " | form " + SignInMessage.Text + " | bridge " + _bridgeProblem + " | calls " + string.Join(", ", _smokePortal?.Calls.TakeLast(12) ?? []) + " | worksheet " + page + " | online " + Online.CoreWebView2?.Source);
    }
    private async Task<string> ScriptAsync(string js) => await Worksheet.CoreWebView2.ExecuteScriptAsync(js);
    private async Task SmokeSignInAsync(string password)
    {
        await UntilAsync(() => SignInPane.Visibility == Visibility.Visible, "sign-in form");
        LoginBox.Text = _smokePortal!.User; SecretBox.Password = password; RememberBox.IsChecked = true; await SignInFormAsync();
    }
    // Sends one worksheet request and returns its HTTP status.
    private async Task<string> FetchAsync(string path, string method = "GET")
    {
        await ScriptAsync("window.smokeStatus=0;fetch(" + JsonSerializer.Serialize(path) + ",{method:'" + method + "'" + (method == "GET" ? "" : ",headers:{'Content-Type':'application/json'},body:'{}'") + "}).then(r=>window.smokeStatus=r.status,()=>window.smokeStatus=-1)");
        for (int i = 0; i < 100; i++) { var status = await ScriptAsync("window.smokeStatus"); if (status != "0") return status; await Task.Delay(100); }
        return "no answer";
    }
    private static void Check(bool ok, string why) { if (!ok) throw new Exception("Online self-test: " + why); }

    private async Task SmokeOnlineAsync()
    {
        _smokeOpen = false; var portal = _smokePortal = new SmokePortal(); const string calculator = "/api/calculators/catalog", packaged = "/api/calculators/motor"; // The first is answered by the portal, the second inside the app.
        var motors = PreviewPolicy.Tools.Single(t => t.Id == "calc-motors"); var career = PreviewPolicy.Tools.Single(t => t.Id == "trade-career");
        // Signed out: the calculator asks for sign-in, refuses a wrong password, then returns to the same calculator.
        await OpenToolAsync(motors); await SmokeSignInAsync("wrong");
        Check(_username == null && SignInMessage.Text.Contains("not right") && !File.Exists(SignInFile), "a wrong password was accepted");
        await SmokeSignInAsync(portal.Password);
        await UntilAsync(() => WorksheetPane.Visibility == Visibility.Visible && _active?.Id == "calc-motors", "return to the calculator"); await WaitPageAsync(motors);
        Check(await ScriptAsync("document.querySelector('.section.active')?.id==='s28'") == "true", "signed-in calculator did not open");
        Check(await ScriptAsync("document.getElementById(document.getElementById('ac_flc').getAttribute('aria-labelledby')).textContent.length>3") == "true", "field names for screen readers");
        Check(await ScriptAsync("document.querySelectorAll('section.active .pane.active .ewb-visual.is-waiting svg').length") == "1", "motor picture before calculating");
        Check(_username == "smoke-one" && SyncOn && SecretBox.Password.Length == 0, "account state after sign-in");
        Check(File.Exists(SignInFile) && !Encoding.UTF8.GetString(File.ReadAllBytes(SignInFile)).Contains("smoke") && SavedSignIn.Load(SignInFile, Unprotect)?.Password == portal.Password, "Windows encryption of the saved sign-in");
        Check(await FetchAsync(calculator, "POST") == "200", "calculator request");
        Check(await FetchAsync("/api/profile/password", "PUT") == "403" && !portal.Calls.Any(c => c.StartsWith("PUT")), "a worksheet could change the account");
        Check(await FetchAsync("/api/desktop/lightning-map?lat=44.2500&lon=-79.5000") == "200" && portal.Calls.Contains("GET /geomet"), "lightning map");
        // Hours saved earlier in this self-test must reach the linked account.
        await OpenToolAsync(career); await WaitPageAsync(career);
        await UntilAsync(() => portal.Synced.TryGetValue("smoke-one/hours", out var h) && h.Count == 1 && h[0].Contains("7.5"), "hours sync");

        // Online pages receive the same session, and an ended session is renewed without asking.
        await OpenOnlineAsync("/project-calculations.html", null);
        await UntilAsync(() => Online.CoreWebView2?.Source.EndsWith("/project-calculations.html", StringComparison.Ordinal) == true && OnlineAddress == OnlinePolicy.Host, "online page");
        Check((await Online.CoreWebView2!.CookieManager.GetCookiesAsync(OnlinePolicy.Origin + "/")).Single(c => c.Name == "JSESSIONID").Value == portal.Session.Split('=')[1], "online session");
        var before = portal.Session; Online.CoreWebView2.Navigate(OnlinePolicy.Origin + "/");
        await UntilAsync(() => portal.Session != before && Online.CoreWebView2.Source.EndsWith("/project-calculations.html", StringComparison.Ordinal), "online session renewal");
        Check((await Online.CoreWebView2.CookieManager.GetCookiesAsync(OnlinePolicy.Origin + "/")).Single(c => c.Name == "JSESSIONID").Value == portal.Session.Split('=')[1], "renewed online session");
        await OpenToolAsync(motors); await WaitPageAsync(motors); portal.Session = "JSESSIONID=ended-on-server";
        Check(await FetchAsync(calculator, "POST") == "200" && _username == "smoke-one", "worksheet session renewal");

        // Restarting without internet: still signed in, worksheets open, portal requests explain themselves, records stay.
        portal.Offline = true; _username = null; _session = null; _saved = null; _state = Link.None; await RestoreSignInAsync(); Check(HomePane.Visibility == Visibility.Visible && PageTitle.Text == "Welcome back, Smoke Person" && PageDetail.Text == "Business / Enterprise", "dashboard after restart");
        Check(_username == "smoke-one" && _state == Link.Offline && AccountText.Text.Contains("offline"), "offline start");
        await OpenToolAsync(motors); await WaitPageAsync(motors); await Task.Delay(600);
        Check(WorksheetPane.Visibility == Visibility.Visible && _active?.Id == "calc-motors", "offline worksheet");
        Check(await FetchAsync(calculator, "POST") == "503" && _username == "smoke-one", "offline portal request");
        await ScriptAsync("window.smokeText='';fetch('" + packaged + "',{method:'POST',body:'{\"flc\":20}'}).then(r=>r.json()).then(d=>window.smokeText=String(d.requiredConductorAmpacityA))"); await Task.Delay(400);
        Check(await ScriptAsync("window.smokeText") == "\"25\"" && !portal.Calls.Any(c => c.Contains(packaged)), "a CEC calculation needed the internet");
        portal.Offline = false; _retryAfter = default; Check(await FetchAsync(calculator, "POST") == "200" && _state == Link.Online, "reconnect");

        // A changed password signs out here, removes the saved one, and keeps local records.
        portal.Password = "changed"; portal.Session = ""; Check(await FetchAsync(calculator, "POST") == "401" && _username == null && !File.Exists(SignInFile) && SignInPane.Visibility == Visibility.Visible, "changed password"); _smokeOpen = true;
        await OpenToolAsync(career); await WaitPageAsync(career); Check((await ScriptAsync("document.getElementById('tot').textContent")).Contains("7.5"), "records lost at sign-out");

        // A second person on the same PC must not send or receive the first person's records.
        _smokeOpen = false; portal.User = "smoke-two"; ShowSignIn("", career, null); await SmokeSignInAsync("changed"); await WaitPageAsync(career); await Task.Delay(1500);
        Check(_username == "smoke-two" && !SyncOn && !portal.Synced.Keys.Any(k => k.StartsWith("smoke-two/")), "records reached another account");
        await SignOutAsync(); Check(_username == null && !File.Exists(SignInFile) && SignInPane.Visibility == Visibility.Visible && Shell.Visibility == Visibility.Collapsed && (await Online.CoreWebView2.CookieManager.GetCookiesAsync(OnlinePolicy.Origin + "/")).Count == 0, "sign out");
        _smokePortal = null; _prefs.SyncAccount = null; _smokeOpen = true;

        // Settings reach worksheets, and local pages do not show a second theme control.
        _prefs.Theme = "workshop"; await ApplyAppearanceAsync(); await OpenToolAsync(career); await WaitPageAsync(career);
        Check(await ScriptAsync("document.documentElement.dataset.ewbTheme==='workshop'&&getComputedStyle(document.getElementById('ewb-theme-host')).display==='none'") == "true", "theme");
        _prefs.Theme = "daylight"; await ApplyAppearanceAsync();
    }

    // Pictures of the real window for review. Written beside the self-test report.
    internal async Task SaveScreensAsync(string folder)
    {
        try
        {
            async Task Shot(string name)
            {
                await Dispatcher.InvokeAsync(() => { }, DispatcherPriority.ApplicationIdle); await Task.Delay(250);
                var root = (FrameworkElement)Content; var image = new RenderTargetBitmap((int)root.ActualWidth, (int)root.ActualHeight, 96, 96, PixelFormats.Pbgra32);
                var back = new DrawingVisual(); using (var d = back.RenderOpen()) { var area = new Rect(0, 0, root.ActualWidth, root.ActualHeight); d.DrawRectangle(Background, null, area); d.DrawRectangle(new VisualBrush(root), null, area); }
                image.Render(back); var encoder = new JpegBitmapEncoder { QualityLevel = 60 }; encoder.Frames.Add(BitmapFrame.Create(image));
                using var file = File.Create(Path.Combine(folder, "ewb-screen-" + name + ".jpg")); encoder.Save(file);
            }
            _smokeOpen = false; _prefs.Favorites = ["calc-voltage", "strut-rack"]; _prefs.Theme = "midnight"; ApplyTheme();
            // Larger than the build machine's screen, to match a full HD monitor.
            async Task Wide(double w, double h) { Width = 1000; Height = h * 1000 / w; await Dispatcher.InvokeAsync(() => { }, DispatcherPriority.ApplicationIdle); _simulated = w / ActualWidth; ((FrameworkElement)Content).LayoutTransform = new ScaleTransform(1 / _simulated, 1 / _simulated); Arrange(); Reflow(); await Dispatcher.InvokeAsync(() => { }, DispatcherPriority.ApplicationIdle); }
            await Wide(1920, 1040); ShowSignIn("Sign in with your Electrical Workbench account.", null, null); GateCloud.Text = "Cloud connected"; GateDot.Fill = new SolidColorBrush(Color.FromRgb(110, 231, 160)); await Shot("1-sign-in");
            _profile = "{\"displayName\":\"Bryn\",\"subscriptionTier\":\"TIER_4\"}"; _state = Link.Online; SetUser("bryn"); ShowHome(); await Shot("2-home");
            ShowTools(); await Shot("3-tools"); ShowSettings(); await Shot("4-settings"); ShowUpdate("Version 9.9.9 is ready. The app closes, updates and opens again.", "Update now", "Later"); ShowHome(); await Shot("4b-update"); UpdateBanner.Visibility = Visibility.Collapsed;
            _prefs.SmallMenu = true; Arrange(); _prefs.Theme = "daylight"; ApplyTheme(); ShowHome(); await Shot("5-daylight-small-menu"); _prefs.SmallMenu = false; Arrange();
            await Wide(1100, 720); ShowHome(); await Shot("6-laptop"); await Wide(700, 700); ShowHome(); await Shot("7-narrow"); await Wide(1280, 800); _simulated = 1; ((FrameworkElement)Content).LayoutTransform = Transform.Identity; Arrange(); Width = 1000; Height = 700;
            // Pictures of worksheets come from the browser control, which the window picture above cannot include.
            _smokeOpen = true; _prefs.Theme = "midnight"; await ApplyAppearanceAsync();
            foreach (var (id, press) in new[] { ("calc-transformer", "#xfmr .fields ~ .btn"), ("service-mast", "#mast button") })
            {
                var tool = PreviewPolicy.Tools.Single(t => t.Id == id); await OpenToolAsync(tool); await WaitPageAsync(tool);
                Worksheet.ZoomFactor = id == "service-mast" ? .5 : 1; await Task.Delay(300);
                await ScriptAsync("document.querySelector('" + press + "').click()"); await Task.Delay(1200);
                using var picture = File.Create(Path.Combine(folder, "ewb-screen-8-" + id + ".jpg")); await Worksheet.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Jpeg, picture);
            }
            Worksheet.ZoomFactor = 1; SetUser(null); _smokeOpen = true;
        }
        catch (Exception ex) { File.WriteAllText(Path.Combine(folder, "ewb-screen-error.txt"), ex.Message); }
    }
}
