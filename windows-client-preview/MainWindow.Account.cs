using System.IO;
using System.Security.Cryptography;
using System.Text;
using System.Windows;
using Microsoft.Web.WebView2.Core;

namespace Workbench.WindowsPreview;

// Sign-in, remembered sign-in and offline use. Matches the JavaFX app: sign in once, then keep working without internet.
public partial class MainWindow
{
    private enum Link { None, Connecting, Online, Offline }
    private Link _state = Link.None;
    private SavedSignIn? _saved;
    private string? _session;
    private Task<SignInOutcome>? _renewing;
    private DateTime _retryAfter;
    private static readonly byte[] Purpose = Encoding.UTF8.GetBytes("GFH.ElectricalWorkbench.WindowsPreview.sign-in.v1");
    private string SignInFile => Path.Combine(_data, "sign-in.bin");
    private static byte[] Protect(byte[] b) => ProtectedData.Protect(b, Purpose, DataProtectionScope.CurrentUser);
    private static byte[] Unprotect(byte[] b) => ProtectedData.Unprotect(b, Purpose, DataProtectionScope.CurrentUser);

    private void ShowSignIn(string reason, Tool? tool, string? online)
    {
        ++_epoch; _active = null; _returnTool = tool; _pendingOnline = online; _webSignIn = false;
        SignInReason.Text = reason + " Local tools work without an account."; SignInMessage.Text = ""; SecretBox.Clear(); ShowPane(SignInPane);
        StatusText.Text = "Use your existing Electrical Workbench account.";
        if (LoginBox.Text.Length == 0) LoginBox.Focus(); else SecretBox.Focus();
    }

    private async void SignInClicked(object s, RoutedEventArgs e) => await SignInFormAsync();
    private async Task SignInFormAsync()
    {
        string login = LoginBox.Text.Trim(), secret = SecretBox.Password; bool remember = RememberBox.IsChecked == true;
        if (login.Length == 0 || secret.Length == 0) { SignInMessage.Text = "Enter your username and password."; return; }
        SignInButton.IsEnabled = false; SignInButton.Content = "Signing in…"; SignInMessage.Text = "The first sign-in of the day can take up to a minute while the server starts.";
        try
        {
            var reply = await Gateway.SignInAsync(login, secret, _stop.Token); if (_stop.IsCancellationRequested) return;
            if (reply.Outcome != SignInOutcome.Ok) { SignInMessage.Text = reply.Outcome == SignInOutcome.Rejected ? "That username or password is not right." : "The server could not be reached. Check your connection and try again. Local tools still work."; return; }
            SecretBox.Clear(); SignInMessage.Text = ""; ForgetSignIn(); _session = reply.Cookie; _state = Link.Online;
            if (remember)
            {
                _saved = new(OnlinePolicy.Origin, login, secret, reply.Username!, reply.Profile!);
                if (!_saved.Save(SignInFile, Protect)) { _saved = null; StatusText.Text = "Signed in. Windows could not save the sign-in, so you will need to sign in next time."; }
            }
            await SignedInAsync(reply.Username!, false);
        }
        finally { SignInButton.IsEnabled = true; SignInButton.Content = "Sign in"; }
    }
    private async void WebSignInClicked(object s, RoutedEventArgs e) => await OpenOnlineAsync("/", null, true);

    // After any successful sign-in: offer sync once, then return to whatever the person was opening.
    private async Task SignedInAsync(string name, bool fromWeb)
    {
        SetUser(name); AskToSync();
        var tool = _returnTool; var page = _pendingOnline; _returnTool = null;
        if (tool != null) await OpenToolAsync(tool);
        else if (page != null || fromWeb) await OpenOnlineAsync(page ?? "/portal.html", null);
        else { ShowHome(); StatusText.Text = "Signed in as " + name + "."; }
    }

    private async Task RestoreSignInAsync()
    {
        _saved = SavedSignIn.Load(SignInFile, Unprotect); if (_saved == null) return;
        LoginBox.Text = _saved.Login; _state = Link.Connecting; SetUser(_saved.Username); await RenewSessionAsync();
    }

