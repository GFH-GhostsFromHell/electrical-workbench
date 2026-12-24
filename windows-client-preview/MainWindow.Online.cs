using Microsoft.Web.WebView2.Core;
using Microsoft.Win32;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Threading;

namespace Workbench.WindowsPreview;

// Signed-in workspace: the existing portal in its own browser profile, plus a narrow bridge for local worksheets.
public partial class MainWindow
{
    private PortalGateway? _gateway;
    private Task? _initializeOnline;
    private string? _username, _pendingOnline;
    private Tool? _returnTool;
    private bool _askedToSync;
    private bool SyncOn => !_prefs.SyncPaused && OnlinePolicy.SyncAllowed(_username, _prefs.SyncAccount);

    private SmokePortal? _smokePortal;
    // Self-tests never reach the network: online features stay off unless the built-in stand-in is active.
    private bool OnlineReady => !_isSmoke || _smokePortal != null;
    private bool Confirm(string text, string title) => _isSmoke || MessageBox.Show(this, text, title, MessageBoxButton.YesNo, MessageBoxImage.Question, MessageBoxResult.No) == MessageBoxResult.Yes;

    private PortalGateway Gateway => _gateway ??= _isSmoke ? new PortalGateway(_smokePortal ?? throw new InvalidOperationException("Online is off during self-tests.")) : new PortalGateway();

    private async Task InitializeOnlineAsync()
    {
        var environment = await CoreWebView2Environment.CreateAsync(userDataFolder: Path.Combine(_data, "online"));
        await Online.EnsureCoreWebView2Async(environment);
        var web = Online.CoreWebView2;
        web.Settings.AreHostObjectsAllowed = false; web.Settings.IsWebMessageEnabled = false; web.Settings.AreDevToolsEnabled = false;
        // The person may let Edge WebView2 remember the portal password; Windows encrypts it for this user.
        web.Settings.IsPasswordAutosaveEnabled = true; web.Settings.IsGeneralAutofillEnabled = false;
        web.NavigationStarting += (_, e) =>
        {
            if (OnlinePolicy.PageAllowed(e.Uri)) { OnlineAddress.Text = "Loading " + OnlinePolicy.AddressHost(e.Uri) + "… The first page can take up to a minute."; return; }
            e.Cancel = true;
            if (e.IsUserInitiated) OpenExternal(e.Uri); else StatusText.Text = "A page outside the Workbench portal was blocked.";
        };
        web.FrameNavigationStarting += (_, e) => e.Cancel = e.Uri != "about:blank" && !OnlinePolicy.PageAllowed(e.Uri);
        web.NewWindowRequested += (_, e) => { e.Handled = true; if (OnlinePolicy.IsPortal(e.Uri)) web.Navigate(e.Uri); else if (e.IsUserInitiated) OpenExternal(e.Uri); };
        web.PermissionRequested += (_, e) => e.State = CoreWebView2PermissionState.Deny;
        web.DownloadStarting += SaveDownload;
        web.NavigationCompleted += async (_, e) => await OnlineArrivedAsync(e);
        _smokePortal?.Attach(environment, web);
    }

    private async Task OpenOnlineAsync(string path, Tool? tool)
    {
        if (!OnlineReady) return;
        int epoch = ++_epoch; _active = null; ShowPane(OnlinePane); OnlineTitle.Text = tool?.Name ?? "Online workspace"; OnlineAddress.Text = "";
        if (tool != null) { _prefs.Remember(tool.Id); SavePrefs(); _returnTool = null; }
        _pendingOnline = path == "/" ? null : path;
        StatusText.Text = "Online. Your plan decides which online tools are available.";
        try { _initializeOnline ??= InitializeOnlineAsync(); await _initializeOnline; if (epoch == _epoch) Online.CoreWebView2.Navigate(OnlinePolicy.Origin + path); }
        catch (Exception ex) { _initializeOnline = null; if (epoch == _epoch) StatusText.Text = "The online workspace could not start: " + ex.Message; }
    }

    private async Task OnlineArrivedAsync(CoreWebView2NavigationCompletedEventArgs e)
    {
        var at = Online.CoreWebView2.Source;
        if (!e.IsSuccess)
        {
            if (e.WebErrorStatus == CoreWebView2WebErrorStatus.OperationCanceled) return;
            OnlineAddress.Text = e.HttpStatusCode is 401 or 403 ? "This page is not included in your plan, or you need to sign in again." : e.HttpStatusCode == 404 ? "This page is not on the portal." : "The portal could not be reached. Check your connection, then select Reload. Local tools still work.";
            return;
        }
        OnlineAddress.Text = OnlinePolicy.AddressHost(at) ?? "";
        if (OnlinePolicy.IsSignInPage(at)) { SetUser(null); StatusText.Text = "Sign in with your Electrical Workbench username and password."; return; }
        if (!OnlinePolicy.IsPortal(at) || OnlinePolicy.IsPublicPage(at)) return;
        if (_username == null)
        {
            var name = await Gateway.UsernameAsync(await SessionCookieAsync(), _stop.Token);
            if (_stop.IsCancellationRequested) return;
            SetUser(name);
            if (name != null) AskToSync();
        }
        if (_username != null && _returnTool is { } tool && OnlinePane.Visibility == Visibility.Visible) { _returnTool = null; await OpenToolAsync(tool); return; }
        var next = OnlinePolicy.AfterSignIn(at, _pendingOnline); _pendingOnline = null;
        if (next != null) Online.CoreWebView2.Navigate(OnlinePolicy.Origin + next);
    }

