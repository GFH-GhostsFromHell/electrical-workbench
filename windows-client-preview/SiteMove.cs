using Microsoft.Web.WebView2.Core;
using System.IO;
using System.Text;

namespace Workbench.WindowsPreview;

/// The online pages keep drafts under the portal's address, so changing that address would hide them.
/// This copies them across once, on this PC: both pages are blank ones made here, and every request they
/// make is answered here, so nothing reaches the internet. The old copy is left in place.
/// Worksheets packaged in the app have their own address and are not affected.
internal static class SiteMove
{
    private const string Page = "/site-move";
    /// Why the last copy did not complete. Read by the self-test.
    internal static string LastProblem { get; private set; } = "none";
    /// How many tries the last copy took. Read by the self-test.
    internal static int Tries { get; private set; }
    // The longest wait for each step. A slow PC gets a second, longer try with a fresh page before any online page can open.
    private static readonly TimeSpan First = TimeSpan.FromSeconds(6), Second = TimeSpan.FromSeconds(15);
    private static readonly string Script = new StreamReader(typeof(SiteMove).Assembly.GetManifestResourceStream("site-move.js")!).ReadToEnd();

    /// A copy that does not complete is tried once more, then again next time. It never stops the online workspace from opening.
    /// The self-test sets `first` to zero, so its first try always runs out of time.
    internal static async Task RunAsync(CoreWebView2Environment environment, IntPtr window, string data, string before = "", TimeSpan? first = null)
    {
        var done = Path.Combine(data, "site-move.done");
        if (File.Exists(done)) return;
        Tries = 0;
        foreach (var limit in new[] { first ?? First, Second })
        {
            Tries++;
            if (!await CopyAsync(environment, window, before, limit)) continue;
            try { await File.WriteAllTextAsync(done, DateTime.UtcNow.ToString("O")); } catch (Exception ex) { LastProblem = ex.GetType().Name + ": " + ex.Message; ErrorLog.Write(ex); }
            return;
        }
    }

    private static async Task<bool> CopyAsync(CoreWebView2Environment environment, IntPtr window, string before, TimeSpan limit)
    {
        CoreWebView2Controller? controller = null;
        try
        {
            // A separate hidden page in the same profile, so it leaves nothing behind the Back button.
            controller = await environment.CreateCoreWebView2ControllerAsync(window); controller.IsVisible = false;
            var web = controller.CoreWebView2;
            web.AddWebResourceRequestedFilter("*", CoreWebView2WebResourceContext.All, CoreWebView2WebResourceRequestSourceKinds.All);
            web.WebResourceRequested += (_, e) =>
            {
                bool page = e.Request.Uri is OnlinePolicy.FormerOrigin + Page or OnlinePolicy.Origin + Page;
                e.Response = environment.CreateWebResourceResponse(new MemoryStream(Encoding.UTF8.GetBytes(page ? "<!doctype html><title>Electrical Workbench</title>" : "")), page ? 200 : 404, page ? "OK" : "Not Found", "Content-Type: text/html; charset=utf-8\r\nCache-Control: no-store");
            };
            async Task<string> AskAsync(string origin, string expression)
            {
                var arrived = new TaskCompletionSource<bool>();
                void Arrived(object? _, CoreWebView2NavigationCompletedEventArgs e) => arrived.TrySetResult(e.IsSuccess);
                web.NavigationCompleted += Arrived;
                try { web.Navigate(origin + Page); return await arrived.Task.WaitAsync(limit) ? await web.ExecuteScriptAsync(Script + "\n;" + expression).WaitAsync(limit) : "null"; }
                finally { web.NavigationCompleted -= Arrived; }
            }
            var items = await AskAsync(OnlinePolicy.FormerOrigin, before + "EWBSiteMove.collect(localStorage)");
            if (!items.StartsWith('{')) { LastProblem = "the former address could not be read: " + items; return false; }
            if (items != "{}" && await AskAsync(OnlinePolicy.Origin, "EWBSiteMove.merge(localStorage," + items + ").failed") != "0") { LastProblem = "the new address did not take everything"; return false; }
            return true;
        }
        catch (Exception ex) { LastProblem = ex.GetType().Name + ": " + ex.Message; ErrorLog.Write(ex); return false; }
        finally { try { controller?.Close(); } catch (Exception ex) { ErrorLog.Write(ex); } }
    }
}
