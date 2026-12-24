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
    public string User = "smoke-one";
    public readonly Dictionary<string, List<string>> Synced = new();
    public readonly List<string> Calls = new();
    public bool Expired;

    public void Attach(CoreWebView2Environment environment, CoreWebView2 web)
    {
        web.AddWebResourceRequestedFilter("*", CoreWebView2WebResourceContext.All, CoreWebView2WebResourceRequestSourceKinds.All);
        web.WebResourceRequested += (_, e) =>
        {
            bool signIn = OnlinePolicy.IsSignInPage(e.Request.Uri);
            string html = !OnlinePolicy.IsPortal(e.Request.Uri) ? "" : signIn
                ? "<!doctype html><title>Sign in</title><button id=go onclick=\"document.cookie='SMOKE=ok;path=/;secure';location.href='/portal.html'\">Sign in</button>"
                : "<!doctype html><title>Portal page</title><p>Signed-in page</p>";
            e.Response = environment.CreateWebResourceResponse(new MemoryStream(Encoding.UTF8.GetBytes(html)), html == "" ? 403 : 200, html == "" ? "Forbidden" : "OK", "Content-Type: text/html; charset=utf-8");
        };
    }

    protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken stop)
    {
        var path = request.RequestUri!.AbsolutePath; lock (Calls) Calls.Add(request.Method + " " + path);
        static HttpResponseMessage Json(string body) => new(HttpStatusCode.OK) { Content = new StringContent(body, Encoding.UTF8, "application/json") };
        if (path.StartsWith("/api/public/", StringComparison.Ordinal)) return Json("{}");
        if (Expired || !request.Headers.TryGetValues("Cookie", out var cookies) || !cookies.Any(c => c.Contains("SMOKE=ok"))) return new HttpResponseMessage(HttpStatusCode.Found);
        if (path == "/api/profile") return Json(JsonSerializer.Serialize(new { username = User, subscriptionTier = "TIER_3" }));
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
        throw new TimeoutException("Online self-test stopped at: " + what + " | user " + _username + " | active " + _active?.Id + " | status " + StatusText.Text + " | bridge " + _bridgeProblem + " | calls " + string.Join(", ", _smokePortal?.Calls.TakeLast(12) ?? []) + " | worksheet " + page + " | online " + Online.CoreWebView2?.Source);
    }
    private async Task<string> ScriptAsync(string js) => await Worksheet.CoreWebView2.ExecuteScriptAsync(js);
    private async Task SmokeSignInAsync()
    {
        await UntilAsync(() => Online.CoreWebView2 != null && OnlinePolicy.IsSignInPage(Online.CoreWebView2.Source) && StatusText.Text.StartsWith("Sign in with"), "sign-in page");
        await Online.CoreWebView2!.ExecuteScriptAsync("document.getElementById('go').click()");
        await UntilAsync(() => _username == _smokePortal!.User, "account name");
    }

    private async Task SmokeOnlineAsync()
    {
        _smokePortal = new SmokePortal();
        var motors = PreviewPolicy.Tools.Single(t => t.Id == "calc-motors");
        // Not signed in: the calculator sends the person to sign-in, then brings them back to the same calculator.
        await OpenToolAsync(motors); await SmokeSignInAsync();
        await UntilAsync(() => WorksheetPane.Visibility == Visibility.Visible && _active?.Id == "calc-motors", "return to the calculator"); await WaitPageAsync(motors);
        await UntilAsync(() => _smokePortal.Calls.Count(c => c == "GET /api/profile") >= 2, "calculator account check");
        if (await ScriptAsync("document.querySelector('.section.active')?.id==='s28'") != "true") throw new Exception("Signed-in CEC calculator did not open.");
        if (!SyncOn || !AccountText.Text.Contains("smoke-one")) throw new Exception("Agreed sync was not turned on.");
        await ScriptAsync("fetch('/api/calculators/motor',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'}).then(r=>r.json()).then(x=>window.smokeCalc=x.smokeCalculator)");
        for (int i = 0; i < 50 && await ScriptAsync("window.smokeCalc===true") != "true"; i++) await Task.Delay(100);
        if (await ScriptAsync("window.smokeCalc===true") != "true") throw new Exception("Calculator request did not reach the portal.");
        await ScriptAsync("fetch('/api/profile/password',{method:'PUT',body:'{}'}).then(r=>window.smokePut=r.status)");
        for (int i = 0; i < 50 && await ScriptAsync("window.smokePut||0") == "0"; i++) await Task.Delay(100);
        if (await ScriptAsync("window.smokePut") != "403" || _smokePortal.Calls.Any(c => c.StartsWith("PUT"))) throw new Exception("A worksheet could change the account.");

        // Hours saved earlier in this self-test must reach the linked account.
        var career = PreviewPolicy.Tools.Single(t => t.Id == "trade-career"); await OpenToolAsync(career); await WaitPageAsync(career);
        await UntilAsync(() => _smokePortal.Synced.TryGetValue("smoke-one/hours", out var h) && h.Count == 1 && h[0].Contains("7.5"), "hours sync");

        // An online tool opens the page that was asked for after sign-in.
        await SignOutAsync(); if (_username != null || HomePane.Visibility != Visibility.Visible) throw new Exception("Sign out did not finish.");
        _smokePortal.User = "smoke-two"; await OpenOnlineAsync("/", null); _pendingOnline = "/project-calculations.html"; await SmokeSignInAsync();
        await UntilAsync(() => Online.CoreWebView2.Source.EndsWith("/project-calculations.html", StringComparison.Ordinal), "requested online page");
        // A second person on the same PC must not send or receive the first person's records.
        if (SyncOn) throw new Exception("A second account was linked to another person's records.");
        await OpenToolAsync(career); await WaitPageAsync(career); await Task.Delay(1500);
        if (_smokePortal.Synced.Keys.Any(k => k.StartsWith("smoke-two/"))) throw new Exception("Records reached the wrong account.");

        // An expired session returns to signed out and keeps local records.
        _smokePortal.Expired = true; await ScriptAsync("fetch('/api/profile')"); await UntilAsync(() => _username == null, "expired session");
        if (!(await ScriptAsync("document.getElementById('tot').textContent")).Contains("7.5")) throw new Exception("Local records were lost with the session.");
        _smokePortal = null; _prefs.SyncAccount = null;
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
            ShowHome(); _filter = "all"; SearchBox.Text = ""; RenderTools(); ToolScroll.ScrollToTop(); await Shot("home");
            ToolScroll.ScrollToVerticalOffset(1500); await Shot("home-scrolled");
            _prefs.Dark = true; ApplyTheme(); SearchBox.Text = "motor"; ToolScroll.ScrollToTop(); await Shot("search-dark");
            _prefs.Dark = false; ApplyTheme(); SearchBox.Text = ""; Width = 620; await Shot("narrow");
        }
        catch (Exception ex) { File.WriteAllText(Path.Combine(folder, "ewb-screen-error.txt"), ex.Message); }
    }
}