    // One renewal at a time. After a failed connection, waits before trying again so background sync cannot hammer the server.
    private Task<SignInOutcome> RenewSessionAsync()
    {
        if (_renewing is { IsCompleted: false }) return _renewing;
        if (_saved == null) return Task.FromResult(SignInOutcome.Rejected);
        if (DateTime.UtcNow < _retryAfter) return Task.FromResult(SignInOutcome.Unavailable);
        return _renewing = Renew(_saved);
        async Task<SignInOutcome> Renew(SavedSignIn saved)
        {
            var reply = await Gateway.SignInAsync(saved.Login, saved.Password, _stop.Token);
            if (_stop.IsCancellationRequested || !ReferenceEquals(saved, _saved)) return SignInOutcome.Unavailable;
            if (reply.Outcome == SignInOutcome.Ok && reply.Username == saved.Username)
            {
                _session = reply.Cookie; _state = Link.Online; if (reply.Profile != saved.Profile) { _saved = saved with { Profile = reply.Profile! }; _saved.Save(SignInFile, Protect); }
                AccountChanged(); await PushSessionAsync(); return SignInOutcome.Ok;
            }
            if (reply.Outcome == SignInOutcome.Unavailable) { _session = null; _state = Link.Offline; _retryAfter = DateTime.UtcNow.AddSeconds(45); AccountChanged(); return SignInOutcome.Unavailable; }
            ForgetSignIn(); SetUser(null); StatusText.Text = "Your saved password no longer works. Sign in again. Records on this PC are safe."; return SignInOutcome.Rejected;
        }
    }

    private async Task<PortalReply> SendSignedInAsync(OnlinePolicy.Api kind, string method, string url, byte[]? body)
    {
        var asked = _username;
        // The last verified profile opens worksheets straight away. The portal still checks every calculation and record.
        if (kind == OnlinePolicy.Api.Profile && _saved != null && _state != Link.Online) { _ = RenewSessionAsync(); return new(200, Encoding.UTF8.GetBytes(_saved.Profile)); }
        var cookie = await SessionCookieAsync();
        var reply = cookie == null ? PortalGateway.Error(401, "") : await Gateway.SendAsync(method, url, body, cookie, _stop.Token);
        if (reply.Status == 401 && _saved != null && asked == _username)
        {
            _session = null; var renewed = await RenewSessionAsync();
            if (renewed == SignInOutcome.Ok) reply = await Gateway.SendAsync(method, url, body, _session, _stop.Token);
            else if (renewed == SignInOutcome.Unavailable) reply = PortalGateway.Error(503, "This calculation needs internet. Try again when you are connected.");
        }
        if (reply.Status == 401 && asked == _username && _username != null) { SetUser(null); StatusText.Text = "Your sign-in expired. Records stay on this PC until you sign in again."; }
        else if (reply.Status == 503 && _state == Link.Online) { _state = Link.Offline; AccountChanged(); }
        else if (reply.Status is >= 200 and < 500 && reply.Status != 401 && _state == Link.Offline) { _state = Link.Online; AccountChanged(); }
        return reply.Status == 503 && kind == OnlinePolicy.Api.Profile && _saved != null ? new(200, Encoding.UTF8.GetBytes(_saved.Profile)) : reply;
    }

