using System.IO;
using System.Text.Json;
using System.Windows;

namespace Workbench.WindowsPreview;
public partial class App : Application
{
    private const string Instance = @"Local\GFH.ElectricalWorkbench.WindowsPreview";
    private Mutex? _single;
    private EventWaitHandle? _show;
    private RegisteredWaitHandle? _wait;
    private readonly Queue<DateTime> _errors = new();
    protected override void OnStartup(StartupEventArgs e)
    {
        base.OnStartup(e);
        string? report = e.Args.Length == 2 && e.Args[0] == "--smoke-test" ? Path.GetFullPath(e.Args[1]) : null;
        if (report is null && !FirstInstance()) { Shutdown(0); return; }
        if (report is null) DispatcherUnhandledException += (_, x) =>
        {
            ErrorLog.Write(x.Exception); var now = DateTime.UtcNow; _errors.Enqueue(now); while (now - _errors.Peek() > TimeSpan.FromMinutes(1)) _errors.Dequeue();
            if (_errors.Count > 3) return; // failing repeatedly: let Windows close it
            x.Handled = true; MessageBox.Show("Something went wrong, but the app is still running and saved records are safe.\n\n" + x.Exception.Message + "\n\nDetails are in errors.log. Open Settings, then Open data folder.", "Electrical Workbench", MessageBoxButton.OK, MessageBoxImage.Warning);
        };
        TaskScheduler.UnobservedTaskException += (_, x) => { ErrorLog.Write(x.Exception); x.SetObserved(); };
        var window = new MainWindow(report is not null);
        MainWindow = window;
        if (_show != null) _wait = ThreadPool.RegisterWaitForSingleObject(_show, (_, _) => Dispatcher.BeginInvoke(() => { if (window.WindowState == WindowState.Minimized) window.WindowState = WindowState.Normal; window.Activate(); }), null, Timeout.Infinite, false);
        if (report is not null) window.Loaded += async (_,_) => {
            try {
                var results = await window.RunSmokeAsync();
                File.WriteAllText(report,JsonSerializer.Serialize(results,new JsonSerializerOptions { WriteIndented=true }));
                await window.SaveScreensAsync(Path.GetDirectoryName(report)!);
                Shutdown(0);
            } catch(Exception ex) {
                File.WriteAllText(report,JsonSerializer.Serialize(new {passed=false,error=ex.ToString()}));
                Shutdown(1);
            }
        };
        window.Show();
    }
    // Opening the app again brings the running window forward, so two copies never write the same records.
    private bool FirstInstance()
    {
        _show = new EventWaitHandle(false, EventResetMode.AutoReset, Instance + ".show"); _single = new Mutex(true, Instance, out bool first);
        if (!first) _show.Set(); return first;
    }
    protected override void OnExit(ExitEventArgs e) { _wait?.Unregister(null); _show?.Dispose(); _single?.Dispose(); base.OnExit(e); }
}
