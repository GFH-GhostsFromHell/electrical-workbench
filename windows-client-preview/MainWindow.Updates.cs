using System.Diagnostics;
using System.IO;
using System.Net.Http;
using System.Reflection;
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
    private bool _updateBusy, _updateClosed, _launchOnClose;
    private FileStream? _installLock;

    private void InitializeUpdates()
    {
        UpdateButton.Content = "Check updates";
        if (_isSmoke) { UpdateStatus.Text = "Update networking disabled during smoke tests."; return; }
        if (!UpdateChannel.Trust.Enabled) { UpdateStatus.Text = "Preview " + InstalledPreviewVersion + " · signed update channel not configured"; return; }
        string expected = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "GFH Electrical Workbench Windows Preview");
        if (!string.Equals(Path.TrimEndingDirectorySeparator(Path.GetFullPath(AppContext.BaseDirectory)), expected, StringComparison.OrdinalIgnoreCase))
        { UpdateStatus.Text = "Install the MSI preview to enable automatic updates."; return; }
        _updateHttp = PreviewUpdateClient.CreateHttp();
        _updateClient = new(UpdateChannel.Trust, _updateHttp, WindowsPublisher.VerifyAsync);
        UpdateStatus.Text = "Preview " + InstalledPreviewVersion + " · checking for updates in the background";
        _updateTimer = new DispatcherTimer { Interval = PreviewUpdateClient.CheckInterval };
        _updateTimer.Tick += async (_, _) => await CheckUpdatesAsync(false);
        Loaded += async (_, _) => { if (_updateClosed) return; _updateTimer.Start(); await CheckUpdatesAsync(false); };
        Closed += (_, _) => CloseUpdates();
    }

    private async Task CheckUpdatesAsync(bool manual)
    {
        if (_updateClosed || _updateBusy) return;
        if (_updateClient == null)
        {
            if (manual) UpdateStatus.Text = "Automatic updates are not enabled in this unsigned or portable preview.";
            return;
        }
        if (_stagedUpdate != null)
        {
            if (_stagedUpdate.Manifest.ExpiresUtc > DateTimeOffset.UtcNow) return;
            PreviewUpdateClient.DeleteStage(_stagedUpdate); _stagedUpdate = null;
        }
        _updateBusy = true; UpdateButton.IsEnabled = false; UpdateButton.Content = "Checking…";
        UpdateStatus.Text = "Checking and securely downloading in the background. You can keep working.";
        try
        {
            var result = await _updateClient.CheckAndStageAsync(InstalledPreviewVersion, Path.Combine(_data, "updates"), _updateLifetime.Token);
            if (_updateClosed) { if (result != null) PreviewUpdateClient.DeleteStage(result); return; }
            _stagedUpdate = result;
            UpdateStatus.Text = result == null ? "Preview " + InstalledPreviewVersion + " · up to date" : "Update " + result.Manifest.Version + " verified and ready. Install when you finish working.";
        }
        catch (Exception) when (!_updateClosed) { UpdateStatus.Text = "Update unavailable or verification failed. Still working offline; retry later."; }
        catch (Exception) when (_updateClosed) { }
        finally
        {
            _updateBusy = false;
            if (!_updateClosed) { UpdateButton.IsEnabled = true; UpdateButton.Content = _stagedUpdate == null ? "Check updates" : "Install update…"; }
        }
    }

    private async void UpdatesClicked(object sender, RoutedEventArgs e)
    {
        if (_updateBusy || _updateClosed) return;
        if (_stagedUpdate == null) { await CheckUpdatesAsync(true); return; }
        if (MessageBox.Show(this, "Install verified Windows preview " + _stagedUpdate.Manifest.Version +
            " now? Save or record any work before proceeding. Unsaved worksheet inputs or drawing marks can be lost on restart. Windows may request administrator permission.",
            "Install update", MessageBoxButton.YesNo, MessageBoxImage.Question, MessageBoxResult.No) != MessageBoxResult.Yes) return;
        _updateBusy = true; UpdateButton.IsEnabled = false;
        StagedUpdate selected = _stagedUpdate;
        try
        {
            // Keep the verified cache file read-only to other processes through the launch handoff.
            _installLock = new FileStream(selected.File, FileMode.Open, FileAccess.Read, FileShare.Read);
            if (!await _updateClient!.VerifyStagedAsync(selected, InstalledPreviewVersion, _updateLifetime.Token))
                throw new InvalidDataException("Staged installer no longer verified.");
            if (_updateClosed) return;
            // Explicit action only. No silent install, automatic elevation, forced closure or auto-restart.
            _launchOnClose = true;
            Close();
        }
        catch (Exception)
        {
            _installLock?.Dispose(); _installLock = null;
            if (!_updateClosed)
            {
                PreviewUpdateClient.DeleteStage(selected); _stagedUpdate = null;
                UpdateStatus.Text = "Installer re-verification failed. Nothing was installed.";
            }
        }
        finally { _updateBusy = false; if (!_updateClosed) { UpdateButton.IsEnabled = true; UpdateButton.Content = _stagedUpdate == null ? "Check updates" : "Install update…"; } }
    }

    private void CloseUpdates()
    {
        _updateClosed = true; _updateTimer?.Stop(); _updateLifetime.Cancel();
        try
        {
            if (_launchOnClose && _stagedUpdate != null)
            {
                // Worksheet has already been disposed by the main window's Closed handler.
                // Use the full trusted Windows executable path, not the MSI file association.
                var info = new ProcessStartInfo(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.System), "msiexec.exe"))
                { UseShellExecute = true, Arguments = "/i \"" + _stagedUpdate.File + "\"" };
                using var installer = Process.Start(info);
                if (installer == null) throw new InvalidOperationException("Windows Installer could not start.");
                // Keep the verified package for Windows Installer while it runs; users can reopen the preview afterward.
            }
            else if (_stagedUpdate != null) PreviewUpdateClient.DeleteStage(_stagedUpdate);
        }
        catch (Exception) { MessageBox.Show("Windows Installer did not start. Reopen the preview and retry.", "Update not installed", MessageBoxButton.OK, MessageBoxImage.Warning); }
        finally { _installLock?.Dispose(); _updateHttp?.Dispose(); }
    }
}