    private async Task<string?> SessionCookieAsync()
    {
        if (_session != null) return _session;
        if (_saved != null || _initializeOnline is not { IsCompletedSuccessfully: true }) return null;
        var cookies = await Online.CoreWebView2.CookieManager.GetCookiesAsync(OnlinePolicy.Origin + "/api/");
        var parts = cookies.Where(c => !(c.Name + c.Value).Any(ch => ch is ';' or ',' || char.IsControl(ch))).Select(c => c.Name + "=" + c.Value).ToList();
        return parts.Count == 0 ? null : string.Join("; ", parts);
    }
    // Gives the online pages the same session. Overwrites the old cookie: DeleteCookies finishes later and could remove the new one.
    private async Task PushSessionAsync()
    {
        if (_session is not { } session || _initializeOnline is not { IsCompletedSuccessfully: true }) return;
        var jar = Online.CoreWebView2.CookieManager; var existing = await jar.GetCookiesAsync(OnlinePolicy.Origin + "/");
        if (session != _session) return; // signed out or renewed while waiting
        foreach (var part in session.Split("; "))
        {
            var at = part.IndexOf('='); if (at < 1) continue; var name = part[..at];
            foreach (var old in existing) if (old.Name == name && (old.Domain != OnlinePolicy.Host || old.Path != "/")) jar.DeleteCookie(old);
            var cookie = jar.CreateCookie(name, part[(at + 1)..], OnlinePolicy.Host, "/"); cookie.IsSecure = true; cookie.IsHttpOnly = true; cookie.SameSite = CoreWebView2CookieSameSiteKind.Lax; jar.AddOrUpdateCookie(cookie);
        }
    }

    private void ForgetSignIn() { _saved = null; if (!SavedSignIn.Forget(SignInFile)) StatusText.Text = "The saved sign-in could not be removed. Delete sign-in.bin from the data folder in Settings."; }
    private void SetUser(string? name)
    {
        if (name == null) { _session = null; _state = Link.None; }
        if (_username == name) { AccountChanged(); return; }
        _username = name; if (name == null) _askedToSync = false; AccountChanged();
    }
    private void AccountChanged()
    {
        bool on = _username != null; bool other = on && _prefs.SyncAccount is { } owner && !OnlinePolicy.SyncAllowed(_username, owner);
        var sync = SyncOn ? "records sync" : "records stay on this PC";
        AccountText.Text = !on ? "Not signed in" : _username + (_state switch { Link.Connecting => " · connecting…", Link.Offline => " · working offline", _ => SyncOn ? " · sync on" : "" });
        AccountDetail.Text = !on ? "Not signed in. Local tools and records work without an account. Sign in for the CEC calculators, online tools and sync."
            : "Signed in as " + _username + (_saved != null ? ", and remembered on this PC. " : ". You will need to sign in again after closing the app. ") + (_state == Link.Offline ? "Working offline: records sync when the connection returns." : other ? "Records on this PC belong to " + _prefs.SyncAccount + ", so they do not sync with this account." : char.ToUpper(sync[0]) + sync[1..] + ".");
        AccountButton.Content = on ? "Account" : "Sign in"; SyncButton.Content = SyncOn ? "Turn off sync" : "Turn on sync";
        SettingsSignInButton.Visibility = on ? Visibility.Collapsed : Visibility.Visible; SyncButton.Visibility = SignOutButton.Visibility = on ? Visibility.Visible : Visibility.Collapsed;
        if (HomePane.Visibility == Visibility.Visible) RenderTools();
    }
    private void AccountClicked(object s, RoutedEventArgs e) { if (_username == null) ShowSignIn("Use the same account as your other Workbench apps.", null, null); else ShowSettings(); }

    private async void SignOutClicked(object s, RoutedEventArgs e) => await SignOutAsync();
    private async Task SignOutAsync()
    {
        ForgetSignIn(); SetUser(null); _pendingOnline = null; _returnTool = null; _webSignIn = false; LoginBox.Clear(); SecretBox.Clear();
        try { if (_initializeOnline != null) { await _initializeOnline; await Online.CoreWebView2.Profile.ClearBrowsingDataAsync(CoreWebView2BrowsingDataKinds.Cookies | CoreWebView2BrowsingDataKinds.PasswordAutosave); } }
        catch (Exception ex) { ErrorLog.Write(ex); StatusText.Text = "Signed out here, but the online pages could not be cleared. Restart the app to finish."; return; }
        ShowHome(); StatusText.Text = "Signed out on this PC. Saved records stay here.";
    }
}
