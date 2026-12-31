using Microsoft.Web.WebView2.Core;
using System.IO;
using System.Net;
using System.Net.Http;
using System.Text;
using System.Text.Json;
using System.Windows;
using System.Windows.Controls;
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
    public string Access = "{\"fieldOperations\":false,\"systemDesigner\":true,\"recordsDeletedOn\":null}";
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
        if (request.RequestUri.Host == "geolocator.api.geo.ca") return Json("[]");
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
        if (path == "/api/enterprise/access") return Json(Access);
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

    // An update must be announced, with its button, on sign-in and in the workspace, before the download ends.
    private void SmokeUpdateNotice()
    {
        void Shown(string where, string words) { UpdateLayout(); Check(UpdateBanner.IsVisible && UpdateBanner.ActualHeight > 40 && UpdateNowButton.IsVisible && UpdateBannerText.Text.Contains("9.9.9") && UpdateBannerText.Text.Contains(words), "update notice " + where); }
        _updateBusy = true; ShowSignIn("", null, null); UpdateProgressed(new(new(new Version(9, 9, 9), "", 1, ""), 0)); Shown("on sign-in", "available");
        Check(SignInPane.IsVisible && UpdateProgressBar.IsVisible, "update download on sign-in");
        // Sign-in follows the theme with that theme's own picture. High contrast has none.
        var kept = _prefs.Theme; Color On(FrameworkElement e) => ((SolidColorBrush)e.FindResource("BackgroundBrush")).Color;
        foreach (var id in new[] { "daylight", "midnight", "workshop", "contrast" })
        {
            _prefs.Theme = id; ApplyTheme(); var own = (Color)ColorConverter.ConvertFromString(Themes.First(t => t.Id == id).Colours[0]);
            Check(On(SignInCard) == own && On(Shell) == own, "sign-in colours in " + id);
            Check((SignInScene.Visibility == Visibility.Visible) == (id != "contrast") && (string)SignInScene.Tag == id switch { "midnight" => "SignInSceneMidnight.jpg", "workshop" => "SignInSceneWorkshop.jpg", _ => "SignInScene.jpg" } && ((ImageBrush)SignInScene.Background).ImageSource.Width > 0, "sign-in picture in " + id);
            Check((HomeScene.Visibility == Visibility.Visible) == (id != "contrast") && (string)HomePicture.Tag == HomeDays.File(DateTime.Now, id) && ((ImageBrush)HomePicture.Background).ImageSource.Width > 0, "home picture in " + id);
        }
        // Home shows another job site each day, and all twelve can be read in every theme.
        foreach (var id in new[] { "daylight", "midnight", "workshop" }) for (var day = 0; day < HomeDays.Places.Length; day++)
        {
            _homeTheme = id; ShowHomeDay(new DateTime(2027, 3, 8, 23, 59, 0).AddDays(day)); var late = (string)HomePicture.Tag; var read = ((ImageBrush)HomePicture.Background).ImageSource.Width > 0;
            ShowHomeDay(new DateTime(2027, 3, 9).AddDays(day)); Check(read && late != (string)HomePicture.Tag && late.StartsWith("HomeDays/" + HomeDays.Place(new DateTime(2027, 3, 8).AddDays(day))), "home picture changes at midnight, " + late);
        }
        Check(HomeDays.Place(new DateTime(2026, 12, 31)) == "factory" && HomeDays.Place(new DateTime(2027, 1, 2)) == "nuclear", "the same place as the other apps");
        // The weather shows over the picture and never takes a click from the form. High contrast shows only the words.
        foreach (var sky in new[] { "clear", "cloudy", "fog", "rain", "snow" })
        {
            _prefs.Theme = "daylight"; ApplyTheme(); ShowSky(new(sky, "Toronto: " + sky, false)); UpdateLayout();
            var bits = new System.Windows.Media.Imaging.RenderTargetBitmap((int)Math.Max(1, Sky.ActualWidth), (int)Math.Max(1, Sky.ActualHeight), 96, 96, PixelFormats.Pbgra32); bits.Render(Sky);
            var pixels = new byte[bits.PixelWidth * bits.PixelHeight * 4]; bits.CopyPixels(pixels, bits.PixelWidth * 4, 0);
            Check(Sky.IsVisible && !Sky.IsHitTestVisible && pixels.Any(b => b != 0) && GateWeather.Text.EndsWith(sky), "weather picture: " + sky);
        }
        _prefs.Theme = "contrast"; ApplyTheme(); UpdateLayout(); Check(!Sky.IsVisible && GateWeather.Text.Length > 0, "weather in high contrast"); ShowSky(null); Check(GateWeather.Visibility == Visibility.Collapsed, "no weather");
        _prefs.Theme = kept; ApplyTheme();
        ShowHome(); Shown("in the workspace", "available"); Check(Shell.IsVisible, "workspace with an update notice");
        UpdateNowClicked(this, new RoutedEventArgs()); Shown("after choosing Update now", "when it is ready"); Check(_installWhenReady && !UpdateNowButton.IsEnabled, "update after download");
        UpdateLaterClicked(this, new RoutedEventArgs()); UpdateLayout(); Check(!UpdateBanner.IsVisible && SideUpdate.IsVisible && !_installWhenReady, "Later must leave a way to update");
        ShowSignIn("", null, null); Shown("on the next sign-in", "available");
        _downloading = false; AnnounceUpdate(); Shown("after a failed download", "did not finish");
        _updateBusy = false; _foundUpdate = null; AnnounceUpdate(); UpdateBanner.Visibility = Visibility.Collapsed; UpdateStatus.Text = "Update networking disabled during smoke tests."; ShowHome();
    }

    [System.Runtime.InteropServices.DllImport("user32.dll")] private static extern IntPtr SendMessage(IntPtr window, int message, IntPtr first, IntPtr second);
    [System.Runtime.InteropServices.DllImport("shell32.dll", CharSet = System.Runtime.InteropServices.CharSet.Unicode)] private static extern uint ExtractIconEx(string file, int index, out IntPtr large, out IntPtr small, uint count);
    // The taskbar uses the window's icon, or the program's icon when it is pinned. Both must be the blue and yellow logo.
    private void SmokeIcons()
    {
        void Logo(IntPtr icon, string what)
        {
            Check(icon != IntPtr.Zero, what + " icon missing");
            var picture = new FormatConvertedBitmap(System.Windows.Interop.Imaging.CreateBitmapSourceFromHIcon(icon, Int32Rect.Empty, BitmapSizeOptions.FromEmptyOptions()), PixelFormats.Bgra32, null, 0);
            // The approved mark is an amber W and white E with a small cyan bolt on dark navy.
            // Count all four colours with anti-aliasing tolerance, across small and large icon frames.
            int w = picture.PixelWidth, h = picture.PixelHeight, navy = 0, cyan = 0, amber = 0, white = 0;
            var pixels = new byte[w * h * 4]; picture.CopyPixels(pixels, w * 4, 0);
            for (int i = 0; i < pixels.Length; i += 4)
            {
                if (pixels[i + 3] < 200) continue;
                int b = pixels[i], g = pixels[i + 1], r = pixels[i + 2];
                if (r < 40 && g > 10 && g < 90 && b > g && b < 135) navy++;
                else if (r < 120 && g > 110 && b > 145 && b >= g) cyan++;
                else if (r > 195 && g > 85 && g < 220 && b < 120) amber++;
                else if (r > 215 && g > 215 && b > 215) white++;
            }
            int area = w * h;
            Check(navy > area / 2 && cyan > area / 100 && amber > area / 25 && white > area * 3 / 100,
                what + " icon is not the new EW logo: " + w + "x" + h + ", " + navy + " navy, " + cyan + " cyan, " + amber + " amber, " + white + " white");
        }
        Logo(SendMessage(new System.Windows.Interop.WindowInteropHelper(this).Handle, 0x7F, 1, IntPtr.Zero), "Window");
        ExtractIconEx(Environment.ProcessPath!, 0, out var large, out _, 1); Logo(large, "Program");
        // A pin left behind by an older version is repaired once; other shortcuts are not touched.
        var pins = Path.Combine(_data, "pins"); Directory.CreateDirectory(pins); string app = Environment.ProcessPath!, notepad = Path.Combine(Environment.SystemDirectory, "notepad.exe"), ours = Path.Combine(pins, "Electrical Workbench Windows Preview.lnk"), other = Path.Combine(pins, "Notepad.lnk");
        const string gone = @"C:\Windows\Installer\{11111111-2222-3333-4444-555555555555}\Workbench.exe";
        TaskbarShortcut.Write(ours, app, gone); TaskbarShortcut.Write(other, notepad, notepad); Check(TaskbarShortcut.Read(ours).Icon == gone, "test pin");
        Check(TaskbarShortcut.Repair(pins, app) == 1 && TaskbarShortcut.Repair(pins, app) == 0, "white taskbar pin not repaired once");
        var link = TaskbarShortcut.Read(ours); Check(string.Equals(link.Target, app, StringComparison.OrdinalIgnoreCase) && string.Equals(link.Icon, app, StringComparison.OrdinalIgnoreCase) && string.Equals(TaskbarShortcut.Read(other).Icon, notepad, StringComparison.OrdinalIgnoreCase), "repaired pin: " + link);
    }

    // A small made-up PDF, opened by the packaged reader without internet: the legend is read and five symbols are counted.
    private const string PlanPdf = """
        (() => {
          const box = (x, y) => `${x} ${y} 16 16 re S ${x} ${y} m ${x + 16} ${y + 16} l S ${x} ${y + 16} m ${x + 16} ${y} l S `, bars = (x, y) => `${x} ${y} 24 12 re S ${x} ${y + 6} m ${x + 24} ${y + 6} l S `;
          const say = (x, y, t) => `BT /F 12 Tf ${x} ${y} Td (${t}) Tj ET `, ink = '1 w ' + box(80, 380) + box(240, 300) + box(400, 160) + bars(120, 200) + bars(330, 400) + say(560, 440, 'LEGEND') + box(570, 396) + say(620, 400, 'CEILING LIGHT') + bars(566, 358) + say(620, 360, 'RECEPTACLE');
          const parts = ['<</Type/Catalog/Pages 2 0 R>>', '<</Type/Pages/Kids[3 0 R]/Count 1>>', '<</Type/Page/Parent 2 0 R/MediaBox[0 0 800 500]/Contents 4 0 R/Resources<</Font<</F 5 0 R>>>>>>', `<</Length ${ink.length}>>stream\n${ink}\nendstream`, '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>'];
          let out = '%PDF-1.4\n'; const at = parts.map((p, i) => { const n = out.length; out += `${i + 1} 0 obj${p}\nendobj\n`; return n; }), end = out.length;
          out += `xref\n0 6\n0000000000 65535 f \n${at.map(n => String(n).padStart(10, '0') + ' 00000 n \n').join('')}trailer<</Size 6/Root 1 0 R>>\nstartxref\n${end}\n%%EOF`;
          const pick = document.getElementById('ptFile'), given = new DataTransfer(); given.items.add(new File([out], 'smoke.pdf', { type: 'application/pdf' })); pick.files = given.files; pick.dispatchEvent(new Event('change'));
        })()
        """;
    private async Task SmokePlanAsync()
    {
        async Task Until(string js, string what) { for (int i = 0; i < 300; i++) { if (await ScriptAsync(js) == "true") return; await Task.Delay(100); } throw new Exception("Plan self-test: " + what + ". Page says: " + await ScriptAsync("document.body.innerText.slice(0,400)")); }
        var plan = PreviewPolicy.Tools.Single(t => t.Id == "symbol-count"); await OpenToolAsync(plan); await WaitPageAsync(plan); await ScriptAsync(PlanPdf);
        await Until("document.getElementById('ptDialog').open&&document.querySelectorAll('.pt-found li').length===2", "the PDF did not open, or its legend was not read"); await ScriptAsync("document.querySelector('#ptDialog .pt-main').click()");
        await Until("document.getElementById('ptBusy').hidden&&[...document.querySelectorAll('.pt-n')].map(n=>n.textContent).join()==='3,2'", "the symbols were not counted");
    }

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
        Check(await ScriptAsync("[...document.getElementById('ac_flc').labels].some(l=>l.textContent.trim().length>3)") == "true", "field names for screen readers");
        Check(await ScriptAsync("(()=>{const e=document.querySelector('section.active .pane.active .ewb-visual');return !e.matches('.is-waiting,.is-stale')&&e.querySelector('svg').textContent.includes('42.5 A');})()") == "true", "motor picture follows the inputs");
        // The Compressor tab: 28 A needs 35 A wire and an 80 A device, and it has its own tap. Two compressors, 28 A and 18 A, need a 53 A feeder.
        var cooling = PreviewPolicy.Tools.Single(t => t.Id == "calc-refrigeration"); await OpenToolAsync(cooling); await WaitPageAsync(cooling);
        var coolingText = JsonSerializer.Deserialize<string>(await ScriptAsync("(()=>{const open=()=>document.querySelector('#s28 .pane.active'),one=open(),first=one.querySelector('#rn_rla')?one.querySelector('.live-grid').textContent+'|'+one.querySelector('.tap-panel').textContent+'|'+one.querySelector('.ewb-visual').matches('.is-waiting,.is-stale'):'wrong tab';document.querySelectorAll('#s28 .tabs>button')[6].click();return first+'|'+open().querySelector('.tap-panel').textContent;})()")) ?? "";
        foreach (var want in new[] { "35 A", "100 A switch, 80 A fuses", "|false|", "for 53 A", "Compressor 2:" }) Check(coolingText.Contains(want), "compressor worksheet: " + want + " in " + coolingText);
        await OpenToolAsync(motors); await WaitPageAsync(motors);
        Check(_username == "smoke-one" && SyncOn && SecretBox.Password.Length == 0, "account state after sign-in");
        Check(File.Exists(SignInFile) && !Encoding.UTF8.GetString(File.ReadAllBytes(SignInFile)).Contains("smoke") && SavedSignIn.Load(SignInFile, Unprotect)?.Password == portal.Password, "Windows encryption of the saved sign-in");
        Check(await FetchAsync(calculator, "POST") == "200", "calculator request");
        Check(await FetchAsync("/api/profile/password", "PUT") == "403" && !portal.Calls.Any(c => c.StartsWith("PUT")), "a worksheet could change the account");
        Check(await FetchAsync("/api/desktop/find-place?q=Barrie") == "200" && await FetchAsync("/api/desktop/weather/lightning/202612251920/-8871000/5530000/350000") == "200" && portal.Calls.Contains("GET /geomet"), "place lookup and lightning picture");
        // Business pages follow the portal's answer.
        await UntilAsync(() => _access.SystemDesigner, "business access"); ShowTools();
        Check(_shown == PreviewPolicy.AllTools.Count - 1 && !_access.Offers("field-operations"), "a page this account cannot open was offered");
        portal.Access = "{\"fieldOperations\":true,\"systemDesigner\":true,\"recordsDeletedOn\":\"2027-06-27\"}"; await LoadAccessAsync(); Check(_shown == PreviewPolicy.AllTools.Count, "a page this account can open was hidden");
        ShowHome(); Check(((StackPanel)HomeHost.Children[0]).Children.OfType<TextBlock>().First().Text.EndsWith("June 27, 2027"), "deletion notice"); portal.Access = "{}"; await LoadAccessAsync();
        // Hours saved earlier in this self-test must reach the linked account.
        await OpenToolAsync(career); await WaitPageAsync(career);
        await UntilAsync(() => portal.Synced.TryGetValue("smoke-one/hours", out var h) && h.Count == 1 && h[0].Contains("7.5"), "hours sync");

        // Online pages receive the same session, and an ended session is renewed without asking.
        await OpenOnlineAsync("/project-calculations.html", null);
        await UntilAsync(() => Online.CoreWebView2?.Source.EndsWith("/project-calculations.html", StringComparison.Ordinal) == true && OnlineAddress == OnlinePolicy.Host, "online page");
        Check((await Online.CoreWebView2!.CookieManager.GetCookiesAsync(OnlinePolicy.Origin + "/")).Single(c => c.Name == "JSESSIONID").Value == portal.Session.Split('=')[1], "online session");
        var kept = await Online.CoreWebView2.ExecuteScriptAsync("localStorage.getItem('ewb.smoke.v1')"); bool moved = File.Exists(Path.Combine(_data, "site-move.done"));
        // The first try is given no time here, so this also proves that a slow PC gets a second one before the page opens.
        Check(kept == "\"kept\"" && moved && SiteMove.Tries == 2, "work saved under the former address (marked as copied: " + moved + ", found: " + kept + ", tries: " + SiteMove.Tries + ", last error: " + SiteMove.LastProblem + ")");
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
            await Wide(1920, 1040); ShowSignIn("Sign in with your Electrical Workbench account.", null, null); GateCloud.Text = "Cloud connected"; GateDot.Fill = new SolidColorBrush(Color.FromRgb(110, 231, 160)); await Shot("1-sign-in"); foreach (var id in new[] { "daylight", "contrast" }) { _prefs.Theme = id; ApplyTheme(); await Shot("1-sign-in-" + id); } _prefs.Theme = "midnight"; ApplyTheme(); await Wide(700, 800); await Shot("1-sign-in-narrow"); await Wide(1920, 1040); ShowUpdate("Version 9.9.9 is available and is downloading. You can keep working.", "Update now", "Later"); UpdateProgressBar.Value = 45; UpdateProgressBar.Visibility = Visibility.Visible; await Shot("1b-sign-in-update"); UpdateProgressBar.Visibility = UpdateBanner.Visibility = Visibility.Collapsed;
            _profile = "{\"displayName\":\"Bryn\",\"subscriptionTier\":\"TIER_4\"}"; _state = Link.Online; SetUser("bryn"); _todaySky = new("snow", "Toronto: Light snow, −3 °C · Environment Canada", false); _todayNews = "Sample bulletin title (December 1, 2026)"; _prefs.SyncAccount = "bryn"; _lastProject = ("bryn", "North plant MCC", "December 28"); ShowHome(); await Shot("2-home");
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