    private void SetUser(string? name) { if (_username == name) return; _username = name; if (name == null) _askedToSync = false; AccountChanged(); }
    private void AccountChanged()
    {
        bool on = _username != null;
        AccountText.Text = on ? "Signed in as " + _username + (SyncOn ? " · records sync" : " · records not syncing") : "Not signed in";
        OnlineButton.Content = on ? "Online workspace" : "Sign in / online workspace";
        SyncButton.Content = SyncOn ? "Sync: on" : "Sync: off"; SyncButton.Visibility = SignOutButton.Visibility = on ? Visibility.Visible : Visibility.Collapsed;
        if (HomePane.Visibility == Visibility.Visible) RenderTools();
    }

    private void AskToSync()
    {
        if (_askedToSync || SyncOn || _prefs.SyncPaused) return; _askedToSync = true;
        if (_prefs.SyncAccount is { } other) { StatusText.Text = "Records on this PC belong to " + other + ", so they will not sync with " + _username + "."; return; }
        if (!Confirm("Sync the records saved on this PC with your account, " + _username + "?\n\nThis covers projects, hours, test sheets, safety records and hazard photos, and brings in records from your other Workbench apps. Choose No on a shared PC. You can change this later with the Sync button.", "Sync records")) return;
        _prefs.SyncAccount = _username; _prefs.SyncPaused = false; SavePrefs(); AccountChanged();
    }

    private void SyncClicked(object s, RoutedEventArgs e)
    {
        if (_username == null) return;
        if (SyncOn)
        {
            if (!Confirm("Stop syncing this PC's records? Records already saved here and in your account stay where they are.", "Sync records")) return;
            // The link to the account is kept as a marker, so another account can never receive these records.
            _prefs.SyncPaused = true; SavePrefs(); AccountChanged(); return;
        }
        if (OnlinePolicy.SyncAllowed(_username, _prefs.SyncAccount)) { _prefs.SyncPaused = false; SavePrefs(); AccountChanged(); return; }
        _askedToSync = false; AskToSync();
    }

    private async void SignOutClicked(object s, RoutedEventArgs e) => await SignOutAsync();
    private async Task SignOutAsync()
    {
        var clear = CoreWebView2BrowsingDataKinds.Cookies;
        if (Confirm("Also remove any password saved for the portal on this PC?\n\nChoose Yes on a shared PC.", "Sign out")) clear |= CoreWebView2BrowsingDataKinds.PasswordAutosave;
        try { if (_initializeOnline != null) { await _initializeOnline; await Online.CoreWebView2.Profile.ClearBrowsingDataAsync(clear); } }
        catch (Exception ex) { StatusText.Text = "Sign out did not finish: " + ex.Message; return; }
        SetUser(null); _pendingOnline = null; _returnTool = null; ShowHome(); StatusText.Text = "Signed out on this PC. Saved records stay here.";
    }

    private async Task<string?> SessionCookieAsync()
    {
        if (_initializeOnline is not { IsCompletedSuccessfully: true }) return null;
        var cookies = await Online.CoreWebView2.CookieManager.GetCookiesAsync(OnlinePolicy.Origin + "/api/");
        var parts = cookies.Where(c => !(c.Name + c.Value).Any(ch => ch is ';' or ',' || char.IsControl(ch))).Select(c => c.Name + "=" + c.Value).ToList();
        return parts.Count == 0 ? null : string.Join("; ", parts);
    }

    private string _bridgeProblem = "none";
    // Answers /api/ calls made by packaged worksheets. Everything not listed in OnlinePolicy is refused.
    private async Task AnswerAccountRequestAsync(CoreWebView2Environment environment, CoreWebView2WebResourceRequestedEventArgs e)
    {
        var hold = e.GetDeferral();
        try
        {
            PortalReply reply;
            try
            {
                var kind = OnlinePolicy.Classify(e.Request.Method, e.Request.Uri);
                if (!OnlineReady) reply = PortalGateway.Error(401, "Sign in to your account.");
                else if (kind == OnlinePolicy.Api.Refused) reply = PortalGateway.Error(403, "Not available in this app.");
                else if (kind != OnlinePolicy.Api.Public && _username == null) reply = PortalGateway.Error(401, "Sign in to your account.");
                else if (kind == OnlinePolicy.Api.Sync && !SyncOn) reply = PortalGateway.Error(403, "Sync is off for this account on this PC.");
                else
                {
                    byte[]? body = null;
                    if (e.Request.Method == "POST" && e.Request.Content is { } content) { using var copy = new MemoryStream(); await content.CopyToAsync(copy, _stop.Token); body = copy.ToArray(); }
                    var asked = _username;
                    reply = await Gateway.SendAsync(e.Request.Method, e.Request.Uri, body, kind == OnlinePolicy.Api.Public ? null : await SessionCookieAsync(), _stop.Token);
                    _bridgeProblem = "last " + e.Request.Method + " " + new Uri(e.Request.Uri).AbsolutePath + " " + reply.Status;
                    if (reply.Status == 401 && kind != OnlinePolicy.Api.Public && asked == _username) { SetUser(null); StatusText.Text = "Your sign-in expired. Records stay on this PC until you sign in again."; }
                }
            }
            catch (Exception ex) { _bridgeProblem = ex.GetType().Name + ": " + ex.Message; reply = PortalGateway.Error(503, "Portal unavailable."); }
            if (_stop.IsCancellationRequested) return;
            var reason = Enum.IsDefined((HttpStatusCode)reply.Status) ? ((HttpStatusCode)reply.Status).ToString() : "Error";
            e.Response = environment.CreateWebResourceResponse(new MemoryStream(reply.Body), reply.Status, reason, "Content-Type: application/json\r\nCache-Control: no-store");
        }
        catch (Exception ex) { _bridgeProblem = ex.GetType().Name + ": " + ex.Message; }
        finally { hold.Complete(); }
    }

