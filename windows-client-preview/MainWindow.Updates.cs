using System.IO;
using System.Net.Http;
using System.Windows;
using System.Windows.Threading;

namespace Workbench.WindowsPreview;

public partial class MainWindow
{
    private static readonly Version InstalledPreviewVersion = new(typeof(MainWindow).Assembly.GetName().Version!.ToString(3));
    private readonly CancellationTokenSource _updateLifetime = new();
    private DispatcherTimer? _updateTimer;
    private PreviewUpdateClient? _updateClient;
    private HttpClient? _updateHttp;
    private StagedUpdate? _stagedUpdate;
    private Version? _laterUpdate;
    private UpdateRelease? _foundUpdate; // known as soon as it is found, before it is downloaded
    private DateTime _lastUpdateCheck;
    private bool _updateBusy, _updateClosed, _downloading, _installWhenReady;
    private string UpdateFolder => Path.Combine(_data, "updates");
    // Names the version being installed, so the next start can say how it went.
    private string UpdateNote => Path.Combine(UpdateFolder, "installing.txt");

    private void InitializeUpdates()
    {
        if (_isSmoke) { UpdateStatus.Text = "Update networking disabled during smoke tests."; return; }
        string expected = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "GFH Electrical Workbench Windows Preview");
        if (!string.Equals(Path.TrimEndingDirectorySeparator(Path.GetFullPath(AppContext.BaseDirectory)), expected, StringComparison.OrdinalIgnoreCase))
        { UpdateStatus.Text = "Version " + InstalledPreviewVersion + ". Install the app with its installer to get automatic updates."; return; }
        _updateHttp = PreviewUpdateClient.CreateHttp();
        _updateClient = new(_updateHttp, UpdateChannel.Repository, UpdateChannel.PublisherCertificateSha256, WindowsPublisher.VerifyAsync);
        UpdateStatus.Text = "Version " + InstalledPreviewVersion + ". Updates are checked and downloaded in the background.";
        AfterUpdate();
        Dispatcher.BeginInvoke(DispatcherPriority.Background, () => { try { TaskbarShortcut.Repair(TaskbarShortcut.PinnedFolder, Environment.ProcessPath!); } catch (Exception e) { ErrorLog.Write(e); } });
        _updateTimer = new DispatcherTimer { Interval = PreviewUpdateClient.CheckInterval };
        _updateTimer.Tick += async (_, _) => await CheckUpdatesAsync(false);
        Loaded += async (_, _) => { _updateTimer.Start(); await Task.Delay(TimeSpan.FromSeconds(2)); await CheckUpdatesAsync(false); };
        // Coming back to an app that was left open, or a PC that was asleep.
        Activated += async (_, _) => { if (_lastUpdateCheck != default && DateTime.UtcNow - _lastUpdateCheck > TimeSpan.FromMinutes(20)) await CheckUpdatesAsync(false); };
        Closed += (_, _) => { _updateClosed = true; _updateTimer.Stop(); _updateLifetime.Cancel(); };
    }

    private void AfterUpdate()
    {
        try
        {
            if (!File.Exists(UpdateNote)) return;
            var tried = PreviewUpdateClient.ParseVersion(File.ReadAllText(UpdateNote).Trim()); File.Delete(UpdateNote); if (tried == null) return;
            if (InstalledPreviewVersion >= tried) ShowUpdate("Updated to version " + InstalledPreviewVersion + ".", null, "Close");
            else UpdateStatus.Text = "The update to " + tried + " did not finish. Version " + InstalledPreviewVersion + " still works, and the update will be offered again.";
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { }
    }

    private void ShowUpdate(string text, string? action, string dismiss)
    {
        if (UpdateBannerText.Text != text) UpdateBannerText.Text = text; // the same text again would be read out twice
        UpdateNowButton.Content = action; UpdateNowButton.Visibility = action == null ? Visibility.Collapsed : Visibility.Visible;
        UpdateLaterButton.Content = dismiss; UpdateBanner.Visibility = Visibility.Visible;
    }

    // One notice for the sign-in screen and the workspace. After Later it becomes a row in the menu.
    private void AnnounceUpdate()
    {
        var version = _foundUpdate?.Version; bool later = version != null && _laterUpdate == version;
        var side = version != null && later ? Visibility.Visible : Visibility.Collapsed;
        if (SideUpdate.Visibility != side) { SideUpdate.Visibility = side; RenderNav(); }
        UpdateProgressBar.Visibility = version != null && _downloading ? Visibility.Visible : Visibility.Collapsed;
        if (version == null) return;
        if (later) { UpdateBanner.Visibility = Visibility.Collapsed; return; }
        UpdateNowButton.IsEnabled = !_installWhenReady;
        if (_installWhenReady) ShowUpdate("Getting version " + version + ". The app closes, updates and opens again when it is ready.", "Updating…", "Later");
        else if (_stagedUpdate != null) ShowUpdate("Version " + version + " is ready. The app closes, updates and opens again.", "Update now", "Later");
        else if (_downloading) ShowUpdate("Version " + version + " is available and is downloading. You can keep working.", "Update now", "Later");
        else ShowUpdate("Version " + version + " is available, but the download did not finish.", "Try again", "Later");
    }
    private void UpdateProgressed(UpdateProgress step)
    {
        if (_updateClosed || !_updateBusy) return;
        bool first = !_downloading || _foundUpdate != step.Release; _foundUpdate = step.Release; _downloading = true; UpdateProgressBar.Value = step.Percent;
        UpdateStatus.Text = "Version " + step.Release.Version + " is available. Downloading, " + step.Percent + "%."; if (first) AnnounceUpdate();
    }

    private async Task CheckUpdatesAsync(bool manual)
    {
        if (_updateClosed || _updateBusy) return;
        if (_updateClient == null) return;
        _updateBusy = true; _lastUpdateCheck = DateTime.UtcNow; UpdateButton.IsEnabled = false;
        if (manual) { _laterUpdate = null; UpdateStatus.Text = "Checking for an update…"; }
        try
        {
            _stagedUpdate = await _updateClient.CheckAndStageAsync(InstalledPreviewVersion, UpdateFolder, _updateLifetime.Token, new Progress<UpdateProgress>(UpdateProgressed));
            if (_updateClosed) return;
            if (_stagedUpdate is not { } ready)
            {
                if (_foundUpdate != null) UpdateBanner.Visibility = Visibility.Collapsed; // withdrawn
                _foundUpdate = null; UpdateStatus.Text = "Version " + InstalledPreviewVersion + " is up to date. Last checked " + DateTime.Now.ToString("t") + "."; return;
            }
            _foundUpdate = ready.Release; UpdateStatus.Text = "Version " + ready.Release.Version + " is downloaded and ready to install.";
        }
        catch (Exception) when (_updateClosed) { }
        catch (Exception e)
        {
            // Being offline is normal in the field; only a real problem goes in the log.
            if (e is not (HttpRequestException or OperationCanceledException)) ErrorLog.Write("Update: " + e.Message);
            // The download removes its files when it fails, so an earlier copy may be gone.
            if (_stagedUpdate is { } old && !File.Exists(old.File)) _stagedUpdate = null;
            UpdateStatus.Text = _foundUpdate is { } found ? _stagedUpdate != null ? "Version " + found.Version + " is downloaded and ready to install." : "Version " + found.Version + " is available, but the download did not finish." : "Version " + InstalledPreviewVersion + ". Could not check for updates. The app will try again later.";
        }
        finally
        {
            _updateBusy = _downloading = false;
            if (!_updateClosed) { UpdateButton.IsEnabled = true; UpdateButton.Content = _stagedUpdate == null ? "Check for updates" : "Update now"; }
        }
        if (_updateClosed) return;
        bool install = _installWhenReady && _stagedUpdate != null; _installWhenReady = false; AnnounceUpdate(); if (install) await InstallUpdateAsync();
    }

    private async void UpdatesClicked(object sender, RoutedEventArgs e) { if (_stagedUpdate == null) await CheckUpdatesAsync(true); else await InstallUpdateAsync(); }
    private void UpdateLaterClicked(object sender, RoutedEventArgs e) { _installWhenReady = false; _laterUpdate = _foundUpdate?.Version; UpdateBanner.Visibility = Visibility.Collapsed; AnnounceUpdate(); }
    // Works at any moment: installs now, or as soon as the download finishes.
    private async void UpdateNowClicked(object sender, RoutedEventArgs e)
    {
        _laterUpdate = null;
        if (_updateBusy) { _installWhenReady = true; AnnounceUpdate(); return; }
        if (_stagedUpdate != null) { AnnounceUpdate(); await InstallUpdateAsync(); return; }
        _installWhenReady = true; await CheckUpdatesAsync(true);
    }

    private async Task InstallUpdateAsync()
    {
        if (_updateBusy || _updateClosed || _stagedUpdate is not { } ready) return;
        if (WorksheetPane.Visibility == Visibility.Visible && MessageBox.Show(this, "Values typed into the open worksheet may be lost. Saved records and drawings are kept.\n\nUpdate now?", "Update to " + ready.Release.Version, MessageBoxButton.YesNo, MessageBoxImage.Question, MessageBoxResult.No) != MessageBoxResult.Yes) return;
        _updateBusy = true; UpdateNowButton.IsEnabled = UpdateButton.IsEnabled = false;
        try
        {
            // Nothing can change the file between this check and Windows Installer opening it.
            using var held = new FileStream(ready.File, FileMode.Open, FileAccess.Read, FileShare.Read);
            if (!await _updateClient!.VerifyAsync(ready, InstalledPreviewVersion, _updateLifetime.Token)) throw new InvalidDataException("The downloaded update changed.");
            File.WriteAllText(UpdateNote, ready.Release.Version.ToString(3));
            if (!UpdateInstaller.Start(ready.File, Environment.ProcessPath!, Path.Combine(UpdateFolder, "install.log"))) { File.Delete(UpdateNote); ShowUpdate("The update was not installed. Windows needs your permission to install it.", "Update now", "Later"); return; }
            await Task.Delay(1500); Close();
        }
        catch (Exception x)
        {
            ErrorLog.Write("Update: " + x.Message); if (_updateClosed) return;
            try { File.Delete(UpdateNote); } catch (IOException) { }
            PreviewUpdateClient.Remove(Path.GetDirectoryName(ready.File)!); _stagedUpdate = null; AnnounceUpdate(); UpdateButton.Content = "Check for updates"; UpdateStatus.Text = "The update could not be started. Nothing was changed. Choose Check for updates to try again.";
        }
        finally { _updateBusy = false; if (!_updateClosed) UpdateNowButton.IsEnabled = UpdateButton.IsEnabled = true; }
    }
}