    // Every export asks where to save. Only document types are accepted, and nothing is opened automatically.
    private async void SaveDownload(object? sender, CoreWebView2DownloadStartingEventArgs e)
    {
        var hold = e.GetDeferral();
        try
        {
            e.Handled = true;
            var name = OnlinePolicy.SafeFileName(Path.GetFileName(e.ResultFilePath));
            if (name == null) { e.Cancel = true; StatusText.Text = "That file type cannot be saved from the app."; return; }
            if (_isSmoke) { if (_smokeSave == null) e.Cancel = true; else e.ResultFilePath = _smokeSave; return; }
            // Let the browser event return before a modal window opens.
            await Dispatcher.Yield();
            if (AskWhere(name) is not { } path) { e.Cancel = true; return; }
            e.ResultFilePath = path;
            var work = e.DownloadOperation;
            work.StateChanged += (_, _) => { if (work.State == CoreWebView2DownloadState.Completed) StatusText.Text = "Saved " + Path.GetFileName(path) + "."; else if (work.State == CoreWebView2DownloadState.Interrupted) StatusText.Text = "The file was not saved."; };
        }
        catch (Exception ex) { e.Cancel = true; StatusText.Text = "The file was not saved: " + ex.Message; }
        finally { hold.Complete(); }
    }
    private string? AskWhere(string name)
    {
        var extension = Path.GetExtension(name);
        var dialog = new SaveFileDialog { FileName = name, DefaultExt = extension, AddExtension = true, OverwritePrompt = true, Filter = extension.TrimStart('.').ToUpperInvariant() + " file|*" + extension };
        return dialog.ShowDialog(this) == true ? dialog.FileName : null;
    }

    private async void PdfClicked(object s, RoutedEventArgs e)
    {
        var web = OnlinePane.Visibility == Visibility.Visible ? Online.CoreWebView2 : Worksheet.CoreWebView2; if (web == null) return;
        var title = (OnlinePane.Visibility == Visibility.Visible ? OnlineTitle.Text : WorksheetTitle.Text) + " " + DateTime.Now.ToString("yyyy-MM-dd") + ".pdf";
        if (AskWhere(OnlinePolicy.SafeFileName(title) ?? "worksheet.pdf") is not { } path) return;
        try { StatusText.Text = await web.PrintToPdfAsync(path) ? "Saved " + Path.GetFileName(path) + "." : "The PDF was not saved. Close it if it is open, then try again."; }
        catch (Exception ex) { StatusText.Text = "The PDF was not saved: " + ex.Message; }
    }
    private void PrintClicked(object s, RoutedEventArgs e) { try { Worksheet.CoreWebView2?.ShowPrintUI(); } catch (Exception ex) { StatusText.Text = "Print could not start: " + ex.Message; } }

    private string? _smokeOpened;
    private void OpenExternal(string? url)
    {
        if (_isSmoke) { _smokeOpened = url; return; }
        if (!OnlinePolicy.ExternalAllowed(url)) { StatusText.Text = "That link is not a secure web address, so it was not opened."; return; }
        try { using var p = Process.Start(new ProcessStartInfo(new Uri(url!).AbsoluteUri) { UseShellExecute = true }); StatusText.Text = "Opened " + OnlinePolicy.AddressHost(url) + " in your browser."; }
        catch (Exception ex) { StatusText.Text = "The link could not be opened: " + ex.Message; }
    }
    private async void OnlineClicked(object s, RoutedEventArgs e) { _returnTool = null; await OpenOnlineAsync("/portal.html", null); }
    private async void OnlineVersionClicked(object s, RoutedEventArgs e) { if (_active is { } tool) await OpenOnlineAsync("/" + tool.Route, null); }
    private void OnlineBackClicked(object s, RoutedEventArgs e) { if (Online.CoreWebView2?.CanGoBack == true) Online.CoreWebView2.GoBack(); }
    private void OnlineReloadClicked(object s, RoutedEventArgs e) => Online.CoreWebView2?.Reload();
}
